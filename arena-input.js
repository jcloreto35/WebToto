/* Normalizes touch, mouse and pen without depending on pointer capture. */
(() => {
  function createRouter(doc, hasPointer = typeof PointerEvent !== "undefined") {
    const active = new Map();
    let lastTouch = 0;
    function start(element, handlers, id, x, y, event) {
      if (active.has(id)) return;
      if (event.cancelable) event.preventDefault();
      active.set(id, { element, handlers });
      handlers.start?.({ pointerId: id, clientX: x, clientY: y });
    }
    function move(id, x, y, event) {
      const item = active.get(id);
      if (!item) return;
      if (event.cancelable) event.preventDefault();
      item.handlers.move?.({ pointerId: id, clientX: x, clientY: y });
    }
    function end(id, x, y, event, cancelled) {
      const item = active.get(id);
      if (!item) return;
      active.delete(id);
      if (event?.cancelable) event.preventDefault();
      item.handlers.end?.({ pointerId: id, clientX: x, clientY: y, cancelled });
    }
    function cancelAll() {
      for (const id of [...active.keys()]) end(id, 0, 0, null, true);
    }
    if (hasPointer) {
      doc.addEventListener("pointermove", e => move(e.pointerId, e.clientX, e.clientY, e), { passive: false });
      doc.addEventListener("pointerup", e => end(e.pointerId, e.clientX, e.clientY, e, false));
      doc.addEventListener("pointercancel", e => end(e.pointerId, e.clientX, e.clientY, e, true));
    } else {
      doc.addEventListener("touchmove", e => {
        for (const t of e.changedTouches) move(t.identifier, t.clientX, t.clientY, e);
      }, { passive: false });
      for (const type of ["touchend", "touchcancel"]) {
        doc.addEventListener(type, e => {
          for (const t of e.changedTouches) end(t.identifier, t.clientX, t.clientY, e, type === "touchcancel");
        }, { passive: false });
      }
      doc.addEventListener("mousemove", e => move("mouse", e.clientX, e.clientY, e));
      doc.addEventListener("mouseup", e => end("mouse", e.clientX, e.clientY, e, false));
    }
    function bind(element, handlers) {
      if (hasPointer) {
        element.addEventListener("pointerdown", e => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          start(element, handlers, e.pointerId, e.clientX, e.clientY, e);
          // Document listeners keep working if capture is unavailable on this browser.
          try { element.setPointerCapture?.(e.pointerId); } catch {}
        }, { passive: false });
        element.addEventListener("lostpointercapture", e => end(e.pointerId, 0, 0, null, true));
      } else {
        element.addEventListener("touchstart", e => {
          lastTouch = Date.now();
          for (const t of e.changedTouches) start(element, handlers, t.identifier, t.clientX, t.clientY, e);
        }, { passive: false });
        element.addEventListener("mousedown", e => {
          if (e.button === 0 && Date.now() - lastTouch > 800) start(element, handlers, "mouse", e.clientX, e.clientY, e);
        });
      }
    }
    return { bind, cancelAll };
  }
  if (typeof module !== "undefined" && module.exports) module.exports = { createRouter };
  else window.WebTotoArenaInput = { createRouter };
})();
