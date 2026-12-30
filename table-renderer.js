/* Shared foosball table renderer. Coordinates are in a 1000 × 620 field. */
(() => {
  const W = 1000, H = 620;
  const field = { left: 58, right: 942, top: 49, bottom: 571, goal: 77 };
  const rods = [
    { x: 119, team: 0, count: 1 }, { x: 230, team: 0, count: 2 },
    { x: 340, team: 1, count: 3 }, { x: 445, team: 0, count: 5 },
    { x: 555, team: 1, count: 5 }, { x: 660, team: 0, count: 3 },
    { x: 770, team: 1, count: 2 }, { x: 881, team: 1, count: 1 }
  ];

  function portraitField() {
    return matchMedia("(pointer: coarse), (max-width: 700px), (max-height: 600px)").matches &&
      matchMedia("(orientation: portrait)").matches;
  }
  let background = null;
  const playerSprites = [];
  function render(canvas, model) {
    let ctx = canvas.getContext("2d");
    const { offsets, kicks, ball, selected = -1, active = true, paused = false, score = [0, 0] } = model;
    function positions(index) {
      const rod = rods[index], spacing = (field.bottom - field.top) / rod.count;
      return Array.from({ length: rod.count }, (_, j) => field.top + spacing * (j + .5) + offsets[index]);
    }
  function rounded(x, y, w, h, r, fill) {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
  }
  function ellipse(x, y, rx, ry, fill) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
  }
  function paintPlayer(x, y, team, tilt) {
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
  function drawPlayer(x, y, team, tilt) {
    if (!playerSprites[team]) {
      const sprite = document.createElement("canvas");
      sprite.width = 60; sprite.height = 48;
      const target = ctx; ctx = sprite.getContext("2d");
      paintPlayer(30, 24, team, 0); ctx = target;
      playerSprites[team] = sprite;
    }
    ctx.save(); ctx.translate(x, y); ctx.rotate((team === 0 ? 1 : -1) * tilt);
    ctx.drawImage(playerSprites[team], -30, -24); ctx.restore();
  }
  function drawBackground() {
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
    if (!background) {
      background = document.createElement("canvas"); background.width = W; background.height = H;
      const target = ctx; ctx = background.getContext("2d"); drawBackground(); ctx = target;
    }
    ctx.drawImage(background, 0, 0);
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

    draw();
  }
  window.WebTotoTable = { render, portraitField, rods, field };
})();
