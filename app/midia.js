// Fotos e vídeos: tocar ao aparecer, visualizador com zoom e gestos, compartilhamento e download.
import { $, $$, h, ic, paint, media, link, view, go, acts, own, node, calm, EASE, SPRING, clamp, buzz, toast, mmss, close, wide, run, oops, setVozes } from "./core.js"; import { arquivo } from "./api.js";

// ---------- vídeos tocam só quando aparecem ----------
let sound = false; const seen = new WeakSet();
const io = new IntersectionObserver(l => l.forEach(({ target: v, intersectionRatio: r }) => { if (r > .55 && document.visibilityState === "visible") { v.muted = !sound || v.dataset.mute === "1"; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); } else v.pause(); }), { threshold: [0, .55, .9] });
export const autoplay = el => { for (const v of $$("video[data-auto]", el)) if (!seen.has(v)) { seen.add(v); v.playsInline = true; v.loop = true; io.observe(v); } };
export const soundOn = () => sound; export const setSound = v => { sound = v; $$("video[data-auto]").forEach(x => { x.muted = !v || x.dataset.mute === "1"; }); };
export const pauseAll = el => $$("video,audio", el).forEach(v => v.pause());

// ---------- cada publicação aparece na proporção da própria foto ----------
let PR = {}; try { PR = JSON.parse(localStorage.getItem("looply.proporcao") || "{}"); } catch {} let prt = 0; const faixa = r => clamp(r, .5625, 1.91);
export const proporcao = (p, yt) => yt ? 1.7778 : PR[p] || .8;
const mede = e => { const t = e.target, f = t.closest?.(".caro figure"); if (!f || f.parentElement.firstElementChild !== f) return; const w = t.naturalWidth || t.videoWidth, hh = t.naturalHeight || t.videoHeight, m = t.dataset.m?.split("|")[1]; if (!w || !m) return; const r = Math.round(faixa(w / hh) * 1e4) / 1e4; if (PR[m] === r) return; PR[m] = r; f.closest(".pc-m")?.style.setProperty("--r", r); clearTimeout(prt); prt = setTimeout(() => { const k = Object.keys(PR); if (k.length > 400) k.slice(0, k.length - 300).forEach(x => delete PR[x]); try { localStorage.setItem("looply.proporcao", JSON.stringify(PR)); } catch {} }, 600); };
document.addEventListener("load", mede, true); document.addEventListener("loadedmetadata", mede, true);

// ---------- guardar e compartilhar ----------
const blobOf = async m => arquivo(m);
export async function salvarArquivo(f) { const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2e4); toast("Salvo", "arrow_down"); }
// um arquivo que já tem nome e final (.docx, .pdf) sai igual; foto e vídeo ganham o final certo
export async function save(m, name = "looply") { const b = await blobOf(m); await salvarArquivo(new File([b], /\.[a-z0-9]{1,8}$/i.test(name) ? name : name + "." + (b.type.split("/")[1] || "jpg").split(";")[0].replace("jpeg", "jpg").replace("quicktime", "mov"), { type: b.type })); }
export async function shareLink(url, title = "Looply") { if (navigator.share) { try { await navigator.share({ title, url }); return true; } catch (e) { if (e.name === "AbortError") return false; } } await copy(url, "Link copiado"); return true; }
export async function copy(t, msg = "Copiado") { try { await navigator.clipboard.writeText(t); } catch { const x = node(`<textarea style="position:fixed;opacity:0"></textarea>`); x.value = t; document.body.append(x); x.select(); document.execCommand("copy"); x.remove(); } toast(msg, "doc_on_doc"); }

