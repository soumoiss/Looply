// Single switch for every background request made to Neon.
// The database only sleeps after five minutes without a query, and the monthly
// allowance is spent on awake time. A forgotten tab must therefore make NO
// periodic request at all; polling less often would still keep it awake.
// User actions are never blocked here: only background refreshes ask permission.
export const IDLE_AFTER_MS = 10 * 60 * 1000;
export const QUOTA_PAUSE_MS = 5 * 60 * 1000;

export function createNeonActivity({
  doc = globalThis.document, win = globalThis.window,
  now = () => Date.now(), schedule = (...args) => setTimeout(...args),
  idleAfterMs = IDLE_AFTER_MS
} = {}) {
  const listeners = new Set(), holds = new Set();
  let lastInput = now(), hiddenAt = doc?.visibilityState === "hidden" ? now() : 0;
  let blockedUntil = 0, paused = false;

  // A hold is a live predicate (for example "a call is in progress").
  const holding = () => [...holds].some(active => { try { return active() === true; } catch { return false; } });
  const evaluate = graceMs => {
    if (now() < blockedUntil) return false;
    if (holding() || !doc) return true;
    if (doc.visibilityState === "hidden") return graceMs > 0 && now() - hiddenAt < graceMs;
    return now() - lastInput < idleAfterMs;
  };
  const allowed = ({ graceMs = 0 } = {}) => {
    const result = evaluate(graceMs);
    if (!result) paused = true;
    return result;
  };
  const resume = () => {
    if (!paused || !evaluate(0)) return;
    paused = false;
    for (const listener of [...listeners]) {
      try { listener(); } catch (error) { console.warn("Looply resume listener failed", error?.name || "error"); }
    }
  };
  const touch = () => { lastInput = now(); if (paused) resume(); };
  const onVisibility = () => {
    if (doc.visibilityState === "hidden") { hiddenAt = now(); paused = true; }
    else touch();
  };
  if (doc && win?.addEventListener) {
    const passive = { passive: true, capture: true };
    for (const event of ["pointerdown", "keydown", "touchstart", "wheel", "scroll"]) win.addEventListener(event, touch, passive);
    win.addEventListener("focus", touch);
    win.addEventListener("pageshow", touch);
    doc.addEventListener("visibilitychange", onVisibility);
  }
  return {
    allowed, holding,
    hold(predicate) { holds.add(predicate); return () => holds.delete(predicate); },
    onResume(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    // The provider refused the request for lack of quota: stop insisting.
    reportQuota() {
      if (now() < blockedUntil) return;
      blockedUntil = now() + QUOTA_PAUSE_MS;
      paused = true;
      schedule(resume, QUOTA_PAUSE_MS + 50);
    }
  };
}
// Shared across module URLs that differ only by their ?v= stamp.
export const neonActivity = globalThis.__looplyNeonActivity ||= createNeonActivity();
