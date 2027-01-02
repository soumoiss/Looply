// Correio: as mensagens de cada conversa neste aparelho. Saem e chegam pela linha direta, na hora; o banco guarda logo depois.
// Nenhuma mensagem se perde: o que ainda não foi guardado fica na saída, e sai sozinho quando a internet volta, mesmo que o aplicativo tenha sido fechado.
import { S, uid, avisaTelas, toast, MSG } from "./core.js";
import { rpc, rpcQuieto, insQuieto, envia, escuta, naLinha, agoraS, avisaSala, gravou, parou, recracha, refazLinha, upload, shrinkImage, EXT, newId, nativo } from "./api.js";
import { copia, guarda, euSou } from "./cota.js";
import { rooms, loadRooms, naLista, leuSala } from "./chat.js";
import { limpa, rotulo } from "./sala.js";

const T = window.LooplyTeste, ms = d => Date.parse(d) || 0, iso = () => new Date(agoraS()).toISOString(), eu = () => S.me?.id, sala = c => rooms.find(r => r.id === c), membros = c => sala(c)?.members || null;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------- a caixa de cada conversa ----------
const caixas = new Map(), chave = c => euSou() + "|caixa|" + c;
export const caixa = c => { let x = caixas.get(c); if (!x) { caixas.set(c, x = { c, ms: null, soltas: [], fl: [], bl: {}, st: new Map(), en: [], h: "", hl: 0, lim: 50, fim: false, ouve: new Set(), vista: null, apagadas: new Set(), nl: false }); for (const s of saida) if (s.c === c) x.soltas.push(s.m); } return x; };
export const acha = (c, id) => { const x = caixas.get(c); return (x?.ms || x?.soltas || []).find(m => m.id === id); };
const avisa = (x, o = {}) => { for (const f of x.ouve) f(o); };
const arruma = x => { const n = agoraS(); x.ms = x.ms.filter(m => !m.expires_at || ms(m.expires_at) > n).sort((a, b) => ms(a.created_at) - ms(b.created_at)); };
const poe = (x, m) => { const l = x.ms || x.soltas, i = l.findIndex(y => y.id === m.id); i < 0 ? l.push(m) : l[i] = m; if (x.ms) arruma(x); };
const lendo = c => { const x = caixas.get(c); return Boolean(x?.vista?.()) && document.visibilityState === "visible"; };
let gt = new Map(); const guardaCaixa = x => { if (T || !x.ms) return; clearTimeout(gt.get(x.c)); gt.set(x.c, setTimeout(() => { gt.delete(x.c); guarda(chave(x.c), { ms: x.ms.filter(m => !m.indo && !m.erro).slice(-50).map(({ linha, ...m }) => m), fl: x.fl, bl: x.bl, st: [...x.st], en: x.en, jg: x.jg }); }, 600)); };

function aplica(x, r, lim) {
  const novas = r.m.map(limpa).reverse(), velhas = new Map((x.ms || x.soltas).map(m => [m.id, m])), tem = new Set();
  for (const m of novas) {
    tem.add(m.id); const v = velhas.get(m.id); if (!v) continue; // o que a linha direta já contou não volta atrás
    m.read_at ||= v.read_at; m.delivered_at ||= v.delivered_at; const a = v.chat_media?.[0], b = m.chat_media?.[0]; if (a?.url) { if (b) Object.assign(b, { url: a.url, dur: a.dur }); else m.chat_media = v.chat_media; } else if (a && !b) m.chat_media = v.chat_media; if (v.chat_sticker_messages?.length && !m.chat_sticker_messages.length) m.chat_sticker_messages = v.chat_sticker_messages; limpa(m);
  }
  const soltas = (x.ms || x.soltas).filter(m => !tem.has(m.id) && !x.apagadas.has(m.id) && (m.indo || m.erro || Date.now() - (m.linha || 0) < 15e4));
  x.ms = [...novas.filter(m => !x.apagadas.has(m.id)), ...soltas]; x.soltas = []; arruma(x); x.fim = r.m.length < lim; x.fl = r.fl || []; x.bl = r.bl || {}; x.st = new Map((r.st || []).map(s => [s.message_id, s.story_id])); x.en = r.en || []; x.nl = Boolean(r.nl); x.jg = r.jg || [];
}
// abre com a cópia do aparelho; o servidor confirma depois
export async function daCopia(c) { const x = caixa(c); if (x.ms || T) return x; const r = (await copia(chave(c)))?.v; if (!x.ms && r?.ms) { aplica(x, { m: [...r.ms].reverse(), fl: r.fl, bl: r.bl, st: r.st?.map(([m, s]) => ({ message_id: m, story_id: s })), en: r.en, jg: r.jg }, 1e9); x.fim = false; x.h = ""; avisa(x, { copia: true }); } return x; }
export function busca(c, lim = 0) {
  const x = caixa(c); if (lim > x.lim) x.lim = lim; if (x.indo) { x.denovo = true; return x.indo; }
  return x.indo = (async () => { const l = x.lim, r = await rpc("v71_sala", { p_id: c, p_lim: l, p_h: x.ms && x.hl === l && x.h ? x.h : null }); if (r === null) return "fora"; x.em = Date.now(); if (!r.m) return "igual"; aplica(x, r, l); x.h = r.h; x.hl = l; guardaCaixa(x); avisa(x); return "novo"; })().finally(() => { x.indo = null; if (x.denovo) { x.denovo = false; busca(c).catch(() => {}); } });
}

