/* Time-based snapshot interpolation for non-host players. */
(() => {
  function createBuffer() {
    let samples = [], lastSequence = -1;
    function clear() { samples = []; lastSequence = -1; }
    function push(state, time) {
      if (!state || !Number.isFinite(state.x) || !Number.isFinite(state.y)) return false;
      if (Number.isFinite(state.seq) && state.seq <= lastSequence) return false;
      if (Number.isFinite(state.seq)) lastSequence = state.seq;
      const previous = samples[samples.length - 1];
      if (previous && Math.hypot(state.x - previous.state.x, state.y - previous.state.y) > 150) samples = [];
      if (samples.length && time <= samples[samples.length - 1].time) time = samples[samples.length - 1].time + 1;
      samples.push({ time, state: { ...state, rods: [...(state.rods || [])] } });
      if (samples.length > 32) samples.shift();
      return true;
    }
    function sample(now, delay = 120) {
      if (!samples.length) return null;
      const target = now - delay;
      while (samples.length > 2 && samples[1].time <= target) samples.shift();
      const a = samples[0], b = samples[1];
      if (b && target >= a.time && target <= b.time) {
        const t = Math.max(0, Math.min(1, (target - a.time) / Math.max(1, b.time - a.time)));
        const mix = (x, y) => x + (y - x) * t;
        return { ...b.state, x: mix(a.state.x, b.state.x), y: mix(a.state.y, b.state.y),
          rods: b.state.rods.map((v, i) => mix(a.state.rods[i] ?? v, v)) };
      }
      if (target <= a.time) return a.state;
      const last = samples[samples.length - 1];
      if (last.state.serving) return last.state;
      const seconds = Math.min(.1, Math.max(0, (target - last.time) / 1000));
      function bounce(position, velocity, min, max) {
        let p = position + (velocity || 0) * 60 * seconds;
        if (p < min) p = min + (min - p);
        if (p > max) p = max - (p - max);
        return Math.max(min, Math.min(max, p));
      }
      return { ...last.state, x: bounce(last.state.x, last.state.vx, 62, 838),
        y: bounce(last.state.y, last.state.vy, 49, 461) };
    }
    return { clear, push, sample };
  }
  if (typeof module !== "undefined" && module.exports) module.exports = { createBuffer };
  else window.WebTotoOnlineSync = { createBuffer };
})();
