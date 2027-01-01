// De fora: YouTube, Instagram, TikTok e Spotify, tocados aqui dentro.
const ORDEM = { youtube: "YouTube", instagram: "Instagram", tiktok: "TikTok", spotify: "Spotify" }, cache = new Map();
// ---------- Spotify ----------
export const TIPOS = { playlist: "Playlist", album: "Álbum", artist: "Artista", track: "Música", episode: "Episódio", show: "Podcast", user: "Perfil" };
export const idSpotify = (t, id) => t === "user" ? /^[\p{L}\p{N}_.-]{1,80}$/u.test(id || "") : !!TIPOS[t] && /^[A-Za-z0-9]{15,30}$/.test(id || "");
export const AJUDA = "https://looply-links.s0upoetamoiss.workers.dev";
export const spotify = u => { try { const x = new URL(String(u).trim()), p = x.pathname.split("/").filter(y => y && !/^(intl-|embed)/.test(y)); if (x.hostname !== "open.spotify.com") return null; let k = p.findIndex(y => TIPOS[y]); if (p[k] === "user" && p[k + 2] === "playlist") k += 2; const id = decodeURIComponent(p[k + 1] || ""); return k >= 0 && idSpotify(p[k], id) ? { t: p[k], id, url: `https://open.spotify.com/${p[k]}/${encodeURIComponent(id)}` } : null; } catch { return null; } };
// perfil de uma pessoa: nome, foto e playlists públicas
const perfis = new Map(); export const perfilSpotify = id => { const g = perfis.get(id); if (g && Date.now() - g.em < 6e5) return g.p; const p = fetch(AJUDA + "/perfil?u=" + encodeURIComponent(id), { credentials: "omit" }).then(async r => r.ok ? r.json() : Promise.reject(Error(r.status === 404 ? "nao_existe" : "spotify"))).catch(e => { perfis.delete(id); throw e; }); perfis.set(id, { em: Date.now(), p }); return p; };
const fichas = new Map(); export const fichaSpotify = x => { if (x.t === "user") return perfilSpotify(x.id).then(j => ({ n: j.n, c: j.c })); if (!fichas.has(x.url)) fichas.set(x.url, fetch("https://open.spotify.com/oembed?url=" + encodeURIComponent(x.url), { credentials: "omit" }).then(r => r.ok ? r.json() : Promise.reject(Error("spotify"))).then(j => ({ n: String(j.title || TIPOS[x.t]).slice(0, 120), c: /^https:\/\/[a-z0-9.-]+\.(scdn\.co|spotifycdn\.com)\//.test(j.thumbnail_url || "") ? j.thumbnail_url : "" })).catch(e => { fichas.delete(x.url); throw e; })); return fichas.get(x.url); };
export const altura = t => t === "track" || t === "episode" ? 152 : 380, quadro = x => `https://open.spotify.com/embed/${x.t}/${x.id}?theme=0`;
// ---------- qualquer endereço conhecido ----------
export function externo(u) {
  if (!u) return null; if (cache.has(u)) return cache.get(u); let r = null;
  try {
    let x = new URL(/^https?:/i.test(u.trim()) ? u.trim() : "https://" + u.trim()); if (x.hostname === "l.instagram.com") x = new URL(x.searchParams.get("u")); const d = x.hostname.toLowerCase().replace(/^(www|m|music)\./, ""), p = x.pathname.split("/").filter(Boolean);
    if (d === "youtu.be" || d === "youtube.com" || d === "youtube-nocookie.com") { const id = d === "youtu.be" ? p[0] : p[0] === "watch" ? x.searchParams.get("v") : ["shorts", "embed", "live"].includes(p[0]) ? p[1] : ""; if (/^[\w-]{11}$/.test(id || "")) r = { de: "youtube", id, alto: p[0] === "shorts", url: p[0] === "shorts" ? "https://www.youtube.com/shorts/" + id : "https://www.youtube.com/watch?v=" + id }; }
    if (d === "instagram.com") { const i = p.findIndex(k => ["p", "reel", "reels", "tv"].includes(k)); if (i >= 0 && /^[\w-]{5,40}$/.test(p[i + 1] || "")) { const t = p[i] === "p" ? "p" : "reel"; r = { de: "instagram", id: p[i + 1], t, alto: true, url: `https://www.instagram.com/${t}/${p[i + 1]}/` }; } }
    if (d === "tiktok.com" || d === "vm.tiktok.com" || d === "vt.tiktok.com") { const i = p.indexOf("video"), id = i >= 0 ? p[i + 1] : ""; if (/^\d{8,25}$/.test(id || "")) r = { de: "tiktok", id, alto: true, url: `https://www.tiktok.com/${p[i - 1]?.startsWith("@") ? p[i - 1] : "@looply"}/video/${id}` }; else if (d !== "tiktok.com" && p[0] || p[0] === "t" && p[1]) r = { de: "tiktok", id: "", alto: true, url: x.href.split("?")[0] }; }
    if (d === "open.spotify.com") { const z = spotify(x.href); if (z) r = { de: "spotify", id: z.id, tipo: z.t, som: true, url: z.url }; }
  } catch {}
  if (r) { r.nome = ORDEM[r.de]; r.r = r.de === "instagram" ? r.t === "reel" ? .5625 : .8 : r.som ? r.tipo === "track" || r.tipo === "episode" ? 2.4 : 1 : r.alto ? .5625 : 1.7778; r.capa = r.de === "youtube" ? `https://i.ytimg.com/vi/${r.id}/hqdefault.jpg` : ""; r.m = r.de === "tiktok" || r.som ? "fora|" + r.url : ""; } cache.set(u, r); return r;
}
// acha um endereço conhecido no meio de um texto
export const achar = t => { for (const m of String(t || "").matchAll(/(?:https?:\/\/)?(?:[\w-]+\.)*(?:youtube\.com|youtu\.be|instagram\.com|tiktok\.com|open\.spotify\.com)\/[^\s<>"']+/gi)) { const u = m[0].replace(/[),.;!?]+$/, ""), x = externo(u); if (x) return { x, texto: (t.slice(0, m.index) + t.slice(m.index + m[0].length)).replace(/[ \t]+/g, " ").trim() }; } return null; };
// o TikTok informa capa e número do vídeo num endereço público
const oe = new Map(); const tiktok = url => { if (!oe.has(url)) oe.set(url, fetch("https://www.tiktok.com/oembed?url=" + encodeURIComponent(url), { credentials: "omit" }).then(r => r.ok ? r.json() : Promise.reject(Error("tiktok"))).then(j => ({ capa: j.thumbnail_url || "", id: j.embed_product_id || /data-video-id=["'](\d{8,25})/.exec(j.html || "")?.[1] || "", autor: j.author_name || "", titulo: j.title || "" })).catch(e => { oe.delete(url); throw e; })); return oe.get(url); };
// quem publicou e o título, quando a rede social informa
export const fichaFora = async x => x.de === "spotify" ? { nome: (await fichaSpotify(spotify(x.url))).n } : x.de === "tiktok" ? await tiktok(x.url).then(j => ({ nome: j.autor, titulo: j.titulo })) : {};
export const capaFora = async url => { const z = spotify(url); return z ? (await fichaSpotify(z)).c : (await tiktok(url)).capa; };
export async function tocador(x, { auto = true, mudo = false } = {}) {
  let id = x.id; if (x.de === "tiktok" && !id) id = x.id = (await tiktok(x.url)).id;
  const src = x.som ? quadro({ t: x.tipo, id: x.id }) : x.de === "youtube" ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=${auto ? 1 : 0}&mute=${mudo ? 1 : 0}&playsinline=1&loop=1&playlist=${id}&rel=0&enablejsapi=1${typeof location !== "undefined" ? "&origin=" + encodeURIComponent(location.origin) : ""}` : x.de === "instagram" ? `https://www.instagram.com/${x.t}/${id}/embed/` : `https://www.tiktok.com/player/v1/${id}?autoplay=${auto ? 1 : 0}&muted=${mudo ? 1 : 0}&loop=1&rel=0&description=0&music_info=0&native_context_menu=0`;
  const f = document.createElement("iframe"); f.src = src; f.title = x.som ? "Spotify" : "Vídeo do " + x.nome; f.allow = "autoplay;encrypted-media;fullscreen;picture-in-picture"; f.allowFullscreen = true; f.referrerPolicy = "strict-origin-when-cross-origin"; f.className = "fr-" + x.de; if (x.de === "instagram") { f.scrolling = "no"; f.style.opacity = 0; f.addEventListener("load", () => { f.style.opacity = 1; }); } return f;
}
// o Instagram avisa a altura do que mostra: dela sai a proporção verdadeira da foto (54 de cabeçalho e 154 de rodapé são dele)
const MED = "looply.ig", med = new Map(); if (typeof document !== "undefined") {
  try { for (const [k, v] of JSON.parse(localStorage.getItem(MED)) || []) med.set(k, v); } catch {}
  addEventListener("message", e => {
    if (e.origin !== "https://www.instagram.com" || typeof e.data !== "string") return; let h = 0; try { const d = JSON.parse(e.data); h = d.type === "MEASURE" ? Number(d.details.height) : 0; } catch {} if (!(h > 260)) return;
    const f = [...document.querySelectorAll("iframe.fr-instagram")].find(x => x.contentWindow === e.source), id = /\/p\/([\w-]+)\/embed/.exec(f?.src || "")?.[1]; if (!id || !f.clientWidth) return;
    const b = Math.min(1.91, Math.max(.62, f.clientWidth / (h - 208))), n = [.75, .8, 1, 1.25, 1.3333, 1.7778, 1.91].sort((x, y) => Math.abs(x / b - 1) - Math.abs(y / b - 1))[0], r = Math.abs(n / b - 1) < .07 ? n : Math.round(b * 1000) / 1000; // sem a linha de curtidas a altura vem um pouco menor f.closest(".pc-m")?.style.setProperty("--r", r); f.closest(".ryt")?.style.setProperty("--ir", 1 / r);
    if (med.get(id) !== r) { med.delete(id); med.set(id, r); try { localStorage.setItem(MED, JSON.stringify([...med].slice(-300))); } catch {} }
  });
}
export const razaoIG = x => x?.de === "instagram" && x.t === "p" && med.get(x.id) || 0;
// tocar, pausar e som sem depender dos botões do site de fora
export function comando(f, o) { if (!f?.contentWindow) return; if (f.classList.contains("fr-youtube")) f.contentWindow.postMessage(JSON.stringify({ event: "command", func: { toca: "playVideo", pausa: "pauseVideo", som: "unMute", mudo: "mute" }[o], args: [] }), "https://www.youtube-nocookie.com"); if (f.classList.contains("fr-tiktok")) f.contentWindow.postMessage({ "x-tiktok-player": true, type: { toca: "play", pausa: "pause", som: "unMute", mudo: "mute" }[o], value: null }, "https://www.tiktok.com"); }
