// A cena de um Why Now: textos, figurinhas, desenho, música e tudo o que fica por cima da foto ou do vídeo.
// O editor, a prévia e quem assiste usam este mesmo código: o que se vê ao criar é exatamente o que aparece depois.
import { clamp, nameOf, person } from "./core.js"; import { linkAqui } from "./api.js";
import { ICONS } from "./icones.js";
import { claro, tudo, forma } from "./traco.js";
import { pintar } from "./filtros.js";
import { grande } from "./trilha.js";

export const LARG = 720; // a cena tem sempre 720 de largura; a altura segue a proporção da mídia
// nome, família, peso, correção de tamanho, entrelinha
export const FONTES = [["Looply", "Cabin Sketch", 700, 1.08, 1.08], ["Moderna", "Figtree", 700, 1, 1.18], ["Forte", "Archivo Black", 400, .92, 1.16], ["Cartaz", "Anton", 400, 1.1, 1.2], ["Elegante", "Newsreader", 600, 1.06, 1.12], ["Manuscrita", "Caveat", 700, 1.2, 1.02], ["Assinatura", "Great Vibes", 400, 1.24, 1.16], ["Quadrinho", "Comic Relief", 700, .94, 1.2], ["Máquina", "Courier L", 700, .92, 1.18], ["Redonda", "Quicksand", 700, 1, 1.18], ["Larga", "Bricolage", 800, 1, 1.1], ["Digital", "Grotesk", 700, .98, 1.16], ["Futuro", "Orbitron L", 700, .9, 1.2], ["Corrida", "Audiowide L", 400, .88, 1.2], ["Pixel", "Pixelify L", 700, 1, 1.1], ["Clássica", "Playfair L", 700, 1, 1.15], ["Romana", "Cinzel L", 700, .95, 1.2], ["Revista", "Abril L", 400, 1, 1.15], ["Dança", "Dancing L", 700, 1.15, 1.1], ["Delicada", "Allura L", 400, 1.3, 1.1], ["Pincel", "Pacifico L", 400, 1, 1.35], ["Lanche", "Lobster L", 400, 1.05, 1.2], ["Herói", "Bangers L", 400, 1.1, 1.1], ["Fofa", "Fredoka L", 700, 1, 1.15], ["Bolha", "Luckiest L", 400, .95, 1.15], ["Marcador", "Marker L", 400, 1, 1.2], ["Caderno", "Gloria L", 400, .92, 1.4], ["Gótica", "Gotica L", 400, 1.1, 1.15], ["Luzes", "Monoton L", 400, .95, 1.25]];
export const FUNDOS = ["Livre", "Cheio", "Vidro", "Contorno", "Neon"], ANIMA = ["Parado", "Escrever", "Subir", "Pular", "Onda", "Pulsar", "Piscar"];
export const ESTILOS = { mencao: 5, lugar: 5, link: 5, hora: 5, pergunta: 4, conta: 3, foto: 6, musica: 4, enquete: 3 };
const UI = '"Figtree","Inter L",system-ui,sans-serif', AZUL = "#2f45e8", tinta = () => getComputedStyle(document.documentElement).getPropertyValue("--ac").trim() || AZUL;
const G = document.createElement("canvas").getContext("2d"), ease = t => 1 - Math.pow(1 - clamp(t, 0, 1), 3), mola = t => { t = clamp(t, 0, 1); return 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2); };

