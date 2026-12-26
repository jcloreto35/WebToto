(() => {
  let ownFullscreen = false;
  const mobile = () => matchMedia("(pointer: coarse)").matches;
  window.isMatchViewportRotated = () => matchMedia("(pointer: coarse) and (orientation: portrait)").matches;
  window.requestMatchFullscreen = async () => {
    if (!mobile()) return;
    const root = document.documentElement;
    try {
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        const request = root.requestFullscreen || root.webkitRequestFullscreen;
        if (request) {
          await request.call(root, { navigationUI: "hide" });
          ownFullscreen = true;
        }
      }
      if (screen.orientation?.lock) await screen.orientation.lock("landscape");
    } catch {
      // The rotated layout remains available when the browser denies a lock.
    }
  };
  window.enterMatchViewport = (requestFullscreen = false) => {
    document.body.classList.add("match-mode");
    if (requestFullscreen) window.requestMatchFullscreen();
  };
  window.leaveMatchViewport = () => {
    document.body.classList.remove("match-mode");
    try { screen.orientation?.unlock?.(); } catch {}
    if (ownFullscreen) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit && (document.fullscreenElement || document.webkitFullscreenElement)) {
        Promise.resolve(exit.call(document)).catch(() => {});
      }
      ownFullscreen = false;
    }
  };
})();