// ---------- visualizador ----------
// itens: [{ m: "balde|caminho", kind, id, by, at, style }]; o: { from, tools(item), acts, onIndex, top(item) }
export const viewer = (items, index = 0, o = {}) => go("viewer", { items, index, o });
view("viewer", (el, { items, index, o }, ctx) => {
  let i = index, sc = 1, x = 0, y = 0, chrome = true, playing = 0; const P = new Map();
  el.innerHTML = `<div class="vw-bg"></div><div class="vw-track"></div><div class="vw-top"></div><div class="vw-bot"></div>`; const track = $(".vw-track", el), bg = $(".vw-bg", el), topEl = $(".vw-top", el), bot = $(".vw-bot", el);
  const cell = k => { const it = items[k]; return it ? h`<div class="vw-cell" data-k="${it.m}" style="left:${k * 100}%">${it.kind === "video" ? h`<video data-m="${it.m}" playsinline loop ${k === i ? "autoplay" : ""}></video>` : it.kind === "audio" ? h`<audio data-m="${it.m}" controls></audio>` : h`<img data-m="${it.m}" alt="" draggable="false" style="${it.style || ""}">`}</div>` : ""; };
  const cur = () => $(`.vw-cell[data-k="${CSS.escape(items[i]?.m || "")}"]`, track), img = () => cur()?.firstElementChild;
  const put = (dx = 0, an = false) => { track.style.transition = an && !calm ? `transform .42s ${EASE}` : "none"; track.style.transform = `translate3d(calc(${-i * 100}% + ${dx}px),0,0)`; };
  const bars = () => { const it = items[i]; paint(topEl, h`<button class="round glass" data-a="vw-x" aria-label="Fechar">${ic("xmark")}</button><span class="vw-t">${o.top ? o.top(it) : items.length > 1 ? `${i + 1} de ${items.length}` : ""}</span><button class="round glass" data-a="vw-more" aria-label="Mais">${ic("ellipsis")}</button>`); paint(bot, o.tools ? o.tools(it) : h`<div class="vw-tools glass"><button data-a="vw-save" aria-label="Baixar">${ic("square_arrow_down")}</button></div>`); if (!o.more) $("[data-a=vw-more]", topEl).style.visibility = "hidden"; };
  const draw = () => { paint(track, [i - 1, i, i + 1].map(cell)); $$("video", track).forEach(v => { const on = v.closest(".vw-cell") === cur(); if (on) { v.muted = false; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); } else v.pause(); }); bars(); o.onIndex?.(i, items[i]); };
  const zoom = (an = false) => { const m = img(); if (!m) return; m.style.transition = an ? `transform .32s ${EASE}` : "none"; const ps = items[i].pos; m.style.transform = (sc === 1 && !x && !y ? "" : `translate3d(${x}px,${y}px,0) scale(${sc})`) + (ps ? ` translate(${ps[0]}%,${ps[1]}%) scale(${ps[2]})` : "") + (items[i].rot ? ` rotate(${items[i].rot}deg)` : ""); };
  const limit = () => { const w = el.offsetWidth, hh = el.offsetHeight; x = clamp(x, -(sc - 1) * w / 2, (sc - 1) * w / 2); y = clamp(y, -(sc - 1) * hh / 2, (sc - 1) * hh / 2); };
  const to = n => { if (n < 0 || n >= items.length) { put(0, true); return; } sc = 1; x = y = 0; zoom(); i = n; draw(); put(0, true); zoom(); };
  const show = v => { chrome = v; el.classList.toggle("bare", !v); };
  let g = null, tap = 0, tapT = 0;
  track.addEventListener("pointerdown", e => { if (e.target.closest("audio")) return; P.set(e.pointerId, e); track.setPointerCapture(e.pointerId); const l = [...P.values()]; if (l.length === 2) g = { pinch: Math.hypot(l[0].clientX - l[1].clientX, l[0].clientY - l[1].clientY), sc, x, y, cx: (l[0].clientX + l[1].clientX) / 2 - innerWidth / 2, cy: (l[0].clientY + l[1].clientY) / 2 - innerHeight / 2 }; else if (l.length === 1) g = { sx: e.clientX, sy: e.clientY, x, y, t: Date.now(), dx: 0, dy: 0, axis: "" }; });
  track.addEventListener("pointermove", e => { if (!P.has(e.pointerId) || !g) return; P.set(e.pointerId, e); const l = [...P.values()];
    if (l.length === 2 && g.pinch) { const d = Math.hypot(l[0].clientX - l[1].clientX, l[0].clientY - l[1].clientY), n = clamp(g.sc * d / g.pinch, .7, 5); x = g.cx - (g.cx - g.x) * n / g.sc; y = g.cy - (g.cy - g.y) * n / g.sc; sc = n; zoom(); return; } if (g.pinch) return;
    g.dx = e.clientX - g.sx; g.dy = e.clientY - g.sy; if (sc > 1) { x = g.x + g.dx; y = g.y + g.dy; limit(); zoom(); return; } if (!g.axis && Math.hypot(g.dx, g.dy) > 8) g.axis = Math.abs(g.dx) > Math.abs(g.dy) ? "x" : "y";
    if (g.axis === "x") put(g.dx * ((i === 0 && g.dx > 0) || (i === items.length - 1 && g.dx < 0) ? .35 : 1)); if (g.axis === "y") { const k = 1 - Math.min(.45, Math.abs(g.dy) / 900); img().style.transition = "none"; img().style.transform = `translate3d(${g.dx * .6}px,${g.dy}px,0) scale(${k})`; img().style.borderRadius = Math.min(28, Math.abs(g.dy) / 6) + "px"; bg.style.opacity = 1 - Math.min(.9, Math.abs(g.dy) / 420); el.classList.add("drag"); } });
  const up = e => { if (!P.delete(e.pointerId) || !g) return; if (g.pinch) { if (!P.size) { if (sc < 1.05) { sc = 1; x = y = 0; } limit(); zoom(true); g = null; } return; } const q = g; g = null; const v = Date.now() - q.t;
    if (!q.axis && Math.hypot(q.dx, q.dy) < 9) { if (Date.now() - tapT < 280) { clearTimeout(tap); tapT = 0; if (sc > 1) { sc = 1; x = y = 0; } else { sc = 2.5; x = -(e.clientX - innerWidth / 2) * 1.5; y = -(e.clientY - innerHeight / 2) * 1.5; limit(); } zoom(true); } else { tapT = Date.now(); tap = setTimeout(() => show(!chrome), 285); } return; }
    if (q.axis === "x") { const far = Math.abs(q.dx) > innerWidth * .28 || Math.abs(q.dx) / v > .45; to(far ? i - Math.sign(q.dx) : i); } if (q.axis === "y") { if (Math.abs(q.dy) > 110 || Math.abs(q.dy) / v > .7) close(ctx.layer); else { el.classList.remove("drag"); bg.style.opacity = ""; img().style.borderRadius = ""; zoom(true); } } };
  track.addEventListener("pointerup", up); track.addEventListener("pointercancel", up);
  el.addEventListener("wheel", e => { if (e.ctrlKey || sc > 1) { e.preventDefault(); sc = clamp(sc * (1 - e.deltaY / 300), 1, 5); if (sc === 1) x = y = 0; limit(); zoom(); } }, { passive: false });
  const key = e => { if (!ctx.alive()) return; if (e.key === "ArrowRight") to(i + 1); if (e.key === "ArrowLeft") to(i - 1); }; addEventListener("keydown", key); ctx.off(() => removeEventListener("keydown", key)); ctx.off(() => clearInterval(playing));
  const thumb = () => o.from?.(items[i]);
  own(el, { "vw-x": () => close(ctx.layer), "vw-save": () => save(items[i].m), "vw-more": (v, b) => o.more?.(items[i], b, api), "vw-play": () => { if (playing) { clearInterval(playing); playing = 0; show(true); } else { show(false); playing = setInterval(() => to((i + 1) % items.length), 3200); } }, ...Object.fromEntries(Object.entries(o.acts || {}).map(([k, f]) => [k, (v, b, e) => f(items[i], b, api, v)])) });
  const api = { close: () => close(ctx.layer), item: () => items[i], bars, redraw: () => { draw(); zoom(); }, remove() { items.splice(i, 1); if (!items.length) return close(ctx.layer); i = Math.min(i, items.length - 1); draw(); put(); } };
  draw(); put(); if (items[i]?.rot || items[i]?.pos) zoom();
  // nasce da miniatura e volta para ela
  const fly = back => { const t = thumb(), m = img(); if (calm || !t || !m || items[i].kind === "audio") return null; const r = t.getBoundingClientRect(), f = { w: el.offsetWidth, h: el.offsetHeight }; if (r.bottom < 0 || r.top > innerHeight) return null; const nw = m.naturalWidth || m.videoWidth || t.naturalWidth || r.width, nh = m.naturalHeight || m.videoHeight || t.naturalHeight || r.height, k = Math.min(f.w / nw, f.h / nh), iw = nw * k, ih = nh * k, s = Math.max(r.width / iw, r.height / ih), off = el.getBoundingClientRect(), tx = r.left + r.width / 2 - (off.left + f.w / 2), ty = r.top + r.height / 2 - (off.top + f.h / 2), cx = (iw - r.width / s) / 2 + (f.w - iw) / 2, cy = (ih - r.height / s) / 2 + (f.h - ih) / 2; const small = { transform: `translate(${tx}px,${ty}px) scale(${s})`, clipPath: `inset(${cy}px ${cx}px round ${14 / s}px)`, borderRadius: "0px" }, full = { transform: getComputedStyle(m).transform === "none" ? "none" : getComputedStyle(m).transform, clipPath: `inset(0px 0px round ${parseFloat(m.style.borderRadius) || 0}px)`, borderRadius: "0px" }; return m.animate(back ? [full, small] : [small, { ...full, transform: "none" }], { duration: back ? 330 : 400, easing: EASE, fill: back ? "forwards" : "none" }); };
  if (!calm) bg.animate([{ opacity: 0 }, { opacity: 1 }], 300); fly(false);
  queueMicrotask(() => { ctx.layer.hide = () => { ctx.layer.offs.forEach(f => f()); el.style.pointerEvents = "none"; el.inert = true; pauseAll(el); topEl.style.opacity = bot.style.opacity = 0; const a = fly(true); if (!calm) bg.animate([{ opacity: getComputedStyle(bg).opacity }, { opacity: 0 }], { duration: 300, fill: "forwards" }); if (a) a.finished.finally(() => el.remove()); else { el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: calm ? 1 : 200, fill: "forwards" }).finished.finally(() => el.remove()); } }; });
}, { fade: true, dark: true, cls: "viewer" });

