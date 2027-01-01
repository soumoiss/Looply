// Looply ORIGINAL — authenticated Cloudflare real-time staging.
// Neon PG17 stores authoritative data; this Worker relays ephemeral events only.
// One-time tickets are never placed in URLs or readable client-side storage.
import { DurableObject } from "cloudflare:workers";
import readGateway from "./worker.mjs";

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
    method, redirect: "error", signal: AbortSignal.timeout(8000),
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

export default {
  async fetch(request, env = {}, ctx) {
    const url = new URL(request.url);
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

  async fetch(request) {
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
    if (ticket.ponte) this.gente();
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
  gente() { const l = {}; for (const w of this.ctx.getWebSockets()) { const a = w.deserializeAttachment(); if (a?.ponte) l[a.ponte] = a.userId; } this.broadcast({ type: "gente", l }); }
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
    const quem = ws.deserializeAttachment(); if (quem?.ponte) return this.ponteMessage(ws, quem, message);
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
    this.ritmo.delete(ws);
    if (ws.deserializeAttachment()?.ponte) return this.gente();
    if (ws.deserializeAttachment()?.hub) return;
    const user = ws.deserializeAttachment()?.userId;
    if (user) this.broadcast({ type: "presence", user_id: user, online: false }, ws);
  }
  async webSocketError(ws) {
    this.ritmo.delete(ws);
    if (ws.deserializeAttachment()?.ponte) return this.gente();
    if (ws.deserializeAttachment()?.hub) return;
    const user = ws.deserializeAttachment()?.userId;
    if (user) this.broadcast({ type: "presence", user_id: user, online: false }, ws);
  }
}
