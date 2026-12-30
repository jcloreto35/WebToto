(() => {
  const W = 900, H = 510;
  const xs = [90, 210, 340, 450, 560, 690, 810];
  const counts = [1, 3, 5, 3, 5, 3, 1];
  const teams = [0, 0, 1, 0, 1, 1, 1];
  let background;
  function round(ctx, x, y, w, h, r, fill) {
    ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill();
  }
  function oval(ctx, x, y, rx, ry, fill) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
  }
  function gradient(ctx, x, y, xx, yy, stops) {
    const g = ctx.createLinearGradient(x, y, xx, yy);
    stops.forEach(([p, c]) => g.addColorStop(p, c)); return g;
  }
  function makeBackground() {
    const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
    const c = canvas.getContext("2d");
    c.fillStyle = "#031812"; c.fillRect(0, 0, W, H);
    const wood = gradient(c, 0, 30, 0, 480, [[0,"#562718"],[.035,"#d38350"],[.07,"#823d20"],[.12,"#b65d30"],[.5,"#6d321e"],[.88,"#a4542c"],[.95,"#d0824d"],[1,"#4c2417"]]);
    round(c, 19, 30, 862, 450, 24, "#23140f");
    round(c, 23, 28, 854, 448, 21, wood);
    c.save(); c.beginPath(); c.roundRect(24, 29, 852, 446, 20); c.clip();
    for (let i = 0; i < 90; i++) {
      const y = 30 + i * 5;
      c.strokeStyle = i % 3 ? "#32150724" : "#ffd09a28"; c.lineWidth = i % 4 === 0 ? 1.7 : .7;
      c.beginPath(); c.moveTo(21,y); c.bezierCurveTo(210,y-6,590,y+7,880,y-2); c.stroke();
    }
    c.restore();
    round(c, 42, 49, 816, 412, 11, "#172b20");
    round(c, 49, 55, 802, 400, 8, "#147a39");
    c.save(); c.beginPath(); c.roundRect(49, 55, 802, 400, 8); c.clip();
    for (let i = 0; i < 12; i++) {
      c.fillStyle = i % 2 ? "#ffffff0b" : "#001b0d12"; c.fillRect(49 + i * 67, 55, 67, 400);
    }
    let seed = 173;
    for (let i = 0; i < 12500; i++) {
      seed = (seed * 16807) % 2147483647; const x = 49 + seed % 802;
      seed = (seed * 16807) % 2147483647; const y = 55 + seed % 400;
      c.fillStyle = i % 2 ? "#b5ffae18" : "#00290922"; c.fillRect(x, y, 1.3, 1.3);
    }
    const shade = c.createRadialGradient(450,255,90,450,255,440);
    shade.addColorStop(0,"#ffffff00"); shade.addColorStop(1,"#001a1260"); c.fillStyle = shade; c.fillRect(49,55,802,400);
    c.strokeStyle = "#e5f5df"; c.lineWidth = 3;
    c.strokeRect(61,66,778,378);
    c.beginPath(); c.moveTo(450,66); c.lineTo(450,444); c.stroke();
    c.beginPath(); c.arc(450,255,61,0,Math.PI*2); c.stroke();
    oval(c,450,255,3,3,"#e5f5df");
    c.strokeRect(61,150,105,210); c.strokeRect(734,150,105,210);
    c.strokeRect(61,198,43,114); c.strokeRect(796,198,43,114);
    c.beginPath(); c.arc(166,255,41,-1.1,1.1); c.stroke();
    c.beginPath(); c.arc(734,255,41,Math.PI-1.1,Math.PI+1.1); c.stroke();
    c.restore();
    for (const x of [43,839]) {
      round(c,x,199,18,112,3,"#65736c");
      c.strokeStyle = "#26392e"; c.lineWidth = 1.3;
      for (let y=203;y<310;y+=7) { c.beginPath(); c.moveTo(x,y); c.lineTo(x+18,y); c.stroke(); }
      for (let xx=x+4;xx<x+18;xx+=5) { c.beginPath(); c.moveTo(xx,199); c.lineTo(xx,311); c.stroke(); }
    }
    for (const x of [65,810]) {
      const color = x === 65 ? "#169aff" : "#ff2738";
      round(c,x,33,25,8,4,color); round(c,x,468,25,6,3,color);
    }
    return canvas;
  }
  function player(c, x, y, team) {
    const light = team ? "#ff5945" : "#40b5ff", mid = team ? "#e62719" : "#087bdd", dark = team ? "#83150e" : "#034184";
    oval(c,x+5,y+5,20,13,"#00180d70");
    const body = gradient(c,x-17,y-10,x+18,y+10,[[0,light],[.45,mid],[1,dark]]);
    round(c,x-10,y-12,29,24,8,body);
    round(c,x+13,y-8,10,16,4,dark);
    round(c,x-5,y-15,13,5,3,light); round(c,x-5,y+10,13,5,3,dark);
    const head = c.createRadialGradient(x-16,y-5,1,x-11,y,11);
    head.addColorStop(0,light); head.addColorStop(.65,mid); head.addColorStop(1,dark);
    oval(c,x-12,y,10,10,head);
  }
  window.isArenaFieldLandscape = () => {
    // Match the actual display orientation. Touch capability alone does not
    // tell us whether the device is being held sideways.
    const compact = matchMedia("(pointer: coarse), (max-width: 700px), (max-height: 600px)").matches;
    return compact && matchMedia("(orientation: landscape)").matches;
  };
  window.renderArenaField = (canvas, ball, rods) => {
    const landscape = window.isArenaFieldLandscape();
    const width = landscape ? W : 632, height = landscape ? H : W;
    if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
    const c = canvas.getContext("2d");
    c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,width,height);
    if (!landscape) c.setTransform(0,1,-1.24,0,632,0);
    if (!background) background = makeBackground();
    c.drawImage(background,0,0);
    xs.forEach((x,i) => {
      const metal = gradient(c,x-5,0,x+5,0,[[0,"#4b5a59"],[.25,"#e1e9e7"],[.48,"#ffffff"],[.68,"#aebbb7"],[1,"#52615e"]]);
      round(c,x-4,10,8,490,4,metal);
      round(c,x-10,34,20,21,5,"#25332e"); round(c,x-10,455,20,21,5,"#25332e");
      const hy = teams[i] ? 474 : 0;
      const grip = gradient(c,x-9,0,x+9,0,[[0,"#152323"],[.4,"#62716d"],[.6,"#35443e"],[1,"#101a17"]]);
      round(c,x-9,hy,18,36,5,grip);
      c.strokeStyle = "#0a171b88"; c.lineWidth = 1.3;
      for (let y=hy+5;y<hy+32;y+=5) { c.beginPath(); c.moveTo(x-8,y); c.lineTo(x+8,y); c.stroke(); }
      const n = counts[i], spacing = 378 / n;
      const offset = Math.max(-spacing/2+15, Math.min(spacing/2-15,(rods[i] ?? 255)-255));
      for (let j=0;j<n;j++) player(c,x,66+spacing*(j+.5)+offset,teams[i]);
    });
    const g = c.createRadialGradient(ball.x-4,ball.y-5,1,ball.x,ball.y,12);
    g.addColorStop(0,"#fff"); g.addColorStop(.65,"#f0f4e9"); g.addColorStop(1,"#94a69b");
    oval(c,ball.x+3,ball.y+4,12,9,"#001b0d70"); oval(c,ball.x,ball.y,11,11,g);
    c.setTransform(1,0,0,1,0,0);
  };
})();
