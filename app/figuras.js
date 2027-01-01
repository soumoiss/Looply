// Figurinhas: catálogo por pacotes, recentes, favoritas, busca e criação (com recorte automático). Vale para o Why Now e para as conversas.
import { S, $, $$, h, ic, raw, paint, node, sheet, menu, ask, toast, pick, buzz, link, empty, clamp, calm, wait, EASE } from "./core.js";
import { get, ins, del, upload, newId, list, EXT } from "./api.js";
import { forma } from "./traco.js";
import { ICONS } from "./icones.js";
ICONS.figura = '<g fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><path d="M31.5 49.2H17.6A10.8 10.8 0 0 1 6.8 38.4V17.6A10.8 10.8 0 0 1 17.6 6.8h20.8a10.8 10.8 0 0 1 10.8 10.8v13.9z"/><path d="M49.2 31.5H40a8.5 8.5 0 0 0-8.5 8.5v9.2"/><path d="M18.4 30.4c2.2 4.4 5.3 6.5 9 6.5"/></g><circle cx="20.4" cy="21.6" r="2.7"/><circle cx="35.6" cy="21.6" r="2.7"/>';
export const fold = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
let cat = null, fav = new Set(), indo = null;
export const stickerPath = x => x.storage_path ? "looply-stickers|" + x.storage_path : "aqui|" + new URL("./figurinhas/" + String(x.asset_path || "").split("/").pop(), import.meta.url).href, stickerUrl = x => link(stickerPath(x));
export const figurinhas = () => cat || [], ehFav = id => fav.has(id);
export async function catalog(force) {
  if (cat && !force) return cat;
  if (!indo || force) indo = Promise.all([get("sticker_catalog", { select: "id,title,slug,storage_path,owner_id,source_name,created_at", is_active: "is.true", order: "created_at.desc", limit: 1000 }), get("sticker_favorites", { select: "sticker_id" })]).then(([l, f]) => { cat = l.filter(x => x.storage_path); fav = new Set(f.map(x => x.sticker_id)); return cat; }).finally(() => { indo = null; });
  return indo;
}
// figurinha que chegou numa conversa e não está no catálogo desta pessoa
const soltas = new Map(); export const acha = id => (cat || []).find(x => x.id === id) || soltas.get(id); export async function traz(ids) { await catalog(); const f = [...new Set(ids)].filter(i => i && !acha(i)); if (f.length) for (const x of await get("sticker_catalog", { select: "id,title,slug,storage_path,asset_path,owner_id,source_name,created_at", id: list(f) }).catch(() => [])) soltas.set(x.id, x); }
async function guardar(b, titulo, pacote) { const id = newId(), path = `stickers/${S.me.id}/${id}.${EXT[b.type] || "webp"}`; if (b.size > 1048576) throw Error("grande"); await upload("looply-stickers", path, b.type ? b : new Blob([b], { type: "image/webp" })); return ins("sticker_catalog", { slug: "u-" + id, title: (titulo || "Figurinha").slice(0, 60), storage_path: path, owner_id: S.me.id, byte_size: b.size, is_shared: Boolean(S.admin), source_name: (pacote || "Minhas").slice(0, 80) }); }
export const lembrar = (k, v) => { const n = `looply.${k}.${S.me?.id || ""}`; let l = []; try { l = JSON.parse(localStorage.getItem(n)) || []; } catch {} if (v) { l = [v, ...l.filter(x => x !== v)].slice(0, 32); localStorage.setItem(n, JSON.stringify(l)); } return l; };
export async function favoritar(id) { if (fav.has(id)) { fav.delete(id); await del("sticker_favorites", { sticker_id: "eq." + id, user_id: "eq." + S.me.id }); } else { fav.add(id); await ins("sticker_favorites", { sticker_id: id, user_id: S.me.id }); } }
export const pacotes = () => { const m = new Map(); for (const x of cat || []) { const n = x.owner_id === S.me.id && !S.admin ? "Minhas" : x.source_name || "Looply"; if (!m.has(n)) m.set(n, []); m.get(n).push(x); } return [...m].sort((a, b) => (b[0] === "Minhas") - (a[0] === "Minhas") || b[1].length - a[1].length); };
// uma aba: "rec", "fav", "tudo" ou o nome do pacote
export function daAba(a) { const l = cat || []; if (a === "rec") return lembrar("figs").map(id => l.find(x => x.id === id)).filter(Boolean); if (a === "fav") return l.filter(x => fav.has(x.id)); if (a === "tudo") return l; return pacotes().find(p => p[0] === a)?.[1] || []; }
export const procura = q => { const p = fold(q).split(/\s+/).filter(Boolean); return (cat || []).filter(x => { const t = fold(x.title + " " + (x.source_name || "")); return p.every(w => t.includes(w)); }); };
export const celula = x => h`<div class="fg" data-k="${x.id}"><button data-a="fig:${x.id}" data-l="opc:${x.id}" aria-label="${x.title}"><img alt="" decoding="async" data-ver data-m="${stickerPath(x)}#mini"></button><button class="fg-f ${fav.has(x.id) ? "on" : ""}" data-a="fav:${x.id}" aria-label="${fav.has(x.id) ? "Tirar dos favoritos" : "Favoritar"}">${ic(fav.has(x.id) ? "star_fill" : "star")}</button></div>`;
// em "Todas", as últimas usadas vêm primeiro e o resto continua logo abaixo
export const grade = (a, l) => { const r = a === "tudo" ? daAba("rec").slice(0, 8) : []; return h`${r.length ? h`<h4 class="fg-t" data-k="t1">Recentes</h4><div class="fg-g" data-k="g1">${r.map(celula)}</div><h4 class="fg-t" data-k="t2">Todas</h4>` : ""}<div class="fg-g" data-k="g2">${l.map(celula)}</div>`; };
export const abas = (a, extra = "") => h`<div class="fg-a">${[["rec", "clock"], ["fav", "star"], ["tudo", "square_grid_2x2"]].map(([k, i]) => h`<button data-a="aba:${k}" class="${a === k ? "on" : ""}" aria-label="${{ rec: "Recentes", fav: "Favoritas", tudo: "Todas" }[k]}">${ic(i)}</button>`)}${pacotes().map(([n, l]) => h`<button data-a="aba:${n}" class="${a === n ? "on" : ""}" aria-label="${n}"><img alt="" decoding="async" data-m="${stickerPath(l[0])}#mini"></button>`)}${extra}</div>`;
export const acoesFig = redesenha => ({
  fav: async (id, b) => { buzz(8); const p = favoritar(id); redesenha(); await p; },
  opc: (id, b) => { const x = cat.find(y => y.id === id); menu(b, [{ t: fav.has(id) ? "Tirar dos favoritos" : "Favoritar", i: fav.has(id) ? "star_slash" : "star", f: async () => { await favoritar(id); redesenha(); } }, (x.owner_id === S.me.id || S.admin) && { t: "Apagar", i: "trash", red: true, f: async () => { if (!await ask({ title: "Apagar figurinha?", ok: "Apagar", red: true })) return; await del("sticker_catalog", { id: "eq." + id }); await catalog(true); redesenha(); } }]); },
  criar: async () => { const x = await criarFigurinha(); if (x) redesenha(x); }
});

