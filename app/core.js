// Base do aplicativo: desenho de telas, navegação em pilha, folhas, menus e gestos.
import { ICONS } from "./icones.js";
ICONS.recolhe = '<path fill-rule="evenodd" d="M13 12h30a7 7 0 0 1 7 7v18a7 7 0 0 1-7 7H13a7 7 0 0 1-7-7V19a7 7 0 0 1 7-7zm0 3.800a3.200 3.200 0 0 0-3.200 3.200v18a3.200 3.200 0 0 0 3.200 3.200h30a3.200 3.200 0 0 0 3.200-3.200V19a3.200 3.200 0 0 0-3.200-3.200z"/><rect x="27" y="27" width="15.500" height="9.500" rx="2.500"/>';
export const BASE = new URL("./", import.meta.url).href;
export const S = { feat: {},  me: null, admin: false, people: new Map(), tab: "inicio" };
export const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
export const uid = () => crypto.randomUUID(), wait = ms => new Promise(r => setTimeout(r, ms)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, wide = () => innerWidth >= 900;
export const EASE = "cubic-bezier(.32,.72,0,1)", SPRING = "cubic-bezier(.34,1.45,.5,1)";
export const buzz = (n = 8) => { try { navigator.vibrate?.(n); } catch {} };

// ---------- texto seguro ----------
const M = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = v => String(v ?? "").replace(/[&<>"']/g, c => M[c]);
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = s => new Safe(s);
const flat = v => v == null || v === false || v === true ? "" : v instanceof Safe ? v.s : Array.isArray(v) ? v.map(flat).join("") : esc(v);
export const h = (t, ...v) => new Safe(t.reduce((o, s, i) => o + s + (i < v.length ? flat(v[i]) : ""), ""));
export const ic = (n, c = "") => (n && !ICONS[n] && console.warn("ícone", n), raw(`<svg class="ic ${c}" viewBox="0 0 56 56" aria-hidden="true">${ICONS[n] || ""}</svg>`));
export const node = v => { const t = document.createElement("template"); t.innerHTML = String(v).trim(); return t.content.firstElementChild; };

// ---------- desenho com reaproveitamento (não pisca, não perde rolagem nem foco) ----------
const same = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName;
function sync(a, b) {
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  if (a.dataset.keep !== undefined && a.dataset.keep === b.dataset.keep) return;
  const src = a.dataset.m && a.dataset.m === b.dataset.m;
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && !(src && (name === "src" || name === "data-ok")) && name !== "data-on") a.removeAttribute(name);
  if (a.nodeName === "INPUT" || a.nodeName === "TEXTAREA") { if (a !== document.activeElement && b.hasAttribute("value")) a.value = b.getAttribute("value"); if (a.type === "checkbox") a.checked = b.hasAttribute("checked"); return; }
  if (a.nodeName === "SELECT" && a === document.activeElement) return;
  morph(a, b);
}
function morph(a, b) {
  const keys = new Map(); for (const c of a.children) if (c.dataset.k) keys.set(c.dataset.k, c);
  let x = a.firstChild;
  for (const n of [...b.childNodes]) {
    const k = n.nodeType === 1 ? n.dataset.k : ""; let m = null;
    if (k) { m = keys.get(k) || null; if (m && !same(m, n)) m = null; } else if (x && same(x, n) && !(x.nodeType === 1 && x.dataset.k)) m = x;
    if (m) { if (m === x) x = x.nextSibling; else a.insertBefore(m, x); sync(m, n); } else a.insertBefore(n, x);
  }
  while (x) { const y = x.nextSibling; x.remove(); x = y; }
}
export function paint(el, v) { const t = document.createElement("template"); t.innerHTML = flat(v); morph(el, t.content); media(el); return el; }

// ---------- mídia assinada ----------
// Cada arquivo tem um endereço com validade. Vencido (ou recusado), é pedido de novo sem a pessoa perceber.
let signer = null; const urls = new Map(), MEIA = 18e5; export const setSigner = f => { signer = f; };
const frag = m => { const i = m.indexOf("#"); return i < 0 || m.endsWith("#mini") ? [m, ""] : [m.slice(0, i), m.slice(i)]; }, mini = m => m.endsWith("#mini"), vale = x => x && x.u && x.ate > Date.now();
export const cached = m => { if (m.startsWith("blob|")) return m.slice(5); const [k, f] = frag(m), x = urls.get(k); return vale(x) ? x.u + f : ""; };
// modo 1: o endereço direto do armazenamento; modo 2: um endereço novo
export const link = async (m, modo) => { if (!m) return ""; if (m.startsWith("blob|")) return m.slice(5); const [k, f] = frag(m); let x = urls.get(k); if (modo && x && !x.p) { urls.delete(k); x = null; } if (!vale(x) && !x?.p) { const [b, ...p] = (mini(k) ? k.slice(0, -5) : k).split("|"); x = { p: Promise.resolve(signer(b, p.join("|"), mini(k), modo)) }; urls.set(k, x); try { const r = await x.p; x.u = r?.u ?? r; x.ate = r?.ate || Date.now() + MEIA * 40; x.em = Date.now(); } catch (e) { urls.delete(k); throw e; } finally { x.p = null; } } else if (x.p) await x.p; return x.u + f; };
export const forget = m => urls.delete(frag(m)[0]);
function carrega(e) {
  const m = e.dataset.m, tag = /^(IMG|VIDEO|AUDIO)$/.test(e.nodeName), off = () => e.classList.add("off");
  // nas grades o vídeo mostra só a capa; o arquivo só é buscado quando a pessoa abre
  const c = e.dataset.capa; if (c && !e._semCapa) { if (e.getAttribute("src")) e.removeAttribute("src"); link(c).then(u => { if (e.dataset.capa === c) e.poster = u; }).catch(() => { e._semCapa = true; if (e.dataset.capa === c) carrega(e); }); return; }
  const cheia = () => { if (mini(m) && !e._cheia) { e._cheia = true; link(m.slice(0, -5)).then(x => { if (e.dataset.m === m) e.src = x; }).catch(off); } else off(); };
  const put = u => { if (e.dataset.m !== m || !u) return; if (!tag) { e.style.backgroundImage = `url("${u}")`; return; }
    e.onerror = () => { if (e.dataset.m !== m) return; const n = e._vez = (e._vez || 0) + 1; if (m.startsWith("blob|") || n > (mini(m) ? 1 : 2)) return cheia(); const t = e.currentTime || 0; setTimeout(() => link(m, n).then(y => { if (e.dataset.m !== m) return; e.src = y; if (t) e.currentTime = t; }).catch(cheia), 350); }; e.src = u; };
  const u = cached(m); if (u) put(u); else link(m).then(put).catch(cheia);
}
// listas longas (figurinhas): só busca o que está perto de aparecer
const olhos = new WeakMap(); function perto(e) { const r = e.closest("[data-rola],.scroll"); if (!r || !window.IntersectionObserver) return carrega(e); let o = olhos.get(r); if (!o) olhos.set(r, o = new IntersectionObserver(l => { for (const x of l) if (x.isIntersecting) { o.unobserve(x.target); carrega(x.target); } }, { root: r, rootMargin: "420px 0px" })); o.observe(e); }
let vozes = null; export const setVozes = f => { vozes = f; };
export function media(el) { if (vozes) for (const e of $$("[data-dur]:not([data-med])", el)) { e.dataset.med = ""; vozes(e); } for (const e of $$("[data-m]:not([data-ok])", el)) { e.dataset.ok = ""; e._cheia = e._semCapa = false; e._vez = 0; e.dataset.ver !== undefined ? perto(e) : carrega(e); } }

// ---------- ações por toque ----------
const G = {}; export const acts = o => Object.assign(G, o); export const own = (el, o) => { el._acts = { ...el._acts, ...o }; };
const find = (el, n) => { for (let e = el; e; e = e.parentElement) if (e._acts?.[n]) return e._acts[n]; return G[n]; };
export const run = (attr, el, e) => { const [n, ...r] = attr.split(":"); const f = find(el, n); if (f) Promise.resolve(f(r.join(":"), el, e)).catch(oops); };
export const oops = e => { console.warn(e); toast(MSG[e?.message] || (/fetch|network/i.test(e?.message) ? "Sem conexão" : "Não deu certo"), "exclamationmark_triangle"); };
export const MSG = { username_taken: "Esse @ já existe", username_locked: "Você trocou o @ há pouco tempo", username_invalid: "Use letras, números, ponto ou _", invite_invalid: "Convite inválido", password_short: "Senha com 8 letras ou mais", name_required: "Escreva o nome", grande: "Arquivo grande demais", file_not_allowed: "Este tipo de arquivo não vai", envio: "O envio falhou", network: "Sem conexão", invites_disabled: "Convites pausados", conversation_blocked: "Conversa bloqueada", message_blocked_by_word_filter: "Mensagem não permitida" };
let mute = 0; export const semToque = (ms = 350) => { mute = Date.now() + ms; }; // depois de arrastar, o clique que sobra não vale
// o segundo toque de um toque duplo não pode cair no que acabou de abrir, nem no que estava por baixo do que acabou de fechar
let mexeu = 0, toque = { x: -99, y: -99, t: -9999 }; const sobra = e => { const t = performance.now(), v = t - toque.t < 380 && Math.hypot(e.clientX - toque.x, e.clientY - toque.y) < 26 && mexeu >= toque.t && (e.clientX || e.clientY); if (!v) toque = { x: e.clientX, y: e.clientY, t }; return v; };
document.addEventListener("click", e => { if (Date.now() < mute || e.detail && sobra(e)) { e.preventDefault(); e.stopPropagation(); return; } const b = e.target.closest?.("[data-a]"); if (b && !b.disabled) { run(b.dataset.a, b, e); } }, true);
document.addEventListener("submit", e => { const f = e.target.closest("[data-s]"); if (f) { e.preventDefault(); run(f.dataset.s, f, e); } });
document.addEventListener("input", e => { const f = e.target.closest?.("[data-i]"); if (f) run(f.dataset.i, f, e); });
document.addEventListener("change", e => { const f = e.target.closest?.("[data-c]"); if (f) run(f.dataset.c, f, e); });
let press = null, longo = null; const stopPress = () => { clearTimeout(press?.t); press = null; };
document.addEventListener("pointerdown", e => {
  // um toque novo sempre vale; só o clique que sobra do "segurar" é ignorado
  mute = 0; longo = null; const b = e.target.closest?.("[data-l]"); stopPress(); if (!b || e.button) return; const p = press = { x: e.clientX, y: e.clientY, em: e.timeStamp, ini: performance.now(), alvo: e.target };
  const vai = () => { if (press !== p) return; press = null; mute = Date.now() + 700; buzz(12); const antes = top(); run(b.dataset.l, b, e); longo = { ...p, abriu: top() !== antes ? top() : null }; };
  // com o aparelho ocupado, o dedo pode já ter saído e o aviso ainda estar na fila: dá tempo de ele chegar
  p.t = setTimeout(() => { p.t = setTimeout(vai, performance.now() - p.ini > 420 || p.ini - p.em > 60 ? 160 : 16); }, 345);
});
document.addEventListener("pointerup", e => { // toque curto que chegou atrasado: desfaz o "segurar" e faz o que o toque faria
  const q = longo; longo = null; if (!q?.abriu || e.timeStamp - q.em > 300 || top() !== q.abriu) return; mute = Date.now() + 350; close(q.abriu); const a = q.alvo.closest?.("[data-a]"); if (a?.isConnected && !a.disabled) run(a.dataset.a, a, e);
}, true);
document.addEventListener("pointermove", e => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 9) stopPress(); });
for (const n of ["pointerup", "pointercancel", "scroll"]) document.addEventListener(n, stopPress, true);
document.addEventListener("contextmenu", e => { const b = e.target.closest?.("[data-l]"); if (b) { e.preventDefault(); if (e.pointerType === "mouse" || (!press && Date.now() > mute)) { stopPress(); mute = Date.now() + 300; run(b.dataset.l, b, e); } } else if (e.target.closest?.("img,video,.nosel")) e.preventDefault(); });

