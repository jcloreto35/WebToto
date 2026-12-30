(() => {
  const view = document.getElementById("trainingView");
  const canvas = document.getElementById("trainingCanvas");
  const ctx = canvas.getContext("2d");
  const W = 1000, H = 620;
  const field = { left: 58, right: 942, top: 49, bottom: 571, goal: 77 };
  const rods = [
    { x: 119, team: 0, count: 1 }, { x: 230, team: 0, count: 2 },
    { x: 340, team: 1, count: 3 }, { x: 445, team: 0, count: 5 },
    { x: 555, team: 1, count: 5 }, { x: 660, team: 0, count: 3 },
    { x: 770, team: 1, count: 2 }, { x: 881, team: 1, count: 1 }
  ];
  const blueRods = [0, 1, 3, 5];
  let offsets, kicks, ball, score, selected, active = false, paused = false;
  let frame = 0, lastTime = 0, serveDelay = 0, idle = 0, dragging = false;
  const keys = new Set();
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  function positions(index) {
    const rod = rods[index], spacing = (field.bottom - field.top) / rod.count;
    return Array.from({ length: rod.count }, (_, j) => field.top + spacing * (j + .5) + offsets[index]);
  }
  function limitOffset(index) {
    return (field.bottom - field.top) / rods[index].count / 2 - 24;
  }
  function selectRod(index) {
    selected = index;
    document.querySelectorAll("[data-training-rod]").forEach(button => {
      button.classList.toggle("selected", Number(button.dataset.trainingRod) === index);
    });
  }
  function reset() {
    offsets = rods.map(() => 0); kicks = rods.map(() => 0);
    score = [0, 0]; selected = 1; paused = false; serveDelay = 0; idle = 0;
    selectRod(selected); serve(1); updateScore();
    document.getElementById("trainingPause").textContent = "Pausar";
    document.getElementById("trainingStatus").textContent = "Escolha uma barra azul e mova os jogadores.";
  }
  function serve(direction) {
    ball = { x: W / 2, y: H / 2, vx: direction * 250, vy: (Math.random() - .5) * 170 };
    idle = 0;
  }
  function updateScore() {
    document.getElementById("trainingBlue").textContent = score[0];
    document.getElementById("trainingRed").textContent = score[1];
  }
  function kick(index) { kicks[index] = .22; }
  function goal(team) {
    score[team]++; updateScore(); serve(team === 0 ? -1 : 1); serveDelay = .85;
    const won = score[team] >= 5;
    document.getElementById("trainingStatus").textContent = won
      ? (team === 0 ? "Você venceu! Reinicie para jogar de novo." : "Vermelho venceu. Tente outra vez.")
      : (team === 0 ? "Gol do azul!" : "Gol do vermelho!");
    if (won) { paused = true; document.getElementById("trainingPause").textContent = "Retomar"; }
  }
  function update(dt) {
    const direction = (keys.has("s") || keys.has("arrowdown") || keys.has("down") ? 1 : 0) - (keys.has("w") || keys.has("arrowup") || keys.has("up") ? 1 : 0);
    const limit = limitOffset(selected);
    offsets[selected] = clamp(offsets[selected] + direction * 320 * dt, -limit, limit);
    rods.forEach((rod, i) => {
      kicks[i] = Math.max(0, kicks[i] - dt);
      if (rod.team === 1) {
        const base = positions(i);
        const closest = base.reduce((a, b) => Math.abs(a - ball.y) < Math.abs(b - ball.y) ? a : b);
        const max = limitOffset(i), target = clamp(offsets[i] + ball.y - closest, -max, max);
        offsets[i] += clamp(target - offsets[i], -220 * dt, 220 * dt);
        if (Math.abs(ball.x - rod.x) < 48 && Math.abs(ball.y - closest) < 35) kicks[i] = .18;
      }
    });
    if (serveDelay > 0) { serveDelay -= dt; return; }
    const oldX = ball.x, oldY = ball.y;
    ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    const radius = 11;
    if (ball.y < field.top + radius || ball.y > field.bottom - radius) {
      ball.y = clamp(ball.y, field.top + radius, field.bottom - radius); ball.vy *= -1;
    }
    const inGoal = Math.abs(ball.y - H / 2) < field.goal - radius;
    if (ball.x <= field.left + radius && inGoal) { goal(1); return; }
    if (ball.x >= field.right - radius && inGoal) { goal(0); return; }
    if (ball.x < field.left + radius || ball.x > field.right - radius) {
      ball.x = clamp(ball.x, field.left + radius, field.right - radius); ball.vx *= -1;
    }
    rods.forEach((rod, i) => positions(i).forEach(y => {
      const dx = ball.x - rod.x, dy = ball.y - y;
      if (Math.abs(dx) < 19 + radius && Math.abs(dy) < 14 + radius) {
        const toward = (ball.vx > 0 && oldX <= rod.x) || (ball.vx < 0 && oldX >= rod.x);
        if (toward || kicks[i] > 0) {
          const sign = rod.team === 0 ? 1 : -1;
          ball.x = rod.x + sign * (20 + radius);
          ball.vx = sign * (kicks[i] > 0 ? 560 : 330);
          ball.vy = clamp(dy * 13 + (Math.random() - .5) * 75, -290, 290);
          kicks[i] = 0;
        }
      }
    }));
    ball.vx *= Math.pow(.985, dt); ball.vy *= Math.pow(.985, dt);
    if (Math.hypot(ball.vx, ball.vy) < 55 || Math.hypot(ball.x - oldX, ball.y - oldY) < 1) idle += dt;
    else idle = 0;
    if (idle > 2) { serve(Math.random() > .5 ? 1 : -1); serveDelay = .3; }
  }
  function portraitField() { return window.WebTotoTable.portraitField(); }
  function draw() {
    window.WebTotoTable.render(canvas, { offsets, kicks, ball, selected, active, paused, score });
  }
  function loop(time) {
    if (!active) return;
    const dt = Math.min(.025, (time - (lastTime || time)) / 1000); lastTime = time;
    if (!paused) update(dt);
    draw(); frame = requestAnimationFrame(loop);
  }
  window.startTraining = () => {
    if (active) return;
    window.enterMatchViewport(true);
    active = true; document.querySelector(".wrap").style.display = "none";
    document.querySelectorAll(".flow-screen").forEach(el => el.classList.add("hidden"));
    view.classList.remove("hidden"); reset(); lastTime = 0; keys.clear();
    updateMovementLabels();
    window.scrollTo(0, 0); frame = requestAnimationFrame(loop);
  };
  function updateMovementLabels() {
    document.querySelector('[data-training-key="up"]').setAttribute("aria-label", portraitField() ? "Mover para a direita" : "Mover para cima");
    document.querySelector('[data-training-key="down"]').setAttribute("aria-label", portraitField() ? "Mover para a esquerda" : "Mover para baixo");
  }
  window.addEventListener("resize", updateMovementLabels);
  window.exitTraining = () => {
    active = false; cancelAnimationFrame(frame); keys.clear(); dragging = false;
    view.classList.add("hidden"); document.querySelector(".wrap").style.display = "";
    window.leaveMatchViewport();
    window.scrollTo(0, 0);
  };
  document.getElementById("trainingReset").onclick = reset;
  document.getElementById("trainingPause").onclick = () => {
    if (score.some(s => s >= 5)) { reset(); return; }
    paused = !paused; keys.clear();
    document.getElementById("trainingPause").textContent = paused ? "Retomar" : "Pausar";
  };
  document.querySelectorAll("[data-training-rod]").forEach(button => {
    button.onclick = () => selectRod(Number(button.dataset.trainingRod));
  });
  document.querySelectorAll("[data-training-key]").forEach(button => {
    const key = button.dataset.trainingKey;
    button.addEventListener("pointerdown", event => {
      event.preventDefault(); button.setPointerCapture(event.pointerId);
      if (key === "kick") kick(selected); else keys.add(key);
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(type => button.addEventListener(type, () => keys.delete(key)));
  });
  document.addEventListener("keydown", event => {
    if (!active) return;
    const key = event.key.toLowerCase();
    if (["w", "s", "arrowup", "arrowdown", " "].includes(key)) {
      event.preventDefault(); keys.add(key); if (key === " " && !event.repeat) kick(selected);
    }
    if (["1", "2", "3", "4"].includes(key)) selectRod(blueRods[Number(key) - 1]);
    if (key === "escape") window.exitTraining();
  });
  document.addEventListener("keyup", event => keys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => keys.clear());
  function point(event) {
    const rect = canvas.getBoundingClientRect();
    if (portraitField()) {
      return { x: (event.clientY - rect.top) * W / rect.height, y: (rect.right - event.clientX) * H / rect.width };
    }
    return { x: (event.clientX - rect.left) * W / rect.width, y: (event.clientY - rect.top) * H / rect.height };
  }
  canvas.addEventListener("pointerdown", event => {
    if (!active || paused) return;
    const p = point(event);
    selectRod(blueRods.reduce((a, b) => Math.abs(rods[a].x - p.x) < Math.abs(rods[b].x - p.x) ? a : b));
    dragging = true; canvas.setPointerCapture(event.pointerId);
    const nearest = positions(selected).reduce((a, b) => Math.abs(a - p.y) < Math.abs(b - p.y) ? a : b);
    offsets[selected] = clamp(offsets[selected] + p.y - nearest, -limitOffset(selected), limitOffset(selected));
    kick(selected);
  });
  canvas.addEventListener("pointermove", event => {
    if (!dragging || paused) return;
    const p = point(event), nearest = positions(selected).reduce((a, b) => Math.abs(a - p.y) < Math.abs(b - p.y) ? a : b);
    offsets[selected] = clamp(offsets[selected] + p.y - nearest, -limitOffset(selected), limitOffset(selected));
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(type => canvas.addEventListener(type, () => { dragging = false; }));
  document.querySelector("nav").addEventListener("click", event => {
    if (active && event.target.closest("a")) window.exitTraining();
  });
})();