// ---------- bandeja do Why Now ----------
let E = null; export const emojis = async () => E ||= Object.entries((await import("./emoji.js")).emojiGroups);
const TIPOS = [["mencao", "at", "Mencionar", "#2f45e8"], ["lugar", "location_fill", "Lugar", "#34a853"], ["musica", "music_note_2", "Música", "#ff2d55"], ["hora", "clock_fill", "Hora", "#1c1c1e"], ["pergunta", "question", "Pergunta", "#ff9500"], ["enquete", "chart_bar_alt_fill", "Enquete", "#af52de"], ["conta", "hourglass", "Contagem", "#00a7c4"], ["link", "link", "Link", "#0a84ff"], ["foto", "photo_fill", "Foto", "#5e5ce6"]];
let ultima = "";
export function bandeja(o) {
  let q = "", a = ultima && ultima !== "rec" ? ultima : "tudo", lista = null; const T = TIPOS.filter(t => !o.sem?.includes(t[0]));
  const fecha = f => { s.close(); f(); };
  const s = sheet("", { full: true, title: "Figurinhas", cls: "bdj escuro", acts: { ...acoesFig(x => { if (x?.id) { a = ultima = "Minhas"; if (!pacotes().some(p => p[0] === a)) a = x.source_name || "tudo"; } d(); }),
    q: (v, i) => { q = i.value; d(); $(".bd-s", s.body)?.scrollTo(0, 0); }, aba: v => { a = ultima = v; buzz(5); d(); $(".bd-s", s.body)?.scrollTo(0, 0); }, tipo: t => fecha(() => o.tipo(t)), fig: id => { const x = cat.find(y => y.id === id); lembrar("figs", id); buzz(8); fecha(() => o.usa({ t: "fig", m: stickerPath(x) })); }, emo: e => { lembrar("emojis", e); buzz(6); fecha(() => o.usa({ t: "emoji", v: e })); } } });
  const d = () => {
    const f = fold(q), achou = q.trim() ? procura(q) : null, em = E && (q.trim() ? E.flatMap(x => x[1]).filter(([, n]) => fold(n).includes(f)).slice(0, 60) : a === "emoji" ? [...lembrar("emojis").map(e => [e, "recente"]), ...E.flatMap(x => x[1])].slice(0, lista || 220) : []);
    const l = achou || (a === "emoji" ? [] : daAba(a)), tp = q.trim() ? T.filter(t => fold(t[2]).includes(f)) : T;
    s.paint(h`<div class="mu-b"><label class="search">${ic("search")}<input type="search" placeholder="Buscar" data-i="q" aria-label="Buscar figurinhas"></label><button class="round" data-a="criar" aria-label="Criar figurinha">${ic("plus")}</button></div>
      <div class="bd-s" data-rola>${tp.length ? h`<div class="bd-t">${tp.map(([k, i, t, c]) => h`<button data-a="tipo:${k}" style="--c:${c}">${ic(i)}<b>${t}</b></button>`)}</div>` : ""}
      ${q.trim() ? "" : abas(a, h`<button data-a="aba:emoji" class="${a === "emoji" ? "on" : ""}" aria-label="Emojis">${ic("smiley")}</button>`)}
      ${!cat ? h`<div class="spin"></div>` : l.length ? achou ? h`<div class="fg-g" data-k="g2">${l.map(celula)}</div>` : grade(a, l) : ""}${em?.length ? h`<div class="bd-e">${em.map(([e, n]) => h`<button data-a="emo:${e}" aria-label="${n}">${e}</button>`)}</div>` : ""}
      ${cat && !l.length && !em?.length && !tp.length ? empty("search", "Nada encontrado") : cat && !l.length && !q.trim() && a !== "emoji" ? empty(a === "fav" ? "star" : "clock", a === "fav" ? "Nenhuma favorita" : "Nenhuma recente") : ""}</div>`);
  };
  d(); Promise.all([catalog(), emojis().catch(() => {})]).then(() => { if (a !== "emoji" && !daAba(a).length) a = "tudo"; d(); $(".bd-s", s.body)?.addEventListener("scroll", e => { const c = e.target; if (a === "emoji" && c.scrollTop + c.clientHeight > c.scrollHeight - 300) { lista = (lista || 220) + 220; d(); } }, { passive: true }); }).catch(() => toast("Sem conexão", "exclamationmark_triangle")); return s;
}

