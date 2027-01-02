// Looply ORIGINAL — authenticated Cloudflare real-time staging.
// Neon PG17 stores authoritative data; this Worker relays ephemeral events only.
// One-time tickets are never placed in URLs or readable client-side storage.
import { DurableObject } from "cloudflare:workers";
import readGateway from "./worker.mjs";
import { Mesas } from "./mesas.mjs";

const AUTH_API = "https://ep-fancy-smoke-b7d6t1s6.apirest.c-13.us-east-1.aws.neon.tech/neondb/rest/v1";
const ORIGINS = ["https://soumoiss.github.io", "https://looply-mu.vercel.app"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TICKET = /^looply\.ticket\.([a-f0-9]{64})$/;

function respond(payload, code = 200, origin = null) {
  return new Response(JSON.stringify(payload), {
    status: code,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...(origin ? { "access-control-allow-origin": origin, "vary": "Origin" } : {})
    }
  });
}
function cors(request, env) {
  const allowed = String(env.ALLOWED_ORIGINS || ORIGINS.join(","))
    .split(",").map(x => x.trim()).filter(Boolean);
  const origin = request.headers.get("origin") || "";
  return allowed.includes(origin) ? origin : null;
}
function apiUrl(env) {
  const url = String(env.NEON_DATA_API_URL || AUTH_API).replace(/\/$/, "");
  if (!/^https:\/\/[-\w.]+\.neon\.tech\/[-\w/]+$/.test(url)) throw new Error("invalid_neon_configuration");
  return url;
}
async function neonFetch(api, path, jwt, { method = "GET", body } = {}) {
  return fetch(api + "/" + path, {
    method, redirect: "manual", signal: AbortSignal.timeout(8000),
    headers: {
      authorization: "Bearer " + jwt,
      accept: "application/json",
      ...(body ? { "content-type": "application/json" } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
}
// Auth identity is derived solely from a Neon-validated bearer token.
async function authorizedMember(jwt, env) {
  const identity = await neonFetch(apiUrl(env), "v3_self_profile?select=id&limit=2", jwt);
  if (!identity.ok) return null;
  const profiles = await identity.json();
  return Array.isArray(profiles) && profiles.length === 1 && UUID.test(profiles[0]?.id || "") ? profiles[0].id : null;
}
async function authorizedConversation(jwt, conversationId, env) {
  const api = apiUrl(env), userId = await authorizedMember(jwt, env);
  if (!userId) return null;
  // SECURITY DEFINER RPC checks the session identity and membership; never trust user IDs from the browser.
  const membership = await neonFetch(api, "rpc/v3_is_conversation_member", jwt, {
    method: "POST", body: { p_conversation_id: conversationId }
  });
  if (!membership.ok || await membership.text() !== "true") return null;
  return userId;
}

// ---------- crachá conferido aqui mesmo, com a chave pública do serviço de contas: conectar não depende do banco ----------
const CHAVES = "https://ep-fancy-smoke-b7d6t1s6.neonauth.c-13.us-east-1.aws.neon.tech/neondb/auth/.well-known/jwks.json";
let chaves = {}, chavesEm = 0, pedidos = [];
const un64 = t => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)), json64 = t => JSON.parse(new TextDecoder().decode(un64(t)));
async function chave(kid, env) {
  if (!chaves[kid] && Date.now() - chavesEm > 30000 || Date.now() - chavesEm > 36e5) {
    const r = await fetch(env.CHAVES_URL || CHAVES, { redirect: "manual", signal: AbortSignal.timeout(6000) }).catch(() => null);
    if (r?.ok) { const novas = {}; for (const k of (await r.json()).keys || []) if (k.kty === "OKP" && k.crv === "Ed25519") novas[k.kid] = await crypto.subtle.importKey("jwk", { kty: k.kty, crv: k.crv, x: k.x }, { name: "Ed25519" }, false, ["verify"]); if (Object.keys(novas).length) { chaves = novas; chavesEm = Date.now(); } }
    else if (!chaves[kid]) throw new Error("chaves_fora");
  }
  return chaves[kid] || null;
}
async function cracha(jwt, env = {}) {
  const p = String(jwt || "").split("."); if (p.length !== 3 || jwt.length > 8192) return null;
  let cab, dados; try { cab = json64(p[0]); dados = json64(p[1]); } catch { return null; }
  if (!/^(EdDSA|ES256|RS256)$/.test(cab.alg || "") || !cab.kid || !UUID.test(dados.sub || "") || dados.role === "anonymous" || !(Number(dados.exp) * 1000 > Date.now() - 5000)) return null;
  const k = cab.alg === "EdDSA" ? await chave(cab.kid, env).catch(() => null) : null; if (k) return await crypto.subtle.verify({ name: "Ed25519" }, k, un64(p[2]), new TextEncoder().encode(p[0] + "." + p[1])) ? dados.sub : null;
  // sem a chave à mão (trocada ou fora do ar), quem confere a assinatura é o próprio banco; com limite, para ninguém usar isso para gastar
  const n = Date.now(); pedidos = pedidos.filter(t => n - t < 60000); if (pedidos.length >= 40) throw new Error("muitos"); pedidos.push(n);
  const r = await neonFetch(apiUrl(env), "rpc/v71_quem", jwt, { method: "POST", body: {} }); if (r.status >= 500) throw new Error("banco"); return r.ok && UUID.test((await r.json())?.eu || "") ? dados.sub : null;
}
// Linha direta: um endereço só, sem pedir bilhete antes. O crachá vai no cabeçalho da conexão, nunca no endereço.
async function direta(request, env, origin, url) {
  if ((request.headers.get("upgrade") || "").toLowerCase() !== "websocket") return respond({ error: "upgrade_required" }, 426, origin);
  const ps = (request.headers.get("sec-websocket-protocol") || "").split(",").map(x => x.trim()), jwt = ps.find(x => x.startsWith("looply.jwt."))?.slice(11), tipo = url.pathname.slice(5);
  if (!ps.includes("looply.v2") || !jwt) return respond({ error: "authentication_required" }, 401, origin);
  const c = url.searchParams.get("c") || "", id = url.searchParams.get("id") || ""; if (tipo !== "linha" && !UUID.test(c) || tipo === "som" && !UUID.test(id)) return respond({ error: "invalid_request" }, 400, origin);
  let sub; try { sub = await cracha(jwt, env); } catch { return respond({ error: "backend_unavailable" }, 503, origin); } if (!sub) return respond({ error: "authentication_required" }, 401, origin);
  const nome = tipo === "linha" ? "hub" : tipo === "som" ? `ponte:${c}:${id}` : "conversation:" + c;
  return env.LOOPLY_ROOMS.get(env.LOOPLY_ROOMS.idFromName(nome), { locationHint: "enam" }).fetch(new Request("https://internal.looply/v2", { headers: { upgrade: "websocket", "x-looply-tipo": tipo, "x-looply-sub": sub, "x-looply-jwt": jwt, ...(c ? { "x-looply-c": c } : {}) } }));
}

// quem está sem a linha direta grava no banco e avisa por aqui: os outros recebem na hora do mesmo jeito
async function gravouSemLinha(request, env, origin) {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": origin, "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "Authorization, Content-Type", "access-control-max-age": "86400", "vary": "Origin" } });
  if (request.method !== "POST") return respond({ error: "method_not_allowed" }, 405, origin); const jwt = /^Bearer ([A-Za-z0-9._~-]{10,8090})$/.exec(request.headers.get("authorization") || "")?.[1]; if (!jwt) return respond({ error: "authentication_required" }, 401, origin);
  let b; try { if (Number(request.headers.get("content-length") || 0) > 1024) throw Error(); b = await request.json(); } catch { return respond({ error: "invalid_request" }, 400, origin); } if (!UUID.test(b?.c || "") || !UUID.test(b?.id || "")) return respond({ error: "invalid_request" }, 400, origin);
  let ok; try { const sub = await cracha(jwt, env); if (!sub) return respond({ error: "authentication_required" }, 401, origin); ok = await env.LOOPLY_ROOMS.get(env.LOOPLY_ROOMS.idFromName("conversation:" + b.c), { locationHint: "enam" }).gravado(sub, jwt, b.c, b.id); } catch { return respond({ error: "backend_unavailable" }, 503, origin); }
  return respond({ ok }, ok ? 200 : 403, origin);
}

