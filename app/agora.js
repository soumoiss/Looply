// Why Now: de onde vem a foto ou o vídeo, o texto que acompanha cada momento e a página com os momentos de todos.
import { S, $, h, ic, raw, go, sheet, pick, toast, person, nameOf, acts, buzz, view, own, paint, bar, avatar, ago, media, link, empty, rich, menu } from "./core.js";
import { get, arquivo as baixa } from "./api.js";
import { getStories, loadStories } from "./feed.js";
import { grande } from "./trilha.js";
export const MOTIVOS = ["Só agora", "Pra lembrar", "Primeira vez", "Um respiro", "Senti vontade"];

// ---------- arquivo como veio da câmera ----------
const TIPO = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", heic: "image/heic", heif: "image/heif", mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm", "3gp": "video/3gpp" };
const LIMITE = 600 * 1048576; export const toque = matchMedia("(any-pointer:coarse)").matches || navigator.maxTouchPoints > 0 || /Android|iPhone|iPad/i.test(navigator.userAgent);
export function arquivo(f, kind) { const t = (f.type || TIPO[(f.name || "").split(".").pop().toLowerCase()] || (kind === "video" ? "video/mp4" : kind === "image" ? "image/jpeg" : "")).split(";")[0], k = t.split("/")[0]; if (!["image", "video"].includes(k)) { toast("Formato não aceito", "xmark"); return null; } if (f.size > LIMITE) { toast("Arquivo grande demais", "xmark"); return null; } return { blob: f.type === t ? f : new File([f], f.name || "looply", { type: t }), kind: k }; }
// "capture" sem "multiple" abre direto o aplicativo de câmera do aparelho, no site e no APK
export const nativa = async kind => { const [f] = await pick(kind + "/*", { camera: "environment" }); return f ? arquivo(f, kind) : null; };
export const galeria = async () => { const [f] = await pick("image/*,video/*"); return f ? arquivo(f) : null; };

