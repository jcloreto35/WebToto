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
let rods = [255, 255, 255, 255, 255, 255, 255, 255];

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
  const shown = roomsCache.filter(room =>
    room.name.toLowerCase().includes(query) || (room.ownerName || "").toLowerCase().includes(query)
  );
  document.getElementById("empty").style.display = shown.length ? "none" : "block";

  shown.forEach(room => {
    const players = room.players || {};
    const count = Object.keys(players).length;
    const card = document.createElement("article");
    card.className = "match";
    const main = document.createElement("div"); main.className = "match-main";
    const icon = document.createElement("span"); icon.className = "matchicon"; icon.textContent = "⚽";
    const info = document.createElement("div"); info.className = "match-name";
    const name = document.createElement("b"); name.textContent = room.name;
    const status = document.createElement("small"); status.textContent = room.status === "playing" ? "Partida em andamento" : "Aguardando jogadores";
    info.append(name, status); main.append(icon, info);

    const teams = document.createElement("div"); teams.className = "teams";
    teams.innerHTML = '<span class="team">AZUL</span><span class="vs">VS</span><span class="team redteam">VERMELHO</span>';
    const meta = document.createElement("div"); meta.className = "match-meta";
    const score = room.score || { blue: 0, red: 0 };
    const countLine = document.createElement("strong"); countLine.textContent = `${count}/${room.maxPlayers} jogadores`;
    meta.append(countLine, document.createElement("br"), document.createTextNode(`${score.blue || 0} : ${score.red || 0} · anfitrião ${room.ownerName || "Jogador"}`));
    if (room.passwordRequired) { const lock = document.createElement("span"); lock.className = "lock"; lock.textContent = " 🔒 privada"; meta.append(lock); }
    const button = document.createElement("button"); button.className = "btn light";
    const alreadyJoined = Object.values(players).some(player => player.uid === signedInUser?.uid);
    button.textContent = room.status === "playing" ? (alreadyJoined ? "Voltar à partida" : "Em andamento") : "Entrar na sala";
    button.disabled = (room.status !== "waiting" && !alreadyJoined) || (count >= room.maxPlayers && !alreadyJoined);
    button.onclick = () => joinRoom(room.id);
    card.append(main, teams, meta, button); list.appendChild(card);
  });
}

