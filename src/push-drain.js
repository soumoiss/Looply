// Asks the notification Worker to deliver pending alerts right after a real
// action, instead of a server clock waking the database every minute.
// Sends no content: the Worker validates the session and reads the queue itself.
import { neonActivity } from "./neon-activity.js";
const ENDPOINT = "https://looply-android-push.s0upoetamoiss.workers.dev/activity-drain";
const EVENT = "looply:neon-write";
const NOTIFYING_TABLES = new Set([
  "posts","comments","post_likes","comment_likes","stories","story_likes","chat_messages","chat_media",
  "community_letters","music_dedications","music_comments","music_page_comments","music_track_comments",
  "admin_music_track_comments","community_gallery_media","community_gallery_comments",
  "community_gallery_media_likes","gallery_media_people","archive_media_comments","archive_media_likes"
]);
const NOTIFYING_RPC = /(create|publish|attach|reaction|share|send|record_story|mentions|schedule_chat|scheduled_letter|admin_action|broadcast|register_app_open)/;

export const tableNotifies = table => NOTIFYING_TABLES.has(table);
export const rpcNotifies = name => NOTIFYING_RPC.test(String(name || ""));
export function announceNeonWrite() {
  try { globalThis.window?.dispatchEvent(new Event(EVENT)); } catch { /* Alerts never block an action. */ }
}

export function startPushDrain(client, {
  win = globalThis.window, doc = globalThis.document, fetcher = (...args) => fetch(...args),
  activity = neonActivity, afterWriteMs = 5000, everyMs = 180000, minGapMs = 15000
} = {}) {
  if (!client?.auth?.getSession || !win || !doc) return () => {};
  let stopped = false, pending = false, timer = null, lastAt = 0, token = "";
  const refreshToken = async () => {
    const { data, error } = await client.auth.getSession();
    token = error ? "" : data?.session?.access_token || "";
    return token;
  };
  const request = keepalive => fetcher(ENDPOINT, {
    method: "POST", cache: "no-store", credentials: "omit", keepalive,
    headers: { authorization: "Bearer " + token, "content-type": "application/json", accept: "application/json" },
    body: "{}"
  });
  const drain = async () => {
    if (stopped) return;
    lastAt = Date.now(); pending = false;
    try {
      if (!await refreshToken()) return;
      const response = await request(false);
      const result = response.ok ? await response.json().catch(() => null) : null;
      if (result?.throttled === true) plan(minGapMs);
    } catch (error) { console.warn("Looply alert delivery deferred", error?.name || "network"); }
  };
  const plan = delay => {
    if (stopped) return;
    pending = true;
    if (timer !== null) return;
    timer = win.setTimeout(() => { timer = null; void drain(); }, Math.max(delay, minGapMs - (Date.now() - lastAt)));
  };
  const onWrite = () => { if (!token) void refreshToken().catch(() => {}); plan(afterWriteMs); };
  // Leaving the page right after commenting must still alert the other person.
  const flush = () => {
    if (stopped || !pending || !token) return;
    pending = false; lastAt = Date.now();
    if (timer !== null) { win.clearTimeout(timer); timer = null; }
    try { void request(true).catch(() => {}); } catch { /* The hourly safety net delivers it. */ }
  };
  const onVisibility = () => { if (doc.visibilityState === "hidden") flush(); };
  // While somebody is using the app the database is awake anyway: also
  // release letters and messages whose scheduled time has arrived.
  const interval = win.setInterval(() => { if (activity.allowed()) plan(0); }, everyMs);
  win.addEventListener(EVENT, onWrite);
  win.addEventListener("pagehide", flush);
  doc.addEventListener("visibilitychange", onVisibility);
  return () => {
    flush(); stopped = true;
    win.clearInterval(interval); if (timer !== null) win.clearTimeout(timer);
    win.removeEventListener(EVENT, onWrite); win.removeEventListener("pagehide", flush);
    doc.removeEventListener("visibilitychange", onVisibility);
  };
}
