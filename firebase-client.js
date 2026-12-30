/* Firebase room and match client for WebToto. */
if (typeof firebase === "undefined") {
  document.getElementById("connectionBadge").textContent = "● Firebase indisponível";
  window.roomFeedback("Não foi possível carregar o Firebase. Confira a conexão e recarregue a página.");
} else {
const firebaseConfig = {
  apiKey: "AIzaSyCpoucZiSW6ePeVwz1-3lNE2v6FtcZuvbc",
  authDomain: "webtoto-df9e4.firebaseapp.com",
  databaseURL: "https://webtoto-df9e4-default-rtdb.firebaseio.com",
  projectId: "webtoto-df9e4",
  storageBucket: "webtoto-df9e4.firebasestorage.app",
  messagingSenderId: "874000428012",
  appId: "1:874000428012:web:01d0990ec8f8822c32eec9"
};

firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const database = firebase.database();
const roomsRef = database.ref("rooms");
let signedInUser = null;
let roomUnsubscribe = null;
let inputUnsubscribe = null;
const inputStamps = {};
let roomsCache = [];
let gameLoopStarted = false;
let lastStateWrite = 0;
let currentSlot = 0;
let roomsReadable = false;
let databaseConnected = false;
let connectionKnown = false;
let presenceRegistration = null, presenceRetryAt = 0;
let cleanupRooms = {}, cleanupPending = new Set(), lastCleanupAt = 0;
let authAttempted = false;
let connectionProblem = "";
let connectionAction = null;

let t, currentRoom = null, currentRoomId = null;
let blue = 0, red = 0, raf = null;
let ball = { x: 450, y: 255, vx: 3.1, vy: 1.7 };
let rods = Array(8).fill(255);
let kickUntil = Array(8).fill(0);
let selectedArenaRod = null;
let viewerFrame = null;
const physics = window.WebTotoOnlinePhysics.create(window.WebTotoTable);
const snapshots = window.WebTotoOnlineSync.createBuffer();
let serverOffset = 0, stateSequence = 0, lastReceivedSequence = -1, lastStateKey = "", roomUiKey = "", roomsListKey = "";
let lastFrameTime = 0, accumulator = 0, serveDelay = 0, lastInputStamp = 0;
let localRods = Array(8).fill(255), localKickUntil = Array(8).fill(0);
let pendingInputs = [], localTouched = new Set(), acknowledgements = {};
let lastLocalKickStamp = 0, lastLocalKickRod = 0, receivedKickStamps = {};
const networkNow = () => Date.now() + serverOffset;
function ensurePresence(room) {
  if (!databaseConnected || !signedInUser || !currentRoomId || !["waiting", "playing"].includes(room.status)) return;
  const slot = Object.keys(room.players || {}).find(key => room.players[key].uid === signedInUser.uid);
  if (slot === undefined || Date.now() < presenceRetryAt) return;
  if (presenceRegistration?.roomId === currentRoomId && presenceRegistration.slot === slot) return;
  const ref = roomsRef.child(`${currentRoomId}/presence/${slot}`);
  const key = ref.child("connections").push().key;
  const registration = { roomId: currentRoomId, slot, ref, key, uid: signedInUser.uid, disconnect: ref.onDisconnect() };
  presenceRegistration = registration;
  const timestamp = firebase.database.ServerValue.TIMESTAMP;
  (async () => {
    // Registrar no servidor antes de anunciar a conexão.
    await registration.disconnect.update({ uid: registration.uid, lastSeen: timestamp, ["connections/" + key]: null });
    if (presenceRegistration !== registration) { await registration.disconnect.cancel(); return; }
    await ref.update({ uid: registration.uid, lastSeen: timestamp, ["connections/" + key]: true });
  })().catch(error => {
    if (presenceRegistration === registration) {
      presenceRegistration = null; presenceRetryAt = Date.now() + 30000;
      console.warn("Presença da sala:", error);
    }
  });
}
async function releasePresence() {
  const registration = presenceRegistration;
  presenceRegistration = null;
  if (!registration || !databaseConnected) return null;
  try {
    await registration.disconnect.cancel();
    await registration.ref.update({ uid: registration.uid, lastSeen: firebase.database.ServerValue.TIMESTAMP,
      ["connections/" + registration.key]: null });
    return registration;
  } catch { return null; }
}
function sweepExpiredRooms() {
  if (!databaseConnected || !signedInUser || Date.now() - lastCleanupAt < 30000) return;
  lastCleanupAt = Date.now();
  for (const [id, room] of Object.entries(cleanupRooms)) {
    if (cleanupPending.has(id) || !window.WebTotoPresence.roomExpired(room, networkNow())) continue;
    cleanupPending.add(id);
    roomsRef.child(id).transaction(current => {
      // A transação reavalia a sala se alguém entrar durante a limpeza.
      if (!window.WebTotoPresence.roomExpired(current, networkNow())) return;
      return null;
    }, undefined, false).then(result => {
      if (result.committed && room.ownerUid === signedInUser?.uid) {
        database.ref(`roomSecrets/${id}`).remove().catch(() => {});
      }
    }).catch(error => console.warn("Limpeza de sala:", error))
      .finally(() => cleanupPending.delete(id));
  }
}
function resetSync() {
  snapshots.clear(); lastStateKey = ""; roomUiKey = ""; stateSequence = 0;
  lastReceivedSequence = -1;
  pendingInputs = []; localTouched.clear(); acknowledgements = {};
  lastLocalKickStamp = 0; lastLocalKickRod = 0; receivedKickStamps = {};
  localRods = Array(8).fill(255); localKickUntil = Array(8).fill(0);
  lastFrameTime = 0; accumulator = 0; serveDelay = 0;
}
function receiveState(state) {
  if (!state || !Number.isFinite(state.x) || !Number.isFinite(state.y)) return;
  if (Number.isFinite(state.seq)) {
    if (state.seq <= lastReceivedSequence) return;
    lastReceivedSequence = state.seq;
  }
  const key = Number.isFinite(state.seq) ? "seq:" + state.seq : JSON.stringify(state);
  if (key === lastStateKey) return;
  lastStateKey = key;
  const normalized = { ...state, rods: readRods(state.rods), kickUntil: state.kickUntil || Array(8).fill(0) };
  const now = performance.now();
  const age = Number.isFinite(state.sentAt) ? Math.max(0, networkNow() - state.sentAt) : 0;
  snapshots.push(normalized, now - Math.min(age, 1000));
  ball = { x: state.x, y: state.y, vx: state.vx || 0, vy: state.vy || 0 };
  rods = normalized.rods.slice(); kickUntil = normalized.kickUntil.slice();
  const ack = state.acks?.[signedInUser.uid] || 0;
  pendingInputs = pendingInputs.filter(input => input.stamp > ack && networkNow() - input.sentAt < 2500);
  localRods = rods.slice();
  pendingInputs.forEach(input => {
    if (input.action !== "kick") physics.setPosition(localRods, input.rod, input.position);
  });
}
function startViewer() {
  if (viewerFrame !== null) return;
  const frame = () => {
    viewerFrame = null;
    if (!currentRoom || currentRoom.status !== "playing" || currentRoom.ownerUid === signedInUser?.uid) return;
    drawField(); viewerFrame = requestAnimationFrame(frame);
  };
  viewerFrame = requestAnimationFrame(frame);
}
const teamRods = [[0, 1, 3, 5], [7, 6, 4, 2]];
function readRods(values) {
  if (!Array.isArray(values)) return Array(8).fill(255);
  // Salas antigas usavam sete barras.
  if (values.length === 7) return [values[0], values[1], values[2], values[3], values[4], values[3], values[5], values[6]];
  return Array.from({ length: 8 }, (_, i) => Number.isFinite(values[i]) ? values[i] : 255);
}
function selectArenaRod(index) {
  if (!teamRods[currentSlot % 2].includes(index)) return;
  selectedArenaRod = index;
  document.querySelectorAll("[data-online-rod]").forEach(button => {
    button.classList.toggle("selected", Number(button.dataset.onlineRod) === index);
    button.setAttribute("aria-pressed", String(Number(button.dataset.onlineRod) === index));
  });
  drawField();
}
function configureArenaRods(reset = false) {
  const available = teamRods[currentSlot % 2];
  const buttons = document.querySelectorAll("[data-online-rod]");
  buttons.forEach((button, i) => { button.dataset.onlineRod = available[i]; });
  if (reset || !available.includes(selectedArenaRod)) selectArenaRod(available[1 + (currentSlot >= 2 ? 1 : 0)]);
}
window.selectArenaRod = selectArenaRod;

function toast(message) {
  const node = document.getElementById("toast");
  node.textContent = message;
  node.classList.add("show");
  clearTimeout(t);
  t = setTimeout(() => node.classList.remove("show"), 3000);
}

function setConnection(label, good = false) {
  const badge = document.getElementById("connectionBadge");
  badge.textContent = "● " + label;
  badge.style.color = good ? "#368456" : "#a35c32";
  badge.style.background = good ? "#eaf8ee" : "#fff4e9";
}

function playerName() {
  let name = localStorage.getItem("giro-player-name");
  if (!name) {
    name = "Jogador " + (signedInUser.uid.slice(0, 4)).toUpperCase();
    localStorage.setItem("giro-player-name", name);
  }
  return name;
}

function startFirebase() {
  setInterval(() => {
    if (currentRoom) ensurePresence(currentRoom);
    sweepExpiredRooms();
  }, 30000);
  database.ref(".info/serverTimeOffset").on("value", snapshot => { serverOffset = Number(snapshot.val()) || 0; });
  database.ref(".info/connected").on("value", snapshot => {
    const connected = snapshot.val();
    connectionKnown = typeof connected === "boolean";
    databaseConnected = connected === true;
    if (!databaseConnected) presenceRegistration = null;
    else if (currentRoom) ensurePresence(currentRoom);
    if (databaseConnected) sweepExpiredRooms();
    if (signedInUser && roomsReadable) setConnection(databaseConnected ? "Conectado" : "Sem conexão", databaseConnected);
    if (currentRoom?.status === "playing") {
      if (databaseConnected) updateScore();
      else document.getElementById("gameMessage").textContent = "Sem conexão com o Firebase. Reconectando…";
    }
  });
  auth.onAuthStateChanged(user => {
    if (!user) {
      if (!authAttempted) {
        authAttempted = true;
        auth.signInAnonymously().catch(showFirebaseError);
      }
      return;
    }
    signedInUser = user;
    roomsRef.on("value", snapshot => {
      roomsReadable = true;
      connectionProblem = "";
      connectionAction = null;
      window.roomFeedback();
      setConnection(databaseConnected ? "Conectado" : "Sem conexão", databaseConnected);
      const raw = snapshot.val() || {};
      cleanupRooms = raw;
      sweepExpiredRooms();
      roomsCache = Object.entries(raw)
        .map(([id, room]) => ({ ...room, id }))
        .filter(room => room.status === "waiting" || room.status === "playing")
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      const key = JSON.stringify(roomsCache.map(({ id, name, ownerName, maxPlayers, status, passwordRequired, players, presence }) =>
        ({ id, name, ownerName, maxPlayers, status, passwordRequired, players, presence })));
      if (key !== roomsListKey) { roomsListKey = key; drawRooms(); }
    }, showFirebaseError);
  });
}

function showFirebaseError(error) {
  console.error("Firebase:", error);
  const code = (error?.code || "").toLowerCase().replaceAll("_", "-");
  connectionAction = null;
  if (code.includes("configuration-not-found")) {
    setConnection("Ative Authentication");
    connectionProblem = "No Firebase Console, abra Authentication, clique em Começar e habilite o provedor Anônimo em Método de login.";
    connectionAction = { url: "https://console.firebase.google.com/project/webtoto-df9e4/authentication", label: "Abrir Authentication" };
  } else if (code.includes("operation-not-allowed")) {
    setConnection("Ative login anônimo", false);
    connectionProblem = "Habilite o provedor Anônimo em Firebase Console, Authentication, Método de login.";
    connectionAction = { url: "https://console.firebase.google.com/project/webtoto-df9e4/authentication", label: "Abrir Authentication" };
  } else if (code.includes("permission-denied")) {
    setConnection("Regras do banco pendentes", false);
    connectionProblem = "Publique o conteúdo de database.rules.json em Realtime Database, na aba Regras.";
    connectionAction = { url: "https://console.firebase.google.com/project/webtoto-df9e4/database", label: "Abrir Realtime Database" };
  } else {
    setConnection("Falha na conexão", false);
    connectionProblem = "Não foi possível conectar ao Firebase. Confira a conexão e as configurações do projeto.";
  }
  window.roomFeedback(connectionProblem, "error", connectionAction);
}


function drawRooms() {
  const list = document.getElementById("matchList");
  const query = (document.getElementById("roomSearch")?.value || "").toLowerCase();
  list.replaceChildren();
  const shown = roomsCache.filter(room => {
    const visible = Object.entries(room.players || {}).some(([slot, player]) =>
      player.uid === signedInUser?.uid || window.WebTotoPresence.slotOnline(room, slot, networkNow()));
    return visible && ((room.name || "").toLowerCase().includes(query) || (room.ownerName || "").toLowerCase().includes(query));
  });
  document.getElementById("empty").style.display = shown.length ? "none" : "block";
  shown.forEach(room => {
    const players = Object.entries(room.players || {})
      .filter(([slot]) => window.WebTotoPresence.slotOnline(room, slot, networkNow())).map(([, player]) => player);
    const joined = Object.values(room.players || {}).some(player => player.uid === signedInUser?.uid);
    const freeSlot = Array.from({ length: room.maxPlayers - 1 }, (_, i) => i + 1)
      .some(slot => !room.players?.[slot] || window.WebTotoPresence.slotExpired(room, slot, networkNow()));
    const available = joined || (room.status === "waiting" && freeSlot);
    list.appendChild(window.buildArenaRoomCard(room, players.length, available, joined, () => joinRoom(room.id)));
  });
}
function showView(id) {
  document.querySelectorAll(".flow-screen").forEach(view => view.classList.add("hidden"));
  document.querySelector(".wrap").style.display = id ? "none" : "";
  document.getElementById("roomsNav").hidden = !!id || document.getElementById("roomsPanel").hidden;
  if (id) document.getElementById(id).classList.remove("hidden");
  if (id === "gameView") window.enterMatchViewport(false);
  else if (document.body.classList.contains("match-mode")) window.leaveMatchViewport();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderSlots() {
  const slots = document.getElementById("slotgrid");
  slots.replaceChildren();
  const members = currentRoom?.players || {};
  ["blue", "red"].forEach((team, side) => {
    const group = document.createElement("div"); group.className = "arena-team " + team;
    const title = document.createElement("h3"); title.textContent = side ? "Time Vermelho" : "Time Azul"; group.append(title);
    for (let index = side; index < currentRoom.maxPlayers; index += 2) {
      const player = window.WebTotoPresence.slotOnline(currentRoom, index, networkNow()) ? members[index] : null;
      const slot = document.createElement("div"); slot.className = "playerslot " + (!player ? "waiting" : "");
      const avatar = document.createElement("span"); avatar.className = "slotavatar"; avatar.innerHTML = window.makeArenaAvatar(player?.name, team, !!player);
      const copy = document.createElement("div");
      const label = document.createElement("b"); label.textContent = player?.name || "Aguardando jogador…";
      const sub = document.createElement("small"); sub.textContent = player ? (player.uid === currentRoom.ownerUid ? "♛ Anfitrião" : "✓ Pronto") : "Vaga disponível";
      copy.append(label, sub); slot.append(avatar, copy); group.append(slot);
    }
    slots.append(group);
  });
  const full = Array.from({ length: currentRoom.maxPlayers }, (_, i) => i)
    .every(i => window.WebTotoPresence.slotOnline(currentRoom, i, networkNow()));
  const start = document.getElementById("startBtn");
  start.style.display = currentRoom.ownerUid === signedInUser.uid ? "" : "none";
  start.disabled = !full || currentRoom.status !== "waiting";
  start.textContent = "▶ Iniciar partida";
  document.getElementById("lobbyStatus").textContent = full ? "Jogadores prontos" : "Aguardando jogadores…";
}
function watchRoom(id) {
  roomUnsubscribe?.off();
  inputUnsubscribe?.off();
  currentRoomId = id;
  resetSync();
  Object.keys(inputStamps).forEach(key => delete inputStamps[key]);
  const ref = roomsRef.child(id);
  roomUnsubscribe = ref;
  const inputs = ref.child("inputs");
  inputUnsubscribe = inputs;
  const readInput = snapshot => {
    if (currentRoom?.ownerUid !== signedInUser.uid || currentRoom.status !== "playing") return;
    const action = snapshot.val();
    if (!action || inputStamps[snapshot.key] === action.stamp) return;
    inputStamps[snapshot.key] = action.stamp;
    const slot = Number(Object.keys(currentRoom.players || {}).find(key => currentRoom.players[key].uid === snapshot.key));
    if (Number.isFinite(slot)) {
      if (action.action !== "kick") applyAction(action.action, slot, action.rod, action.position);
      if (Number.isFinite(action.kickStamp) && action.kickStamp > (receivedKickStamps[snapshot.key] || 0)) {
        receivedKickStamps[snapshot.key] = action.kickStamp;
        if (networkNow() - action.kickStamp < 1000) applyAction("kick", slot, action.kickRod);
      } else if (action.action === "kick" && !Number.isFinite(action.kickStamp)) {
        applyAction("kick", slot, action.rod);
      }
      acknowledgements[snapshot.key] = action.stamp;
    }
  };
  inputs.on("child_added", readInput);
  inputs.on("child_changed", readInput);
  ref.on("value", snapshot => {
    const room = snapshot.val();
    if (!room) { toast("Esta sala foi encerrada."); backToRooms(false); return; }
    currentRoom = { ...room, id };
    ensurePresence(currentRoom);
    const slot = Number(Object.keys(room.players || {}).find(key => room.players[key].uid === signedInUser.uid) ?? 0);
    const slotChanged = slot !== currentSlot;
    currentSlot = slot;
    const uiKey = JSON.stringify([room.name, room.ownerUid, room.ownerName, room.maxPlayers, room.status, room.players, room.presence]);
    if (uiKey !== roomUiKey) {
      roomUiKey = uiKey;
      window.updateArenaPlayers?.(currentRoom);
      document.getElementById("waitingName").textContent = room.name;
      document.getElementById("waitingFormat").textContent = (room.maxPlayers === 4 ? "Duplas 2 × 2" : "Duelo 1 × 1") + " · criada por " + room.ownerName;
      document.getElementById("roomCode").textContent = id.slice(-6).toUpperCase();
      renderSlots();
    }
    if (room.status === "playing" || room.status === "finished") {
      if (document.getElementById("gameView").classList.contains("hidden")) {
        document.getElementById("gameRoomName").textContent = room.name;
        showView("gameView"); configureArenaRods(true);
      } else if (slotChanged) configureArenaRods(true);
      const host = room.ownerUid === signedInUser.uid;
      // O host mantém a simulação local e nunca reaplica seus próprios ecos do banco.
      if (!host || !gameLoopStarted) {
        blue = room.score?.blue || 0; red = room.score?.red || 0;
        updateScore();
      }
      if (!host && room.state) {
        receiveState(room.state); drawField();
        if (room.status === "playing") startViewer();
      }
      if (room.status === "finished") {
        document.getElementById("gameMessage").textContent = room.result || "Partida encerrada.";
        if (host) { gameLoopStarted = false; drawField(); }
      } else if (host && !gameLoopStarted) resetMatch();
    } else if (document.getElementById("lobbyView").classList.contains("hidden")) showView("lobbyView");
  }, showFirebaseError);
}

function enterLobby(id, createdRoom = null) {
  const room = createdRoom || roomsCache.find(item => item.id === id);
  if (!room) return toast("A sala não está mais disponível.");
  document.getElementById("waitingName").textContent = room.name;
  document.getElementById("roomCode").textContent = id.slice(-6).toUpperCase();
  showView("lobbyView");
  watchRoom(id);
}

async function hashPassword(salt, password) {
  const bytes = new TextEncoder().encode(salt + ":" + password);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function createRoom(event) {
  event.preventDefault();
  if (!signedInUser || !roomsReadable || !databaseConnected) {
    return window.roomFeedback(connectionProblem || "Aguarde a conexão com o Firebase e tente novamente.", "error", connectionAction);
  }
  const name = document.getElementById("roomName").value.trim();
  if (!name) return window.roomFeedback("Digite um nome para a sala.");
  const maxPlayers = Number(document.querySelector('input[name="format"]:checked').value);
  const password = document.getElementById("roomPassword").value;
  const roomRef = roomsRef.push();
  window.roomFeedback();
  window.roomSubmitting(true);
  try {
    const salt = password ? Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("") : null;
    const passwordHash = password ? await hashPassword(salt, password) : null;
    if (passwordHash) await database.ref(`roomSecrets/${roomRef.key}`).set({ ownerUid: signedInUser.uid, passwordHash });
    const room = {
      name, ownerUid: signedInUser.uid, ownerName: playerName(), maxPlayers,
      status: "waiting", createdAt: firebase.database.ServerValue.TIMESTAMP,
      score: { blue: 0, red: 0 }, passwordSalt: salt, passwordRequired: !!password,
      players: { 0: { uid: signedInUser.uid, name: playerName(), team: "blue", joinedAt: Date.now() } }
    };
    await roomRef.set(room);
    window.closeModal(); event.target.reset(); document.getElementById("passwrap").classList.remove("visible");
    enterLobby(roomRef.key, room);
  } catch (error) {
    if (roomRef.key) database.ref(`roomSecrets/${roomRef.key}`).remove().catch(() => {});
    showFirebaseError(error);
  } finally { window.roomSubmitting(false); }
}

async function joinRoom(id, providedPassword = null) {
  const room = roomsCache.find(item => item.id === id);
  if (!room) return toast("A sala não está mais disponível.");
  if (Object.values(room.players || {}).some(player => player.uid === signedInUser.uid)) return enterLobby(id);
  if (room.status === "playing") return toast("Esta partida já começou.");
  if (room.passwordRequired) {
    const entered = providedPassword ?? prompt("Digite a senha da sala:");
    if (entered === null) return;
    const proofHash = await hashPassword(room.passwordSalt, entered);
    try {
      await database.ref(`passwordProofs/${id}/${signedInUser.uid}`).set({ hash: proofHash });
    } catch { return toast("Senha incorreta."); }
  }
  for (let slot = 1; slot < room.maxPlayers; slot++) {
    if (room.players?.[slot] && !window.WebTotoPresence.slotExpired(room, slot, networkNow())) continue;
    try {
      const result = await roomsRef.child(`${id}/players/${slot}`).transaction(value => {
        if (value !== null && (value.uid !== room.players?.[slot]?.uid ||
            !window.WebTotoPresence.slotExpired(room, slot, networkNow()))) return;
        return { uid: signedInUser.uid, name: playerName(), team: slot % 2 ? "red" : "blue", joinedAt: Date.now() };
      }, undefined, false);
      if (result.committed) {
        if (room.passwordRequired) database.ref(`passwordProofs/${id}/${signedInUser.uid}`).remove().catch(showFirebaseError);
        return enterLobby(id);
      }
    } catch (error) { showFirebaseError(error); return; }
  }
  if (room.passwordRequired) database.ref(`passwordProofs/${id}/${signedInUser.uid}`).remove().catch(showFirebaseError);
  toast("A sala já está cheia.");
}

async function startMatch() {
  if (!currentRoom || currentRoom.ownerUid !== signedInUser.uid) return;
  if (!Array.from({ length: currentRoom.maxPlayers }, (_, i) => i)
    .every(i => window.WebTotoPresence.slotOnline(currentRoom, i, networkNow()))) return toast("Aguarde todos os jogadores.");
  window.requestMatchFullscreen();
  try {
    resetSync(); rods = Array(8).fill(255); kickUntil = Array(8).fill(0);
    await roomsRef.child(currentRoomId).update({ status: "playing", startedAt: firebase.database.ServerValue.TIMESTAMP,
      score: { blue: 0, red: 0 }, state: { x: 450, y: 255, vx: 3.1, vy: 1.7, rods, kickUntil, seq: 0, acks: {},
        sentAt: firebase.database.ServerValue.TIMESTAMP } });
  } catch (error) { showFirebaseError(error); }
}

function backToRooms(cancelOwnedWaitingRoom = true) {
  stopGameKeys();
  const presenceRelease = releasePresence();
  if (raf) cancelAnimationFrame(raf);
  if (viewerFrame !== null) cancelAnimationFrame(viewerFrame);
  viewerFrame = null; resetSync();
  raf = null; gameLoopStarted = false;
  const roomToLeave = currentRoom;
  const leavingId = currentRoomId;
  if (roomToLeave?.ownerUid === signedInUser?.uid && roomToLeave.status === "playing") {
    roomsRef.child(currentRoomId).update({ status: "finished", result: "O anfitrião saiu da partida.", finishedAt: firebase.database.ServerValue.TIMESTAMP }).catch(showFirebaseError);
  }
  roomUnsubscribe?.off(); roomUnsubscribe = null;
  inputUnsubscribe?.off(); inputUnsubscribe = null;
  if (roomToLeave?.ownerUid === signedInUser?.uid && roomToLeave.status === "waiting") {
    if (cancelOwnedWaitingRoom) {
      roomsRef.child(currentRoomId).remove().catch(showFirebaseError);
      database.ref(`roomSecrets/${currentRoomId}`).remove().catch(showFirebaseError);
    }
  } else if (roomToLeave && roomToLeave.ownerUid !== signedInUser?.uid && currentSlot > 0) {
    const slot = currentSlot, uid = signedInUser.uid;
    if (databaseConnected) presenceRelease.then(async registration => {
      if (registration) {
        const connections = await registration.ref.child("connections").once("value");
        if (connections.exists()) return;
      }
      await roomsRef.child(`${leavingId}/players/${slot}`).transaction(
        player => player?.uid === uid ? null : undefined, undefined, false);
    }).catch(showFirebaseError);
  } else if (roomToLeave?.ownerUid === signedInUser?.uid && roomToLeave.status === "finished") {
    roomsRef.child(currentRoomId).remove().catch(showFirebaseError);
    database.ref(`roomSecrets/${currentRoomId}`).remove().catch(showFirebaseError);
  } else if (roomToLeave?.ownerUid === signedInUser?.uid && roomToLeave.status === "playing") {
    setTimeout(() => {
      roomsRef.child(leavingId).remove().catch(showFirebaseError);
      database.ref(`roomSecrets/${leavingId}`).remove().catch(showFirebaseError);
    }, 60000);
  }
  currentRoom = null; currentRoomId = null; selectedArenaRod = null;
  rods = Array(8).fill(255); kickUntil = Array(8).fill(0);
  showView(null);
}

function updateScore() {
  document.getElementById("gameView").classList.toggle("has-result", blue >= 5 || red >= 5 || currentRoom?.status === "finished");
  document.getElementById("blueScore").textContent = blue;
  document.getElementById("redScore").textContent = red;
  const message = blue >= 5 ? "Azul venceu! 🏆" : red >= 5 ? "Vermelho venceu! 🏆" : "Partida ao vivo · o placar sincroniza pelo Firebase.";
  document.getElementById("gameMessage").textContent = message;
}
function rodForSlot(slot) { return [1, 7, 3, 6][slot] ?? 1; }
function sendAction(action, position = null, index = selectedArenaRod ?? rodForSlot(currentSlot)) {
  if (!currentRoom || currentRoom.status !== "playing" || !teamRods[currentSlot % 2].includes(index)) return;
  if (connectionKnown && !databaseConnected) {
    document.getElementById("gameMessage").textContent = "Sem conexão com o Firebase. Reconectando…";
    return;
  }
  if (currentRoom.ownerUid === signedInUser.uid) {
    applyAction(action, currentSlot, index, position); drawField(); return;
  }
  const base = localRods[index];
  if (action !== "kick") {
    const next = Number.isFinite(position) ? position : base + (action === "up" ? -12 : 12);
    physics.setPosition(localRods, index, next);
    if (localRods[index] === base) return;
    position = localRods[index]; localTouched.add(index);
  } else localKickUntil[index] = networkNow() + 220;
  const stamp = lastInputStamp = Math.max(Math.floor(networkNow()), lastInputStamp + 1);
  if (action === "kick") { lastLocalKickStamp = stamp; lastLocalKickRod = index; }
  const input = { action, rod: index, stamp };
  if (lastLocalKickStamp) { input.kickStamp = lastLocalKickStamp; input.kickRod = lastLocalKickRod; }
  if (action !== "kick") input.position = position;
  pendingInputs.push({ ...input, sentAt: networkNow() });
  if (pendingInputs.length > 200) pendingInputs.shift();
  roomsRef.child(`${currentRoomId}/inputs/${signedInUser.uid}`).set(input).catch(error => {
    document.getElementById("gameMessage").textContent = "Não foi possível enviar o toque. Confira a conexão.";
    showFirebaseError(error);
  });
  drawField();
}
window.moveArenaRod = (index, position) => {
  if (!Number.isFinite(position)) return;
  const values = currentRoom?.ownerUid === signedInUser?.uid ? rods : localRods;
  sendAction(position < values[index] ? "up" : "down", position, index);
};
window.getArenaRodPosition = index => {
  const values = currentRoom?.ownerUid === signedInUser?.uid ? rods : localRods;
  return values[index];
};
function applyAction(action, slot, requestedRod = null, position = null) {
  if (!["up", "down", "kick"].includes(action)) return;
  const index = teamRods[slot % 2]?.includes(requestedRod) ? requestedRod : rodForSlot(slot);
  if (action === "up" || action === "down") {
    const next = Number.isFinite(position) ? position : rods[index] + (action === "up" ? -12 : 12);
    physics.setPosition(rods, index, next);
  } else kickUntil[index] = networkNow() + 220;
}
const heldGameKeys = new Map();
function stopGameKeys() {
  heldGameKeys.forEach(timer => clearInterval(timer));
  heldGameKeys.clear();
}
function keyGame(event) {
  if (document.getElementById("gameView").classList.contains("hidden")) return;
  if (document.querySelector("dialog[open]")) return;
  const key = event.key.toLowerCase();
  const action = key === "w" || key === "arrowup" ? "up" : key === "s" || key === "arrowdown" ? "down" : key === " " ? "kick" : null;
  if (action) {
    event.preventDefault();
    if (event.repeat || heldGameKeys.has(key)) return;
    sendAction(action);
    if (action !== "kick") heldGameKeys.set(key, setInterval(() => {
      if (!currentRoom || currentRoom.status !== "playing") return stopGameKeys();
      sendAction(action);
    }, 50));
  }
  if (["1", "2", "3", "4"].includes(key)) selectArenaRod(teamRods[currentSlot % 2][Number(key) - 1]);
  if (key === "escape") backToRooms();
}

function drawField() {
  const guest = currentRoom && currentRoom.ownerUid !== signedInUser?.uid;
  const state = guest ? snapshots.sample(performance.now()) : null;
  const displayBall = state || ball;
  const displayRods = (state?.rods || rods).slice();
  if (guest) localTouched.forEach(i => { displayRods[i] = localRods[i]; });
  const kicks = kickUntil.map((time, i) => Math.max(0, Math.min(.22,
    (Math.max(time || 0, guest ? localKickUntil[i] : 0) - networkNow()) / 1000)));
  window.WebTotoTable.render(document.getElementById("fieldCanvas"), {
    ball: { x: displayBall.x * 1000 / 900, y: displayBall.y * 620 / 510 },
    offsets: displayRods.map(value => (value - 255) * 620 / 510),
    kicks, selected: selectedArenaRod ?? -1, score: [blue, red],
    paused: blue >= 5 || red >= 5 || currentRoom?.status === "finished"
  });
}
window.sendArenaAction = sendAction;
window.redrawArenaField = drawField;
function gameLoop(time) {
  if (currentRoom?.ownerUid !== signedInUser?.uid || currentRoom?.status !== "playing") {
    gameLoopStarted = false; return;
  }
  if (connectionKnown && !databaseConnected) {
    lastFrameTime = 0; accumulator = 0;
    raf = requestAnimationFrame(gameLoop); return;
  }
  const now = Number.isFinite(time) ? time : performance.now();
  const elapsed = lastFrameTime ? Math.min(.1, (now - lastFrameTime) / 1000) : 0;
  lastFrameTime = now; accumulator += elapsed;
  let scored = false;
  while (accumulator >= 1 / 60 && blue < 5 && red < 5) {
    accumulator -= 1 / 60;
    if (serveDelay > 0) { serveDelay -= 1 / 60; continue; }
    const goal = physics.step(ball, rods, kickUntil, 1 / 60, networkNow());
    if (goal !== null) {
      if (goal === 0) blue++; else red++;
      ball = { x: 450, y: 255, vx: goal === 0 ? -3.1 : 3.1, vy: (Math.random() - .5) * 3.4 };
      serveDelay = .75; scored = true;
    }
  }
  if (scored) updateScore();
  drawField();
  if (now - lastStateWrite >= 80 || scored || blue >= 5 || red >= 5) {
    lastStateWrite = now;
    const state = { ...ball, serving: serveDelay > 0, rods: rods.slice(), kickUntil: kickUntil.slice(), acks: { ...acknowledgements },
      seq: ++stateSequence, sentAt: firebase.database.ServerValue.TIMESTAMP };
    const update = { state };
    if (scored || blue >= 5 || red >= 5) update.score = { blue, red };
    if (blue >= 5 || red >= 5) {
      update.status = "finished"; update.result = blue >= 5 ? "Azul venceu! 🏆" : "Vermelho venceu! 🏆";
      update.finishedAt = firebase.database.ServerValue.TIMESTAMP;
    }
    roomsRef.child(currentRoomId).update(update).catch(showFirebaseError);
  }
  if (blue < 5 && red < 5) raf = requestAnimationFrame(gameLoop);
  else { gameLoopStarted = false; raf = null; }
}
function resetMatch() {
  blue = currentRoom.score?.blue || 0; red = currentRoom.score?.red || 0;
  const state = currentRoom.state || { x: 450, y: 255, vx: 3.1, vy: 1.7, rods };
  ball = { x: state.x, y: state.y, vx: state.vx, vy: state.vy };
  rods = readRods(state.rods); kickUntil = state.kickUntil || Array(8).fill(0);
  stateSequence = state.seq || 0; acknowledgements = { ...(state.acks || {}) };
  lastFrameTime = 0; accumulator = 0; lastStateWrite = -Infinity;
  updateScore(); drawField();
  if (currentRoom.ownerUid === signedInUser.uid && !gameLoopStarted) {
    gameLoopStarted = true; raf = requestAnimationFrame(gameLoop);
  }
}

document.getElementById("roomSearch").addEventListener("input", drawRooms);
document.getElementById("createForm").addEventListener("submit", createRoom);
document.getElementById("startBtn").onclick = startMatch;
document.getElementById("demoJoinBtn").style.display = "none";
document.addEventListener("keydown", keyGame);
document.addEventListener("keyup", event => {
  const key = event.key.toLowerCase();
  if (heldGameKeys.has(key)) { clearInterval(heldGameKeys.get(key)); heldGameKeys.delete(key); }
});
window.addEventListener("blur", stopGameKeys);
Object.assign(window, { startMatch, backToRooms });
window.joinRoomByCode = async (code, password = null) => {
  if (!signedInUser || !roomsReadable || !databaseConnected) {
    return { ok: false, message: connectionProblem || "Aguarde a conexão com o Firebase." };
  }
  const matches = roomsCache.filter(room => room.id.slice(-6).toUpperCase() === code.toUpperCase());
  if (matches.length !== 1) {
    return { ok: false, message: matches.length ? "Código ambíguo. Entre pela lista de salas." : "Sala não encontrada. Confira o código." };
  }
  await joinRoom(matches[0].id, password);
  return currentRoomId === matches[0].id
    ? { ok: true }
    : { ok: false, message: "Não foi possível entrar. Confira a senha e a disponibilidade da sala." };
};
window.roomClientReady = true;
startFirebase();
}