export default {
  async fetch(request, env = {}, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/gravou") { const o = cors(request, env); if (!o) return respond({ error: "origin_not_allowed" }, 403); if (!env.LOOPLY_ROOMS) return respond({ error: "realtime_unconfigured" }, 503, o); return gravouSemLinha(request, env, o); }
    if (url.pathname === "/api/linha" || url.pathname === "/api/sala" || url.pathname === "/api/som") { const o = cors(request, env); if (!o) return respond({ error: "origin_not_allowed" }, 403); if (!env.LOOPLY_ROOMS) return respond({ error: "realtime_unconfigured" }, 503, o); return direta(request, env, o, url); }
    const hub = url.pathname === "/api/hub-ticket" || url.pathname === "/api/hub";
    const ponte = url.pathname === "/api/ponte-ticket" || url.pathname === "/api/ponte";
    if (!hub && !ponte && url.pathname !== "/api/realtime-ticket" && url.pathname !== "/api/realtime") {
      return readGateway.fetch(request, env, ctx);
    }
    const origin = cors(request, env);
    if (!origin) return respond({ error: "origin_not_allowed" }, 403);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "POST, GET, OPTIONS",
        "access-control-allow-headers": "Authorization, Content-Type",
        "access-control-max-age": "600", "vary": "Origin"
      } });
    }
    if (!env.LOOPLY_ROOMS) return respond({ error: "realtime_unconfigured" }, 503, origin);
    // Ponte das chamadas: uma sala por chamada, só para quem é da conversa, sem guardar nada.
    const callId = url.pathname === "/api/ponte" ? url.searchParams.get("call_id") : null;
    const conversationId = url.pathname === "/api/realtime" || url.pathname === "/api/ponte"
      ? url.searchParams.get("conversation_id")
      : null;
    if (url.pathname === "/api/realtime-ticket" || url.pathname === "/api/hub-ticket" || url.pathname === "/api/ponte-ticket") {
      if (request.method !== "POST") return respond({ error: "method_not_allowed" }, 405, origin);
      const bearer = request.headers.get("authorization") || "";
      if (!/^Bearer [A-Za-z0-9._~-]{10,8090}$/.test(bearer)) {
        return respond({ error: "authentication_required" }, 401, origin);
      }
      // Linha direta: um só canal por pessoa, que avisa que há novidade e nunca leva conteúdo.
      if (hub) {
        let member;
        try { member = await authorizedMember(bearer.slice(7), env); }
        catch { return respond({ error: "backend_unavailable" }, 503, origin); }
        if (!member) return respond({ error: "forbidden" }, 403, origin);
        return respond({ ticket: await env.LOOPLY_ROOMS.get(env.LOOPLY_ROOMS.idFromName("hub")).issueTicket(member, true), expires_in: 30 }, 200, origin);
      }
      let body;
      try {
        if (Number(request.headers.get("content-length") || 0) > 1024) throw Error();
        body = await request.json();
      } catch { return respond({ error: "invalid_request" }, 400, origin); }
      if (!UUID.test(body?.conversation_id || "") || ponte && !UUID.test(body?.call_id || "")) return respond({ error: "invalid_conversation" }, 400, origin);
      let userId;
      try { userId = await authorizedConversation(bearer.slice(7), body.conversation_id, env); }
      catch { return respond({ error: "backend_unavailable" }, 503, origin); }
      if (!userId) return respond({ error: "forbidden" }, 403, origin);
      const stub = env.LOOPLY_ROOMS.get(env.LOOPLY_ROOMS.idFromName(ponte ? `ponte:${body.conversation_id}:${body.call_id}` : "conversation:" + body.conversation_id));
      const ticket = await stub.issueTicket(userId, false, ponte);
      return respond({ ticket, expires_in: 30 }, 200, origin);
    }
    if (request.method !== "GET" || !hub && !UUID.test(conversationId || "") || ponte && !UUID.test(callId || "")) {
      return respond({ error: "invalid_request" }, 400, origin);
    }
    if ((request.headers.get("upgrade") || "").toLowerCase() !== "websocket") {
      return respond({ error: "upgrade_required" }, 426, origin);
    }
    const protocol = (request.headers.get("sec-websocket-protocol") || "").trim();
    const matched = TICKET.exec(protocol);
    if (!matched) return respond({ error: "ticket_required" }, 401, origin);
    const stub = env.LOOPLY_ROOMS.get(env.LOOPLY_ROOMS.idFromName(hub ? "hub" : ponte ? `ponte:${conversationId}:${callId}` : "conversation:" + conversationId));
    // HTTP semantics are required to tunnel WebSocket response through a Durable Object.
    return stub.fetch(new Request("https://internal.looply/upgrade", {
      headers: { upgrade: "websocket", "sec-websocket-protocol": protocol }
    }));
  }
};