// ---------- coração que salta no toque duplo ----------
export function burst(box, e) { const r = box.getBoundingClientRect(), b = node(`<span class="burst" style="left:${e.clientX - r.left}px;top:${e.clientY - r.top}px">${ic("heart_fill")}</span>`); box.append(b); buzz(12); const rot = (Math.random() - .5) * 34; b.animate([{ transform: `translate(-50%,-50%) scale(0) rotate(${rot}deg)`, opacity: 1 }, { transform: `translate(-50%,-50%) scale(1.25) rotate(${rot}deg)`, opacity: 1, offset: .28 }, { transform: `translate(-50%,-50%) scale(1) rotate(${rot}deg)`, opacity: 1, offset: .62 }, { transform: `translate(-50%,-150%) scale(.8) rotate(${rot * 1.6}deg)`, opacity: 0 }], { duration: calm ? 1 : 900, easing: "ease-out" }).finished.finally(() => b.remove()); }
export const doubleTap = (el, sel, f, single) => { let t = 0, last = null, tm = 0; el.addEventListener("click", e => { const b = e.target.closest(sel); if (!b || e.target.closest("button,a,[data-a]")) return; if (Date.now() - t < 300 && last === b) { t = 0; clearTimeout(tm); f(b, e); } else { t = Date.now(); last = b; if (single) tm = setTimeout(() => single(b, e), 310); } }); };
export const pop = b => { if (!calm) b.animate([{ transform: "scale(.6)" }, { transform: "scale(1)" }], { duration: 420, easing: SPRING }); };