// ---------- saída ----------
let saida = []; const esperam = new Map(), filas = new Map(), SK = () => "looply.saida|" + euSou();
const gravaSaida = () => { try { const l = saida.filter(s => !s.file || s.tem).map(({ id, c, body, re, fig, raw, dur, tem, path, mid, ty, nome, tam, n, m }) => ({ id, c, body, re, fig, raw, dur, tem, path, mid, ty, nome, tam, n, em: m.created_at })); l.length ? localStorage.setItem(SK(), JSON.stringify(l)) : localStorage.removeItem(SK()); } catch {} };
const vez = (c, f) => { const p = (filas.get(c) || Promise.resolve()).then(f, f); filas.set(c, p.catch(() => {})); return p; };
const bolha = s => ({ id: s.id, conversation_id: s.c, sender_id: eu(), body: s.body, reply_to: s.re || null, created_at: s.em || iso(), chat_media: s.file || s.path ? [{ ...(s.file ? { url: URL.createObjectURL(s.file) } : {}), storage_path: s.path, mime_type: s.ty || s.file?.type || "application/octet-stream", file_name: s.nome || s.file?.name || "arquivo", byte_size: s.tam || s.file?.size || 0, dur: s.dur || 0 }] : [], chat_sticker_messages: s.fig ? [{ sticker_id: s.fig }] : [], chat_message_reactions: [], pend: true, indo: true });
// pela linha direta: chega antes de o banco saber
const sai = s => {
  const to = membros(s.c); if (!to || s.file && !s.pronto) return false;
  if (!envia({ type: "msg", c: s.c, to, m: { id: s.id, body: s.body, reply_to: s.re || null, created_at: s.m.created_at, ...(s.fig ? { fig: s.fig } : {}), ...(s.path ? { mid: [{ storage_path: s.path, mime_type: s.ty, file_name: s.nome, byte_size: s.tam, dur: s.dur || 0 }] } : {}) } })) return false;
  esperam.set(s.id, s); clearTimeout(s.t); s.t = setTimeout(() => { if (!s.chegou) refazLinha(); }, 3500); return true;
};
escuta("foi", ({ c, id, fora }) => { const s = esperam.get(id); if (!s) return; clearTimeout(s.t); s.chegou = true; s.foi = true; if (fora && !s.de2) { s.de2 = true; return recracha(); } esperam.delete(id); const m = acha(c, id); if (m?.pend) { m.pend = false; avisa(caixa(c)); avisaTelas("salas"); } });
escuta("quem", m => { if (m.cr) for (const s of [...esperam.values()]) if (s.de2) { s.chegou = false; sai(s); } });
escuta("pronta", () => { for (const s of [...esperam.values()]) if (!s.chegou) sai(s); empurra(true); });
async function sobe(s) {
  const f = s.file.type.startsWith("image/") && !s.raw ? await shrinkImage(s.file) : s.file, ty = (f.type || "application/octet-stream").split(";")[0], ext = EXT[ty] || ((s.file.name || "").split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 10) || "bin", path = `conversations/${s.c}/${s.id}/${newId()}.${ext}`;
  await upload("looply-chat", path, f.type === ty ? f : new Blob([f], { type: ty })); Object.assign(s, { path, ty, tam: f.size, nome: (s.file.name || "arquivo." + ext).slice(-180), mid: newId() }); gravaSaida();
}
const passa = (e, s) => e.message === "network" || [401, 402, 408, 425, 429].includes(e.status) || e.status >= 500 || !e.status && s.n < 6, repetida = e => e.code === "23505" || e.status === 409;
async function leva(s) {
  if (s.ind) return; s.ind = true; clearTimeout(s.rt);
  try {
    if (s.file && !s.path) await sobe(s); let r = null; const g = (t, o) => insQuieto(t, o).catch(e => { if (!repetida(e)) throw e; return null; });
    await vez(s.c, async () => {
      r = await g("chat_messages", { id: s.id, conversation_id: s.c, sender_id: eu(), body: s.path && !s.body ? rotulo(s.ty, s.nome) : s.body, reply_to: s.re || null });
      if (s.path) await g("chat_media", { id: s.mid, conversation_id: s.c, message_id: s.id, created_by: eu(), storage_path: s.path, mime_type: s.ty, byte_size: s.tam, file_name: s.nome });
      if (s.fig) await g("chat_sticker_messages", { message_id: s.id, conversation_id: s.c, sender_id: eu(), sticker_id: s.fig });
    });
    saida = saida.filter(y => y !== s); gravaSaida(); if (s.tem) guarda("arq|" + s.id, null); s.pronto = true; const x = caixa(s.c), m = acha(s.c, s.id) || s.m; if (r) Object.assign(m, { created_at: r.created_at, updated_at: r.updated_at, expires_at: r.expires_at }); m.pend = m.indo = false; m.linha = Date.now(); if (s.path && m.chat_media[0]) Object.assign(m.chat_media[0], { storage_path: s.path, mime_type: s.ty, byte_size: s.tam, file_name: s.nome }); if (x.ms) arruma(x); guardaCaixa(x); avisa(x); naLista(s.c, m, true);
    if (s.file || s.path || !s.foi && !esperam.has(s.id)) sai(s); gravou(s.c, s.id); avisaSala(s.c, naLinha()); s.ok({ ...r, id: s.id });
  } catch (e) {
    s.n++; if (passa(e, s)) { s.rt = setTimeout(() => leva(s), Math.min(60000, 900 * 2 ** Math.min(7, s.n))); gravaSaida(); return; }
    console.warn(e); saida = saida.filter(y => y !== s); gravaSaida(); esperam.delete(s.id); const m = acha(s.c, s.id); if (m) { m.pend = m.indo = false; m.erro = true; m._s = s; avisa(caixa(s.c)); } const to = membros(s.c); if (s.foi && to) envia({ type: "muda", c: s.c, to, k: "apagou", id: s.id }); toast(MSG[e.message] || "Não foi enviada", "exclamationmark_triangle"); s.erro(e);
  } finally { s.ind = false; }
}
const empurra = ja => { for (const s of saida) if (!s.ind && (ja || !s.rt)) { s.n = Math.min(s.n, 2); leva(s); } };
addEventListener("online", () => setTimeout(() => empurra(true), 300)); document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && S.me) empurra(true); });
// manda e mostra na hora; a promessa se cumpre quando o banco guardar
export function manda(c, { id = uid(), body = "", re = null, fig = null, file = null, raw = false, dur = 0 } = {}) {
  const s = { id, c, body, re, fig, file, raw, dur, n: 0 }; s.p = new Promise((ok, erro) => { s.ok = ok; s.erro = erro; }); s.p.catch(() => {}); s.m = bolha(s); saida.push(s); const x = caixa(c); poe(x, s.m);
  if (file && file.size < 25e6 && !T) { s.tem = true; guarda("arq|" + id, file); } gravaSaida(); avisa(x, { meu: true }); naLista(c, s.m, true); if (!file) sai(s); leva(s); return s;
}
export const tentaDeNovo = (c, id) => { const m = acha(c, id), s = m?._s; if (!s) return; m.erro = false; m.pend = m.indo = true; delete m._s; s.n = 0; s.foi = s.chegou = false; s.p = new Promise((ok, erro) => { s.ok = ok; s.erro = erro; }); s.p.catch(() => {}); saida.push(s); gravaSaida(); avisa(caixa(c)); if (!s.file) sai(s); leva(s); };
export const descarta = (c, id) => { const x = caixa(c), f = m => m.id !== id; if (x.ms) x.ms = x.ms.filter(f); x.soltas = x.soltas.filter(f); avisa(x); };
// o que ficou por mandar da última vez
export async function retomaSaida() {
  let l = []; try { l = JSON.parse(localStorage.getItem(SK())) || []; } catch {} if (!S.me) return;
  for (const o of l) { if (!ID.test(o.id || "") || saida.some(s => s.id === o.id)) continue; const s = { ...o }; if (o.tem && !o.path) { const a = await copia("arq|" + o.id); if (!a?.v) continue; s.file = a.v; } s.p = new Promise((ok, erro) => { s.ok = ok; s.erro = erro; }); s.p.catch(() => {}); s.m = bolha(s); saida.push(s); const x = caixa(s.c); if (!acha(s.c, s.id)) poe(x, s.m); avisa(x); leva(s); }
  gravaSaida();
}
export const esqueceCorreio = tudo => { if (tudo) try { localStorage.removeItem(SK()); } catch {} caixas.clear(); for (const s of saida) clearTimeout(s.rt); saida = []; esperam.clear(); filas.clear(); devo.clear(); for (const t of gt.values()) clearTimeout(t); gt.clear(); };

