// Guards the monthly Neon allowance. If one of these fails, the app is about
// to keep the database awake all month and lock every user out again.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { createNeonActivity, IDLE_AFTER_MS } from "../src/neon-activity.js";
import { createFastIncomingPoller } from "../src/fast-incoming-calls.js";
import { createNeonSignalFallback } from "../src/neon-call-fallback.js";
import { startPushDrain, tableNotifies, rpcNotifies } from "../src/push-drain.js";
import { dispatchActivityDrain } from "../backend/cloudflare/android-push-worker.mjs";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const tick = () => new Promise(resolve => setImmediate(resolve));
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const room = "2f3e4d5c-1111-4111-8111-222233334444";

function screen() {
  const doc = new EventTarget(), win = new EventTarget();
  doc.visibilityState = "visible";
  let time = 1e12;
  const activity = createNeonActivity({ doc, win, now: () => time, schedule: () => 0 });
  return { doc, win, activity, advance: ms => { time += ms; },
    show(state) { doc.visibilityState = state; doc.dispatchEvent(new Event("visibilitychange")); },
    tap() { win.dispatchEvent(new Event("pointerdown")); } };
}
function inbox(activity) {
  const timers = new Map(); let id = 0, requests = 0;
  const poller = createFastIncomingPoller({ activity, onSignal() {},
    client: { dataApiUrl: "https://x.neon.tech/rest/v1", auth: { getSession: async () => ({ data: { session: { access_token: "token" } } }) } },
    fetcher: async () => { requests++; return { ok: true, json: async () => [] }; },
    schedule: fn => { timers.set(++id, fn); return id; }, cancel: key => timers.delete(key) });
  return { poller, timers, count: () => requests,
    async fire() { for (const [key, fn] of [...timers]) { timers.delete(key); fn(); } await tick(); } };
}