// ---------- pilha de telas ligada ao botão voltar ----------
const layers = []; let free = 0, timer = 0, pend = false; const later = [];
history.replaceState({ n: 0 }, "");
function open(l) { mexeu = performance.now(); layers.push(l); const n = layers.length; if (free) { free--; history.replaceState({ n }, ""); } else if (pend) later.push(() => history.pushState({ n }, "")); else history.pushState({ n }, ""); return l; }
export const layer = l => open(l);
const devolve = k => { free += k; clearTimeout(timer); timer = setTimeout(() => { if (free) { const n = free; free = 0; pend = true; history.go(-n); } }, 0); };
export function close(l) { const i = l ? layers.indexOf(l) : layers.length - 1; if (i < 0) return; mexeu = performance.now(); const out = layers.splice(i); out.reverse().forEach(x => x.hide()); devolve(out.length); settle(); }
// tira só esta camada e deixa as de cima abertas
export function solta(l) { const i = layers.indexOf(l); if (i < 0) return; layers.splice(i, 1); l.hide?.(); devolve(1); settle(); }
// voltar em qualquer outra aba leva ao início antes de sair do aplicativo
let naAba = false, sozinho = false, bt = 0; const ajusta = () => { clearTimeout(bt); bt = setTimeout(() => { if (layers.length || free || pend || !S.tab) return; const quer = S.tab !== "inicio"; if (quer === naAba) return; naAba = quer; if (quer) history.pushState({ n: 0, aba: 1 }, ""); else { sozinho = pend = true; history.back(); } }, 120); };
// voltar (gesto, botão, Esc, X, tocar fora ou arrastar) pergunta antes de jogar fora o que ficou por terminar
let perguntando = false; export const sai = async l => { if (!l) return; if (!l.sujo?.()) return close(l); if (perguntando) return; perguntando = true; try { if (await ask({ title: l.perde || "Descartar?", ok: "Descartar", red: true })) close(l); } finally { perguntando = false; } };
// um endereço interno (#/…), aberto por um aviso ou por um link, cria um degrau no histórico que não leva a nada: ele é pulado sozinho
const degrau = () => { if (pend) return; sozinho = pend = true; history.back(); }; export const limpaDegrau = () => setTimeout(() => { if (history.state?.pula && !layers.length) degrau(); }, 500);
addEventListener("popstate", e => {
  const st = e.state, n = st?.n || 0; if (!st && location.hash.startsWith("#/")) { history.replaceState({ n: layers.length, pula: 1, aba: naAba ? 1 : 0 }, ""); return; }
  pend = false; if (sozinho || later.length) { sozinho = false; later.splice(0).forEach(f => f()); if (st?.pula && !layers.length && !n) degrau(); else ajusta(); return; }
  if (!layers.length && naAba && !n && !st?.aba) { naAba = false; openTab("inicio"); if (st?.pula) degrau(); return; }
  if (layers.length > n && !st?.x) { while (layers.length > n) { const l = layers.at(-1), preso = l.guard && !l.guard(); if (preso || l.sujo?.()) { history.pushState({ n: layers.length }, ""); if (!preso) sai(l); return; } layers.pop().hide(); mexeu = performance.now(); } settle(); }
  if (st?.pula && layers.length === n) degrau(); ajusta();
});
export const back = () => { if (layers.length) sai(layers.at(-1)); }; export const closeAll = () => { if (layers.length) close(layers[0]); };
export const top = () => layers.at(-1);
const screens = () => layers.filter(l => l.kind === "screen"); export const telas = () => screens();
function settle() { const s = screens(); document.body.classList.toggle("deep", s.length > 0); document.body.classList.toggle("dark-top", Boolean(s.at(-1)?.dark)); s.forEach((l, i) => l.el.classList.toggle("under", i < s.length - 1)); $("#tabs")?.classList.toggle("under", s.length > 0 && !wide()); layers.filter(l => l.kind === "screen").at(-1)?.show?.(); if (!s.length) tabs[S.tab]?.show?.(); ajusta(); }
const V = {}; export const view = (n, f, o = {}) => { V[n] = { f, o }; };
// toque duplo no mesmo botão: a segunda tela, folha ou pergunta igual não abre por cima da primeira
const igual = (k, s) => { const t = layers.at(-1); return t?.kind === k && t.sinal === s && performance.now() - t.em < 600 ? t : null; }, resumo = p => Object.entries(p).map(([k, v]) => k + ":" + (v && typeof v === "object" ? v.id || "" : v)).join();
export function go(n, p = {}, opt = {}) {
  const sinal = n + "|" + resumo(p), ja = igual("screen", sinal); if (ja) return ja;
  const { f, o } = V[n], el = node(`<section class="screen ${o.cls || ""}" data-view="${n}"></section>`), l = { kind: "screen", el, dark: o.dark, name: n, p, offs: [], sinal, em: performance.now() };
  const ctx = context(l); l.hide = () => { l.offs.forEach(x => x()); el.inert = true; const a = !calm && el.animate(o.up ? [{ transform: "none" }, { transform: "translateY(100%)" }] : o.fade ? [{ opacity: 1 }, { opacity: 0 }] : [{ transform: `translateX(${l.dx || 0}px)` }, { transform: "translateX(100%)" }], { duration: o.fade ? 180 : 360, easing: EASE, fill: "forwards" }); if (a) a.finished.finally(() => el.remove()); else el.remove(); };
  $(layers.at(-1)?.kind === "sheet" && o.cls === "viewer" ? "#over" : "#stack").append(el); const r = f(el, p, ctx); if (r?.show) l.show = r.show; if (r?.guard) l.guard = r.guard; if (r?.sujo) l.sujo = r.sujo; open(l);
  if (!calm && !opt.still) el.animate(o.up ? [{ transform: "translateY(100%)" }, { transform: "none" }] : o.fade ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: "translateX(100%)" }, { transform: "none" }], { duration: o.fade ? 200 : 420, easing: EASE });
  settle(); if (!o.up && !o.fade) edge(l); return l;
}
function context(l) { const alive = () => l.kind === "tab" ? S.tab === l.name && !screens().length || wide() && S.tab === l.name : screens().at(-1) === l; const c = { layer: l, alive, off: f => l.offs.push(f), close: () => close(l), live(fn, ...g) { let t = 0, dirty = false; const go = () => { if (!alive()) { dirty = true; return; } dirty = false; clearTimeout(t); t = setTimeout(() => Promise.resolve(fn()).catch(e => console.warn(e)), 40); }; const s = l.show; l.offs.push(onChange(go, ...g)); l.wake = () => dirty && go(); l.show = () => { s?.(); if (dirty) go(); }; } }; return c; }
function edge(l) { // arrastar da borda para voltar
  const el = l.el; let x0 = null, w = 1; const under = () => screens().length > 1 ? screens().at(-2).el : $("#tabs");
  el.addEventListener("pointerdown", e => { if (e.clientX - el.getBoundingClientRect().left < 22 && e.pointerType !== "mouse") { x0 = e.clientX; w = el.offsetWidth; el.setPointerCapture(e.pointerId); } });
  el.addEventListener("pointermove", e => { if (x0 === null) return; l.dx = Math.max(0, e.clientX - x0); el.style.transform = `translateX(${l.dx}px)`; const u = under(); if (u) { u.style.transition = "none"; u.style.transform = `translateX(${-24 * (1 - l.dx / w)}%)`; } });
  const end = e => { if (x0 === null) return; const v = l.dx || 0; x0 = null; const u = under(); if (u) { u.style.transition = ""; u.style.transform = ""; } el.style.transform = ""; if (v > w * .33 && !l.sujo?.()) close(l); else { if (v > w * .33) sai(l); if (v) el.animate([{ transform: `translateX(${v}px)` }, { transform: "none" }], { duration: 260, easing: EASE }); l.dx = 0; } };
  el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
}

