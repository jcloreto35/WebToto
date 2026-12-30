/* Shared client-side checks. The database rules independently enforce deletion. */
(() => {
  const EMPTY_GRACE = 120000;
  const LEGACY_GRACE = 86400000;
  const hasChildren = value => !!value && Object.keys(value).length > 0;
  function slotOnline(room, slot, now) {
    const player = room?.players?.[slot], presence = room?.presence?.[slot];
    if (!player) return false;
    if (presence?.uid === player.uid) return hasChildren(presence.connections);
    const joined = Number.isFinite(player.joinedAt) ? player.joinedAt : room.createdAt;
    return !Number.isFinite(joined) || now - joined < LEGACY_GRACE;
  }
  function slotExpired(room, slot, now) {
    const player = room?.players?.[slot], presence = room?.presence?.[slot];
    if (hasChildren(presence?.connections)) return false;
    if (presence) {
      if (!Number.isFinite(presence.lastSeen) || now - presence.lastSeen <= EMPTY_GRACE) return false;
      if (!player || presence.uid === player.uid) return true;
    }
    const stamp = player && Number.isFinite(player.joinedAt) ? player.joinedAt : room?.createdAt;
    return Number.isFinite(stamp) && now - stamp > (player ? LEGACY_GRACE : EMPTY_GRACE);
  }
  function roomExpired(room, now) {
    return !!room && Number.isFinite(room.createdAt) && [0, 1, 2, 3].every(slot => slotExpired(room, slot, now));
  }
  if (typeof module !== "undefined" && module.exports) module.exports = { slotOnline, slotExpired, roomExpired };
  else window.WebTotoPresence = { slotOnline, slotExpired, roomExpired };
})();
