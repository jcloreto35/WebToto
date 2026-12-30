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
  function rounded(x, y, w, h, r, fill) {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
  }
  function ellipse(x, y, rx, ry, fill) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
  }
  function portraitField() {
    return matchMedia("(pointer: coarse), (max-width: 700px), (max-height: 600px)").matches &&
      matchMedia("(orientation: portrait)").matches;
  }
  function drawPlayer(x, y, team, tilt) {
    const direction = team === 0 ? 1 : -1;
    ctx.save(); ctx.translate(x, y); ctx.rotate(direction * tilt);
    ellipse(4, 6, 23, 17, "#102b2460");
    rounded(-19, -11, 31, 22, 8, team === 0 ? "#063e79" : "#86251f");
    const jersey = ctx.createLinearGradient(-14, -11, 13, 11);
    jersey.addColorStop(0, team === 0 ? "#49b5ff" : "#ff8270");
    jersey.addColorStop(.5, team === 0 ? "#087ad1" : "#e74738");
    jersey.addColorStop(1, team === 0 ? "#07539b" : "#a62620");
    rounded(-15, -10, 29, 20, 7, jersey);
    rounded(-8, -13, 13, 5, 3, team === 0 ? "#329be9" : "#f66a56");
    rounded(-8, 8, 13, 5, 3, team === 0 ? "#07539b" : "#a62620");
    ellipse(direction * 13, 0, 9, 9, "#d7a67f");
    ellipse(direction * 15, -2, 7, 7, "#e9bb94");
    ellipse(-direction * 19, 0, 6, 8, "#253731");
    ctx.restore();
  }
  function draw() {
    const portrait = portraitField();
    const width = portrait ? H : W, height = portrait ? W : H;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width; canvas.height = height;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (portrait) ctx.setTransform(0, 1, -1, 0, H, 0);
    ctx.clearRect(0, 0, W, H);
    const shell = ctx.createLinearGradient(0, 0, W, H);
    shell.addColorStop(0, "#354841"); shell.addColorStop(.3, "#101b17"); shell.addColorStop(1, "#26352e");
    rounded(12, 10, 976, 600, 35, shell);
    rounded(26, 23, 948, 574, 24, "#0b1611");
    ctx.save(); ctx.beginPath(); ctx.roundRect(48, 40, 904, 540, 13); ctx.clip();
    ctx.fillStyle = "#17834d"; ctx.fillRect(48, 40, 904, 540);
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 ? "#ffffff0a" : "#001a0c0c";
      ctx.fillRect(48 + i * 91, 40, 91, 540);
    }
    const shade = ctx.createRadialGradient(W / 2, H / 2, 140, W / 2, H / 2, 540);
    shade.addColorStop(0, "#ffffff00"); shade.addColorStop(1, "#001a1240");
    ctx.fillStyle = shade; ctx.fillRect(48, 40, 904, 540);
    ctx.strokeStyle = "#e6f5df"; ctx.lineWidth = 4;
    ctx.strokeRect(field.left, field.top, field.right - field.left, field.bottom - field.top);
    ctx.beginPath(); ctx.moveTo(W / 2, field.top); ctx.lineTo(W / 2, field.bottom); ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, H / 2, 70, 0, Math.PI * 2); ctx.stroke();
    ellipse(W / 2, H / 2, 4, 4, "#e6f5df");
    ctx.strokeRect(field.left, H / 2 - 115, 112, 230);
    ctx.strokeRect(field.right - 112, H / 2 - 115, 112, 230);
    ctx.strokeRect(field.left, H / 2 - 77, 43, 154);
    ctx.strokeRect(field.right - 43, H / 2 - 77, 43, 154);
    ctx.restore();
    [field.left - 15, field.right].forEach(x => {
      rounded(x, H / 2 - field.goal, 15, field.goal * 2, 3, "#b9c9c1");
      ctx.strokeStyle = "#6d8377"; ctx.lineWidth = 1;
      for (let y = H / 2 - field.goal + 5; y < H / 2 + field.goal; y += 8) {
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 15, y); ctx.stroke();
      }
    });
    rods.forEach((rod, i) => {
      const metal = ctx.createLinearGradient(rod.x - 5, 0, rod.x + 5, 0);
      metal.addColorStop(0, "#65776e"); metal.addColorStop(.35, "#e1e8e3"); metal.addColorStop(.65, "#a0afa5"); metal.addColorStop(1, "#617269");
      rounded(rod.x - 4, 17, 8, 586, 4, metal);
      rounded(rod.x - 9, 37, 18, 16, 4, "#263a30");
      rounded(rod.x - 9, 567, 18, 16, 4, "#263a30");
      const hy = rod.team === 0 ? 4 : 580;
      const handle = ctx.createLinearGradient(rod.x - 12, 0, rod.x + 12, 0);
      handle.addColorStop(0, rod.team === 0 ? "#064a86" : "#8d241e");
      handle.addColorStop(.45, rod.team === 0 ? "#249de8" : "#f15b47");
      handle.addColorStop(1, rod.team === 0 ? "#07528e" : "#9d2820");
      rounded(rod.x - 12, hy, 24, 36, 7, handle);
      if (i === selected && active) {
        ctx.fillStyle = "#d6fa70"; ctx.beginPath(); ctx.moveTo(rod.x, 55); ctx.lineTo(rod.x - 6, 65); ctx.lineTo(rod.x + 6, 65); ctx.fill();
      }
      positions(i).forEach(y => drawPlayer(rod.x, y, rod.team, kicks[i] > 0 ? .7 * kicks[i] / .22 : 0));
    });
    ellipse(ball.x + 3, ball.y + 5, 13, 10, "#102b2460");
    const sphere = ctx.createRadialGradient(ball.x - 4, ball.y - 5, 1, ball.x, ball.y, 12);
    sphere.addColorStop(0, "#fff"); sphere.addColorStop(.65, "#f0f4e9"); sphere.addColorStop(1, "#9daea0");
    ellipse(ball.x, ball.y, 12, 12, sphere);
    ellipse(ball.x + 1, ball.y, 4, 4, "#27332d");
    ellipse(ball.x - 7, ball.y + 5, 2.5, 3, "#3b493f");
    ellipse(ball.x + 6, ball.y - 6, 3, 2.5, "#3b493f");
    if (paused) {
      rounded(W / 2 - 110, H / 2 - 26, 220, 52, 15, "#10211de8");
      ctx.fillStyle = "#fff"; ctx.font = "700 20px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.fillText(score.some(s => s >= 5) ? "Fim de jogo" : "Pausado", W / 2, H / 2);
    }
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
