// Trilha: busca, músicas em alta, prévia, forma de onda e recorte do trecho. Usada no Why Now, nas dedicatórias e nas conversas.
import { S, $, $$, h, ic, paint, sheet, toast, pick, buzz, clamp, calm, mmss, empty } from "./core.js";
import { get } from "./api.js";
const BUSCA = "https://looply-story-music-search.s0upoetamoiss.workers.dev/search?q=";
const fold = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), limpo = t => fold(t).replace(/\(.*?\)|\[.*?\]|[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
export const chave = s => (s.title + "|" + (s.artist || "")).toLowerCase(), capaEm = (u, n) => u ? u.replace(/\d+x\d+(bb)?(?=[.-])/, /dzcdn/.test(u) ? `${n}x${n}` : `${n}x${n}bb`) : "", grande = u => capaEm(u, 600);
let guard = {}; try { guard = JSON.parse(localStorage.getItem("looply.musicas") || "{}"); } catch {}
const lembra = (s, x) => { guard[chave(s)] = { artwork: x.artwork, url: x.url, ...(x.provider === "deezer" ? { provider: "deezer", id: x.id } : { previewUrl: x.previewUrl }) }; try { localStorage.setItem("looply.musicas", JSON.stringify(guard)); } catch {} };
export const capaDe = s => s.artwork || guard[chave(s)]?.artwork || "";

// ---------- catálogos ----------
const prazo = (p, ms) => Promise.race([p, new Promise((_, x) => setTimeout(() => x(Error("demorou")), ms))]);
const jsonp = u => prazo(new Promise((ok, erro) => { const f = "lp" + Math.random().toString(36).slice(2), s = document.createElement("script"); window[f] = v => { delete window[f]; s.remove(); ok(v); }; s.onerror = () => { delete window[f]; s.remove(); erro(Error("fetch")); }; s.src = u + (u.includes("?") ? "&" : "?") + "output=jsonp&callback=" + f; document.head.append(s); }), 9000);
const deezer = x => ({ provider: "deezer", id: String(x.id), title: x.title, artist: x.artist?.name || "", url: x.link || "https://www.deezer.com/track/" + x.id, artwork: x.album?.cover_big || x.album?.cover_medium || "", previewUrl: x.preview, ate: Date.now() + 6e5 });
const apple = x => ({ provider: "apple", id: String(x.trackId), title: x.trackName, artist: x.artistName, url: x.trackViewUrl, artwork: x.artworkUrl100, previewUrl: x.previewUrl });
const junta = (...l) => { const v = new Set(), o = []; for (const s of l.flat()) { const k = limpo(s.title) + "|" + limpo(s.artist).slice(0, 14); if (!s.title || v.has(k)) continue; v.add(k); o.push(s); } return o; };
// procura nos dois catálogos ao mesmo tempo; se um falhar, o outro responde
export async function search(q) {
  const a = prazo(fetch(BUSCA + encodeURIComponent(q)).then(r => r.ok ? r.json() : Promise.reject(Error("busca"))), 9000).then(r => (r.items || []).filter(x => x.title && x.previewUrl)).then(l => l.length ? l : Promise.reject(Error("vazio"))).catch(() => prazo(fetch("https://itunes.apple.com/search?country=br&media=music&entity=song&limit=25&term=" + encodeURIComponent(q)).then(r => r.json()), 9000).then(r => r.results.filter(x => x.kind === "song" && x.previewUrl).map(apple)));
  const b = jsonp("https://api.deezer.com/search?limit=25&q=" + encodeURIComponent(q)).then(r => (r.data || []).filter(x => x.preview).map(deezer));
  const [x, y] = await Promise.allSettled([a, b]); if (x.status === "rejected" && y.status === "rejected") throw Error("fetch");
  const f = limpo(q), nota = s => {
    const t = limpo(s.title), a = limpo(s.artist), dono = a && f.includes(a), resto = dono ? f.replace(a, "").replace(/\s+/g, " ").trim() : f, tudo = t + " " + a;
    return (dono ? 6 : 0) + (t === resto ? 5 : t.startsWith(resto) && resto ? 3 : 0) + (f.split(" ").every(p => tudo.includes(p)) ? 2 : 0) - (/karaok|tribut|cover|instrumental|ringtone|arrangement|lullaby|made famous|8 bit|piano version/.test(tudo) && !/karaok|cover|instrumental|piano/.test(f) ? 6 : 0);
  };
  const l = junta(x.value || [], y.value || []); return l.map((s, i) => [s, nota(s) - i * .02]).sort((p, q) => q[1] - p[1]).map(p => p[0]).slice(0, 40);
}
export const GENEROS = [["alta", "Em alta"], [1228, "Sertanejo"], [1229, "Funk"], [1225, "MPB"], [1226, "Pagode"], [1223, "Forró"], [22, "Gospel"], [14, "Pop"], [21, "Rock"], [18, "Rap"], [7, "Eletrônica"], [51, "K-Pop"]];
const paradas = new Map();
const rss = g => prazo(fetch(`https://itunes.apple.com/br/rss/topsongs/limit=50${g ? "/genre=" + g : ""}/json`).then(r => r.json()), 9000).then(j => [j.feed.entry || []].flat().map(e => ({ provider: "apple", id: e.id.attributes["im:id"], title: e["im:name"].label, artist: e["im:artist"].label, url: e.id.label, artwork: e["im:image"]?.at(-1)?.label, previewUrl: [e.link].flat().map(l => l.attributes).find(a => a.rel === "enclosure")?.href })).filter(s => s.previewUrl));
export function parada(g = "alta") { if (!paradas.has(g)) paradas.set(g, (g === "alta" ? jsonp("https://api.deezer.com/playlist/1111141961/tracks?limit=60").then(r => r.data.filter(x => x.preview).map(deezer)).catch(() => rss(0)) : rss(g)).catch(e => { paradas.delete(g); throw e; })); return paradas.get(g); }
// completa a música com capa e prévia; as prévias do Deezer vencem, então são renovadas
const memo = new Map();
export function look(s) {
  if (s.previewUrl && s.artwork && !(s.ate && s.ate < Date.now())) return Promise.resolve(s); const g = guard[chave(s)]; if (g?.previewUrl) return Promise.resolve({ ...s, ...g });
  const q = { ...s, ...(g || {}) }, k = chave(s); if (memo.has(k)) return memo.get(k);
  const p = (async () => {
    let x = null; if (q.provider === "deezer" && q.id) x = await jsonp("https://api.deezer.com/track/" + q.id).then(r => r.preview ? deezer(r) : null).catch(() => null);
    else if (q.provider === "apple" && /^\d+$/.test(q.id || "")) x = await prazo(fetch("https://itunes.apple.com/lookup?country=br&entity=song&id=" + q.id).then(r => r.json()), 9000).then(r => { const a = r.results.find(a => a.previewUrl); return a ? apple(a) : null; }).catch(() => null);
    if (!x) { const l = await search(s.title + " " + (s.artist || "")).catch(() => []), t = limpo(s.title), a = limpo(s.artist).split(" ")[0]; x = l.find(y => limpo(y.title) === t && limpo(y.artist).includes(a)) || l.find(y => limpo(y.title).startsWith(t)) || l[0]; }
    memo.delete(k); if (!x) return s; lembra(s, x); return { ...s, artwork: x.artwork, previewUrl: x.previewUrl, url: x.url || s.url, ...(x.ate ? { ate: x.ate, provider: x.provider, id: x.id } : {}) };
  })(); memo.set(k, p); return p;
}

// ---------- som: um único elemento, liberado no primeiro toque ----------
// Navegadores de celular só deixam tocar áudio que nasceu de um toque. Com o mesmo elemento sempre, a permissão continua valendo.
const el = new Audio(); el.preload = "auto"; let livre = false, plano = null, vez = 0;
const libera = () => { if (livre) return; livre = true; if (plano) return; el.src = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAESsAACJWAAACABAAZGF0YQAAAAA="; el.play().then(() => { if (!plano) el.pause(); }).catch(() => { livre = false; }); };
for (const n of ["pointerup", "touchend", "keydown"]) document.addEventListener(n, libera, true);
el.addEventListener("timeupdate", () => { if (plano?.fim && el.currentTime >= plano.fim - .05) el.currentTime = plano.ini; });
el.addEventListener("ended", () => { if (plano) { el.currentTime = plano.ini; el.play().catch(() => {}); } });
export const trilha = {
  el, get tocando() { return Boolean(plano) && !el.paused; }, get tempo() { return el.currentTime; }, get dur() { return isFinite(el.duration) ? el.duration : 0; },
  // devolve false quando o navegador exige um toque antes do som
  async poe({ src, ini = 0, seg = 0, vol = .8, mudo = false }) { if (!src) { this.para(); return true; } const n = ++vez; dispatchEvent(new CustomEvent("looply:som")); plano = { ini, fim: seg ? ini + seg : 0 }; if (el.src !== src) el.src = src; el.volume = clamp(vol, 0, 1); el.muted = mudo; const p = () => { try { if (Math.abs(el.currentTime - ini) > .2) el.currentTime = Math.min(ini, Math.max(0, (el.duration || 1e9) - 1)); } catch {} }; if (el.readyState >= 1) p(); else el.addEventListener("loadedmetadata", () => n === vez && p(), { once: true }); return this.toca(); },
  async toca() { try { await el.play(); return true; } catch (e) { return e.name !== "NotAllowedError"; } },
  pausa() { el.pause(); }, para() { vez++; plano = null; el.pause(); }, volume(v) { el.volume = clamp(v, 0, 1); }, mudo(v) { el.muted = v; },
  trecho(ini, seg) { if (plano) { plano.ini = ini; plano.fim = seg ? ini + seg : 0; } el.currentTime = ini; }
};

// ---------- forma de onda ----------
const formas = new Map();
export function ondas(src, porSeg = 6) {
  if (!formas.has(src)) formas.set(src, (async () => { const b = await (await fetch(src)).arrayBuffer(), C = window.OfflineAudioContext || window.webkitOfflineAudioContext, a = await new C(1, 8000, 8000).decodeAudioData(b), d = a.getChannelData(0), n = Math.max(24, Math.round(a.duration * porSeg)), t = Math.floor(d.length / n), o = []; for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < t; j += 3) s += Math.abs(d[i * t + j] || 0); o.push(s / (t / 3)); } const m = Math.max(...o) || 1; return { dur: a.duration, l: o.map(v => clamp(Math.pow(v / m, .75), .08, 1)) }; })().catch(e => { formas.delete(src); throw e; })); return formas.get(src);
}
// Fita que desliza por baixo de uma janela fixa: o que está dentro da janela é o trecho escolhido.
export function fita(box, { src, dur, ini, seg, muda, solta }) {
  box.innerHTML = `<div class="ft"><div class="ft-r"><div class="ft-c"><canvas></canvas></div></div><div class="ft-j"><div class="ft-v"><canvas></canvas></div><i></i></div></div>`; const r = $(".ft-r", box), c = $(".ft-c", box), j = $(".ft-j", box), v = $(".ft-v", box), ag = $("i", j), [a, b] = $$("canvas", box); let pps = 1, forma = null, vivo = true, raf = 0, mexe = 0, pronto = false;
  const pinta = () => { const w = Math.max(1, Math.round(dur * pps)), alt = 54, d = Math.min(2, devicePixelRatio || 1), n = Math.max(1, Math.floor(w / 5)); for (const [q, o] of [[a, .34], [b, 1]]) { q.width = Math.min(8192, w * d); q.height = alt * d; q.style.cssText = `width:${w}px;height:${alt}px`; const g = q.getContext("2d"); g.scale(q.width / w, d); g.fillStyle = "#fff"; g.globalAlpha = o; for (let i = 0; i < n; i++) { const f = forma ? forma[Math.min(forma.length - 1, Math.floor(i / n * forma.length))] : .22 + .12 * Math.sin(i * .9), y = Math.max(4, f * (alt - 6)); g.beginPath(); g.roundRect(i * 5 + 1, (alt - y) / 2, 3, y, 1.5); g.fill(); } } };
  const ajusta = () => { const L = box.clientWidth, w = Math.min(L * .62, dur / seg * L * .62); pps = w / Math.min(seg, dur); j.style.width = w + "px"; c.style.padding = `0 ${(L - w) / 2}px`; pinta(); pronto = false; r.scrollLeft = ini * pps; v.firstChild.style.transform = `translateX(${-ini * pps}px)`; requestAnimationFrame(() => { pronto = true; }); };
  r.addEventListener("scroll", () => { ini = clamp(r.scrollLeft / pps, 0, Math.max(0, dur - seg)); v.firstChild.style.transform = `translateX(${-r.scrollLeft}px)`; if (!pronto) return; muda?.(ini); clearTimeout(mexe); mexe = setTimeout(() => { buzz(4); solta?.(ini); }, 140); }, { passive: true });
  // no computador: arrastar com o mouse, roda e setas
  let x0 = null, s0 = 0; r.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse") return; x0 = e.clientX; s0 = r.scrollLeft; r.setPointerCapture(e.pointerId); }); r.addEventListener("pointermove", e => { if (x0 !== null) r.scrollLeft = s0 - (e.clientX - x0); }); for (const n of ["pointerup", "pointercancel"]) r.addEventListener(n, () => { x0 = null; }); r.addEventListener("wheel", e => { if (!e.deltaX) { r.scrollLeft += e.deltaY / 3; e.preventDefault(); } }, { passive: false });
  const anda = () => { if (!vivo) return; raf = requestAnimationFrame(anda); const p = clamp((trilha.tempo - ini) / Math.min(seg, dur), 0, 1); ag.style.transform = `translateX(${p * j.clientWidth}px)`; }; anda(); ajusta(); if (src) ondas(src).then(o => { if (!vivo) return; if (Math.abs(o.dur - dur) > .4) dur = o.dur; forma = o.l; ajusta(); }).catch(() => {});
  return { seg: n => { seg = n; ini = clamp(ini, 0, Math.max(0, dur - seg)); ajusta(); return ini; }, fim: () => { vivo = false; cancelAnimationFrame(raf); } };
}

// ---------- escolher uma música ----------
// devolve { song } com prévia pronta, { arq, song } para um arquivo do aparelho, ou null
export const escolher = (o = {}) => new Promise(done => {
  let q = "", g = "alta", l = null, erro = false, n = 0, out = null, ouve = null, meu = null; const au = trilha;
  const s = sheet("", { title: "Música", full: true, cls: "mu-s " + (o.cls || ""), onClose: () => { if (!out || out.arq) au.para(); done(out); }, acts: {
    q: (v, i) => { q = i.value; const k = ++n; clearTimeout(s.t); if (!q.trim()) { carrega(); return; } l = null; erro = false; d(); s.t = setTimeout(async () => { try { const r = await search(q.trim()); if (k === n) l = r; } catch { if (k === n) { l = []; erro = true; } } if (k === n) d(); }, 320); },
    g: v => { g = v === "alta" || v === "meu" ? v : Number(v); buzz(5); $("[type=search]", s.body).value = q = ""; carrega(); $(".mu-l", s.body)?.scrollTo(0, 0); }, denovo: () => q.trim() ? run_() : carrega(),
    ouvir: async (i) => { const x = l[Number(i)], k = chave(x); if (ouve === k) { ouve = null; au.para(); return d(); } ouve = k; d(); buzz(5); const y = await look(x); if (ouve !== k) return; if (!y.previewUrl) { ouve = null; d(); return toast("Sem prévia", "music_note"); } Object.assign(x, y); if (!await au.poe({ src: y.previewUrl, vol: .9 })) { ouve = null; d(); } },
    usa: async (i, b) => { const x = l[Number(i)]; b?.classList.add("vai"); const y = await look(x); if (!y.previewUrl) { b?.classList.remove("vai"); return toast("Sem prévia", "music_note"); } out = { song: { provider: "apple", ...y } }; buzz(12); s.close(); },
    arq: async () => { const [f] = await pick("audio/*"); if (!f) return; if (!f.type.startsWith("audio") && !/\.(mp3|m4a|aac|wav|ogg|opus|flac)$/i.test(f.name)) return toast("Formato não aceito", "xmark"); out = { arq: f, song: { title: f.name.replace(/\.[^.]+$/, "").replace(/_/g, " ").slice(0, 80), artist: "" } }; s.close(); } } });
  const run_ = () => { const i = $("[type=search]", s.body); i.dispatchEvent(new Event("input", { bubbles: true })); };
  const carrega = async () => { const k = ++n; l = null; erro = false; d(); try { const r = g === "meu" ? meu ||= (await get("music_library", { select: "id,title,artist,listen_url", order: "created_at.desc", limit: 60 })).map(m => ({ title: m.title, artist: m.artist, url: m.listen_url })) : await parada(g); if (k !== n) return; l = r; } catch { if (k !== n) return; l = []; erro = true; } d(); if (g === "meu") l.forEach(x => look(x).then(y => { if (l?.includes(x)) { Object.assign(x, y); d(); } })); };
  const d = () => s.paint(h`<div class="mu-b"><label class="search">${ic("search")}<input type="search" placeholder="Música ou artista" data-i="q" aria-label="Buscar música" enterkeyhint="search"></label>${o.arquivo ? h`<button class="round" data-a="arq" aria-label="Arquivo do aparelho">${ic("folder")}</button>` : ""}</div>${q.trim() ? "" : h`<div class="chips">${[...GENEROS.slice(0, 1), ["meu", "Minhas"], ...GENEROS.slice(1)].map(([k, t]) => h`<button class="pill ${k === g ? "on" : ""}" data-a="g:${k}">${t}</button>`)}</div>`}
    <div class="mu-l">${l === null ? h`<div class="mu-e">${Array.from({ length: 8 }, () => h`<i></i>`)}</div>` : erro ? h`<div class="empty">${ic("music_note_2")}<p>Sem conexão</p><button class="btn soft" data-a="denovo">Tentar de novo</button></div>` : l.length ? l.map((x, i) => { const on = ouve === chave(x), c = capaDe(x); return h`<div class="mu-i ${on ? "on" : ""}" data-k="${x.id || chave(x)}"><button class="mu-o" data-a="ouvir:${i}" aria-label="${on ? "Parar" : "Ouvir"} ${x.title}">${c ? h`<img alt="" loading="lazy" src="${capaEm(c, 200)}">` : ic("music_note_2")}<i>${ic(on ? "pause_fill" : "play_fill")}</i></button><button class="mu-t" data-a="usa:${i}"><b>${x.title}</b><small>${x.artist}</small></button><button class="mu-u" data-a="usa:${i}" aria-label="Usar ${x.title}">${ic("plus")}</button></div>`; }) : empty(g === "meu" && !q ? "music_albums" : "search", g === "meu" && !q ? "Nada guardado" : "Nada encontrado")}</div>`);
  carrega();
});
