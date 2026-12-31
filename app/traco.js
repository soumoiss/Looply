// Pincéis do Why Now. Cada traço guarda só pontos: dá para desfazer, ampliar sem perder nitidez e redesenhar em qualquer tamanho.
export const PINCEIS = [["caneta", "Caneta"], ["marcador", "Marcador"], ["neon", "Neon"], ["giz", "Giz"], ["arco", "Arco-íris"], ["coracao", "Corações"], ["estrela", "Estrelas"], ["borracha", "Borracha"]];
export const CORES = ["#ffffff", "#000000", "#2f45e8", "#0a84ff", "#32ade6", "#00c7be", "#34c759", "#a4d037", "#ffcc00", "#ff9500", "#ff6a3d", "#ff3b30", "#ff2d92", "#ff8fc7", "#bf5af2", "#5e5ce6", "#8a5a33", "#c69a6d", "#f4d9c0", "#8e8e93", "#3a3a3c"];
const seme = (s, n) => { let x = Math.imul(s ^ (n * 0x9e3779b1), 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
export const claro = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return r * .299 + g * .587 + b * .114 > 150; };
const mistura = (c, k) => { const v = k > 0 ? 255 : 0, a = Math.abs(k); return "rgb(" + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * (1 - a) + v * a)).join() + ")"; };
export function forma(g, nome, r) { // coração e estrela, centrados
  g.beginPath();
  if (nome === "coracao") { g.moveTo(0, r * .92); g.bezierCurveTo(-r * 1.5, -r * .05, -r * .85, -r * 1.12, 0, -r * .42); g.bezierCurveTo(r * .85, -r * 1.12, r * 1.5, -r * .05, 0, r * .92); }
  else { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .46 : r; g[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q); } }
  g.closePath();
}

// um traço: { p pincel, c cor, w largura, s semente, x: [x, y, força, x, y, força…] }
export const novo = (p, c, w) => ({ p, c, w, s: Math.random() * 1e9 | 0, x: [] });
export const ponto = (t, x, y, f = 100) => t.x.push(Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(f));
const N = t => t.x.length / 3, P = (t, i) => [t.x[i * 3], t.x[i * 3 + 1], t.x[i * 3 + 2] / 100];
const meio = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

// desenha do ponto "de" em diante; "e" guarda a distância já percorrida pelos pincéis de carimbo
export function risca(g, t, e = {}, de = 0) {
  const n = N(t); if (!n) return; g.save(); g.lineCap = g.lineJoin = "round";
  if (t.p === "borracha") g.globalCompositeOperation = "destination-out";
  if (t.p === "giz" || t.p === "coracao" || t.p === "estrela") { carimba(g, t, e, de); g.restore(); return; }
  g.strokeStyle = g.fillStyle = t.p === "neon" ? "#fff" : t.c;
  if (n === 1) { const [x, y, f] = P(t, 0); if (t.p === "arco") g.fillStyle = "hsl(0 95% 60%)"; g.beginPath(); g.arc(x, y, Math.max(.5, largura(t, f) / 2), 0, 7); g.fill(); g.restore(); return; }
  for (let i = Math.max(1, de); i < n; i++) {
    const a = P(t, i - 1), b = P(t, i), z = i > 1 ? P(t, i - 2) : a, m0 = i > 1 ? meio(z, a) : a, m1 = i === n - 1 && e.fim ? b : meio(a, b);
    g.lineWidth = largura(t, (a[2] + b[2]) / 2);
    if (t.p === "arco") { e.d = (e.d || 0) + Math.hypot(m1[0] - m0[0], m1[1] - m0[1]); g.strokeStyle = `hsl(${e.d * .75 % 360} 95% 60%)`; }
    g.beginPath(); g.moveTo(m0[0], m0[1]); g.quadraticCurveTo(a[0], a[1], m1[0], m1[1]); g.stroke();
  }
  g.restore();
}
const largura = (t, f) => t.p === "caneta" ? t.w * f : t.p === "marcador" ? t.w * 1.7 : t.p === "borracha" ? t.w * 1.8 : t.p === "neon" ? t.w * .62 : t.w;
function carimba(g, t, e, de) {
  const n = N(t), giz = t.p === "giz", passo = giz ? Math.max(1.2, t.w * .16) : t.w * 1.55; e.d ??= 0; e.k ??= 0; e.prox ??= 0; g.fillStyle = t.c;
  const solta = (x, y) => {
    const k = e.k++;
    if (giz) { for (let j = 0; j < 9; j++) { const a = seme(t.s, k * 11 + j) * 6.283, r = Math.sqrt(seme(t.s, k * 13 + j + 5)) * t.w * .72, q = t.w * (.07 + seme(t.s, k * 17 + j) * .17); g.globalAlpha = .42 + seme(t.s, k * 19 + j) * .58; g.fillRect(x + Math.cos(a) * r, y + Math.sin(a) * r, q, q); } return; }
    const q = seme(t.s, k * 3), r = t.w * (.62 + seme(t.s, k * 7) * .5); g.save(); g.translate(x + (seme(t.s, k * 5) - .5) * t.w * .9, y + (seme(t.s, k * 9) - .5) * t.w * .9); g.rotate((q - .5) * 1.3); g.fillStyle = mistura(t.c, (seme(t.s, k * 23) - .45) * .5); forma(g, t.p, r); g.fill(); g.restore();
  };
  if (n === 1 && !de) { solta(t.x[0], t.x[1]); e.prox = passo; return; }
  for (let i = Math.max(1, de); i < n; i++) { const a = P(t, i - 1), b = P(t, i), d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!d) continue; let q = e.prox; while (q <= d) { solta(a[0] + (b[0] - a[0]) * q / d, a[1] + (b[1] - a[1]) * q / d); q += passo; } e.prox = q - d; }
}
// traço completo, com brilho e transparência; k = pixels por unidade da cena
export function completo(g, t, k) {
  if (t.p === "neon") { for (const [b, a] of [[2.6, .9], [1.1, 1]]) { g.save(); g.shadowColor = t.c; g.shadowBlur = t.w * b * k; g.globalAlpha = a; caminho(g, t, t.c, t.w * 1.05); g.restore(); } caminho(g, t, "#fff", t.w * .62); return; }
  if (t.p === "marcador") { const c = document.createElement("canvas"); c.width = g.canvas.width; c.height = g.canvas.height; const x = c.getContext("2d"); x.setTransform(g.getTransform()); risca(x, t, { fim: true }); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = .52; g.drawImage(c, 0, 0); g.restore(); c.width = c.height = 0; return; }
  risca(g, t, { fim: true });
}
function caminho(g, t, c, w) { const n = N(t); g.save(); g.lineCap = g.lineJoin = "round"; g.strokeStyle = g.fillStyle = c; g.lineWidth = w; g.beginPath(); if (n === 1) { g.arc(t.x[0], t.x[1], w / 2, 0, 7); g.fill(); g.restore(); return; } let a = P(t, 0); g.moveTo(a[0], a[1]); for (let i = 1; i < n; i++) { const b = P(t, i), m = i === n - 1 ? b : meio(a, b); g.quadraticCurveTo(a[0], a[1], m[0], m[1]); a = b; } g.stroke(); g.restore(); }
// todos os traços numa camada própria (a borracha só apaga o desenho, nunca a foto)
export function tudo(c, tracos, largCena) { const g = c.getContext("2d"), k = c.width / largCena; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(k, 0, 0, k, 0, 0); for (const t of tracos) completo(g, t, k); }