// ---------- criar figurinha ----------
const CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.34", TOQUE = "https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/1/magic_touch.tflite";
let seg = null; const segmentador = () => seg ||= (async () => { const { InteractiveSegmenter, FilesetResolver } = await import(CDN + "/vision_bundle.mjs"), f = await FilesetResolver.forVisionTasks(CDN + "/wasm"), c = d => InteractiveSegmenter.createFromOptions(f, { baseOptions: { modelAssetPath: TOQUE, delegate: d }, outputCategoryMask: false, outputConfidenceMasks: true }); try { return await c("GPU"); } catch { return c("CPU"); } })().catch(e => { seg = null; throw e; });
const tela = (w, hh) => Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(hh)) });
// recorta o que está no ponto tocado (pessoa, bicho ou objeto) e devolve só o recorte
async function recorta(src, px, py) {
  const m = await segmentador(), r = m.segment(src, { keypoint: { x: px, y: py } }), c = r.confidenceMasks.at(-1), w = c.width, hh = c.height, v = c.getAsFloat32Array(), k = tela(w, hh), g = k.getContext("2d"), d = g.createImageData(w, hh); for (let i = 0; i < v.length; i++) d.data[i * 4 + 3] = clamp((v[i] - .35) / .3, 0, 1) * 255; g.putImageData(d, 0, 0); r.close?.();
  const o = tela(src.width, src.height), x = o.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(k, 0, 0, o.width, o.height); x.globalCompositeOperation = "source-in"; x.drawImage(src, 0, 0); return o;
}
function apara(c) { const g = c.getContext("2d", { willReadFrequently: true }), p = tela(Math.min(200, c.width), Math.min(200, c.width) * c.height / c.width), q = p.getContext("2d"); q.drawImage(c, 0, 0, p.width, p.height); const d = q.getImageData(0, 0, p.width, p.height).data; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1; for (let y = 0; y < p.height; y++) for (let x = 0; x < p.width; x++) if (d[(y * p.width + x) * 4 + 3] > 40) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } if (x1 < 0) return null; const k = c.width / p.width; return [Math.max(0, x0 - 1) * k, Math.max(0, y0 - 1) * k, Math.min(p.width, x1 - x0 + 3) * k, Math.min(p.height, y1 - y0 + 3) * k]; }
const MOLDES = [["recorte", "scissors", "Recortar"], ["livre", "photo", "Inteira"], ["macia", "square", "Quadrada"], ["circulo", "circle", "Círculo"], ["coracao", "heart", "Coração"], ["estrela", "star", "Estrela"]];
// devolve { blob, w, h } em webp transparente
export const moldar = file => new Promise(async done => {
  let src; try { const b = await createImageBitmap(file, { imageOrientation: "from-image" }), k = Math.min(1, 1280 / Math.max(b.width, b.height)); src = tela(b.width * k, b.height * k); src.getContext("2d").drawImage(b, 0, 0, src.width, src.height); b.close(); } catch { toast("Formato não aceito", "xmark"); return done(null); }
  let m = "recorte", borda = true, rec = null, pt = [.5, .5], out = null, vez = 0, ocupado = false, falhou = false;
  const s = sheet("", { title: "Criar figurinha", done: "OK", full: true, cls: "mol escuro", onDone: async () => { const c = monta(); if (!c) return toast("Nada recortado", "scissors"); out = await new Promise(r => c.toBlob(b => r({ blob: b, w: c.width, h: c.height }), "image/webp", .92)); s.close(); }, onClose: () => done(out), acts: { m: v => { m = v; buzz(5); if (m === "recorte" && !rec && !ocupado) corta(); d(); }, borda: () => { borda = !borda; buzz(5); d(); } } });
  const corta = async () => { const n = ++vez; ocupado = true; falhou = false; d(); try { const c = await recorta(src, pt[0], pt[1]); if (n !== vez) return; rec = apara(c) ? c : null; if (!rec) toast("Toque em outro ponto", "scissors"); } catch (e) { console.warn(e); if (n !== vez) return; falhou = true; if (m === "recorte") { m = "macia"; toast("Sem recorte automático aqui", "scissors"); } } finally { if (n === vez) { ocupado = false; d(); } } };
  const monta = () => {
    const M = 512, folga = 22; let base, w, hh;
    if (m === "recorte") { if (!rec) return null; const [x, y, a, b] = apara(rec), k = (M - folga * 2) / Math.max(a, b); w = a * k; hh = b * k; base = tela(w, hh); const g = base.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(rec, x, y, a, b, 0, 0, w, hh); }
    else if (m === "livre") { const k = (M - folga * 2) / Math.max(src.width, src.height); w = src.width * k; hh = src.height * k; base = tela(w, hh); const g = base.getContext("2d"); g.beginPath(); g.roundRect(0, 0, w, hh, 40); g.clip(); g.drawImage(src, 0, 0, w, hh); }
    else { w = hh = M - folga * 2; base = tela(w, hh); const g = base.getContext("2d"), k = Math.max(w / src.width, hh / src.height); g.save(); if (m === "macia") { g.beginPath(); g.roundRect(0, 0, w, hh, 96); } else if (m === "circulo") { g.beginPath(); g.arc(w / 2, hh / 2, w / 2, 0, 7); } else { g.save(); g.translate(w / 2, hh / 2 + 10); forma(g, m, w * (m === "coracao" ? .475 : .52)); g.restore(); } g.clip(); g.drawImage(src, clamp(w / 2 - pt[0] * src.width * k, w - src.width * k, 0), clamp(hh / 2 - pt[1] * src.height * k, hh - src.height * k, 0), src.width * k, src.height * k); g.restore(); }
    const c = tela(w + folga * 2, hh + folga * 2), g = c.getContext("2d"); if (borda) { const b = tela(c.width, c.height), q = b.getContext("2d"); for (let i = 0; i < 36; i++) { const a = i * Math.PI / 18; q.drawImage(base, folga + Math.cos(a) * 11, folga + Math.sin(a) * 11); } q.globalCompositeOperation = "source-in"; q.fillStyle = "#fff"; q.fillRect(0, 0, b.width, b.height); g.shadowColor = "rgba(0,0,0,.28)"; g.shadowBlur = 8; g.drawImage(b, 0, 0); g.shadowColor = "transparent"; } g.drawImage(base, folga, folga); return c;
  };
  const d = () => { s.paint(h`<div class="ml-a"><canvas data-keep="1"></canvas><canvas class="ml-p" data-keep="2"></canvas>${ocupado ? h`<div class="spin"></div>` : ""}</div><div class="ml-m">${MOLDES.map(([k, i, t]) => h`<button data-a="m:${k}" class="${m === k ? "on" : ""}"><i>${ic(i)}</i>${t}</button>`)}</div><button class="pill ml-b ${borda ? "on" : ""}" data-a="borda">Contorno</button>`); const [a, b] = $$("canvas", s.body); if (!a._ok) { a._ok = 1; a.width = src.width; a.height = src.height; a.getContext("2d").drawImage(src, 0, 0); a.addEventListener("click", e => { const r = a.getBoundingClientRect(); pt = [clamp((e.clientX - r.left) / r.width, 0, 1), clamp((e.clientY - r.top) / r.height, 0, 1)]; buzz(8); const n = node(`<i class="ml-x" style="left:${e.clientX - r.left + a.offsetLeft}px;top:${e.clientY - r.top + a.offsetTop}px"></i>`); a.parentElement.append(n); setTimeout(() => n.remove(), 500); if (m === "recorte") corta(); else d(); }); } const c = monta(); b.hidden = !c; if (c) { b.width = c.width; b.height = c.height; b.getContext("2d").drawImage(c, 0, 0); } };
  d(); corta();
});
const animada = async b => { const t = new TextDecoder("latin1").decode(new Uint8Array(await b.slice(0, 64).arrayBuffer())); return /^RIFF....WEBP/s.test(t) && t.includes("ANIM") || /^GIF8/.test(t); };
// várias de uma vez: imagens soltas ou um .zip; as animadas continuam animadas
export async function importarFigurinhas(fs, pacote) {
  let l = []; for (const f of fs) if (/\.zip$/i.test(f.name) || /zip/.test(f.type)) l.push(...(await (await import("./exportar.js")).abreZip(f)).filter(x => /\.(webp|png|jpe?g|gif)$/i.test(x.nome)).map(x => new File([x.blob], x.nome, { type: "image/" + x.nome.split(".").pop().toLowerCase().replace("jpg", "jpeg") }))); else if (f.type.startsWith("image/")) l.push(f);
  if (!l.length) { toast("Nenhuma imagem", "photo"); return null; } let n = 0, ruim = 0, x = null; const s = sheet("", { title: "Importar", sujo: () => n + ruim < l.length }), d = () => s.paint(h`<div class="imp"><b>${n}</b><span>de ${l.length}</span><div class="adi-p"><i style="width:${Math.max(4, (n + ruim) / l.length * 100)}%"></i></div></div>`); d(); let vivo = true; s.offs.push(() => { vivo = false; });
  for (const f of l) { if (!vivo) break; try { let b = f; if (!await animada(f) || f.size > 1e6) { const i = await createImageBitmap(f), k = Math.min(1, 512 / Math.max(i.width, i.height)), c = tela(i.width * k, i.height * k), g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(i, 0, 0, c.width, c.height); i.close(); b = await new Promise(r => c.toBlob(r, "image/webp", .9)); }
      x = await guardar(b, f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "), pacote); n++; } catch (e) { console.warn(e); ruim++; } d(); }
  s.close(); await catalog(true); toast(ruim ? `${n} de ${l.length} importadas` : n === 1 ? "1 figurinha" : n + " figurinhas", "sparkles"); buzz(14); return x;
}
export async function criarFigurinha() {
  const fs = await pick("image/*,.zip,application/zip", { many: true }), [f] = fs; if (!f) return null; if (fs.length > 1 || !f.type.startsWith("image/") || await animada(f)) return importarFigurinhas(fs); const r = await moldar(f); if (!r) return null; const t = await ask({ title: "Nome da figurinha", input: "Nome", ok: "Salvar", cancel: "Sem nome" });
  const x = await guardar(r.blob, t); await catalog(true); toast("Figurinha criada", "sparkles"); buzz(14); return x;
}
