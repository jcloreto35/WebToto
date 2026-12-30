/* Host-authoritative physics. Wire coordinates match the existing room state. */
(() => {
  function create(table) {
    const X = 1000 / 900, Y = 620 / 510;
    const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
    const limit = i => ((table.field.bottom - table.field.top) / table.rods[i].count / 2 - 24) / Y;
    function setPosition(rods, i, position) {
      if (!Number.isInteger(i) || !table.rods[i] || !Number.isFinite(position)) return;
      rods[i] = clamp(position, 255 - limit(i), 255 + limit(i));
    }
    function step(ball, rods, kickUntil, dt, now) {
      let x = ball.x * X, y = ball.y * Y;
      let vx = ball.vx * X * 60, vy = ball.vy * Y * 60;
      const oldX = x, f = table.field, r = 11;
      x += vx * dt; y += vy * dt;
      if (y < f.top + r || y > f.bottom - r) {
        y = clamp(y, f.top + r, f.bottom - r); vy = -vy;
      }
      const inGoal = Math.abs(y - 310) < f.goal - r;
      if ((x <= f.left + r || x >= f.right - r) && inGoal) {
        return x <= f.left + r ? 1 : 0;
      }
      if (x < f.left + r || x > f.right - r) {
        x = clamp(x, f.left + r, f.right - r); vx = -vx;
      }
      table.rods.forEach((rod, i) => {
        const spacing = (f.bottom - f.top) / rod.count;
        const offset = (rods[i] - 255) * Y;
        for (let j = 0; j < rod.count; j++) {
          const playerY = f.top + spacing * (j + .5) + offset;
          const dy = y - playerY;
          if (Math.abs(x - rod.x) >= 30 || Math.abs(dy) >= 25) continue;
          const toward = (vx > 0 && oldX <= rod.x) || (vx < 0 && oldX >= rod.x);
          const kicked = kickUntil[i] > now;
          if (!toward && !kicked) continue;
          const sign = rod.team === 0 ? 1 : -1;
          x = rod.x + sign * 31;
          vx = sign * (kicked ? 560 : 330);
          vy = clamp(dy * 13, -290, 290);
          if (kicked) kickUntil[i] = 0;
        }
      });
      const friction = Math.pow(.985, dt);
      ball.x = x / X; ball.y = y / Y;
      ball.vx = vx * friction / (X * 60); ball.vy = vy * friction / (Y * 60);
      return null;
    }
    return { step, setPosition, limit };
  }
  if (typeof module !== "undefined" && module.exports) module.exports = { create };
  else window.WebTotoOnlinePhysics = { create };
})();
