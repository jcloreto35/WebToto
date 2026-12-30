(() => {
  let ownFullscreen = false;
  const mobile = () => matchMedia("(pointer: coarse)").matches;
  // Layouts now adapt to the viewport without rotating the DOM.
  window.isMatchViewportRotated = () => false;
  window.requestMatchFullscreen = async () => {
    const root = document.documentElement;
    try {
      if (!document.fullscreenElement && !document.webkitFullscreenElement) {
        const request = root.requestFullscreen || root.webkitRequestFullscreen;
        if (request) {
          await request.call(root, { navigationUI: "hide" });
          ownFullscreen = true;
        }
      }
      if (mobile() && screen.orientation?.lock) await screen.orientation.lock("landscape");
    } catch {
      // The responsive layout remains available if the browser denies a lock.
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