// ---------- imagens e ícones ----------
const imgs = new Map();
export const imagem = u => { if (!imgs.has(u)) imgs.set(u, new Promise((ok, erro) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => { i._ok = true; ok(i); }; i.onerror = () => { imgs.delete(u); erro(Error("imagem")); }; i.src = u; }).then(i => { imgs.set(u, i); return i; })); return Promise.resolve(imgs.get(u)); };
const pronta = u => { const i = u && imgs.get(u); return i?._ok ? i : null; };
const vias = {}; const icone = (g, n, x, y, t, c) => { const p = vias[n] ||= [...String(ICONS[n] || "").matchAll(/ d="([^"]+)"/g)].map(m => new Path2D(m[1])); g.save(); g.translate(x - t / 2, y - t / 2); g.scale(t / 56, t / 56); g.fillStyle = c; p.forEach(q => g.fill(q)); g.restore(); };
const cobre = (g, im, x, y, w, h) => { const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, k = Math.max(w / iw, h / ih); g.drawImage(im, x + (w - iw * k) / 2, y + (h - ih * k) / 2, iw * k, ih * k); };
const caixa = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const corta = (g, t, w) => { if (g.measureText(t).width <= w) return t; while (t.length > 1 && g.measureText(t + "…").width > w) t = t.slice(0, -1); return t.trimEnd() + "…"; };
const sombra = (g, k = 1) => { g.shadowColor = "rgba(0,0,0,.38)"; g.shadowBlur = 16 * k; g.shadowOffsetY = 2 * k; };
const escalaDe = g => { const m = g.getTransform(); return Math.hypot(m.a, m.b); };

// ---------- texto ----------
export const quebra = (g, t, max) => t.split("\n").flatMap(l => { const o = []; let a = ""; for (let p of l.split(" ")) { const n = a ? a + " " + p : p; if (g.measureText(n).width <= max) { a = n; continue; } if (a) o.push(a); while (g.measureText(p).width > max && p.length > 1) { let k = p.length - 1; while (k > 1 && g.measureText(p.slice(0, k)).width > max) k--; o.push(p.slice(0, k)); p = p.slice(k); } a = p; } o.push(a); return o; });
// contorno único por trás das linhas, com cantos arredondados para dentro e para fora
function bloco(g, L, r) {
  for (let v = 0; v < 6; v++) for (let i = 0; i < L.length - 1; i++) { const a = L[i], b = L[i + 1]; if (Math.abs(a.d - b.d) < r * 1.6) a.d = b.d = Math.max(a.d, b.d); if (Math.abs(a.e - b.e) < r * 1.6) a.e = b.e = Math.min(a.e, b.e); }
  const q = []; L.forEach(l => q.push([l.d, l.t], [l.d, l.b])); [...L].reverse().forEach(l => q.push([l.e, l.b], [l.e, l.t]));
  const p = q.filter((a, i) => { const z = q[(i - 1 + q.length) % q.length], b = q[(i + 1) % q.length]; if (Math.hypot(a[0] - z[0], a[1] - z[1]) < .01) return false; return Math.abs((a[0] - z[0]) * (b[1] - a[1]) - (a[1] - z[1]) * (b[0] - a[0])) > .01; });
  g.beginPath(); p.forEach((a, i) => { const z = p[(i - 1 + p.length) % p.length], b = p[(i + 1) % p.length], q0 = Math.hypot(a[0] - z[0], a[1] - z[1]) / 2, q1 = Math.hypot(a[0] - b[0], a[1] - b[1]) / 2; if (!i) g.moveTo((a[0] + z[0]) / 2, (a[1] + z[1]) / 2); g.arcTo(a[0], a[1], b[0], b[1], Math.min(r, q0, q1)); }); g.closePath();
}
function medeTexto(i) {
  const [, fam, peso, k, lh] = FONTES[i.f || 0], t = (i.tam || 64) * k; G.font = `${peso} ${t}px "${fam}"`;
  const l = quebra(G, i.v || " ", i.larg || 620), w = l.map(x => G.measureText(x).width), px = i.fundo === 1 || i.fundo === 2 ? t * .36 : t * .12, py = i.fundo === 1 || i.fundo === 2 ? t * .14 : 0;
  return { l, w, t, lh: t * lh, px, py, font: G.font, w0: Math.max(...w), W: Math.max(...w) + px * 2, H: l.length * t * lh + py * 2, m: t * (i.fundo === 4 ? .7 : .42) };
}
function pintaTexto(g, i, q, tempo) {
  const m = i._, cor = i.cor || "#ffffff", f = i.fundo || 0, al = i.al || "c", tx = f === 1 ? (claro(cor) ? "#111111" : "#ffffff") : f === 4 ? "#ffffff" : cor, y0 = -m.H / 2 + m.py, k = escalaDe(g);
  const xDe = w => al === "l" ? -m.W / 2 + m.px : al === "r" ? m.W / 2 - m.px - w : -w / 2, yDe = j => y0 + m.lh * (j + .5);
  if (f === 1 || f === 2) { bloco(g, m.l.map((_, j) => ({ e: xDe(m.w[j]) - m.px, d: xDe(m.w[j]) + m.w[j] + m.px, t: j ? y0 + m.lh * j : -m.H / 2, b: j === m.l.length - 1 ? m.H / 2 : y0 + m.lh * (j + 1) })).filter((x, j) => m.l[j].trim() || m.l.length === 1), m.t * .3); g.fillStyle = f === 1 ? cor : claro(cor) ? "rgba(0,0,0,.52)" : "rgba(255,255,255,.74)"; g.fill(); }
  g.font = m.font; g.textAlign = "left"; g.textBaseline = "middle"; g.lineJoin = "round";
  const letra = (s, x, y) => {
    if (f === 3) { g.strokeStyle = claro(cor) ? "#111111" : "#ffffff"; g.lineWidth = m.t * .17; g.strokeText(s, x, y); }
    if (f === 4) { g.save(); g.shadowColor = cor; g.fillStyle = cor; for (const b of [.62, .3, .12]) { g.shadowBlur = m.t * b * k; g.fillText(s, x, y); } g.restore(); }
    if (f === 0) { g.save(); sombra(g, k); g.fillStyle = tx; g.fillText(s, x, y); g.restore(); return; }
    g.fillStyle = tx; g.fillText(s, x, y);
  };
  const an = i.anim || 0;
  if (!an || !isFinite(tempo)) { m.l.forEach((s, j) => letra(s, xDe(m.w[j]), yDe(j))); return; }
  if (an === 1) { const n = m.l.reduce((a, s) => a + s.length, 0), c = tempo % (n * 62 + 2600); let v = Math.floor(c / 62); m.l.forEach((s, j) => { if (v < 0) return; const p = s.slice(0, v), x = xDe(m.w[j]); if (p) letra(p, x, yDe(j)); if (v <= s.length && v >= 0 && (v < s.length || j === m.l.length - 1) && tempo % 900 < 560) { g.fillStyle = tx; g.fillRect(x + g.measureText(p).width + m.t * .06, yDe(j) - m.t * .4, m.t * .06, m.t * .8); } v -= s.length; if (!v && j < m.l.length - 1) v = 0; }); return; }
  if (an === 5) { const s = 1 + .055 * Math.sin(tempo / 300); g.save(); g.scale(s, s); m.l.forEach((x, j) => letra(x, xDe(m.w[j]), yDe(j))); g.restore(); return; }
  if (an === 6) { const z = Math.sin(tempo / 83) * Math.sin(tempo / 31) + Math.sin(tempo / 640) * .3; g.save(); g.globalAlpha *= z > .78 ? .28 : z > .6 ? .7 : 1; m.l.forEach((x, j) => letra(x, xDe(m.w[j]), yDe(j))); g.restore(); return; }
  // por palavra (subir, pular) ou por letra (onda)
  let n = 0; const tot = m.l.reduce((a, s) => a + s.split(" ").length, 0), ciclo = tot * 120 + 3000, c = tempo % ciclo, sai = clamp((ciclo - c) / 260, 0, 1);
  m.l.forEach((s, j) => { const x = xDe(m.w[j]); let p = 0; for (const w of an === 4 ? [...s] : s.split(/(?<= )/)) { const dx = x + g.measureText(s.slice(0, p)).width; p += w.length; if (an === 4) { letra(w, dx, yDe(j) + Math.sin(tempo / 230 + n * .55) * m.t * .1); n++; continue; } const e = (c - n * 120) / 460; n++; if (e <= 0) continue; g.save(); if (an === 2) { g.globalAlpha *= ease(e) * sai; letra(w, dx, yDe(j) + (1 - ease(e)) * m.t * .7); } else { const lw = g.measureText(w).width / 2, z = Math.max(.01, mola(e)); g.globalAlpha *= clamp(e * 3, 0, 1) * sai; g.translate(dx + lw, yDe(j)); g.scale(z, z); letra(w, -lw, 0); } g.restore(); } });
}

// ---------- pílulas: menção, lugar e link ----------
const TEMA = () => [{ bg: "#ffffff", tx: "#111111", ch: tinta() }, { bg: "#121216", tx: "#ffffff", ch: "rgba(255,255,255,.18)" }, { bg: tinta(), tx: "#ffffff", ch: "rgba(255,255,255,.24)" }, { bg: "rgba(255,255,255,.2)", tx: "#ffffff", bd: "rgba(255,255,255,.72)", ch: "rgba(255,255,255,.26)" }, { tx: "#ffffff", sk: true }];
const medePilula = i => { const sk = (i.estilo || 0) === 4; G.font = sk ? '700 62px "Cabin Sketch"' : `700 40px ${UI}`; i._t = corta(G, i.v, 520); const w = G.measureText(i._t).width; return { W: sk ? w + 78 : w + 112, H: 84, m: 20, w }; };
function pintaPilula(g, i, ic) {
  const m = i._, e = TEMA()[i.estilo || 0], x = -m.W / 2, k = escalaDe(g); g.textBaseline = "middle"; g.textAlign = "left";
  if (e.sk) { g.save(); sombra(g, k); icone(g, ic, x + 26, 0, 46, "#fff"); g.font = '700 62px "Cabin Sketch"'; g.fillStyle = "#fff"; g.fillText(i._t, x + 60, 2); g.restore(); return; }
  g.save(); g.shadowColor = "rgba(0,0,0,.2)"; g.shadowBlur = 18 * k; g.shadowOffsetY = 4 * k; g.fillStyle = e.bg; caixa(g, x, -42, m.W, 84, 42); g.fill(); g.restore(); if (e.bd) { g.strokeStyle = e.bd; g.lineWidth = 2; caixa(g, x + 1, -41, m.W - 2, 82, 41); g.stroke(); }
  const im = pronta(i._u); g.save(); g.beginPath(); g.arc(x + 43, 0, 29, 0, 7); g.clip(); if (im) cobre(g, im, x + 14, -29, 58, 58); else { g.fillStyle = e.ch; g.fillRect(x + 14, -29, 58, 58); icone(g, ic, x + 43, 0, 34, "#fff"); } g.restore();
  g.font = `700 40px ${UI}`; g.fillStyle = e.tx; g.fillText(i._t, x + 86, 2);
}

// ---------- hora e data ----------
const F = o => new Intl.DateTimeFormat("pt-BR", o), dois = n => String(n).padStart(2, "0");
const medeHora = i => { const e = i.estilo || 0; if (e === 1) return { W: 380, H: 190, m: 20 }; if (e === 2) return { W: 300, H: 300, m: 20 }; if (e === 3) return { W: 270, H: 300, m: 20 }; const d = new Date(i.d); if (e === 4) { G.font = '700 74px "Cabin Sketch"'; const v = i._t = F({ weekday: "long" }).format(d).replace("-feira", "") + ", " + dois(d.getHours()) + ":" + dois(d.getMinutes()); return { W: G.measureText(v).width + 16, H: 92, m: 24 }; } G.font = `800 150px ${UI}`; return { W: G.measureText(dois(d.getHours()) + ":" + dois(d.getMinutes())).width + 10, H: 150, m: 30 }; };
function pintaHora(g, i) {
  const e = i.estilo || 0, d = new Date(i.d), hh = dois(d.getHours()), mm = dois(d.getMinutes()), k = escalaDe(g); g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#fff";
  if (!e) { g.save(); sombra(g, k); g.font = `800 150px ${UI}`; g.fillText(hh + ":" + mm, 0, 8); g.restore(); return; }
  if (e === 4) { g.save(); sombra(g, k); g.font = '700 74px "Cabin Sketch"'; g.fillText(i._t, 0, 2); g.restore(); return; }
  if (e === 1) { for (const [x, v] of [[-97, hh], [97, mm]]) { const q = g.createLinearGradient(0, -95, 0, 95); q.addColorStop(0, "#2c2c31"); q.addColorStop(.5, "#1c1c20"); q.addColorStop(.5, "#26262b"); q.addColorStop(1, "#17171a"); g.fillStyle = q; caixa(g, x - 91, -95, 182, 190, 30); g.fill(); g.fillStyle = "#fff"; g.font = `800 138px ${UI}`; g.fillText(v, x, 8); g.fillStyle = "rgba(0,0,0,.75)"; g.fillRect(x - 91, -2, 182, 4); } return; }
  if (e === 2) { g.save(); g.shadowColor = "rgba(0,0,0,.3)"; g.shadowBlur = 22 * k; g.fillStyle = "#fff"; g.beginPath(); g.arc(0, 0, 146, 0, 7); g.fill(); g.restore(); g.strokeStyle = "#111"; g.lineCap = "round"; for (let n = 0; n < 60; n++) { const a = n * Math.PI / 30, r = n % 5 ? 130 : 118; g.lineWidth = n % 5 ? 2 : 6; g.beginPath(); g.moveTo(Math.sin(a) * r, -Math.cos(a) * r); g.lineTo(Math.sin(a) * 134, -Math.cos(a) * 134); g.stroke(); } const pt = (a, r, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(-Math.sin(a) * 16, Math.cos(a) * 16); g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); g.stroke(); }, mi = d.getMinutes() / 60 * 2 * Math.PI; pt((d.getHours() % 12 + d.getMinutes() / 60) / 12 * 2 * Math.PI, 68, 13, "#111"); pt(mi, 104, 9, "#111"); g.fillStyle = tinta(); g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill(); return; }
  g.save(); g.shadowColor = "rgba(0,0,0,.3)"; g.shadowBlur = 22 * k; g.fillStyle = "#fff"; caixa(g, -135, -150, 270, 300, 44); g.fill(); g.restore(); g.save(); caixa(g, -135, -150, 270, 300, 44); g.clip(); g.fillStyle = "#ff3b30"; g.fillRect(-135, -150, 270, 78); g.restore(); g.fillStyle = "#fff"; g.font = `700 36px ${UI}`; g.fillText(F({ month: "long" }).format(d), 0, -110); g.fillStyle = "#111"; g.font = `800 142px ${UI}`; g.fillText(String(d.getDate()), 0, 18); g.fillStyle = "#8a8a90"; g.font = `600 30px ${UI}`; g.fillText(F({ weekday: "long" }).format(d).replace("-feira", ""), 0, 112);
}