// Authenticated, room-scoped ephemeral fanout. No old chat media are restored.
const ASSUNTOS = new Set(["chat", "avisos", "cartas", "feed", "agora", "galeria", "musica", "jogos", "geral", "liga"]);
export class LooplyConversationRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
    this.ritmo = new Map();
    this.acks = new Map(); this.conf = new Map();
    // "ping" é respondido sem acordar o objeto: a linha fica aberta sem gastar tempo de uso.
    try { ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong")); } catch { /* ambiente sem essa opção */ }
  }

  async issueTicket(userId, hub = false, ponte = false) {
    if (!UUID.test(userId)) throw new Error("invalid_user");
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const secret = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
    // Storage survives hibernation. Use a one-time ticket with strict TTL.
    this.ctx.storage.kv.put("ticket:" + secret, { userId, hub: hub === true, ponte: ponte === true, until: Date.now() + 30000 });
    return secret;
  }

  // ---------- linha direta v2 ----------
  get mesas() { return this._mesas ||= new Mesas(this); }
  c() { return this._c ||= this.ctx.storage.kv.get("c"); }
  gente() { return this._g ||= this.ctx.storage.kv.get("gente") || { m: [], kind: "" }; }
  central() { return this.env.LOOPLY_ROOMS.get(this.env.LOOPLY_ROOMS.idFromName("hub")); }
  envia(ws, m) { try { ws.send(typeof m === "string" ? m : JSON.stringify(m)); } catch { /* já saiu */ } }
  para(ids, m, j = null) { const t = JSON.stringify(m), s = new Set(ids); for (const w of this.ctx.getWebSockets()) { const a = w.deserializeAttachment(); if (a?.v === 2 && s.has(a.userId) && (!j || a.j === j)) this.envia(w, t); } }
  vivo(w, a) { const t = this.ctx.getWebSocketAutoResponseTimestamp?.(w); return Date.now() - Math.max(a.em || a.connectedAt || 0, t ? Number(t) : 0) < 50000; }
  // pergunta ao banco quem é a pessoa e se ela é desta conversa; a resposta fica guardada
  confere(sub, jwt, c) {
    const k = sub + (c || ""); if (!this.conf.has(k)) this.conf.set(k, (async () => {
      const r = await neonFetch(apiUrl(this.env), "rpc/v71_quem", jwt, { method: "POST", body: c ? { p_c: c } : {} }), kv = this.ctx.storage.kv; if (!r.ok) throw new Error("banco_" + r.status);
      const d = await r.json(), antes = kv.get("p:" + sub); if (!d || !UUID.test(d.eu || "")) { if (antes) { kv.delete("p:" + sub); this.derruba(antes.id); } return null; }
      kv.put("p:" + sub, { id: d.eu, em: Date.now() }); if (!c) { kv.put("com:" + d.eu, d.com || []); const a = new Set(this.adms()); d.adm ? a.add(d.eu) : a.delete(d.eu); kv.put("adm", [...a]); } if (c) { kv.put("c", c); this._c = c; this._g = { m: d.m || [], kind: d.kind, jogos: d.jogos !== false, em: Date.now() }; kv.put("gente", this._g); const m = new Set(this._g.m); for (const w of this.ctx.getWebSockets()) { const a = w.deserializeAttachment(); if (a?.v === 2 && !m.has(a.userId)) w.close(1008, "forbidden"); } } return d.eu;
    })().finally(() => this.conf.delete(k))); return this.conf.get(k);
  }
  derruba(id) { for (const w of this.ctx.getWebSockets()) if (w.deserializeAttachment()?.userId === id) w.close(1008, "forbidden"); }
  // a sala da conversa sabe quem é de casa: a ponte de som pergunta a ela
  conhece(sub) { const p = this.ctx.storage.kv.get("p:" + sub); return p && this.gente().m.includes(p.id) ? p.id : null; }
  async abre(request) {
    const h = request.headers, tipo = h.get("x-looply-tipo"), sub = h.get("x-looply-sub"), jwt = h.get("x-looply-jwt"), c = h.get("x-looply-c"), kv = this.ctx.storage.kv, agora = Date.now(); let id = null;
    try {
      if (tipo === "som") { id = await this.env.LOOPLY_ROOMS.get(this.env.LOOPLY_ROOMS.idFromName("conversation:" + c)).conhece(sub) || await this.confere(sub, jwt, c); }
      else { const p = kv.get("p:" + sub), g = c ? this.gente() : null; if (p && (!c || g.em && g.m.includes(p.id))) { id = p.id; if (agora - p.em > (c ? 3e5 : 216e5) || c && agora - (g.em || 0) > 3e5) this.ctx.waitUntil(this.confere(sub, jwt, c).catch(() => {})); } else id = await this.confere(sub, jwt, c); }
    } catch { return respond({ error: "backend_unavailable" }, 503); }
    if (!id) return respond({ error: "forbidden" }, 403); if (tipo === "som" && this.ctx.getWebSockets().length >= 12) return respond({ error: "full" }, 429);
    const par = new WebSocketPair(), cli = par[0], srv = par[1]; this.ctx.acceptWebSocket(srv);
    srv.serializeAttachment({ userId: id, v: 2, em: agora, connectedAt: agora, ...(tipo === "linha" ? { hub: true, vis: true } : tipo === "som" ? { ponte: this.lugar(srv) } : { j: null }) });
    srv.send(JSON.stringify({ type: "connected", user_id: id, v: 2, agora, ...(tipo === "linha" ? { on: this.visiveis(id) } : {}) })); if (tipo === "som") this.naPonte(); if (tipo === "linha") this.presenca(id, srv, true);
    return new Response(null, { status: 101, webSocket: cli, headers: { "sec-websocket-protocol": "looply.v2" } });
  }
  adms() { return this.ctx.storage.kv.get("adm") || []; }
  com(u) { return new Set(this.ctx.storage.kv.get("com:" + u) || []); }
  central2() { return this.ctx.getWebSockets().map(w => [w, w.deserializeAttachment()]).filter(([, a]) => a?.hub && a.v === 2); }
  visiveis(u) { const c = this.com(u), tudo = this.adms().includes(u); return [...new Set(this.central2().filter(([w, a]) => a.vis && a.userId !== u && (tudo || c.has(a.userId)) && this.vivo(w, a)).map(([, a]) => a.userId))]; }
  presenca(u, ws, on) { const l = this.central2(); if (l.some(([w, a]) => w !== ws && a.userId === u && a.vis && this.vivo(w, a))) return; const t = JSON.stringify({ type: "gente", u, on }), c = this.com(u), adm = new Set(this.adms()); for (const [w, a] of l) if (w !== ws && a.userId !== u && (c.has(a.userId) || adm.has(a.userId))) this.envia(w, t); }
  // recado para algumas pessoas, onde quer que estejam no aplicativo; devolve quem está com a tela aberta
  avisa(ids, m) { const s = new Set(ids), t = JSON.stringify(m), vis = new Set(), on = new Set(); for (const [w, a] of this.central2()) if (s.has(a.userId)) { this.envia(w, t); on.add(a.userId); if (a.vis && this.vivo(w, a)) vis.add(a.userId); } return { vis: [...vis], on: [...on] }; }
  deFora(u, j, a, d) { this.mesas.faz(j, u, a, d); return true; }
  async gravado(sub, jwt, c, id) { const u = this.conhece(sub) || await this.confere(sub, jwt, c); if (!u) return false; await this.central().gravouDe(u, c, id, this.gente().m.filter(x => x !== u)); return true; }
  // dá um instante para quem está com a tela aberta confirmar; o celular dos outros toca
  gravouDe(u, c, id, ids) { const r = this.avisa([...ids, u], { type: "gravou", c, u, id }); if (this.env.PUSH) this.ctx.waitUntil((async () => { if (r.vis.some(x => x !== u)) await new Promise(ok => setTimeout(ok, 1600)); const pula = [...(this.acks.get(id)?.s || [])]; this.acks.delete(id); await this.env.PUSH.chat({ id, de: u, pula }); })().catch(e => console.warn("aviso", e?.message))); return true; }
  // alguém entrou ou saiu do grupo: todos voltam a mostrar o crachá, e quem saiu não volta
  refaz(u) { const g = this.gente(); if (!g.m.includes(u) || Date.now() - (this.refez || 0) < 3000) return; this.refez = Date.now(); this._g = { ...g, em: 0 }; this.ctx.storage.kv.put("gente", this._g); for (const w of this.ctx.getWebSockets()) try { w.close(1012, "refaz"); } catch { /* já saiu */ } }
  async alarm() { if (this.ctx.storage.kv.get("gente")) await this.mesas.alarme(); }
  // ---------- o que chega pela linha de cada pessoa ----------
  linha(ws, a, m) {
    const u = a.userId, c = UUID.test(m.c || "") ? m.c : null, pediu = Array.isArray(m.to) ? [...new Set(m.to.slice(0, 260).filter(x => typeof x === "string" && UUID.test(x) && x !== u))] : [], com = pediu.length ? this.com(u) : null, ids = pediu.filter(x => com.has(x)), repassa = o => { const s = new Set(ids), t = JSON.stringify(o), vis = new Set(); for (const [w, b] of this.central2()) if (w !== ws && (s.has(b.userId) || b.userId === u)) { this.envia(w, t); if (b.vis && b.userId !== u && this.vivo(w, b)) vis.add(b.userId); } return [...vis]; };
    switch (m.type) {
      case "msg": { if (!c || !pediu.length || !m.m || !UUID.test(m.m.id || "")) return; const vis = ids.length ? repassa({ type: "msg", c, u, m: m.m }) : []; this.envia(ws, { type: "foi", c, id: m.m.id, u: vis, ...(ids.length < pediu.length ? { fora: 1 } : {}) }); return; }
      // conversa nova ou crachá novo: confere de novo quem é e com quem conversa
      case "cracha": { const n = Date.now(); if (n - (a.cr || 0) < 2000 || typeof m.t !== "string") return; a.cr = n; ws.serializeAttachment(a); this.ctx.waitUntil((async () => { const sub = await cracha(m.t, this.env); if (!sub) return; if (await this.confere(sub, m.t, null) !== u) return ws.close(1008, "forbidden"); this.envia(ws, { type: "quem", on: this.visiveis(u), cr: 1 }); })().catch(() => {})); return; }
      // a mensagem já está no banco: quem não confirmou na tela recebe a notificação do celular
      case "gravou": { if (!UUID.test(m.id || "") || !this.env.PUSH) return; if (c && ids.length) repassa({ type: "gravou", c, u, id: m.id }); if (m.mudo) return; const pula = [...(this.acks.get(m.id)?.s || [])]; this.acks.delete(m.id); this.ctx.waitUntil(this.env.PUSH.chat({ id: m.id, de: u, pula }).catch(e => console.warn("aviso", e?.message))); return; }
      case "recibo": { if (!c) return; for (const i of (Array.isArray(m.ids) ? m.ids : []).slice(0, 80)) if (UUID.test(i)) { const k = this.acks.get(i) || { s: new Set(), em: Date.now() }; if (a.vis) k.s.add(u); this.acks.set(i, k); } if (this.acks.size > 400) for (const [k, v] of this.acks) if (Date.now() - v.em > 12e4) this.acks.delete(k); repassa({ type: "recibo", c, u, l: m.l ? 1 : 0, ate: String(m.ate || "").slice(0, 40), ids: (Array.isArray(m.ids) ? m.ids : []).slice(0, 80).filter(i => UUID.test(i)) }); return; }
      case "muda": if (c && ["reacao", "apagou", "editou", "voto"].includes(m.k) && UUID.test(m.id || "")) repassa({ type: "muda", c, u, k: m.k, id: m.id, v: typeof m.v === "string" ? m.v.slice(0, 8000) : m.v === undefined ? null : m.v }); return;
      case "membros": if (c) { const t = JSON.stringify({ type: "muda", c, u, k: "membros", id: c }); for (const [w, b] of this.central2()) if (w !== ws && pediu.includes(b.userId)) this.envia(w, t); this.ctx.waitUntil(this.env.LOOPLY_ROOMS.get(this.env.LOOPLY_ROOMS.idFromName("conversation:" + c)).refaz(u).catch(() => {})); } return;
      case "sinal": if (c && m.p && typeof m.p === "object") repassa({ type: "sinal", c, u, p: m.p }); return;
      case "toca": if (c && this.env.PUSH) this.ctx.waitUntil(this.env.PUSH.liga({ c, de: u }).catch(e => console.warn("aviso", e?.message))); return;
      case "vis": if (a.vis !== Boolean(m.on)) { a.vis = Boolean(m.on); a.em = Date.now(); ws.serializeAttachment(a); this.presenca(u, ws, a.vis); if (a.vis) this.envia(ws, { type: "quem", on: this.visiveis(u) }); } return;
      case "mesa": { if (!c || typeof m.j !== "string") return; const r = o => this.envia(ws, { type: "mesa-r", n: m.n, c, j: m.j, ...o }); this.ctx.waitUntil(this.env.LOOPLY_ROOMS.get(this.env.LOOPLY_ROOMS.idFromName("conversation:" + c)).deFora(u, m.j, String(m.a || ""), m.d).then(() => r({ ok: 1 }), e => r({ e: String(e?.message || "erro").slice(0, 60) }))); return; }
      case "pulse": { const g = [...new Set(Array.isArray(m.g) ? m.g.filter(x => ASSUNTOS.has(x)) : [])]; if (!g.length) return; const t = JSON.stringify({ type: "pulse", g, u, ...(c && Array.isArray(m.to) ? { c } : {}), ...(m.leve ? { leve: 1 } : {}) }), s = c && Array.isArray(m.to) ? new Set([...ids, u]) : null; for (const w of this.ctx.getWebSockets()) { if (w === ws) continue; const b = w.deserializeAttachment(); if (b?.hub && (!s || s.has(b.userId))) this.envia(w, t); } return; }
      case "typing": { if (!c) return; const t = JSON.stringify({ type: "typing", c, on: m.on === true, user_id: u }), s = new Set(ids); for (const w of this.ctx.getWebSockets()) { const b = w.deserializeAttachment(); if (b?.hub && s.has(b.userId)) this.envia(w, t); } }
    }
  }
  // ---------- o que chega na sala da conversa ----------
  sala(ws, a, m) { return this.mesas.recebe(ws, a, m); }
  v2(ws, a, message) {
    if (typeof message !== "string" || message.length > 65536) { ws.close(1009, "message_too_large"); return; } const n = Date.now(); if (n - a.connectedAt > 216e5) { ws.close(1000, "reauthorize"); return; }
    const r = this.ritmo.get(ws) || { desde: n, n: 0 }; if (n - r.desde > 10000) { r.desde = n; r.n = 0; } r.n++; this.ritmo.set(ws, r); if (r.n > 500) return;
    let m; try { m = JSON.parse(message); } catch { return; } if (!m || typeof m !== "object") return; if (m.type === "ping") return this.envia(ws, "pong"); return a.hub ? this.linha(ws, a, m) : this.sala(ws, a, m);
  }

  async fetch(request) {
    if (new URL(request.url).pathname === "/v2") return this.abre(request);
    const protocol = request.headers.get("sec-websocket-protocol") || "";
    const match = TICKET.exec(protocol);
    if (request.method !== "GET" || request.headers.get("upgrade") !== "websocket" || !match) {
      return respond({ error: "upgrade_required" }, 426);
    }
    return this.connect(match[1], protocol);
  }

  async connect(secret, protocol) {
    const key = "ticket:" + secret;
    const ticket = this.ctx.storage.kv.get(key);
    // One-time use, including failed/expired attempts.
    this.ctx.storage.kv.delete(key);
    if (!ticket || ticket.until < Date.now() || !UUID.test(ticket.userId)) {
      return respond({ error: "ticket_invalid_or_expired" }, 401);
    }
    if (ticket.ponte && this.ctx.getWebSockets().length >= 10) return respond({ error: "full" }, 429);
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ userId: ticket.userId, connectedAt: Date.now(), ...(ticket.hub ? { hub: true } : {}), ...(ticket.ponte ? { ponte: this.lugar(server) } : {}) });
    server.send(JSON.stringify({ type: "connected", user_id: ticket.userId }));
    if (ticket.ponte) this.naPonte();
    else if (!ticket.hub) this.broadcast({ type: "presence", user_id: ticket.userId, online: true }, server);
    return new Response(null, {
      status: 101, webSocket: client,
      headers: { "sec-websocket-protocol": protocol }
    });
  }

  broadcast(event, skip = null) {
    const data = JSON.stringify(event);
    for (const peer of this.ctx.getWebSockets()) {
      if (peer !== skip) {
        try { peer.send(data); } catch { /* disconnected socket */ }
      }
    }
  }

  // ---------- ponte: repassa som e imagem entre quem está na mesma chamada ----------
  lugar(novo) { const usados = new Set(this.ctx.getWebSockets().filter(w => w !== novo).map(w => w.deserializeAttachment()?.ponte)); let n = 1; while (usados.has(n)) n++; return n; }
  naPonte() { const l = {}; for (const w of this.ctx.getWebSockets()) { const a = w.deserializeAttachment(); if (a?.ponte) l[a.ponte] = a.userId; } this.broadcast({ type: "gente", l }); }
  // limite do dia: a ponte nunca usa mais que uma parte da cota gratuita
  gasta(n) { const dia = new Date().toISOString().slice(0, 10), k = this.ctx.storage.kv, v = k.get("ponte-dia"), t = (v?.dia === dia ? v.n : 0) + n; k.put("ponte-dia", { dia, n: t }); return t < 900000; }
  async ponteMessage(ws, attach, message) {
    if (!(message instanceof ArrayBuffer) || message.byteLength < 3 || message.byteLength > 60000) return;
    if (Date.now() - attach.connectedAt > 90 * 60 * 1000) { ws.close(1000, "limit"); return; }
    const agora = Date.now(), r = this.ritmo.get(ws); if (!r || agora - r.t > 1000) this.ritmo.set(ws, { t: agora, n: 1 }); else if (++r.n > 60) return;
    this.conta = (this.conta || 0) + 1; if (this.conta % 1500 === 0 && !await this.env.LOOPLY_ROOMS.get(this.env.LOOPLY_ROOMS.idFromName("ponte-cota")).gasta(1500)) { for (const w of this.ctx.getWebSockets()) w.close(1013, "daily_limit"); return; }
    const b = new Uint8Array(message); b[0] = attach.ponte; for (const peer of this.ctx.getWebSockets()) if (peer !== ws) { try { peer.send(b); } catch { /* saiu */ } }
  }

  async webSocketMessage(ws, message) {
    const quem = ws.deserializeAttachment(); if (quem?.ponte) return this.ponteMessage(ws, quem, message); if (quem?.v === 2) return this.v2(ws, quem, message);
    if (typeof message !== "string" || message.length > 16384) {
      ws.close(1009, "message_too_large"); return;
    }
    const attach = ws.deserializeAttachment();
    if (!UUID.test(attach?.userId || "")) { ws.close(1008, "unauthorized"); return; }
    if (attach.hub) return this.hubMessage(ws, attach, message);
    // Periodic reconnect is required to reauthorize membership, minimizing stale access.
    if (Date.now() - attach.connectedAt > 5 * 60 * 1000) {
      ws.close(1000, "reauthorize"); return;
    }
    let payload;
    try { payload = JSON.parse(message); } catch { return; }
    if (!payload || typeof payload !== "object") return;
    if (payload.type === "typing") {
      this.broadcast({ type: "typing", user_id: attach.userId, active: payload.active === true }, ws);
    } else if (payload.type === "invalidate") {
      // No client-supplied message body is ever accepted as authoritative.
      this.broadcast({ type: "invalidate", user_id: attach.userId }, ws);
    } else if (payload.type === "signal") {
      // WebRTC signaling only; no SDP persistence in the Worker.
      if (!["ring", "offer", "answer", "candidate", "hangup", "decline", "failed"].includes(payload.signal_type)) return;
      if (typeof payload.value !== "string" || payload.value.length > 12000) return;
      this.broadcast({
        type: "signal", signal_type: payload.signal_type,
        value: payload.value, user_id: attach.userId
      }, ws);
    } else if (payload.type === "broadcast" && payload.event === "ttt") {
      // Only a member of this authenticated Durable Object room can signal.
      // Games remain ephemeral. No arbitrary events or user-supplied identity
      // reach peers; the sender is derived from the verified WebSocket ticket.
      const state = payload.payload;
      if (!state || typeof state !== "object" || Array.isArray(state)) return;
      if (JSON.stringify(state).length > 12000) return;
      this.broadcast({ type: "broadcast", event: "ttt", payload: state, user_id: attach.userId }, ws);
    }
  }

  // Repassa só "mudou tal assunto" e "está digitando". Quem recebe busca o conteúdo no banco, com as próprias permissões.
  hubMessage(ws, attach, message) {
    if (message === "ping") { ws.send("pong"); return; }
    if (Date.now() - attach.connectedAt > 30 * 60 * 1000) { ws.close(1000, "reauthorize"); return; }
    const agora = Date.now(), r = this.ritmo.get(ws) || { desde: agora, n: 0 };
    if (agora - r.desde > 10000) { r.desde = agora; r.n = 0; }
    r.n++; this.ritmo.set(ws, r); if (r.n > 60) return;
    let m; try { m = JSON.parse(message); } catch { return; }
    if (!m || typeof m !== "object") return;
    const c = UUID.test(m.c || "") ? m.c : null, para = c && Array.isArray(m.to) ? new Set(m.to.slice(0, 260).filter(x => typeof x === "string" && UUID.test(x))) : null;
    let sai = null;
    if (m.type === "pulse") { const g = [...new Set(Array.isArray(m.g) ? m.g.filter(x => ASSUNTOS.has(x)) : [])]; if (g.length) sai = { type: "pulse", g, ...(para ? { c } : {}) }; }
    else if (m.type === "typing" && para) { para.delete(attach.userId); sai = { type: "typing", c, on: m.on === true, user_id: attach.userId }; }
    if (!sai) return;
    const dados = JSON.stringify(sai);
    for (const outro of this.ctx.getWebSockets()) {
      if (outro === ws) continue;
      try { const a = outro.deserializeAttachment(); if (!a?.hub || para && !para.has(a.userId)) continue; outro.send(dados); } catch { /* já saiu */ }
    }
  }

  async webSocketClose(ws) {
    this.ritmo.delete(ws); const quem = ws.deserializeAttachment(); if (quem?.v === 2 && !quem.ponte) { ws.serializeAttachment({ ...quem, saiu: 1, vis: false, j: null }); if (quem.hub) { if (quem.vis) this.presenca(quem.userId, ws, false); } else if (quem.j) this.mesas.saiu(quem.userId, quem.j); return; }
    if (ws.deserializeAttachment()?.ponte) return this.naPonte();
    if (ws.deserializeAttachment()?.hub) return;
    const user = ws.deserializeAttachment()?.userId;
    if (user) this.broadcast({ type: "presence", user_id: user, online: false }, ws);
  }
  async webSocketError(ws) {
    this.ritmo.delete(ws); const quem = ws.deserializeAttachment(); if (quem?.v === 2 && !quem.ponte) { ws.serializeAttachment({ ...quem, saiu: 1, vis: false, j: null }); if (quem.hub) { if (quem.vis) this.presenca(quem.userId, ws, false); } else if (quem.j) this.mesas.saiu(quem.userId, quem.j); return; }
    if (ws.deserializeAttachment()?.ponte) return this.naPonte();
    if (ws.deserializeAttachment()?.hub) return;
    const user = ws.deserializeAttachment()?.userId;
    if (user) this.broadcast({ type: "presence", user_id: user, online: false }, ws);
  }
}
