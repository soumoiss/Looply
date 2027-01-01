// A galera na abertura: miniaturas de fotos da galeria, guardadas só neste aparelho. A página de entrada é aberta a qualquer um, então nada disso sai do Looply.
import { S, wait, link } from "./core.js"; import { get, arquivo } from "./api.js";
const K = "looply.galera", N = 12, LW = 300, LH = 390, DIA = 864e5;
const le = () => { try { const g = JSON.parse(localStorage.getItem(K)); return Array.isArray(g?.l) ? g : { l: [], em: 0 }; } catch { return { l: [], em: 0 }; } };
const grava = g => { for (let n = g.l.length; n >= 0; n -= 3) try { localStorage.setItem(K, JSON.stringify({ ...g, l: g.l.slice(0, n) })); return; } catch {} };
// quem nunca entrou neste aparelho vê as figurinhas do Looply
const BICHOS = Array.from({ length: N }, (_, i) => new URL(`./figurinhas/bicho-${i + 1}.webp`, import.meta.url).href);
export const fotos = () => le().l.map(x => x.s).filter(s => /^data:image\//.test(s)), parede = () => { const l = fotos(); return l.length >= 6 ? l : BICHOS; };

// recorte em pé que procura os rostos pelos tons de pele, para ninguém sair cortado
async function mini(blob, giro = 0) {
  const b = await createImageBitmap(blob), v = Math.round(giro / 90) % 2 !== 0, iw = v ? b.height : b.width, ih = v ? b.width : b.height, r = LW / LH, w = Math.min(iw, ih * r), h = Math.min(ih, iw / r);
  const poe = (c, e, x, y) => { c.save(); c.scale(e, e); c.translate(iw / 2 - x, ih / 2 - y); c.rotate(giro * Math.PI / 180); c.drawImage(b, -b.width / 2, -b.height / 2); c.restore(); };
  const q = document.createElement("canvas"), e = 56 / Math.max(iw, ih); q.width = Math.max(1, Math.round(iw * e)); q.height = Math.max(1, Math.round(ih * e)); const c = q.getContext("2d", { willReadFrequently: true }); poe(c, e, 0, 0);
  const d = c.getImageData(0, 0, q.width, q.height).data, col = new Float32Array(q.width), lin = new Float32Array(q.height);
  for (let y = 0; y < q.height; y++) for (let x = 0; x < q.width; x++) { const i = (y * q.width + x) * 4, R = d[i], G = d[i + 1], B = d[i + 2], cb = 128 - .169 * R - .331 * G + .5 * B, cr = 128 + .5 * R - .419 * G - .081 * B, s = R > 40 && R > B && cb > 77 && cb < 127 && cr > 136 && cr < 174 ? 1 : 0; col[x] += s; lin[y] += s; }
  // quanto mais tons de pele espalhados pela foto inteira, menos eles dizem onde está o rosto: aí vale o centro
  const soma = lin.reduce((a, b) => a + b, 0) || 1, peso = 2 * (1 - Math.min(1, soma / (q.width * q.height) * 1.4)), melhor = (l, tam, alvo) => { const n = l.length, m = Math.max(1, Math.round(tam)); let at = 0, ma = -9; for (let i = 0; i + m <= n; i++) { let t = 0; for (let j = 0; j < m; j++) t += l[i + j] * (1 - .5 * Math.abs((j + .5) / m - .42)); const v = t / soma * peso + .4 * (1 - 2 * Math.abs((i + m * .5) / n - alvo)); if (v > ma) { ma = v; at = i; } } return at; };
  const x = w < iw ? Math.min(iw - w, melhor(col, w * e, .5) / e) : 0, y = h < ih ? Math.min(ih - h, melhor(lin, h * e, .42) / e) : 0;
  const o = document.createElement("canvas"); o.width = LW; o.height = LH; const k = o.getContext("2d"); k.imageSmoothingQuality = "high"; poe(k, LW / w, x, y); b.close?.();
  const s = o.toDataURL("image/webp", .68); return s.startsWith("data:image/webp") ? s : o.toDataURL("image/jpeg", .7);
}

let indo = false; const avisa = fim => dispatchEvent(new CustomEvent("looply:galera", { detail: { fim } }));
/** Enche a parede aos poucos, tira na hora o que deixou de ser de todos e troca duas fotos por dia. Com "ja", a abertura está esperando: vêm as miniaturas, quatro de cada vez. */
export async function renova(ja) {
  if (indo || !S.me) return; indo = true;
  try {
    const eu = S.me.id, [m, gente, minhas, aj] = await Promise.all([get("community_gallery_media", { select: "id,storage_path", kind: "eq.image", visibility: "eq.members", publication_state: "eq.published", order: "created_at.desc", limit: 400 }), get("gallery_media_people", { select: "media_id,person_id" }), get("gallery_private_items", { select: "media_id" }), get("gallery_media_adjustments", { select: "media_id,rotation" })]);
    const fora = new Set(minhas.map(x => x.media_id)), pode = m.filter(x => !fora.has(x.id)), giro = Object.fromEntries(aj.map(x => [x.media_id, Number(x.rotation) || 0])), g = le(), havia = g.l.length;
    g.l = g.l.filter(x => pode.some(y => y.id === x.id) && x.g === (giro[x.id] || 0)); if (g.l.length !== havia) grava(g); if (navigator.connection?.saveData && g.l.length) return;
    const troca = g.l.length >= Math.min(N, pode.length) && Date.now() - (g.em || 0) > DIA && pode.length > g.l.length ? 2 : 0, tem = new Set(g.l.map(x => x.id)), livres = pode.filter(x => !tem.has(x.id)).sort(() => Math.random() - .5);
    // primeiro uma foto de cada pessoa marcada, depois as outras com gente, depois o resto
    const ordem = [], poe = x => x && !ordem.includes(x) && ordem.push(x); for (const p of [...new Set(gente.map(x => x.person_id))].sort(() => Math.random() - .5)) poe(livres.find(x => !ordem.includes(x) && gente.some(y => y.person_id === p && y.media_id === x.id))); const cg = new Set(gente.map(x => x.media_id)); livres.filter(x => cg.has(x.id)).forEach(poe); livres.forEach(poe);
    const fila = ordem.slice(0, Math.max(N - g.l.length, troca)), pega = async x => { if (ja) try { const r = await fetch(await link("looply-gallery|" + x.storage_path + "#mini")); if (r.ok) return await r.blob(); } catch {} return arquivo("looply-gallery|" + x.storage_path); };
    const uma = async () => { for (let x; x = fila.shift();) { if (S.me?.id !== eu || document.hidden) return; try { const s = await mini(await pega(x), giro[x.id]); if (g.l.length >= N) g.l.shift(); g.l.push({ id: x.id, g: giro[x.id] || 0, s }); g.em = Date.now(); grava(g); if (ja && g.l.length === 6) avisa(); } catch (e) { console.warn(e); } if (!ja) await wait(500); } };
    await Promise.all(Array.from({ length: ja ? 4 : 1 }, uma));
  } finally { indo = false; avisa(true); }
}