// ---------- cartões: pergunta, enquete e contagem ----------
const CARTAO = () => [{ bg: "#ffffff", tx: "#111111", cp: "#ececf1", ct: "#8a8a92" }, { bg: tinta(), tx: "#ffffff", cp: "rgba(255,255,255,.92)", ct: "#6c6c78" }, { bg: "rgba(18,18,24,.72)", tx: "#ffffff", cp: "rgba(255,255,255,.18)", ct: "rgba(255,255,255,.72)" }, { bg: "#fbf4df", tx: "#2a2a30", cp: "rgba(0,0,0,.07)", ct: "#8a8170", sk: true }];
const fonteCartao = (e, n) => e.sk ? `700 ${Math.round(n * 1.2)}px "Cabin Sketch"` : `750 ${n}px ${UI}`;
const medeCartao = (i, extra) => { const e = CARTAO()[i.estilo || 0]; G.font = fonteCartao(e, 44); const l = quebra(G, i.v || " ", 440); return { l, W: 520, H: l.length * 54 + extra, m: 30 }; };
function fundoCartao(g, m, e) { const k = escalaDe(g); g.save(); g.shadowColor = "rgba(0,0,0,.26)"; g.shadowBlur = 30 * k; g.shadowOffsetY = 8 * k; g.fillStyle = e.bg; caixa(g, -m.W / 2, -m.H / 2, m.W, m.H, 44); g.fill(); g.restore(); }
function titulo(g, m, e, y) { g.fillStyle = e.tx; g.font = fonteCartao(e, 44); g.textAlign = "center"; g.textBaseline = "middle"; m.l.forEach((s, j) => g.fillText(s, 0, y + 54 * (j + .5))); }
function pintaPergunta(g, i) { const m = i._, e = CARTAO()[i.estilo || 0]; fundoCartao(g, m, e); titulo(g, m, e, -m.H / 2 + 34); g.fillStyle = e.cp; caixa(g, -224, m.H / 2 - 106, 448, 76, 38); g.fill(); g.fillStyle = e.ct; g.font = `600 32px ${UI}`; g.fillText(i.fecho || "Responder", 0, m.H / 2 - 67); }
export const votos = v => { const a = (v || []).filter(x => x.opcao === 0).length, b = (v || []).filter(x => x.opcao === 1).length, t = a + b; return { a, b, t, pa: t ? Math.round(a / t * 100) : 50 }; };
function pintaEnquete(g, i) { const m = i._, e = CARTAO()[i.estilo || 0], y = m.H / 2 - 124, r = i._votos; fundoCartao(g, m, e); titulo(g, m, e, -m.H / 2 + 34); const v = votos(r), ab = i.op || ["Sim", "Não"]; g.save(); caixa(g, -230, y, 460, 94, 34); g.clip(); g.fillStyle = e.cp; g.fillRect(-230, y, 460, 94); if (r) { g.fillStyle = e.bg === tinta() ? "#111" : tinta(); g.globalAlpha = .92; g.fillRect(-230, y, 460 * v.pa / 100, 94); g.globalAlpha = 1; } g.restore(); g.fillStyle = "rgba(0,0,0,.14)"; if (!r) g.fillRect(-1, y + 18, 2, 58); g.textBaseline = "middle"; ab.forEach((t, j) => { const cx = r ? (j ? -230 + 460 * v.pa / 100 + 460 * (1 - v.pa / 100) / 2 : -230 + 460 * v.pa / 200) : j ? 115 : -115, larg = r ? 460 * (j ? 1 - v.pa / 100 : v.pa / 100) - 20 : 200; if (larg < 46) return; g.fillStyle = r && !j ? "#fff" : e.sk || e.bg === "#ffffff" || e.bg === tinta() ? "#1a1a1f" : "#fff"; g.textAlign = "center"; g.font = `750 34px ${UI}`; g.fillText(corta(g, t, larg), cx, y + (r ? 33 : 48)); if (r) { g.font = `600 26px ${UI}`; g.globalAlpha = .8; g.fillText((j ? 100 - v.pa : v.pa) + "%", cx, y + 68); g.globalAlpha = 1; } }); }
function pintaConta(g, i) { const m = i._, e = CARTAO()[[0, 1, 2][i.estilo || 0]]; fundoCartao(g, m, e); titulo(g, m, e, -m.H / 2 + 30); let s = Math.max(0, Math.round((new Date(i.ate) - Date.now()) / 1000)); const p = [["dias", Math.floor(s / 86400)], ["h", Math.floor(s / 3600) % 24], ["min", Math.floor(s / 60) % 60], ["s", s % 60]], y = m.H / 2 - 148; p.forEach(([n, v], j) => { const x = -180 + j * 120; g.fillStyle = e.cp; caixa(g, x - 53, y, 106, 92, 24); g.fill(); g.fillStyle = e.bg === tinta() ? "#111" : e.tx; g.font = `800 52px ${UI}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(dois(v), x, y + 49); g.fillStyle = e.tx; g.globalAlpha = .7; g.font = `600 24px ${UI}`; g.fillText(n, x, y + 114); g.globalAlpha = 1; }); }

// ---------- foto usada como figurinha ----------
const medeFoto = i => { const im = pronta(i._u), r = im ? im.naturalWidth / im.naturalHeight : 1, e = i.estilo || 0; if (e === 0) { const w = r > 1 ? 360 : 360 * r; return { W: w, H: w / r, m: 14 }; } if (e === 5) return { W: 330, H: 392, m: 22 }; return { W: 330, H: 330, m: 14 }; };
function pintaFoto(g, i) {
  const m = i._, im = pronta(i._u), e = i.estilo || 0, k = escalaDe(g), x = -m.W / 2, y = -m.H / 2; if (!im) { g.fillStyle = "rgba(255,255,255,.2)"; caixa(g, x, y, m.W, m.H, 30); g.fill(); return; }
  if (e === 5) { g.save(); g.shadowColor = "rgba(0,0,0,.34)"; g.shadowBlur = 24 * k; g.shadowOffsetY = 6 * k; g.fillStyle = "#fff"; g.fillRect(x, y, m.W, m.H); g.restore(); g.save(); g.beginPath(); g.rect(x + 18, y + 18, m.W - 36, m.W - 36); g.clip(); cobre(g, im, x + 18, y + 18, m.W - 36, m.W - 36); g.restore(); return; }
  g.save(); if (e === 0) caixa(g, x, y, m.W, m.H, i.solta ? 0 : 34); else if (e === 1) { g.beginPath(); g.arc(0, 0, 165, 0, 7); } else if (e === 2) caixa(g, x, y, m.W, m.H, 10); else { g.save(); if (e === 3) { g.translate(0, 8); forma(g, "coracao", 158); } else { g.translate(0, 10); forma(g, "estrela", 172); } g.restore(); } g.clip(); cobre(g, im, x, y, m.W, m.H); g.restore();
}

// ---------- música ----------
const capaMus = (g, s, x, y, t) => { const im = pronta(grande(s?.artwork)) || pronta(s?.artwork); if (im) return cobre(g, im, x, y, t, t); const q = g.createLinearGradient(x, y, x + t, y + t); q.addColorStop(0, tinta()); q.addColorStop(1, "#8f5bff"); g.fillStyle = q; g.fillRect(x, y, t, t); icone(g, "music_note_2", x + t / 2, y + t / 2, t * .5, "#fff"); };
const medeMusica = (i, s) => { const e = i.estilo || 0; if (e === 1) return { W: 340, H: 452, m: 26 }; if (e === 2) return { W: 380, H: 452, m: 22 }; if (e === 3) { G.font = '700 64px "Cabin Sketch"'; i._t = corta(G, s?.title || "Música", 520); const a = G.measureText(i._t).width; return { W: a + 74, H: s?.artist ? 122 : 78, m: 24 }; } G.font = `700 34px ${UI}`; i._t = corta(G, s?.title || "Música", 330); const a = G.measureText(i._t).width; G.font = `500 27px ${UI}`; i._a = corta(G, s?.artist || "", 330); return { W: Math.max(a, G.measureText(i._a).width) + 196, H: 104, m: 24 }; };
function pintaMusica(g, i, s, tempo, toca) {
  const m = i._, e = i.estilo || 0, k = escalaDe(g), x = -m.W / 2; g.textBaseline = "middle"; g.textAlign = "left"; const vai = toca && isFinite(tempo) ? tempo : 0;
  if (!e) {
    g.save(); g.shadowColor = "rgba(0,0,0,.24)"; g.shadowBlur = 22 * k; g.shadowOffsetY = 5 * k; g.fillStyle = "rgba(255,255,255,.96)"; caixa(g, x, -52, m.W, 104, 34); g.fill(); g.restore(); g.save(); caixa(g, x + 13, -39, 78, 78, 22); g.clip(); capaMus(g, s, x + 13, -39, 78); g.restore();
    g.fillStyle = "#111"; g.font = `700 34px ${UI}`; g.fillText(i._t, x + 108, i._a ? -17 : 1); g.fillStyle = "#76767e"; g.font = `500 27px ${UI}`; if (i._a) g.fillText(i._a, x + 108, 21);
    g.fillStyle = tinta(); for (let j = 0; j < 4; j++) { const q = vai ? 10 + 30 * Math.abs(Math.sin(vai / (190 + j * 47) + j * 1.7)) : [16, 32, 22, 12][j]; caixa(g, m.W / 2 - 60 + j * 11, -q / 2, 6, q, 3); g.fill(); } return;
  }
  if (e === 3) { g.save(); sombra(g, k); icone(g, "music_note_2", x + 26, s?.artist ? -22 : 0, 52, "#fff"); g.fillStyle = "#fff"; g.font = '700 64px "Cabin Sketch"'; g.fillText(i._t, x + 62, s?.artist ? -20 : 2); if (s?.artist) { g.font = `600 30px ${UI}`; g.fillText(corta(g, s.artist, m.W - 62), x + 64, 38); } g.restore(); return; }
  if (e === 1) { g.save(); g.shadowColor = "rgba(0,0,0,.42)"; g.shadowBlur = 34 * k; g.shadowOffsetY = 10 * k; g.fillStyle = "#222"; caixa(g, -170, -226, 340, 340, 38); g.fill(); g.restore(); g.save(); caixa(g, -170, -226, 340, 340, 38); g.clip(); capaMus(g, s, -170, -226, 340); g.restore(); }
  else { g.save(); g.translate(0, -42); g.rotate(vai / 1500); g.save(); g.shadowColor = "rgba(0,0,0,.4)"; g.shadowBlur = 26 * k; g.fillStyle = "#0e0e11"; g.beginPath(); g.arc(0, 0, 184, 0, 7); g.fill(); g.restore(); g.strokeStyle = "rgba(255,255,255,.07)"; g.lineWidth = 1.4; for (let r = 96; r < 180; r += 7) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } const q = g.createConicGradient ? g.createConicGradient(0, 0, 0) : null; if (q) { for (const [a, o] of [[0, 0], [.1, .16], [.2, 0], [.5, 0], [.6, .16], [.7, 0], [1, 0]]) q.addColorStop(a, `rgba(255,255,255,${o})`); g.fillStyle = q; g.beginPath(); g.arc(0, 0, 180, 0, 7); g.fill(); } g.save(); g.beginPath(); g.arc(0, 0, 86, 0, 7); g.clip(); capaMus(g, s, -86, -86, 172); g.restore(); g.fillStyle = "#0e0e11"; g.beginPath(); g.arc(0, 0, 9, 0, 7); g.fill(); g.restore(); }
  g.save(); sombra(g, k); g.textAlign = "center"; g.fillStyle = "#fff"; g.font = `700 40px ${UI}`; g.fillText(corta(g, s?.title || "Música", m.W), 0, m.H / 2 - 66); g.globalAlpha = .86; g.font = `500 30px ${UI}`; g.fillText(corta(g, s?.artist || "", m.W), 0, m.H / 2 - 24); g.restore();
}

// ---------- cada tipo de item ----------
const TIPO = {
  texto: { mede: medeTexto, pinta: pintaTexto }, emoji: { mede: () => ({ W: 176, H: 176, m: 18 }), pinta: (g, i) => { g.font = '150px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif'; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#000"; g.fillText(i.v, 0, 12); } },
  mencao: { mede: medePilula, pinta: (g, i) => pintaPilula(g, i, "at") }, lugar: { mede: medePilula, pinta: (g, i) => pintaPilula(g, i, "location_fill") }, link: { mede: medePilula, pinta: (g, i) => pintaPilula(g, i, "link") },
  hora: { mede: medeHora, pinta: pintaHora }, pergunta: { mede: i => medeCartao(i, 156), pinta: pintaPergunta }, enquete: { mede: i => medeCartao(i, 176), pinta: pintaEnquete }, conta: { mede: i => medeCartao(i, 200), pinta: pintaConta }, foto: { mede: medeFoto, pinta: pintaFoto },
  musica: { mede: (i, s) => medeMusica(i, s), pinta: (g, i, s, t, p) => pintaMusica(g, i, s, t, p) },
  fig: { mede: i => { const im = pronta(i._u), r = im ? im.naturalWidth / im.naturalHeight : i.r0 || 1; return r > 1 ? { W: 280, H: 280 / r, m: 0 } : { W: 280 * r, H: 280, m: 0 }; }, pinta: (g, i) => { const im = pronta(i._u); if (im) g.drawImage(im, -i._.W / 2, -i._.H / 2, i._.W, i._.H); } }
};
const vivo = i => i.t === "texto" ? i.anim : i.t === "musica" ? (i.estilo || 0) === 0 || i.estilo === 2 : i.t === "conta";
export const mede = (i, song) => i._ = TIPO[i.t].mede(i, song);
export const pintaItem = (g, i, song, tempo = Infinity, toca = true) => TIPO[i.t].pinta(g, i, song, tempo, toca);
// guarda só o que precisa ser gravado
export const limpa = i => Object.fromEntries(Object.entries(i).filter(([k]) => k[0] !== "_"));
// cada letra só é baixada quando aparece num texto
const vindo = new Map(), figtree = document.fonts.load("800 40px Figtree").catch(() => {}); export const letra = i => { const [, f, p] = FONTES[i || 0] || FONTES[0]; if (!vindo.has(i || 0)) vindo.set(i || 0, document.fonts.load(`${p} 40px "${f}"`).catch(() => {})); return vindo.get(i || 0); };
const letras = l => Promise.allSettled([figtree, letra(0), ...l.filter(i => i.t === "texto").map(i => letra(i.f))]);
// endereço das imagens de um item
export async function busca(i) { if (i._u && pronta(i._u)) return; const m = i.m || (i.t === "mencao" && i.uid && person(i.uid).avatar_path ? "looply-avatars|" + person(i.uid).avatar_path : ""); if (!m) return; const u = m.startsWith("blob:") || m.startsWith("data:") ? m : await linkAqui(m); i._u = u; await imagem(u); }

// ---------- palco: mostra a cena viva por cima da mídia ----------
export class Palco {
  constructor(el, o = {}) {
    this.el = el; this.o = o; this.itens = []; this.tracos = []; this.song = o.song || null; this.k = 1; this.toca = true; this.t0 = performance.now(); this.no = new Map(); this.raf = 0; this.quadro = 0;
    this.tela = document.createElement("canvas"); this.tela.className = "ce-d"; el.append(this.tela); this.ro = new ResizeObserver(() => this.ajusta()); this.ro.observe(el); this.ajusta();
  }
  define(itens, tracos) { this.itens = itens; const v = new Set(itens.map(i => i.id)); for (const [id, n] of this.no) if (!v.has(id)) { n.remove(); this.no.delete(id); } if (tracos) { this.tracos = tracos; this.risco(); } this.refaz(); const k = itens.filter(i => i.t === "texto").map(i => i.f || 0).join(); if (k !== this.lk) { this.lk = k; letras(itens).then(() => this.el.isConnected && this.refaz()); } }
  // enquanto o palco muda de tamanho só se move o que já está pintado; a nitidez volta quando ele para
  ajusta() {
    const w = this.el.clientWidth, h = this.el.clientHeight; if (!w || !h) return; const k = w / LARG; if (k === this.k && this._h === h) return; const pronto = Boolean(this._h); this.k = k; this._h = h;
    if (pronto) { this.itens.forEach(i => this.poe(i)); clearTimeout(this._t); this._t = setTimeout(() => this.nitido(), 140); } else this.nitido(); this.o.mudou?.();
  }
  nitido() { const w = this.el.clientWidth, h = this.el.clientHeight, d = Math.min(3, devicePixelRatio || 1), t = this.tela, W = Math.round(Math.min(1440, w * d)); if (!w) return; if (t.width !== W || t.height !== Math.round(W * h / w)) { t.width = W; t.height = Math.round(W * h / w); this.risco(); } this.refaz(); this.o.mudou?.(); }
  risco() { if (this.tela.width) tudo(this.tela, this.tracos, LARG); }
  refaz() { for (const i of this.itens) this.poe(i, true); this.anda(); }
  // cria ou atualiza o elemento de um item
  poe(i, novo) {
    if (i.yr != null && this._h) { i.y = i.yr * this._h / this.k; if (!this.o.vivo) delete i.yr; }
    if (i.t === "musica" && i.estilo === 4) { this.no.get(i.id)?.remove(); this.no.delete(i.id); return; }
    let n = this.no.get(i.id); const fig = i.t === "fig";
    if (!n) { n = document.createElement("div"); n.className = "ci ci-" + i.t; n.dataset.id = i.id; n.append(fig ? Object.assign(new Image(), { alt: "", draggable: false }) : document.createElement("canvas")); this.no.set(i.id, n); novo = true; if ((i.m || i.t === "mencao") && !pronta(i._u)) busca(i).then(() => this.poe(i, true)).catch(() => {}); }
    if (n.parentNode !== this.el) this.el.append(n);
    if (novo) { mede(i, this.song); const f = n.firstChild; f.style.cssText = `width:${i._.W + i._.m * 2}px;height:${i._.H + i._.m * 2}px;margin:${-(i._.H / 2 + i._.m)}px 0 0 ${-(i._.W / 2 + i._.m)}px`; n.style.setProperty("--w", i._.W + "px"); n.style.setProperty("--h", i._.H + "px"); if (fig) { if (i._u && f.src !== i._u) f.src = i._u; } else this.pinta(i, n); }
    n.style.transform = `translate(${i.x * this.k}px,${i.y * this.k}px) rotate(${i.r || 0}rad) scale(${(i.s || 1) * this.k})`; return n;
  }
  pinta(i, n = this.no.get(i.id)) {
    const c = n?.firstChild; if (!c || c.nodeName !== "CANVAS") return; const m = i._, d = Math.min(3, devicePixelRatio || 1); let q = (i.s || 1) * this.k * d; const w = m.W + m.m * 2, h = m.H + m.m * 2, mp = w * h * q * q; if (mp > 2.2e6) q *= Math.sqrt(2.2e6 / mp); q = Math.max(q, .4);
    const W = Math.ceil(w * q), H = Math.ceil(h * q); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const g = c.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); g.setTransform(q, 0, 0, q, W / 2, H / 2); TIPO[i.t].pinta(g, i, this.song, performance.now() - this.t0, this.toca);
  }
  // repinta quem se mexe
  anda() { const v = this.itens.some(vivo); if (!v) { cancelAnimationFrame(this.raf); this.raf = 0; return; } if (this.raf) return; const f = t => { this.raf = requestAnimationFrame(f); if (t - this.quadro < 30 || document.hidden || this.el.closest(".under")) return; this.quadro = t; for (const i of this.itens) if (vivo(i) && i._ && this.no.has(i.id)) this.pinta(i); }; this.raf = requestAnimationFrame(f); }
  item(id) { return this.itens.find(i => i.id === id); }
  fim() { clearTimeout(this._t); cancelAnimationFrame(this.raf); this.raf = 0; this.ro.disconnect(); this.no.forEach(n => n.remove()); this.no.clear(); this.tela.remove(); }
}
// quem se mexe precisa de tempo correndo ao exportar vídeo
export const temVida = c => c.itens.some(vivo);

// ---------- assar: tudo num arquivo só, na proporção original ----------
export async function prepara(c) { await letras(c.itens); const s = c.musica?.song; await Promise.allSettled([...c.itens.map(busca), ...(s?.artwork ? [imagem(grande(s.artwork))] : [])]); c.itens.forEach(i => mede(i, s)); }
export function porCima(g, w, c, tempo = Infinity) {
  if (c.tracos?.length) { const k = g._tr ||= document.createElement("canvas"); if (k.width !== g.canvas.width || k._n !== c.tracos.length) { k.width = g.canvas.width; k.height = g.canvas.height; k._n = c.tracos.length; tudo(k, c.tracos, LARG); } g.drawImage(k, 0, 0); }
  const k = w / LARG; for (const i of c.itens) { if (i.t === "musica" && i.estilo === 4) continue; g.save(); g.translate(i.x * k, i.y * k); g.rotate(i.r || 0); g.scale((i.s || 1) * k, (i.s || 1) * k); TIPO[i.t].pinta(g, i, c.musica?.song, tempo, true); g.restore(); }
}
export async function assa(midia, w, h, c) { c.itens.forEach(i => { if (i.yr != null) i.y = i.yr * LARG * h / w; }); await prepara(c); const t = document.createElement("canvas"); t.width = Math.round(w); t.height = Math.round(h); const g = t.getContext("2d"); pintar(g, midia, t.width, t.height, c.filtro); porCima(g, t.width, c); return t; }
export const nomeDe = id => nameOf(person(id));
