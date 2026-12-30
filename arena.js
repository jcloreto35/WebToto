(() => {
  const logo = document.querySelector(".home-logo");
  let serial = 0;
  function makeLogo() {
    const copy = logo.cloneNode(true);
    const suffix = "-arena-" + (++serial);
    copy.querySelectorAll("[id]").forEach(el => {
      const old = el.id; el.id = old + suffix;
      copy.querySelectorAll("*").forEach(node => {
        for (const attr of [...node.attributes]) {
          if (attr.value.includes("url(#" + old + ")")) node.setAttribute(attr.name, attr.value.replaceAll("url(#" + old + ")", "url(#" + old + suffix + ")"));
        }
      });
    });
    copy.classList.add("arena-logo");
    return copy;
  }
  function makeHeader(back) {
    const header = document.createElement("div"); header.className = "arena-header";
    const left = document.createElement("button"); left.type = "button"; left.className = "arena-icon"; left.textContent = "←"; left.setAttribute("aria-label", "Voltar"); left.onclick = back;
    const right = document.createElement("button"); right.type = "button"; right.className = "arena-icon"; right.textContent = "⚙"; right.setAttribute("aria-label", "Configurações"); right.onclick = () => openHomeDialog("settingsDialog");
    header.append(left, makeLogo(), right);
    return header;
  }
  const nav = document.getElementById("roomsNav");
  nav.className = "rooms-nav arena-header";
  nav.replaceChildren(...makeHeader(() => showHome()).childNodes);
  document.getElementById("lobbyView").prepend(makeHeader(() => backToRooms()));
  document.getElementById("modalback").prepend(makeHeader(() => { closeModal(); showHome(); }));
  const icons = {
    person: '<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2z"/>',
    group: '<circle cx="12" cy="7" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2zM5 7a3 3 0 0 0 0 6m14-6a3 3 0 0 1 0 6"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v3"/>'
  };
  function iconMarkup(name) {
    return '<svg class="arena-line-icon" viewBox="0 0 24 24" aria-hidden="true">' + icons[name] + '</svg>';
  }
  const roomsTitle = document.querySelector("#salas .lobbytitle h2");
  if (roomsTitle) roomsTitle.insertAdjacentHTML("afterbegin", iconMarkup("group") + " ");
  document.querySelector('label[for="roomName"]').innerHTML = iconMarkup("person") + " Nome";
  document.querySelector("#createForm .formrow:nth-child(2) > label").innerHTML = iconMarkup("group") + " Quantidade de jogadores";
  document.querySelector('label[for="roomPassword"]').innerHTML = iconMarkup("lock") + " Senha <em>(opcional)</em>";
  document.querySelectorAll("#createForm .seg span").forEach((span, index) => {
    span.innerHTML = iconMarkup("group") + (index ? " 4 · dupla" : " 2 · duelo");
  });

  const tableIcon = '<svg viewBox="0 0 48 38" aria-hidden="true"><rect x="5" y="4" width="38" height="27" rx="3"/><path d="M24 4v27M1 12h46M1 23h46M10 31l-2 6m30-6 2 6"/><circle cx="24" cy="17.5" r="5"/></svg>';
  window.makeArenaAvatar = (name, team, occupied = true) => {
    const skin = (name || "").length % 2 ? "#e5ad7d" : "#b97850";
    const shirt = team === "blue" ? "#238bdf" : "#e34648";
    return occupied
      ? '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M5 48c1-13 8-19 19-19s18 6 19 19" fill="' + shirt + '"/><ellipse cx="24" cy="21" rx="13" ry="16" fill="' + skin + '"/><path d="M11 20C8 5 18 2 26 4c12 1 15 9 11 18l-3-10c-7 3-13 2-20 0z" fill="#38251c"/><circle cx="19" cy="21" r="1.5" fill="#30251e"/><circle cx="29" cy="21" r="1.5" fill="#30251e"/><path d="M20 28q4 4 8 0" fill="none" stroke="#713b2a" stroke-width="2" stroke-linecap="round"/></svg>'
      : '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="16" r="9" fill="#a7b6c2"/><path d="M7 45c1-12 8-18 17-18s16 6 17 18" fill="#a7b6c2"/></svg>';
  };
  const table = document.querySelector(".arena-table-icon");
  if (table) table.innerHTML = tableIcon;
  window.buildArenaRoomCard = (room, count, available, joined, onJoin) => {
    const card = document.createElement("article"); card.className = "arena-room";
    const icon = document.createElement("span"); icon.className = "room-table-icon"; icon.innerHTML = tableIcon;
    const text = document.createElement("div"); text.className = "arena-room-copy";
    const name = document.createElement("b"); name.textContent = room.name;
    const meta = document.createElement("small"); meta.textContent = "♟ " + count + " / " + room.maxPlayers + "  ·  ID: " + room.id.slice(-6).toUpperCase();
    text.append(name, meta);
    const button = document.createElement("button"); button.type = "button"; button.className = available ? "arena-primary" : "arena-secondary";
    button.textContent = available ? (joined ? "▶ Voltar" : "▶ Entrar") : "🔒";
    button.disabled = !available; button.onclick = onJoin;
    card.append(icon, text, button);
    return card;
  };
  const password = document.getElementById("roomPassword");
  window.toggleArenaPassword = button => {
    password.type = password.type === "password" ? "text" : "password";
    button.textContent = password.type === "password" ? "◉" : "◎";
    button.setAttribute("aria-label", password.type === "password" ? "Mostrar senha" : "Ocultar senha");
  };
  document.getElementById("inlineJoinForm").addEventListener("submit", async event => {
    event.preventDefault();
    const feedback = document.getElementById("inlineFeedback");
    const code = document.getElementById("inlineCode").value.trim().toUpperCase();
    const pass = document.getElementById("inlinePassword").value;
    if (!/^[A-Z0-9_-]{6}$/.test(code)) { feedback.textContent = "Digite o código de 6 caracteres."; return; }
    const button = event.submitter; if (button) button.disabled = true;
    try {
      const result = await window.joinRoomByCode?.(code, pass);
      feedback.textContent = result?.ok ? "" : result?.message || "Firebase indisponível.";
    } catch { feedback.textContent = "Não foi possível entrar na sala."; }
    finally { if (button) button.disabled = false; }
  });
  window.copyArenaCode = async () => {
    const code = document.getElementById("roomCode").textContent;
    try { await navigator.clipboard.writeText(code); }
    catch { window.prompt("Copie o código da sala:", code); }
  };
  let latestRoom = null;
  window.updateArenaPlayers = room => {
    latestRoom = room;
    const players = Object.values(room.players || {});
    for (const [team, id] of [["blue", "bluePlayerName"], ["red", "redPlayerName"]]) {
      document.getElementById(id).textContent = players.filter(p => p.team === team).map(p => p.name).join(" / ") || (team === "blue" ? "Azul" : "Vermelho");
      const player = players.find(p => p.team === team);
      const avatar = document.getElementById(id).closest(".game-player").querySelector(".arena-avatar");
      avatar.innerHTML = window.makeArenaAvatar(player?.name, team, !!player);
    }
    document.getElementById("arenaPlayersList").replaceChildren(...players.map(player => {
      const row = document.createElement("p"); row.textContent = player.name + " · " + (player.team === "blue" ? "Time Azul" : "Time Vermelho"); return row;
    }));
  };
  window.openArenaPlayers = () => openHomeDialog("arenaPlayersDialog");
  const input = window.WebTotoArenaInput.createRouter(document);
  document.querySelectorAll("[data-online-rod]").forEach(button => {
    button.addEventListener("click", () => window.selectArenaRod?.(Number(button.dataset.onlineRod)));
  });
  document.querySelectorAll("[data-move]").forEach(button => {
    let timer = null, owner = null;
    const move = () => window.sendArenaAction?.(button.dataset.move);
    input.bind(button, {
      start(event) {
        if (owner !== null) return;
        owner = event.pointerId; button.classList.add("is-pressed");
        move(); timer = setInterval(move, 50);
      },
      end(event) {
        if (event.pointerId !== owner) return;
        clearInterval(timer); timer = null; owner = null; button.classList.remove("is-pressed");
      }
    });
  });
  const canvas = document.getElementById("fieldCanvas");
  let drag = null, lastDragSend = 0;
  function tablePoint(event) {
    const rect = canvas.getBoundingClientRect();
    return window.WebTotoTable.portraitField()
      ? { x: (event.clientY - rect.top) * 1000 / rect.height, y: (rect.right - event.clientX) * 620 / rect.width }
      : { x: (event.clientX - rect.left) * 1000 / rect.width, y: (event.clientY - rect.top) * 620 / rect.height };
  }
  function moveDrag(event, force = false) {
    if (!drag || drag.pointer !== event.pointerId) return;
    const now = performance.now();
    if (!force && now - lastDragSend < 50) return;
    lastDragSend = now;
    window.moveArenaRod?.(drag.index, 255 + (tablePoint(event).y - drag.base) * 510 / 620);
  }
  input.bind(canvas, {
    start(event) {
      if (drag || !window.moveArenaRod || document.getElementById("gameView").classList.contains("hidden")) return;
      const point = tablePoint(event);
      const available = Array.from(document.querySelectorAll("[data-online-rod]"), button => Number(button.dataset.onlineRod));
      const table = window.WebTotoTable;
      if (!available.length || !table) return;
      const index = available.reduce((a, b) => Math.abs(table.rods[a].x - point.x) < Math.abs(table.rods[b].x - point.x) ? a : b);
      const rod = table.rods[index], spacing = (table.field.bottom - table.field.top) / rod.count;
      const offset = ((window.getArenaRodPosition(index) ?? 255) - 255) * 620 / 510;
      let player = 0;
      for (let j = 1; j < rod.count; j++) {
        if (Math.abs(table.field.top + spacing * (j + .5) + offset - point.y) <
            Math.abs(table.field.top + spacing * (player + .5) + offset - point.y)) player = j;
      }
      drag = { pointer: event.pointerId, index, base: table.field.top + spacing * (player + .5) };
      window.selectArenaRod(index); lastDragSend = 0;
    },
    move: event => moveDrag(event),
    end(event) {
      if (!drag || drag.pointer !== event.pointerId) return;
      if (!event.cancelled) moveDrag(event, true);
      drag = null;
    }
  });
  let soundOn = true, audioContext;
  document.getElementById("arenaSound").onclick = event => {
    soundOn = !soundOn;
    event.currentTarget.textContent = soundOn ? "◖))" : "◖×";
    event.currentTarget.setAttribute("aria-label", soundOn ? "Desativar som" : "Ativar som");
  };
  const kickButton = document.getElementById("arenaKick");
  function kickArena() {
    window.sendArenaAction?.("kick");
    if (!soundOn) return;
    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioContext.createOscillator(), gain = audioContext.createGain(), now = audioContext.currentTime;
      oscillator.frequency.setValueAtTime(260, now); oscillator.frequency.exponentialRampToValueAtTime(75, now + .09);
      gain.gain.setValueAtTime(.13, now); gain.gain.exponentialRampToValueAtTime(.001, now + .1);
      oscillator.connect(gain); gain.connect(audioContext.destination); oscillator.start(now); oscillator.stop(now + .11);
    } catch {}
  }
  input.bind(kickButton, {
    start() { kickButton.classList.add("is-pressed"); kickArena(); },
    end() { kickButton.classList.remove("is-pressed"); }
  });
  kickButton.addEventListener("click", event => { if (event.detail === 0) kickArena(); });
  window.addEventListener("blur", () => input.cancelAll());
  document.addEventListener("visibilitychange", () => { if (document.hidden) input.cancelAll(); });
  setInterval(() => {
    if (!latestRoom?.startedAt || document.getElementById("gameView").classList.contains("hidden")) return;
    const seconds = Math.max(0, Math.floor((Date.now() - latestRoom.startedAt) / 1000));
    document.getElementById("gameClock").textContent = String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
  }, 1000);
  let resizeFrame = 0;
  const redrawOnResize = () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      const portrait = window.WebTotoTable.portraitField();
      document.querySelector('[data-move="up"]').setAttribute("aria-label", portrait ? "Mover para a direita" : "Mover para cima");
      document.querySelector('[data-move="down"]').setAttribute("aria-label", portrait ? "Mover para a esquerda" : "Mover para baixo");
      if (!document.getElementById("gameView").classList.contains("hidden")) window.redrawArenaField?.();
    });
  };
  window.addEventListener("resize", redrawOnResize);
  window.visualViewport?.addEventListener("resize", redrawOnResize);
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(redrawOnResize).observe(document.querySelector("#gameView .online-board"));
  }
})();