function showView(id) {
  document.querySelectorAll(".flow-screen").forEach(view => view.classList.add("hidden"));
  document.querySelector(".wrap").style.display = id ? "none" : "";
  if (id) document.getElementById(id).classList.remove("hidden");
  if (id === "gameView") window.enterMatchViewport(false);
  else if (document.body.classList.contains("match-mode")) window.leaveMatchViewport();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function renderSlots() {
  const slots = document.getElementById("slotgrid"); slots.replaceChildren();
  const members = currentRoom?.players || {};
  for (let index = 0; index < currentRoom.maxPlayers; index++) {
    const player = members[index];
    const isSelf = player?.uid === signedInUser.uid;
    const slot = document.createElement("div");
    slot.className = "playerslot " + (index % 2 ? "redslot " : "") + (!player ? "waiting" : "");
    const avatar = document.createElement("span"); avatar.className = "slotavatar"; avatar.textContent = player ? (isSelf ? "😎" : "🙂") : "＋";
    const copy = document.createElement("div");
    const label = document.createElement("b"); label.textContent = player?.name || "Aguardando jogador";
    const sub = document.createElement("small"); sub.textContent = player ? (isSelf ? "Você" : "Pronto para jogar") : "Compartilhe o código para convidar";
    copy.append(label, sub); slot.append(avatar, copy); slots.appendChild(slot);
  }
  const full = Object.keys(members).length >= currentRoom.maxPlayers;
  const isOwner = currentRoom.ownerUid === signedInUser.uid;
  const start = document.getElementById("startBtn");
  start.style.display = isOwner ? "" : "none";
  start.disabled = !full || currentRoom.status !== "waiting";
  start.textContent = currentRoom.status === "playing" ? "Partida iniciada" : full ? "Começar partida →" : "Aguardando jogador…";
  document.getElementById("demoJoinBtn").style.display = "none";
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
    if (Number.isFinite(slot)) applyAction(action.action, slot);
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
    currentSlot = Number(Object.keys(room.players || {}).find(slot => room.players[slot].uid === signedInUser.uid) ?? 0);
    document.getElementById("waitingName").textContent = room.name;
    document.getElementById("waitingFormat").textContent = (room.maxPlayers === 4 ? "Duplas 2 × 2" : "Duelo 1 × 1") + " · criada por " + room.ownerName;
    document.getElementById("roomCode").textContent = id.slice(-6).toUpperCase();
    renderSlots();
    if (room.status === "playing" || room.status === "finished") {
      if (document.getElementById("gameView").classList.contains("hidden")) {
        document.getElementById("gameRoomName").textContent = room.name;
        showView("gameView");
      }
      blue = room.score?.blue || 0; red = room.score?.red || 0;
      updateScore();
      if (room.state) {
        ball = { x: room.state.x, y: room.state.y, vx: room.state.vx, vy: room.state.vy };
        rods = room.state.rods || rods;
        if (room.ownerUid !== signedInUser.uid) drawField();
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
  const password = document.getElementById("privateRoom").checked ? document.getElementById("roomPassword").value : "";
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

async function joinRoom(id) {
  const room = roomsCache.find(item => item.id === id);
  if (!room) return toast("A sala não está mais disponível.");
  if (Object.values(room.players || {}).some(player => player.uid === signedInUser.uid)) return enterLobby(id);
  if (room.status === "playing") return toast("Esta partida já começou.");
  if (room.passwordRequired) {
    const entered = prompt("Digite a senha da sala:");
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
  currentRoom = null; currentRoomId = null;
  showView(null);
}

function updateScore() {
  document.getElementById("blueScore").textContent = blue;
  document.getElementById("redScore").textContent = red;
  const message = blue >= 5 ? "Azul venceu! 🏆" : red >= 5 ? "Vermelho venceu! 🏆" : "Partida ao vivo · o placar sincroniza pelo Firebase.";
  document.getElementById("gameMessage").textContent = message;
}
function rodForSlot(slot) { return [1, 6, 3, 5][slot] ?? 1; }
function sendAction(action) {
  if (!currentRoom || currentRoom.status !== "playing") return;
  if (currentRoom.ownerUid === signedInUser.uid) applyAction(action, currentSlot);
  else roomsRef.child(`${currentRoomId}/inputs/${signedInUser.uid}`).set({ action, stamp: Date.now() }).catch(showFirebaseError);
}
function applyAction(action, slot) {
  const index = rodForSlot(slot);
  if (action === "up") rods[index] = Math.max(55, rods[index] - 24);
  if (action === "down") rods[index] = Math.min(455, rods[index] + 24);
  if (action === "kick") { ball.vx = ball.x < 450 ? Math.abs(ball.vx) + 1.2 : -Math.abs(ball.vx) - 1.2; ball.vy += (Math.random() - .5) * 3; }
}
function keyGame(event) {
  if (document.getElementById("gameView").classList.contains("hidden")) return;
  const key = event.key.toLowerCase();
  const action = key === "w" || key === "arrowup" ? "up" : key === "s" || key === "arrowdown" ? "down" : key === " " ? "kick" : null;
  if (action) { event.preventDefault(); sendAction(action); }
}
function drawField() {
  const canvas = document.getElementById("fieldCanvas"), ctx = canvas.getContext("2d"), W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H); ctx.fillStyle = "#168c52"; ctx.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 72) { ctx.fillStyle = "rgba(255,255,255,.035)"; ctx.fillRect(0, y, W, 36); }
  ctx.strokeStyle = "#ecf6e8"; ctx.lineWidth = 4; ctx.strokeRect(24, 24, W - 48, H - 48);
  ctx.beginPath(); ctx.moveTo(W / 2, 24); ctx.lineTo(W / 2, H - 24); ctx.stroke();
  ctx.beginPath(); ctx.arc(W / 2, H / 2, 68, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeRect(24, H / 2 - 105, 105, 210); ctx.strokeRect(W - 129, H / 2 - 105, 105, 210);
  ctx.fillStyle = "#e9f1e9"; ctx.fillRect(0, H / 2 - 52, 25, 104); ctx.fillRect(W - 25, H / 2 - 52, 25, 104);
  const xs = [95, 190, 290, 390, 510, 610, 710, 805];
  xs.forEach((x, i) => {
    ctx.fillStyle = "#d5ded8"; ctx.fillRect(x - 4, 24, 8, H - 48);
    const offset = rods[i] || 255, count = i === 0 || i === 7 ? 3 : i === 1 || i === 6 ? 2 : 3;
    for (let j = 0; j < count; j++) {
      const py = ((offset + (j - (count - 1) / 2) * 112 + H * 2) % (H - 78)) + 39;
      ctx.fillStyle = i % 2 === 0 ? "#0872bd" : "#e74a3f"; ctx.beginPath(); ctx.ellipse(x, py, 17, 25, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(x, py - 18, 8, 0, Math.PI * 2); ctx.fill();
    }
  });
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ball.x, ball.y, 12, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#18231e"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(ball.x, ball.y, 5, 0, Math.PI * 2); ctx.stroke();
}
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
    roomsRef.child(`${currentRoomId}/state`).set({ x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy, rods }).catch(showFirebaseError);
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
  ball = { x: state.x, y: state.y, vx: state.vx, vy: state.vy }; rods = state.rods || rods;
  updateScore(); drawField();
  if (currentRoom.ownerUid === signedInUser.uid && !gameLoopStarted) { gameLoopStarted = true; gameLoop(); }
}

document.getElementById("roomSearch").addEventListener("input", drawRooms);
document.getElementById("createForm").addEventListener("submit", createRoom);
document.getElementById("startBtn").onclick = startMatch;
document.getElementById("demoJoinBtn").style.display = "none";
const mobileControls = document.createElement("div");
mobileControls.className = "mobile-controls";
[["↑", "up"], ["↓", "down"], ["⚽ Chutar", "kick"]].forEach(([label, action]) => {
  const button = document.createElement("button"); button.type = "button"; button.textContent = label;
  button.addEventListener("pointerdown", event => { event.preventDefault(); sendAction(action); });
  mobileControls.appendChild(button);
});
document.querySelector(".gamefoot").appendChild(mobileControls);
document.addEventListener("keydown", keyGame);
Object.assign(window, { startMatch, backToRooms });
window.roomClientReady = true;
startFirebase();
}