// ---------- fundos para quem só quer escrever ----------
const luz = (g, l) => { for (const [x, y, r, c] of l) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, c.replace(/[\d.]+\)$/, "0)")); g.fillStyle = q; g.fillRect(0, 0, 1080, 1920); } }, chapa = (g, c) => { g.fillStyle = c; g.fillRect(0, 0, 1080, 1920); };
const PINTA = [
  g => { const ac = getComputedStyle(document.documentElement).getPropertyValue("--ac").trim() || "#2f45e8"; chapa(g, ac); luz(g, [[160, 240, 1100, "rgba(255,255,255,.28)"], [980, 1720, 1200, "rgba(10,8,40,.5)"]]); g.strokeStyle = "rgba(255,255,255,.1)"; g.lineCap = "round"; for (const [x, y, r] of [[900, 330, 260], [130, 1560, 340]]) { g.lineWidth = r * .2; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.lineWidth = r * .13; g.beginPath(); g.arc(x, y, r * .5, -1.57, 0); g.stroke(); } },
  g => { chapa(g, "#fbf7ea"); g.strokeStyle = "rgba(72,110,190,.3)"; g.lineWidth = 3; for (let y = 250; y < 1920; y += 86) { g.beginPath(); g.moveTo(0, y); g.lineTo(1080, y); g.stroke(); } g.strokeStyle = "rgba(226,72,72,.42)"; g.beginPath(); g.moveTo(150, 0); g.lineTo(150, 1920); g.stroke(); luz(g, [[1080, 1920, 1300, "rgba(120,90,30,.14)"]]); },
  g => { chapa(g, "#1f2b26"); luz(g, [[540, 800, 1100, "rgba(90,130,112,.34)"]]); g.save(); g.globalAlpha = .05; g.fillStyle = "#fff"; for (let i = 0; i < 60; i++) { g.save(); g.translate(Math.random() * 1080, Math.random() * 1920); g.rotate(-.3 + Math.random() * .2); g.fillRect(-300, -20, 600, 14 + Math.random() * 46); g.restore(); } g.restore(); },
  g => { const q = g.createLinearGradient(0, 0, 0, 1920); q.addColorStop(0, "#070b24"); q.addColorStop(.62, "#1b2358"); q.addColorStop(1, "#5a4a94"); g.fillStyle = q; g.fillRect(0, 0, 1080, 1920); g.fillStyle = "#fff"; for (let i = 0; i < 230; i++) { g.globalAlpha = .2 + Math.random() * .8; g.beginPath(); g.arc(Math.random() * 1080, Math.random() * 1500, Math.random() * 2.8 + .5, 0, 7); g.fill(); } g.globalAlpha = 1; luz(g, [[850, 330, 420, "rgba(255,244,214,.3)"]]); g.fillStyle = "#fdf3d7"; g.beginPath(); g.arc(850, 330, 92, 0, 7); g.fill(); },
  g => { const q = g.createLinearGradient(0, 0, 0, 1920); q.addColorStop(0, "#33205f"); q.addColorStop(.4, "#c2446f"); q.addColorStop(.7, "#ff8a4c"); q.addColorStop(1, "#ffcf70"); g.fillStyle = q; g.fillRect(0, 0, 1080, 1920); luz(g, [[540, 1420, 640, "rgba(255,240,190,.7)"]]); },
  g => { const q = g.createLinearGradient(0, 0, 0, 1920); q.addColorStop(0, "#8fd8f2"); q.addColorStop(.5, "#1f8fc4"); q.addColorStop(1, "#06395f"); g.fillStyle = q; g.fillRect(0, 0, 1080, 1920); g.strokeStyle = "rgba(255,255,255,.16)"; g.lineWidth = 10; for (let y = 980; y < 1900; y += 118) { g.beginPath(); for (let x = -20; x <= 1100; x += 20) g.lineTo(x, y + Math.sin(x / 92 + y) * 20); g.stroke(); } },
  g => { chapa(g, "#f6d9d5"); luz(g, [[120, 200, 900, "rgba(255,150,170,.85)"], [1000, 760, 900, "rgba(255,214,150,.9)"], [260, 1700, 1000, "rgba(190,150,255,.85)"]]); },
  g => { chapa(g, "#0f3d33"); luz(g, [[180, 260, 1000, "rgba(64,214,160,.75)"], [980, 1500, 1100, "rgba(12,110,120,.9)"]]); },
  g => { chapa(g, "#fff"); const c = ["#2f45e8", "#ff3b30", "#ffcc00", "#34c759", "#ff2d92", "#00c7be"]; for (let i = 0; i < 150; i++) { g.save(); g.translate(Math.random() * 1080, Math.random() * 1920); g.rotate(Math.random() * 6); g.fillStyle = c[i % 6]; i % 3 ? g.fillRect(-9, -22, 18, 44) : (g.beginPath(), g.arc(0, 0, 13, 0, 7), g.fill()); g.restore(); } },
  g => { chapa(g, "#141416"); luz(g, [[540, 500, 900, "rgba(120,120,132,.4)"]]); g.strokeStyle = "rgba(255,255,255,.06)"; g.lineWidth = 2; for (let i = -1920; i < 1080; i += 54) { g.beginPath(); g.moveTo(i, 1920); g.lineTo(i + 1920, 0); g.stroke(); } }
];
export const FUNDOS_TEXTO = PINTA.length;
export const fundoTexto = i => new Promise(ok => { const c = Object.assign(document.createElement("canvas"), { width: 1080, height: 1920 }); PINTA[i % PINTA.length](c.getContext("2d")); c.toBlob(ok, "image/jpeg", .92); });
// capa do disco em 9:16, para publicar só a música
async function capaDaMusica(s) { const c = Object.assign(document.createElement("canvas"), { width: 1080, height: 1920 }), g = c.getContext("2d"), im = new Image(); im.crossOrigin = "anonymous"; const tem = await new Promise(ok => { if (!s.artwork) return ok(false); im.onload = () => ok(true); im.onerror = () => ok(false); im.src = grande(s.artwork); }); if (!tem) PINTA[0](g); else if ("filter" in g) { g.filter = "blur(80px) brightness(.66) saturate(1.35)"; g.drawImage(im, -520, -100, 2120, 2120); g.filter = "none"; } else { const p = Object.assign(document.createElement("canvas"), { width: 9, height: 16 }); p.getContext("2d").drawImage(im, 0, 0, 9, 16); g.imageSmoothingQuality = "high"; g.drawImage(p, 0, 0, 1080, 1920); g.fillStyle = "rgba(0,0,0,.4)"; g.fillRect(0, 0, 1080, 1920); } return { blob: await new Promise(r => c.toBlob(r, "image/jpeg", .93)), kind: "image", item: { t: "musica", estilo: 2, x: 360, y: 560, s: 1.35 } }; }