// ---------- chegada ----------
const chegam = new Set(); export const aoChegar = f => chegam.add(f);
const texto = (t, n) => typeof t === "string" ? t.slice(0, n) : "";
function confere(c, u, m) { // nada do que vem de outro aparelho entra sem conferir
  if (!m || !ID.test(m.id || "")) return null; const n = agoraS(), d = ms(m.created_at), ttl = sala(c)?.state?.ttl_seconds || 0, em = new Date(Math.abs(n - d) < 3e5 ? Math.min(d, n + 2000) : n).toISOString();
  const mid = (Array.isArray(m.mid) ? m.mid : []).slice(0, 4).filter(f => typeof f?.storage_path === "string" && f.storage_path.startsWith(`conversations/${c}/${m.id}/`) && /^[a-z]+\/[a-z0-9.+-]{1,100}$/.test(f.mime_type || "")).map(f => ({ storage_path: f.storage_path.slice(0, 300), mime_type: f.mime_type, file_name: texto(f.file_name, 180) || "arquivo", byte_size: Number(f.byte_size) || 0, dur: Number(f.dur) || 0 })), fig = typeof m.fig === "string" && m.fig.length < 200 ? [{ sticker_id: m.fig }] : [], body = texto(m.body, 12000); if (!body && !mid.length && !fig.length) return null;
  return limpa({ id: m.id, conversation_id: c, sender_id: u, body, reply_to: ID.test(m.reply_to || "") ? m.reply_to : null, created_at: em, ...(ttl ? { expires_at: new Date(ms(em) + ttl * 1000).toISOString() } : {}), chat_media: mid, chat_sticker_messages: fig, chat_message_reactions: [], linha: Date.now() });
}
const daCasa = (c, u) => { const r = sala(c); return Boolean(r && r.members.includes(u) && (u === eu() || r.kind === "group" || !r.barra)); };
escuta("msg", async ({ c, u, m }) => {
  if (!S.me || !ID.test(c || "")) return; if (!sala(c) || !sala(c).members.includes(u)) await loadRooms().catch(() => {}); if (!daCasa(c, u)) return; parou(c, u);
  const x = caixa(c), n = confere(c, u, m); if (!n || x.apagadas.has(n.id)) return; const ja = acha(c, n.id); if (ja) { if (ja.chat_media?.length || !n.chat_media.length) return recibo(c, [n.id], lendo(c)); ja.chat_media = n.chat_media; limpa(ja); avisa(x); return; }
  poe(x, n); guardaCaixa(x); if (u === eu()) { avisa(x); return naLista(c, n, true); }
  const l = lendo(c); if (l) { n.read_at = iso(); leuSala(c); } recibo(c, [n.id], l, n.created_at); devo.set(c, { l, em: Date.now() }); avisa(x, { chegou: true }); naLista(c, n, l); setTimeout(() => devo.has(c) && Date.now() - devo.get(c).em > 7500 && marca(c), 8000); for (const f of chegam) f(c, n, l);
});
const recibo = (c, ids, l, ate = "") => { const to = membros(c); if (to) envia({ type: "recibo", c, to, l: l ? 1 : 0, ids, ate }); };
escuta("recibo", ({ c, u, l, ate, ids = [] }) => {
  if (!daCasa(c, u) || u === eu()) return; const x = caixas.get(c), t = ms(ate) + 1500, s = new Set(ids), h = iso(); let mudou = false; const f = m => { if (!m || m.sender_id !== eu() || !(s.has(m.id) || t > 2000 && ms(m.created_at) <= t)) return; if (!m.delivered_at) { m.delivered_at = h; mudou = true; } if (l && !m.read_at) { m.read_at = h; mudou = true; } };
  (x?.ms || x?.soltas || []).forEach(f); const r = sala(c); if (r?.last) f(r.last); if (mudou) { if (x) { guardaCaixa(x); avisa(x); } avisaTelas("salas"); }
});
// quando o banco já guardou o que chegou, ele também fica sabendo que foi entregue ou lido
const devo = new Map(); let et = 0; const entregues = new Set();
const marca = c => { const d = devo.get(c); devo.delete(c); if (d?.l || lendo(c)) return lidaNoBanco(c); entregues.add(c); clearTimeout(et); et = setTimeout(() => { const l = [...entregues].splice(0, 50); entregues.clear(); if (l.length && S.me) rpcQuieto("mark_conversations_delivered", { p_conversation_ids: l }).then(() => l.forEach(i => avisaSala(i, true))).catch(() => {}); }, 2500); };
const lt = new Map(); const lidaNoBanco = c => { entregues.delete(c); clearTimeout(lt.get(c)); lt.set(c, setTimeout(() => { lt.delete(c); if (S.me) rpcQuieto("mark_conversation_read", { p_conversation_id: c }).then(() => avisaSala(c, naLinha())).catch(() => {}); }, 700)); };
escuta("gravou", async ({ c, u, id }) => {
  if (!S.me || !ID.test(c || "") || !ID.test(id || "")) return; if (!sala(c)?.members.includes(u)) await loadRooms().catch(() => {}); if (!daCasa(c, u)) return; const x = caixa(c); if (u === eu()) return acha(c, id) || x.apagadas.has(id) ? null : busca(c).then(() => { const m = acha(c, id); if (m) naLista(c, m, true); }).catch(() => {}); if (acha(c, id) || x.apagadas.has(id)) return marca(c);
  // veio de quem está sem a linha direta: só o aviso chegou, o texto está no banco
  await busca(c).catch(() => {}); const m = acha(c, id); if (!m || m.sender_id !== u) return; parou(c, u); const l = lendo(c); if (l) { m.read_at ||= iso(); leuSala(c); } recibo(c, [id], l, m.created_at); naLista(c, m, l); avisa(x, { chegou: true }); for (const f of chegam) f(c, m, l); devo.set(c, { l, em: Date.now() }); marca(c);
});
// a conversa está na tela: tudo que chegou foi visto
export function leu(c) {
  const x = caixa(c), r = sala(c), novas = (x.ms || []).filter(m => m.sender_id !== eu() && !m.read_at), havia = novas.length || r?.unread || x.nl; if (!havia) return; const h = iso(); novas.forEach(m => { m.read_at = h; }); leuSala(c); nativo("lido", { c }); if (novas.length) recibo(c, novas.slice(-80).map(m => m.id), true, x.ms.at(-1).created_at); x.nl = false; if (!devo.has(c)) lidaNoBanco(c); else devo.get(c).l = true;
}
// reação, edição, voto e mensagem apagada
export const conta = (c, k, id, v) => { const to = membros(c); return to ? envia({ type: "muda", c, to, k, id, v }) : false; };
export const reagiu = (m, u, e) => { m.chat_message_reactions = [...(m.chat_message_reactions || []).filter(r => r.user_id !== u), ...(e ? [{ user_id: u, emoji: e }] : [])]; };
escuta("muda", async ({ c, u, k, id, v }) => {
  if (k === "membros") { recracha(); await loadRooms().catch(() => {}); return avisaTelas("chat"); } if (!daCasa(c, u)) return; const x = caixas.get(c), m = acha(c, id);
  if (k === "apagou") { if (m && m.sender_id !== u) return; const l = x || caixa(c); l.apagadas.add(id); if (l.ms) l.ms = l.ms.filter(y => y.id !== id); l.soltas = l.soltas.filter(y => y.id !== id); guardaCaixa(l); avisa(l); if (sala(c)?.last?.id === id) loadRooms().catch(() => {}); return; }
  if (!m) return; if (k === "reacao") reagiu(m, u, typeof v === "string" && v.length < 24 ? v : null); else if (k === "editou") { if (m.sender_id !== u || typeof v !== "string") return; m.body = v; m.updated_at = iso(); const r = sala(c); if (r?.last?.id === id) { r.last.body = v; avisaTelas("salas"); } } else if (k === "voto") x.en = [...x.en.filter(p => !(p.message_id === id && p.user_id === u)), ...(Number(v) >= 0 ? [{ message_id: id, user_id: u, option_index: Number(v) }] : [])]; guardaCaixa(x); avisa(x);
});
if (T) T.correio = { caixa, get saida() { return saida; } };
