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
let authAttempted = false;
let connectionProblem = "";
let connectionAction = null;

let t, currentRoom = null, currentRoomId = null;
let blue = 0, red = 0, raf = null;
let ball = { x: 450, y: 255, vx: 3.1, vy: 1.7 };
let rods = Array(8).fill(255);
let kickUntil = Array(8).fill(0);
let selectedArenaRod = null;
let viewerFrame = null, visualTransition = null;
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
  database.ref(".info/connected").on("value", snapshot => {
    databaseConnected = snapshot.val() === true;
    if (signedInUser && roomsReadable) setConnection(databaseConnected ? "Conectado" : "Sem conexão", databaseConnected);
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
      roomsCache = Object.entries(raw)
        .map(([id, room]) => ({ ...room, id }))
        .filter(room => room.status === "waiting" || room.status === "playing")
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      drawRooms();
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
  const shown = roomsCache.filter(room => (room.name || "").toLowerCase().includes(query) || (room.ownerName || "").toLowerCase().includes(query));
  document.getElementById("empty").style.display = shown.length ? "none" : "block";
  shown.forEach(room => {
    const players = Object.values(room.players || {});
    const joined = players.some(player => player.uid === signedInUser?.uid);
    const available = joined || (room.status === "waiting" && players.length < room.maxPlayers);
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
      const player = members[index];
      const slot = document.createElement("div"); slot.className = "playerslot " + (!player ? "waiting" : "");
      const avatar = document.createElement("span"); avatar.className = "slotavatar"; avatar.innerHTML = window.makeArenaAvatar(player?.name, team, !!player);
      const copy = document.createElement("div");
      const label = document.createElement("b"); label.textContent = player?.name || "Aguardando jogador…";
      const sub = document.createElement("small"); sub.textContent = player ? (player.uid === currentRoom.ownerUid ? "♛ Anfitrião" : "✓ Pronto") : "Vaga disponível";
      copy.append(label, sub); slot.append(avatar, copy); group.append(slot);
    }
    slots.append(group);
  });
  const full = Object.keys(members).length >= currentRoom.maxPlayers;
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
  const ref = roomsRef.child(id);
  roomUnsubscribe = ref;
  const inputs = ref.child("inputs");
  inputUnsubscribe = inputs;
  const readInput = snapshot => {
    if (currentRoom?.ownerUid !== signedInUser.uid) return;
    const action = snapshot.val();
    if (!action || inputStamps[snapshot.key] === action.stamp) return;
    inputStamps[snapshot.key] = action.stamp;
    const slot = Number(Object.keys(currentRoom.players || {}).find(key => currentRoom.players[key].uid === snapshot.key));
    if (Number.isFinite(slot)) applyAction(action.action, slot, action.rod);
  };
  inputs.on("child_added", readInput);
  inputs.on("child_changed", readInput);
  ref.on("value", snapshot => {
    const room = snapshot.val();
    if (!room) {
      toast("Esta sala foi encerrada.");
      backToRooms(false);
      return;
    }
    currentRoom = { ...room, id };
    window.updateArenaPlayers?.(currentRoom);
    const slot = Number(Object.keys(room.players || {}).find(slot => room.players[slot].uid === signedInUser.uid) ?? 0);
    const slotChanged = slot !== currentSlot;
    currentSlot = slot;
    document.getElementById("waitingName").textContent = room.name;
    document.getElementById("waitingFormat").textContent = (room.maxPlayers === 4 ? "Duplas 2 × 2" : "Duelo 1 × 1") + " · criada por " + room.ownerName;
    document.getElementById("roomCode").textContent = id.slice(-6).toUpperCase();
    renderSlots();
    if (room.status === "playing" || room.status === "finished") {
      if (document.getElementById("gameView").classList.contains("hidden")) {
        document.getElementById("gameRoomName").textContent = room.name;
        showView("gameView");
        configureArenaRods(true);
      } else if (slotChanged) {
        configureArenaRods(true);
      }
      blue = room.score?.blue || 0; red = room.score?.red || 0;
      updateScore();
      if (room.state) {
        ball = { x: room.state.x, y: room.state.y, vx: room.state.vx, vy: room.state.vy };
        if (room.ownerUid !== signedInUser.uid) {
          visualTransition = {
            fromBall: { ...ball }, fromRods: rods.slice(), started: performance.now()
          };
          rods = readRods(room.state.rods);
          kickUntil = room.state.kickUntil || Array(8).fill(0);
          if (Math.hypot(room.state.x - visualTransition.fromBall.x, room.state.y - visualTransition.fromBall.y) > 180) {
            visualTransition = null;
          }
        }
        if (room.ownerUid !== signedInUser.uid) drawField();
      }
      if (room.ownerUid !== signedInUser.uid && room.status === "playing" && viewerFrame === null) {
        const animateViewer = () => {
          viewerFrame = null;
          if (!currentRoom || currentRoom.status !== "playing" || currentRoom.ownerUid === signedInUser?.uid) return;
          drawField();
          viewerFrame = requestAnimationFrame(animateViewer);
        };
        viewerFrame = requestAnimationFrame(animateViewer);
      }
      if (room.status === "finished") document.getElementById("gameMessage").textContent = room.result || "Partida encerrada.";
      if (room.ownerUid === signedInUser.uid && room.status === "playing" && !gameLoopStarted) resetMatch(false);
    } else if (document.getElementById("lobbyView").classList.contains("hidden")) {
      showView("lobbyView");
    }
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
    if (room.players?.[slot]) continue;
    try {
      const result = await roomsRef.child(`${id}/players/${slot}`).transaction(value => {
        if (value !== null) return;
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
  if (Object.keys(currentRoom.players || {}).length < currentRoom.maxPlayers) return toast("Aguarde todos os jogadores.");
  window.requestMatchFullscreen();
  try {
    await roomsRef.child(currentRoomId).update({ status: "playing", startedAt: firebase.database.ServerValue.TIMESTAMP, score: { blue: 0, red: 0 }, state: { x: 450, y: 255, vx: 3.1, vy: 1.7, rods } });
  } catch (error) { showFirebaseError(error); }
}

function backToRooms(cancelOwnedWaitingRoom = true) {
  if (raf) cancelAnimationFrame(raf);
  if (viewerFrame !== null) cancelAnimationFrame(viewerFrame);
  viewerFrame = null; visualTransition = null;
  raf = null; gameLoopStarted = false;
  const roomToLeave = currentRoom;
  const leavingId = currentRoomId;
  if (roomToLeave?.ownerUid === signedInUser?.uid && roomToLeave.status === "playing") {
    roomsRef.child(currentRoomId).update({ status: "finished", result: "O anfitrião saiu da partida.", finishedAt: firebase.database.ServerValue.TIMESTAMP }).catch(showFirebaseError);
  }
  roomUnsubscribe?.off(); roomUnsubscribe = null;
  if (roomToLeave?.ownerUid === signedInUser?.uid && roomToLeave.status === "waiting") {
    if (cancelOwnedWaitingRoom) {
      roomsRef.child(currentRoomId).remove().catch(showFirebaseError);
      database.ref(`roomSecrets/${currentRoomId}`).remove().catch(showFirebaseError);
    }
  } else if (roomToLeave && roomToLeave.ownerUid !== signedInUser?.uid && currentSlot > 0) {
    roomsRef.child(`${currentRoomId}/players/${currentSlot}`).remove().catch(showFirebaseError);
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
function sendAction(action) {
  if (!currentRoom || currentRoom.status !== "playing") return;
  if (currentRoom.ownerUid === signedInUser.uid) applyAction(action, currentSlot, selectedArenaRod);
  else roomsRef.child(`${currentRoomId}/inputs/${signedInUser.uid}`).set({ action, rod: selectedArenaRod ?? rodForSlot(currentSlot), stamp: Date.now() }).catch(showFirebaseError);
}
function applyAction(action, slot, requestedRod = null) {
  const index = teamRods[slot % 2]?.includes(requestedRod) ? requestedRod : rodForSlot(slot);
  const table = window.WebTotoTable;
  const limit = ((table.field.bottom - table.field.top) / table.rods[index].count / 2 - 24) * 510 / 620;
  if (action === "up") rods[index] = Math.max(255 - limit, rods[index] - 24);
  if (action === "down") rods[index] = Math.min(255 + limit, rods[index] + 24);
  if (action === "kick") {
    kickUntil[index] = Date.now() + 220;
    ball.vx = ball.x < 450 ? Math.abs(ball.vx) + 1.2 : -Math.abs(ball.vx) - 1.2;
    ball.vy += (Math.random() - .5) * 3;
  }
  if (currentRoom?.ownerUid === signedInUser?.uid) drawField();
}
function keyGame(event) {
  if (document.getElementById("gameView").classList.contains("hidden")) return;
  const key = event.key.toLowerCase();
  const action = key === "w" || key === "arrowup" ? "up" : key === "s" || key === "arrowdown" ? "down" : key === " " ? "kick" : null;
  if (action) { event.preventDefault(); sendAction(action); }
  if (["1", "2", "3", "4"].includes(key)) selectArenaRod(teamRods[currentSlot % 2][Number(key) - 1]);
  if (key === "escape") backToRooms();
}

function drawField() {
  let displayBall = ball, displayRods = rods;
  if (visualTransition) {
    const progress = Math.min(1, (performance.now() - visualTransition.started) / 180);
    const mix = (a, b) => a + (b - a) * progress;
    displayBall = { x: mix(visualTransition.fromBall.x, ball.x), y: mix(visualTransition.fromBall.y, ball.y) };
    displayRods = rods.map((value, i) => mix(visualTransition.fromRods[i] ?? 255, value));
    if (progress === 1) visualTransition = null;
  }
  window.WebTotoTable.render(document.getElementById("fieldCanvas"), {
    ball: { x: displayBall.x * 1000 / 900, y: displayBall.y * 620 / 510 },
    offsets: displayRods.map(value => (value - 255) * 620 / 510),
    kicks: kickUntil.map(time => Math.max(0, Math.min(.22, (time - Date.now()) / 1000))),
    selected: selectedArenaRod ?? -1, score: [blue, red],
    paused: blue >= 5 || red >= 5 || currentRoom?.status === "finished"
  });
}
window.sendArenaAction = sendAction;
window.redrawArenaField = drawField;
function gameLoop() {
  if (currentRoom?.ownerUid !== signedInUser.uid || currentRoom?.status !== "playing") { gameLoopStarted = false; drawField(); return; }
  const W = 900, H = 510;
  if (blue < 5 && red < 5) {
    ball.x += ball.vx; ball.y += ball.vy;
    if (ball.y < 38 || ball.y > H - 38) ball.vy *= -1;
    if (ball.x < 37 && Math.abs(ball.y - H / 2) < 51) { red++; ball.x = W / 2; ball.y = H / 2; ball.vx = 3; ball.vy = 2; }
    if (ball.x > W - 37 && Math.abs(ball.y - H / 2) < 51) { blue++; ball.x = W / 2; ball.y = H / 2; ball.vx = -3; ball.vy = -2; }
    if (ball.x < 42 || ball.x > W - 42) ball.vx *= -1;
    if (Object.keys(currentRoom.players || {}).length < 2) rods[6] = Math.max(55, Math.min(H - 55, ball.y));
  }
  drawField(); updateScore();
  const now = Date.now();
  if (now - lastStateWrite > 180) {
    lastStateWrite = now;
    roomsRef.child(`${currentRoomId}/state`).set({ x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy, rods, kickUntil }).catch(showFirebaseError);
    if ((blue >= 5 || red >= 5) && currentRoom.status !== "finished") {
      roomsRef.child(currentRoomId).update({ status: "finished", score: { blue, red }, result: blue >= 5 ? "Azul venceu! 🏆" : "Vermelho venceu! 🏆", finishedAt: firebase.database.ServerValue.TIMESTAMP }).catch(showFirebaseError);
    } else if (currentRoom.score?.blue !== blue || currentRoom.score?.red !== red) {
      roomsRef.child(`${currentRoomId}/score`).set({ blue, red }).catch(showFirebaseError);
    }
  }
  if (blue < 5 && red < 5) raf = requestAnimationFrame(gameLoop);
}
function resetMatch() {
  blue = currentRoom.score?.blue || 0; red = currentRoom.score?.red || 0;
  const state = currentRoom.state || { x: 450, y: 255, vx: 3.1, vy: 1.7, rods };
  ball = { x: state.x, y: state.y, vx: state.vx, vy: state.vy }; rods = readRods(state.rods);
  kickUntil = state.kickUntil || Array(8).fill(0);
  updateScore(); drawField();
  if (currentRoom.ownerUid === signedInUser.uid && !gameLoopStarted) { gameLoopStarted = true; gameLoop(); }
}

document.getElementById("roomSearch").addEventListener("input", drawRooms);
document.getElementById("createForm").addEventListener("submit", createRoom);
document.getElementById("startBtn").onclick = startMatch;
document.getElementById("demoJoinBtn").style.display = "none";
document.addEventListener("keydown", keyGame);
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