// ---------- escolha: as mesmas opções no celular, no computador e no APK ----------
export function agora(o = {}) {
  const manda = o.to || o.only, meus = manda ? [] : getStories().find(g => g.id === S.me.id)?.items || [];
  let foi = false; const abre = async p => { const a = await p; if (!a || foi) return; foi = true; s.close(); go("editor", { ...a, ...o }); }, camera = modo => { if (foi) return; foi = true; s.close(); go("camera", { ...o, modo }); };
  const T = [["foto", "camera_fill", "Foto"], ["video", "videocam_fill", "Vídeo"], ["efeitos", "camera_filters", "Filtros"], ["galeria", "photo_fill_on_rectangle_fill", "Galeria"], ["escrever", "textformat", "Texto"], ...(manda ? [] : [["musica", "music_note_2", o.song ? "Só a música" : "Música"]])];
  const s = sheet(h`${o.song ? h`<div class="ag-s">${o.song.artwork ? h`<img alt="" src="${o.song.artwork}">` : ic("music_note_2")}<span><b>${o.song.title}</b><small>${o.song.artist || ""}</small></span></div>` : ""}<div class="ag">${T.map(([k, i, t]) => h`<button data-a="${k}" class="ag-${k}"><i>${ic(i)}</i><b>${t}</b></button>`)}</div>${meus.length && !o.song ? h`<div class="ag-m">${meus.map((x, i) => { const m = midiaDe(x); return h`<button data-a="ver:${i}" aria-label="Ver meu Why Now">${m.kind === "video" ? h`<video data-m="looply-media|${m.storage_path}" muted playsinline preload="metadata"></video>` : h`<img alt="" data-m="looply-media|${m.storage_path}">`}</button>`; })}</div>` : ""}`,
    { title: manda ? "Câmera" : "Why Now", cls: "agora", acts: {
      foto: () => toque ? abre(nativa("image")) : camera("foto"), video: () => toque ? abre(nativa("video")) : camera("video"), efeitos: () => camera("efeitos"), galeria: () => abre(galeria()),
      escrever: () => abre(fundoTexto(0).then(blob => ({ blob, kind: "image", fundo: 0, texto: true }))),
      musica: async () => { if (o.song) return abre(capaDaMusica(o.song)); s.close(); const { escolher } = await import("./trilha.js"), x = await escolher({ arquivo: false }); if (x?.song) agora({ ...o, song: x.song }); },
      ver: i => { s.close(); go("stories", { id: S.me.id, i: Number(i) }); } } });
  return s;
}
// gravar um Reels com a câmera, os efeitos e o estúdio do Why Now
export const gravarReels = () => go("camera", { modo: "video", only: f => setTimeout(() => go("publicar", { video: true, files: [f] }), 160) });
acts({ agora: () => { buzz(5); agora(); }, "todos-agora": () => go("agora") });

// ---------- texto que acompanha: motivo, legenda, música e duração (mesmo formato do Looply original) ----------
const principal = /\/(sobre|musica|cena|item)-/;
export const midiaDe = s => s.story_media.find(m => !principal.test(m.storage_path)) || s.story_media[0], parte = (s, n) => s.story_media.find(m => m.storage_path.includes("/" + n + "-")), sobreDe = s => parte(s, "sobre"), audioDe = s => parte(s, "musica");
const cenas = new Map(); export const cenaDe = s => { const m = parte(s, "cena"); if (!m) return null; if (!cenas.has(m.storage_path)) cenas.set(m.storage_path, baixa("looply-media|" + m.storage_path).then(b => b.text()).then(JSON.parse).catch(e => { cenas.delete(m.storage_path); throw e; })); return cenas.get(m.storage_path); };
export function escreve({ motivo = "", legenda = "", seg = 0, song, ini = 0, vol = .8, filtro = 0, som = false }) {
  const mais = som || song || filtro ? `[[WN-MAIS:${Math.round(ini * 10) / 10}|${vol}|${filtro}]]` : "", id = song && ["apple", "deezer"].includes(song.provider) && /^\d{1,18}$/.test(String(song.id || ""));
  const url = song?.provider === "apple" && id ? "https://music.apple.com/br/song/" + song.id : song?.url || "";
  const m = song?.title && url ? (id ? "[[looply-music-v6|" : "[[looply-music-v4|") + [song.provider || "apple", song.title.slice(0, 90), (song.artist || "").slice(0, 70), url, ...(id ? [song.id] : [])].map(encodeURIComponent).join("|") + "]]" : "";
  return (m + (seg ? `[[WN-DURATION:${Math.round(seg)}]]` : "") + mais + (motivo ? "✳ " + motivo.trim() + "\n" : "") + legenda.trim()).slice(0, 700);
}
export function le(b) {
  let t = String(b || "").replace(/\[\[looply-story-v\d\|[^\]]*\]\]/g, ""); const r = { song: null, seg: 0, ini: 0, vol: .8, filtro: 0, motivo: "", legenda: "" };
  const m = /^\[\[looply-music-v[456]\|([^\]]*)\]\]/.exec(t); if (m) { t = t.slice(m[0].length); try { const [provider, title, artist, url, id] = m[1].split("|").map(decodeURIComponent); r.song = { provider, title, artist, url, id }; } catch {} }
  t = t.replace(/\[\[WN-DURATION:(\d+)\]\]/, (x, n) => { r.seg = Number(n); return ""; }).replace(/\[\[WN-MAIS:([\d.]+)\|([\d.]+)\|(\d+)\]\]/, (x, a, v, f) => { r.ini = Number(a); r.vol = Number(v); r.filtro = Number(f); return ""; }).trim();
  const q = /^✳ (.+?)(?:\n|$)/.exec(t); if (q) { r.motivo = q[1]; t = t.slice(q[0].length); } r.legenda = t.trim(); return r;
}
export const agoraUrl = id => new URL("./", location.href.split("#")[0]).href + "#/agora/" + id;