// ---------- carrossel ----------
export const dots = (n, i) => n > 1 ? h`<span class="dots">${Array.from({ length: n }, (_, k) => h`<i class="${k === i ? "on" : ""}"></i>`)}</span>` : "";
export function carousels(el) { el.addEventListener("scroll", e => { const c = e.target; if (!c.classList?.contains("caro")) return; const i = Math.round(c.scrollLeft / c.offsetWidth); $$(".dots i", c.parentElement).forEach((d, k) => d.classList.toggle("on", k === i)); }, true); }

// ---------- barra de som para mensagens de voz ----------
let playingNow = null; export const wave = (id, n = 34) => { let s = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); return Array.from({ length: n }, () => { s = (s * 1103515245 + 12345) >>> 0; return .22 + (s % 1000) / 1000 * .78; }); };
export const voz = (m, id, dur = 0) => h`<div class="voice" data-keep="${id}" data-dur="${m}"><button type="button" data-a="voice:${m}" aria-label="Ouvir">${ic("play_fill", "pl")}${ic("pause_fill", "pa")}</button><span class="wv">${wave(id).map((v, i, a) => h`<i style="--h:${v};--i:${i / a.length}"></i>`)}</span><time>${mmss(dur)}</time><button type="button" class="rt" data-a="voice-rate" aria-label="Velocidade">1×</button></div>`;
// a onda e a duração saem do próprio áudio
const ondas = new Map(); export function analisa(m) {
  if (!ondas.has(m)) { const p = (async () => { const b = await (await arquivo(m)).arrayBuffer(); if (b.byteLength > 8e6) throw Error("grande"); const x = await new OfflineAudioContext(1, 1, 22050).decodeAudioData(b), d = x.getChannelData(0), n = 34, q = Math.max(1, Math.floor(d.length / n)), l = []; for (let k = 0; k < n; k++) { let v = 0, c = 0; for (let j = k * q; j < Math.min(d.length, (k + 1) * q); j += 6) { v += d[j] * d[j]; c++; } l.push(Math.sqrt(v / Math.max(1, c))); } const mx = Math.max(...l, .004); return { dur: x.duration, l: l.map(v => Math.max(.1, Math.pow(v / mx, .7))) }; })(); ondas.set(m, p); p.catch(() => ondas.delete(m)); }
  return ondas.get(m);
}
setVozes(e => { const m = e.dataset.dur; if (m) analisa(m).then(r => { $$(".wv i", e).forEach((x, k) => x.style.setProperty("--h", r.l[k])); e._dur = r.dur; if (!e._a || e._a.paused && !e._a.currentTime) $("time", e).textContent = mmss(r.dur); }).catch(() => {}); });
let ritmo = 1; const rotulo = () => String(ritmo).replace(".", ",") + "×";
const voz_ = (box, m) => box._ap ||= (async () => {
  const a = box._a = new Audio(await link(m)), t = $("time", box), total = () => isFinite(a.duration) && a.duration ? a.duration : box._dur || 0; let raf = 0;
  const anda = () => { box.style.setProperty("--p", a.currentTime / (total() || 1)); t.textContent = mmss(a.currentTime || !a.paused ? a.currentTime : total()); if (!a.paused) raf = requestAnimationFrame(anda); }; box._anda = anda;
  for (const n of ["pause", "play"]) a.addEventListener(n, () => { box.classList.toggle("on", !a.paused); cancelAnimationFrame(raf); if (!a.ended) anda(); });
  a.addEventListener("ended", () => { box.classList.remove("on"); a.currentTime = 0; box.style.setProperty("--p", 0); t.textContent = mmss(total()); proxima(box); }); return a;
})().catch(e => { box._ap = null; throw e; });
// terminou uma mensagem de voz: a próxima em seguida toca sozinha
const proxima = box => { let n = box.closest(".m")?.nextElementSibling; while (n?.classList.contains("dy")) n = n.nextElementSibling; const b = n?.querySelector(".voice>button"); if (b) run(b.dataset.a, b); };
acts({ async voice(m, b) { const box = b.closest(".voice"), a = await voz_(box, m); if (!a.paused) return a.pause(); if (playingNow && playingNow !== a) playingNow.pause(); playingNow = a; a.playbackRate = ritmo; $(".rt", box).textContent = rotulo(); await a.play(); }, "voice-rate"(v, b) { ritmo = { 1: 1.5, 1.5: 2, 2: 1 }[ritmo]; $$(".voice .rt").forEach(x => { x.textContent = rotulo(); }); if (playingNow) playingNow.playbackRate = ritmo; buzz(5); } });
// arrastar na onda procura o ponto
document.addEventListener("pointerdown", e => {
  const w = e.target.closest?.(".voice .wv"); if (!w || e.button) return; e.stopPropagation(); const box = w.closest(".voice"), r = w.getBoundingClientRect(); let a = null, px = e.clientX;
  const vai = () => { const d = a && (isFinite(a.duration) && a.duration ? a.duration : box._dur); if (d) { a.currentTime = clamp((px - r.left) / r.width, 0, .995) * d; box._anda(); } }, mov = x => { x.preventDefault(); px = x.clientX; vai(); }, fim = () => { removeEventListener("pointermove", mov); removeEventListener("pointerup", fim); removeEventListener("pointercancel", fim); };
  addEventListener("pointermove", mov, { passive: false }); addEventListener("pointerup", fim); addEventListener("pointercancel", fim); voz_(box, $("[data-a^='voice:']", box).dataset.a.slice(6)).then(x => { a = x; if (a.readyState) vai(); else a.addEventListener("loadedmetadata", vai, { once: true }); }).catch(oops);
}, true);