test("an idle or hidden screen makes zero periodic requests and resumes on touch", async () => {
  const s = screen(), box = inbox(s.activity);
  box.poller.start(); await tick(); await box.fire();
  assert.equal(box.count(), 2);
  s.advance(IDLE_AFTER_MS + 1);
  await box.fire(); await box.fire();
  assert.equal(box.count(), 2, "idle screen must be silent");
  assert.equal(box.timers.size, 0);
  s.tap(); await tick();
  assert.equal(box.count(), 3, "touch resumes immediately");
  box.poller.stop();
});
test("a hidden tab still rings for five minutes and then sleeps", async () => {
  const s = screen(), box = inbox(s.activity);
  box.poller.start(); await tick();
  s.show("hidden"); s.advance(4 * 60000); await box.fire();
  assert.equal(box.count(), 2);
  s.advance(2 * 60000); await box.fire(); await box.fire();
  assert.equal(box.count(), 2);
  s.show("visible"); await tick();
  assert.equal(box.count(), 3);
  box.poller.stop();
});
test("returning to the app never multiplies the polling loops", async () => {
  const s = screen(), box = inbox(s.activity);
  box.poller.start(); await tick();
  for (let i = 0; i < 20; i++) { await box.poller.refresh(); await tick(); }
  assert.equal(box.timers.size, 1);
  box.poller.stop();
  assert.equal(box.timers.size, 0);
});
test("a call in progress keeps signaling alive in the background", () => {
  const s = screen(); let live = true;
  s.activity.hold(() => live);
  s.show("hidden"); s.advance(IDLE_AFTER_MS * 5);
  assert.equal(s.activity.allowed(), true);
  live = false;
  assert.equal(s.activity.allowed(), false);
});
test("conversation signaling pauses with the screen and resumes once", async () => {
  const s = screen(), timers = []; let requests = 0;
  const fallback = createNeonSignalFallback({ dataApiUrl: "https://x.neon.tech/rest/v1", activity: s.activity,
    getSession: async () => ({ access_token: "token" }), schedule: fn => timers.push(fn), cancel() {},
    fetcher: async () => { requests++; return { ok: true, status: 200, json: async () => [] }; } });
  const channel = await fallback.connect(room, () => {}, () => {}, () => 2500);
  assert.equal(requests, 1);
  s.show("hidden"); timers.pop()(); await tick();
  assert.equal(requests, 1); assert.equal(timers.length, 0);
  s.show("visible"); await tick(); await tick();
  assert.equal(requests, 2); assert.equal(timers.length, 1);
  channel.close();
});
test("a quota refusal pauses background work instead of insisting", () => {
  const s = screen();
  s.activity.reportQuota();
  assert.equal(s.activity.allowed(), false);
  s.advance(5 * 60000 + 1);
  assert.equal(s.activity.allowed(), true);
});
test("alerts leave right after an action, or when the page closes", async () => {
  const win = new EventTarget(), doc = new EventTarget(), sent = [];
  doc.visibilityState = "visible";
  Object.assign(win, { setTimeout, clearTimeout, setInterval: () => 1, clearInterval() {} });
  const client = { auth: { getSession: async () => ({ data: { session: { access_token: "abc" } } }) } };
  const stop = startPushDrain(client, { win, doc, afterWriteMs: 10, minGapMs: 0,
    fetcher: async (url, options) => { sent.push([url, options]); return { ok: true, json: async () => ({ accepted: true }) }; } });
  win.dispatchEvent(new Event("looply:neon-write")); win.dispatchEvent(new Event("looply:neon-write"));
  await wait(40);
  assert.equal(sent.length, 1, "several writes share one delivery");
  assert.match(sent[0][0], /\/activity-drain$/); assert.equal(sent[0][1].body, "{}");
  win.dispatchEvent(new Event("looply:neon-write")); await tick();
  win.dispatchEvent(new Event("pagehide"));
  assert.equal(sent.length, 2); assert.equal(sent[1][1].keepalive, true);
  await wait(40); assert.equal(sent.length, 2);
  stop();
  assert.equal(tableNotifies("comments"), true); assert.equal(tableNotifies("chat_ultra_preferences"), false);
  assert.equal(rpcNotifies("v13_set_post_reaction"), true); assert.equal(rpcNotifies("v41_chat_typing_visible"), false);
});
test("the delivery endpoint requires the site, a valid session and has a throttle", async () => {
  const call = (options = {}) => new Request("https://w.dev/activity-drain", { method: "POST",
    headers: { origin: "https://soumoiss.github.io", authorization: "Bearer " + "a".repeat(40), ...options } });
  let jobs = 0; const work = async () => { jobs++; };
  const good = async () => Response.json([{ id: room }]), bad = async () => Response.json([]);
  assert.equal((await dispatchActivityDrain({}, { request: call({ origin: "https://evil.example" }), authFetch: good, work })).status, 403);
  assert.equal((await dispatchActivityDrain({}, { request: call({ authorization: "x" }), authFetch: good, work })).status, 401);
  assert.equal((await dispatchActivityDrain({}, { request: call(), authFetch: bad, work })).status, 403);
  assert.equal(jobs, 0);
  assert.equal((await dispatchActivityDrain({}, { request: call(), authFetch: good, work })).status, 202);
  assert.equal((await (await dispatchActivityDrain({}, { request: call(), authFetch: good, work })).json()).throttled, true);
  assert.equal(jobs, 1);
});
test("no server clock may run more than once an hour", () => {
  const files = ["backend/cloudflare/wrangler.android-push.toml",
    ...readdirSync(new URL("../.github/workflows/", import.meta.url)).map(name => ".github/workflows/" + name)];
  let found = 0;
  for (const file of files) for (const [, minute] of read(file).matchAll(/["']([^\s"']+) \S+ \S+ \S+ [^\s"']+["']/g)) {
    if (!/^[\d*/,-]+$/.test(minute)) continue;
    found++;
    assert.match(minute, /^\d{1,2}$/, file + " would keep Neon awake");
  }
  assert.ok(found >= 2);
});
test("every background timer that reaches Neon asks permission first", () => {
  for (const file of ["src/page-runtime.js","src/live-notification-toast.js","src/chat-presence.js","src/chat-ttt.js",
    "src/chat-gartic.js","src/chat-ultra-typing.js","src/chat-ultra-activities.js","src/maintenance-gate.js",
    "src/global-announcements.js","src/profile-page.js","src/admin-letter-log.js","src/chat.js",
    "assets/js/chat-ultra-live.js","assets/js/chat-ultra-scheduled.js"])
    assert.match(read(file), /ctivity\.allowed\(\)/, file);
  assert.match(read("src/fast-incoming-calls.js"), /activity\.allowed\(\{ graceMs/);
});
test("the native Android reply, which has no browser origin, still reaches validation", async () => {
  const { dispatchImmediateChat } = await import("../backend/cloudflare/android-push-worker.mjs");
  const headers = { authorization: "Bearer " + "a".repeat(40), "content-type": "application/json" };
  const send = extra => dispatchImmediateChat({}, { request: new Request("https://w.dev/chat-notify", {
    method: "POST", headers: { ...headers, ...extra }, body: JSON.stringify({ messageId: "invalid" }) }) });
  assert.equal((await send({})).status, 400, "originless native request is evaluated");
  assert.equal((await send({ origin: "https://evil.example" })).status, 403);
});