// ---------- moldura: o que aparece em volta do momento, na prévia e para quem assiste ----------
export const moldura = o => h`<div class="st-h"><div class="st-p">${Array.from({ length: o.partes }, (_, i) => h`<i style="--v:${i < o.atual ? 1 : 0}"></i>`)}</div><div class="fx"><button class="who glass" ${o.vivo ? raw(`data-a="user:${o.autor.id}"`) : ""}>${avatar(o.autor, 34)}<span><b>${nameOf(o.autor)}${o.restrito ? ic("star_fill", "prx") : ""}</b><small>${ago(o.quando)}</small></span></button><span class="grow"></span>${o.botoes || ""}</div></div>
  <div class="st-c">${o.legenda ? h`<p>${rich(o.legenda)}</p>` : ""}<div>${o.motivo ? h`<span class="glass">${ic("sparkles")}<b>${o.motivo}</b></span>` : ""}${o.song ? h`<button class="glass" data-a="faixa" ${o.disco ? "hidden" : ""}>${ic("music_note_2")}<b>${o.song.title}</b></button>` : ""}${o.extra || ""}</div></div>`;

// ---------- todos os momentos ----------
view("agora", (el, _, ctx) => {
  let arq = null, t = "todos"; const card = (s, g, i) => { const m = midiaDe(s), q = le(s.body), a = person(s.author_id); return h`<button class="wn-c" data-k="${s.id}" data-a="${g ? `abre:${g.id}/${i}` : `velho:${s.id}`}">${m.kind === "video" ? h`<video data-m="looply-media|${m.storage_path}" muted playsinline loop autoplay></video>` : h`<img alt="" loading="lazy" data-m="looply-media|${m.storage_path}">`}<span class="wn-t">${g ? avatar(a, 32, g.seen ? "" : "novo") : ""}${q.song ? ic("music_note_2") : ""}</span><span class="wn-b"><b>${g ? nameOf(a).split(" ")[0] : q.motivo || ago(s.created_at)}</b><small>${g ? q.motivo || ago(s.created_at) : q.motivo ? ago(s.created_at) : ""}</small></span></button>`; };
  const d = () => { const G = getStories().filter(g => g.items.length); paint(el, h`${bar("Why Now", h`<button class="round glass" data-a="agora" aria-label="Criar Why Now">${ic("plus")}</button>`)}<div class="scroll"><div class="seg" style="--n:2;--p:${t === "todos" ? 0 : 1}"><button data-a="t:todos" class="${t === "todos" ? "on" : ""}">Agora</button><button data-a="t:meus" class="${t === "meus" ? "on" : ""}">Meus momentos</button></div>${t === "todos" ? h`<div class="wn">${G.map(g => { const i = Math.max(0, g.items.findIndex(s => !s.seen)); return card(g.items[i], g, i); })}<button class="wn-c wn-n" data-a="agora">${ic("camera_fill")}<b>Criar</b></button></div>` : arq === null ? h`<div class="spin"></div>` : arq.length ? h`<div class="wn">${arq.map(s => card(s))}</div>` : empty("camera", "Seu primeiro momento", h`<button class="btn" data-a="agora">Criar</button>`)}</div>`); };
  own(el, { t: v => { t = v; buzz(5); d(); }, abre: v => { const [id, i] = v.split("/"); go("stories", { id, i: Number(i) }); }, velho: id => go("stories", { arquivo: arq, i: arq.findIndex(s => s.id === id) }) });
  const load = async () => { await loadStories(); d(); arq = (await get("stories", { select: "*,story_media(*)", author_id: "eq." + S.me.id, order: "created_at.desc", limit: 200 })).filter(s => s.story_media.length); d(); }; d(); load(); ctx.live(load, "agora");
});