// ---------- abas ----------
export const tabs = {}; export const tab = (n, f) => { V["tab:" + n] = f; };
export function openTab(n) {
  if (layers.length) closeAll(); const first = !tabs[n];
  if (S.tab === n && !first) { const sc = $(".scroll", tabs[n].el) || tabs[n].el; sc.scrollTo({ top: 0, behavior: "smooth" }); return; }
  const old = tabs[S.tab]; S.tab = n; document.body.dataset.tab = n;
  if (first) { const el = node(`<section class="tab" data-view="${n}"></section>`), l = { kind: "tab", el, name: n, offs: [] }; tabs[n] = l; $("#tabs").append(el); const r = V["tab:" + n](el, context(l)); if (r?.show) { const w = l.show; l.show = () => { w?.(); r.show(); }; } if (r?.hide) l.leave = r.hide; }
  if (old && old !== tabs[n]) { old.leave?.(); old.el.hidden = true; } const t = tabs[n]; t.el.hidden = false; if (!first) t.show?.();
  if (!calm) t.el.animate([{ opacity: 0, transform: "scale(.985)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: EASE });
  $$("[data-tab]").forEach(b => b.setAttribute("aria-current", String(b.dataset.tab === n))); dispatchEvent(new CustomEvent("looply:tab", { detail: n })); ajusta();
}
export const resetTabs = () => { for (const k in tabs) { tabs[k].offs.forEach(f => f()); tabs[k].el.remove(); delete tabs[k]; } };

// ---------- mudanças ao vivo ----------
// Cada tela diz de quais assuntos depende; só ela recarrega quando um deles muda. Sem assunto, vale para tudo.
const subs = new Set(); export const onChange = (f, ...g) => { const x = [f, g]; subs.add(x); return () => subs.delete(x); };
let quais = null, mt = 0; export const avisaTelas = (...g) => { quais = !g.length || quais === "tudo" ? "tudo" : new Set([...(quais || []), ...g]); clearTimeout(mt); mt = setTimeout(() => { const q = quais; quais = null; for (const [f, gs] of [...subs]) if (q === "tudo" || !gs.length || gs.some(x => q.has(x))) f(q); }, 16); };
let ponte = null; export const setPonte = f => { ponte = f; };
export const changed = (...g) => ponte ? ponte(...g) : avisaTelas(...g);
let ct = 0; addEventListener("looply:mudou", () => { clearTimeout(ct); ct = setTimeout(avisaTelas, 30); });

// ---------- folha inferior ----------
export function sheet(content, o = {}) {
  const sinal = (o.title ?? "") + "|" + (o.cls || "") + "|" + (typeof content === "string" ? content.length : 1), ja = igual("sheet", sinal); if (ja) return ja;
  const wrap = node(`<div class="veil ${o.cls || ""}"><div class="sheet ${o.full ? "full" : ""}" role="dialog" aria-modal="true"><div class="grab"><i></i></div>${o.title !== undefined ? `<header class="sheet-h"><h2>${esc(o.title)}</h2>${o.done ? `<button class="pill" data-a="sheet-done">${esc(o.done)}</button>` : `<button class="round sm" data-a="sheet-x" aria-label="Fechar">${ic("xmark")}</button>`}</header>` : ""}<div class="sheet-b scroll"></div></div></div>`);
  const box = $(".sheet", wrap), body = $(".sheet-b", wrap), l = { kind: "sheet", el: wrap, body, offs: [], sujo: o.sujo, sinal, em: performance.now() };
  l.paint = v => paint(body, typeof v === "function" ? v() : v); l.close = () => close(l); own(wrap, { "sheet-x": () => sai(l), "sheet-done": () => o.onDone ? o.onDone(l) : close(l), ...(o.acts || {}) });
  l.hide = () => { l.offs.forEach(f => f()); o.onClose?.(); wrap.style.pointerEvents = "none"; wrap.inert = true; if (calm) return wrap.remove(); wrap.animate([{ backgroundColor: getComputedStyle(wrap).backgroundColor }, { backgroundColor: "transparent" }], { duration: 260, fill: "forwards" }); box.animate([{ transform: getComputedStyle(box).transform === "none" ? "translateY(0)" : getComputedStyle(box).transform }, { transform: wide() ? "translateY(30px) scale(.97)" : "translateY(105%)", opacity: wide() ? 0 : 1 }], { duration: 300, easing: EASE, fill: "forwards" }).finished.finally(() => wrap.remove()); };
  $("#over").append(wrap); if (content) l.paint(content); open(l); wrap.addEventListener("click", e => { if (e.target === wrap && performance.now() - l.em > 350) sai(l); });
  if (!calm) { wrap.animate([{ backgroundColor: "transparent" }, {}], { duration: 260 }); box.animate([{ transform: wide() ? "translateY(30px) scale(.97)" : "translateY(100%)", opacity: wide() ? 0 : 1 }, { transform: "none", opacity: 1 }], { duration: 420, easing: EASE }); }
  let y0 = null, d = 0, t0 = 0; box.addEventListener("pointerdown", e => { if (e.pointerType === "mouse" && !e.target.closest(".grab")) return; if (e.target.closest(".grab,.sheet-h") && !e.target.closest("button")) { y0 = e.clientY; t0 = Date.now(); box.setPointerCapture(e.pointerId); } });
  box.addEventListener("pointermove", e => { if (y0 === null) return; d = Math.max(0, e.clientY - y0); box.style.transform = `translateY(${d}px)`; });
  const end = () => { if (y0 === null) return; y0 = null; const larga = d > 110 || d / Math.max(1, Date.now() - t0) > .6 && d > 30; if (larga && !l.sujo?.()) close(l); else { if (larga) sai(l); box.style.transform = ""; if (d) box.animate([{ transform: `translateY(${d}px)` }, { transform: "none" }], { duration: 260, easing: EASE }); } d = 0; }; box.addEventListener("pointerup", end); box.addEventListener("pointercancel", end);
  return l;
}

// ---------- menu que nasce do toque ----------
export function menu(from, items, o = {}) {
  items = items.filter(Boolean); const r = from.getBoundingClientRect(), wrap = node(`<div class="veil menu-veil ${o.lift ? "lift" : ""} ${!o.lift && from.closest(".escuro,.camera,.story,.viewer,.call") ? "escuro" : ""}"></div>`), box = node(`<div class="menu glass" role="menu">${items.map((x, i) => x === "-" ? "<hr>" : `<button role="menuitem" class="${x.red ? "red" : ""}" data-n="${i}"><span>${esc(x.t)}</span>${ic(x.i || "")}</button>`).join("")}</div>`), l = { kind: "menu", el: wrap, em: performance.now() };
  let ghost = null; if (o.lift) { ghost = from.cloneNode(true); ghost.classList.add("ghost"); ghost.style.cssText += `;position:fixed;margin:0;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${Math.min(r.height, innerHeight * .55)}px;overflow:hidden`; const casca = node(`<div class="${esc(from.parentElement?.className || "")}" style="display:contents!important"></div>`); casca.append(ghost); wrap.append(casca); from.style.visibility = "hidden"; }
  let bar = null; if (o.react) { bar = node(`<div class="reacts glass">${[...new Set([...(o.mine && !o.react.includes(o.mine) ? [o.mine] : []), ...o.react])].map(e => `<button data-e="${e}" class="${e === o.mine ? "on" : ""}">${e}</button>`).join("")}${o.maisReact ? `<button data-mais aria-label="Outro emoji">${ic("plus")}</button>` : ""}</div>`); bar.addEventListener("click", e => { if (e.target.closest("[data-mais]")) { buzz(); close(l); return setTimeout(o.maisReact, 60); } const b = e.target.closest("[data-e]"); if (b) { buzz(); close(l); o.onReact(b.dataset.e); } }); wrap.append(bar); }
  box.addEventListener("click", e => { const b = e.target.closest("[data-n]"); if (b) { close(l); Promise.resolve(items[b.dataset.n].f?.()).catch(oops); } }); wrap.addEventListener("click", e => { if ((e.target === wrap || e.target.closest(".ghost")) && performance.now() - l.em > 300) close(l); }); wrap.append(box); $("#over").append(wrap);
  const bh = box.offsetHeight, bw = box.offsetWidth, pad = 10; let gy = r.top, gh = ghost ? Math.min(r.height, innerHeight * .55) : r.height, need = gh + bh + (bar ? 62 : 0) + 24;
  if (ghost) { gy = clamp(r.top, (bar ? 72 : 14), Math.max(bar ? 72 : 14, innerHeight - need + (bar ? 62 : 0) - 14)); requestAnimationFrame(() => { ghost.style.transition = `transform .36s ${EASE}`; ghost.style.transform = `translateY(${gy - r.top}px) scale(1.02)`; }); }
  const right = r.left + r.width / 2 > innerWidth / 2, below = ghost || r.bottom + bh + 12 < innerHeight || r.top < bh + 20; const left = clamp(right ? r.right - bw : r.left, pad, innerWidth - bw - pad);
  box.style.left = left + "px"; box.style.top = (ghost ? gy + gh + 10 : below ? r.bottom + 8 : r.top - bh - 8) + "px"; box.style.transformOrigin = `${right ? "90%" : "10%"} ${below ? "0%" : "100%"}`; if (bar) { bar.style.top = gy - 58 + "px"; bar.style.left = clamp(right ? r.right - bar.offsetWidth : r.left, pad, innerWidth - bar.offsetWidth - pad) + "px"; bar.style.transformOrigin = right ? "90% 100%" : "10% 100%"; }
  if (!calm) { wrap.animate([{ opacity: 0 }, { opacity: 1 }], 160); for (const b of [box, bar]) b?.animate([{ transform: "scale(.4)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 320, easing: SPRING }); }
  l.hide = () => { wrap.style.pointerEvents = "none"; wrap.inert = true; if (ghost) { ghost.style.transform = "none"; setTimeout(() => { from.style.visibility = ""; wrap.remove(); }, calm ? 0 : 230); } else setTimeout(() => wrap.remove(), calm ? 0 : 170); if (!calm) for (const b of [box, bar]) b?.animate([{ transform: "none", opacity: 1 }, { transform: "scale(.6)", opacity: 0 }], { duration: 170, easing: "ease-in", fill: "forwards" }); };
  return open(l);
}
// ---------- alerta ----------
// vazio: deixa salvar sem nada escrito (apagar uma legenda, um apelido)
export const ask = ({ title, text = "", ok = "OK", red = false, input = null, cancel = "Cancelar", type = "text", value = "", vazio = false }) => new Promise(done => {
  if (igual("alert", title)) return done(null);
  const wrap = node(`<div class="veil alert-veil"><form class="alert glass solid" role="alertdialog"><h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ""}${input !== null ? `<input class="field" type="${type}" placeholder="${esc(input)}" value="${esc(value)}" autocomplete="off">` : ""}<div>${cancel ? `<button type="button">${esc(cancel)}</button>` : ""}<button class="b ${red ? "red" : ""}">${esc(ok)}</button></div></form></div>`), l = { kind: "alert", el: wrap, sinal: title, em: performance.now() }; let out = null;
  l.hide = () => { wrap.remove(); done(out); }; $("form", wrap).addEventListener("submit", e => { e.preventDefault(); out = input !== null ? $("input", wrap).value.trim() : true; if (input !== null && !out && !vazio) { out = null; const i = $("input", wrap); i.focus(); buzz([10, 40, 10]); if (!calm) i.animate([0, -7, 6, -4, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 260 }); return; } close(l); }); $("button[type=button]", wrap)?.addEventListener("click", () => close(l)); $("#over").append(wrap); open(l);
  if (!calm) $(".alert", wrap).animate([{ transform: "scale(1.15)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 220, easing: EASE }); $("input", wrap)?.focus();
});
// ---------- avisos ----------
let tt = 0; export function toast(t, i = "checkmark_alt") { $(".toast")?.remove(); const e = node(`<div class="toast glass solid" role="status">${ic(i)}<span>${esc(t)}</span></div>`); $("#over").append(e); if (!calm) e.animate([{ transform: "translate(-50%,-70px) scale(.5)", opacity: 0 }, { transform: "translate(-50%,0)", opacity: 1 }], { duration: 420, easing: SPRING }); clearTimeout(tt); tt = setTimeout(() => { if (calm) return e.remove(); e.animate([{ transform: "translate(-50%,0)", opacity: 1 }, { transform: "translate(-50%,-70px) scale(.6)", opacity: 0 }], { duration: 260, easing: "ease-in" }).finished.finally(() => e.remove()); }, 1900); }
export function banner(p, t, text, f) { $(".banner")?.remove(); const e = node(h`<button class="banner glass solid">${avatar(p, 40)}<span><b>${t}</b><small>${text}</small></span></button>`); media(e); e.onclick = () => { e.remove(); f?.(); }; $("#over").append(e); buzz(14); if (!calm) e.animate([{ transform: "translate(-50%,-120%)" }, { transform: "translate(-50%,0)" }], { duration: 520, easing: SPRING }); setTimeout(() => e.isConnected && (calm ? e.remove() : e.animate([{ transform: "translate(-50%,0)" }, { transform: "translate(-50%,-130%)" }], { duration: 300, easing: "ease-in" }).finished.finally(() => e.remove())), 4200); }

// ---------- pessoas e datas ----------
export const person = id => S.people.get(id) || { id, username: "", display_name: "Conta", avatar_path: null };
export const nameOf = p => p?.display_name || p?.username || "Conta";
const HUES = ["#ff9f0a", "#30b0c7", "#ff375f", "#34c759", "#5e5ce6", "#ac8e68", "#0a84ff", "#bf5af2"];
export const avatar = (p, s = 44, x = "") => { p = p || {}; const i = [...String(p.id || "")].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length; return h`<span class="av ${x}" style="--s:${s}px;--h:${HUES[i]}"><b>${(nameOf(p)[0] || "?").toUpperCase()}</b>${p.avatar_path ? h`<img alt="" loading="lazy" decoding="async" data-m="looply-avatars|${p.avatar_path}">` : ""}</span>`; };
const DF = o => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Fortaleza", ...o }), fH = DF({ hour: "2-digit", minute: "2-digit" }), fD = DF({ day: "numeric", month: "short" }), fDY = DF({ day: "numeric", month: "short", year: "numeric" }), fK = DF({ year: "numeric", month: "2-digit", day: "2-digit" }), fW = DF({ weekday: "long" }), fL = DF({ day: "numeric", month: "long", year: "numeric" }), fM = DF({ month: "long", year: "numeric" });
// data sem hora vale ao meio-dia; uma data estragada nunca derruba a tela
export const meioDia = d => /^\d{4}-\d{2}-\d{2}$/.test(d) ? d + "T12:00:00Z" : d; const boa = d => !Number.isNaN(new Date(d).getTime());
export const hour = d => boa(d) ? fH.format(new Date(d)) : "", long = d => boa(d) ? fL.format(new Date(d)) : "", month = d => { if (!boa(d)) return "Sem data"; const s = fM.format(new Date(d)).replace(" de ", " "); return s[0].toUpperCase() + s.slice(1); }, dayKey = d => boa(d) ? fK.format(new Date(d)) : "";
export const day = d => { if (!boa(d)) return ""; const x = new Date(d), k = dayKey(x), n = Date.now(); if (k === dayKey(n)) return "Hoje"; if (k === dayKey(n - 864e5)) return "Ontem"; if (n - x < 6 * 864e5 && n > x) { const w = fW.format(x); return w[0].toUpperCase() + w.slice(1); } return (x.getFullYear() === new Date().getFullYear() ? fD : fDY).format(x).replace(".", ""); };
export const when = d => dayKey(d) === dayKey(Date.now()) ? hour(d) : day(d);
export const ago = d => { if (!boa(d)) return ""; const s = (Date.now() - new Date(d)) / 1000; return s < 45 ? "agora" : s < 3600 ? Math.max(1, Math.round(s / 60)) + " min" : s < 86400 ? Math.round(s / 3600) + " h" : s < 604800 ? Math.round(s / 86400) + " d" : fD.format(new Date(d)).replace(".", ""); };
export const count = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace(".0", "").replace(".", ",") + " mi" : n >= 1e4 ? Math.round(n / 1e3) + " mil" : String(n);
export const mmss = s => { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
export const rich = t => raw(esc(t).replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}" target="_blank" rel="noopener">${u.replace(/^https?:\/\//, "")}</a>`).replace(/(^|[\s(])@([a-z0-9_.]{3,30})/gi, (m, a, b) => `${a}<a data-a="user-at:${b}">@${b}</a>`));

// ---------- logomarca: o anel com o arco, sempre girando ----------
export const marca = (s = 40, c = "") => raw(`<span class="marca ${c}" style="--m:${s}px" aria-hidden="true"><svg viewBox="0 0 100 100" fill="none" stroke="currentColor"><circle cx="50" cy="50" r="45" stroke-width="10"/><g stroke-width="6.5" stroke-linecap="round"><path d="M73 50A23 23 0 0 1 50 73" opacity=".4"/><path d="M50 27A23 23 0 0 1 73 50"/></g></svg></span>`);
export const casa = (s, c = "") => h`<button class="casa ${c}" data-a="tab:inicio" aria-label="Looply, início">${marca(s)}</button>`;
// ---------- cabeçalho com título que encolhe ----------
export const bar = (title, right = "", o = {}) => h`<header class="bar ${o.cls || ""}">${o.left ?? h`<button class="round glass" data-a="back" aria-label="Voltar">${ic("chevron_left")}</button>`}<h1 class="bar-t">${casa(26)}<span>${title}</span></h1><span class="bar-r">${right}</span></header>`;
export const head = (title, right = "") => h`<header class="head">${casa(38)}<h1 class="big">${title}</h1><span class="bar-r">${right}</span></header>`;
export function shrink(el) { const sc = $(".scroll", el) || el; let on = false; sc.addEventListener("scroll", () => { const v = sc.scrollTop > 34; if (v !== on) { on = v; el.classList.toggle("scrolled", v); } }, { passive: true }); }
// Lista vazia: só o ícone e o botão; o texto aparece quando ele é a resposta (busca sem resultado, conta excluída).
export const empty = (i, t, b = "") => h`<div class="empty"><span role="img" aria-label="${t}">${ic(i)}</span>${b || t === "Comece a conversa" ? "" : h`<p>${t}</p>`}${b}</div>`;
export const pick = (accept, o = {}) => new Promise(done => { const i = document.createElement("input"); i.type = "file"; i.accept = accept; i.multiple = Boolean(o.many); if (o.camera) i.capture = o.camera; i.style.display = "none"; document.body.append(i); i.onchange = () => { done([...i.files]); i.remove(); }; i.oncancel = () => { done([]); i.remove(); }; i.click(); });
acts({ back: () => back(), tab: n => openTab(n) });
