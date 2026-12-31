// Filtros e ajustes de cor. A mesma conta vale para a tela (CSS) e para o arquivo salvo (canvas).
// b brilho · c contraste · s saturação · e sépia · g cinza · h matiz · l camadas [mistura, cor, força]
export const FILTROS = [
  { n: "Original" },
  { n: "Velvet", c: 1.04, s: 1.16, e: .1 },
  { n: "Noir", g: 1, c: 1.18 },
  { n: "Golden", e: .29, s: 1.4, c: 1.04 },
  { n: "Nova", h: 13, s: 1.25 },
  { n: "Dream", b: 1.08, c: .92, s: .85 },
  { n: "Lume", b: 1.05, c: 1.05, s: 1.18, l: [["soft-light", "#ff9a3c", .5]] },
  { n: "Maré", c: 1.04, s: 1.12, l: [["soft-light", "#1f7ae0", .5]] },
  { n: "Rosé", b: 1.04, l: [["soft-light", "#ff5fa2", .5]] },
  { n: "Menta", b: 1.02, l: [["soft-light", "#2fd6a4", .46]] },
  { n: "Filme", c: 1.1, s: .84, e: .08, l: [["screen", "#1b2a4a", .55], ["soft-light", "#ffb066", .34]] },
  { n: "Névoa", b: 1.05, c: .86, s: .78, l: [["screen", "#6d7a94", .22]] },
  { n: "Carta", e: .62, c: .96, b: 1.04, s: .92, l: [["multiply", "#f3dfb8", .38]] },
  { n: "Neon", c: 1.14, s: 1.6, h: -12, l: [["screen", "#3a00ff", .26]] },
  { n: "Grafite", g: 1, c: 1.42, b: 1.06 }
];
export const AJUSTES = [["luz", "Luz", "sun_max"], ["contraste", "Contraste", "circle_lefthalf_fill"], ["cor", "Cor", "drop"], ["calor", "Calor", "thermometer"], ["desbota", "Desbotar", "circle"], ["vinheta", "Vinheta", "camera_filters"], ["grao", "Grão", "sparkles"]];
export const semFiltro = () => ({ i: 0, f: 100, a: {} });
export const temFiltro = f => Boolean(f && (f.i || Object.values(f.a || {}).some(Boolean)));

const IDENT = { b: 1, c: 1, s: 1, e: 0, g: 0, h: 0 };
function conta(f) {
  const p = FILTROS[f?.i || 0] || FILTROS[0], k = (f?.f ?? 100) / 100, a = f?.a || {}, r = {};
  for (const n in IDENT) r[n] = IDENT[n] + ((p[n] ?? IDENT[n]) - IDENT[n]) * k;
  r.b *= 1 + (a.luz || 0) / 100 * .45; r.c *= 1 + (a.contraste || 0) / 100 * .45; r.s *= 1 + (a.cor || 0) / 100 * (a.cor > 0 ? .9 : 1);
  if (a.desbota) { r.c *= 1 - a.desbota / 100 * .22; r.s *= 1 - a.desbota / 100 * .18; }
  const l = (p.l || []).map(([m, c, o]) => ({ m, c, o: o * k }));
  if (a.calor) l.push({ m: "soft-light", c: a.calor > 0 ? "#ff8a1f" : "#1f6dff", o: Math.abs(a.calor) / 100 * .62 });
  if (a.desbota) l.push({ m: "screen", c: "#5a5566", o: a.desbota / 100 * .42 });
  if (a.vinheta) l.push({ m: "multiply", v: a.vinheta / 100 });
  if (a.grao) l.push({ m: "overlay", r: a.grao / 100 });
  return { r, l };
}
export function css(f) {
  const { r } = conta(f), n = v => Math.round(v * 1000) / 1000, o = [];
  if (r.b !== 1) o.push(`brightness(${n(r.b)})`); if (r.c !== 1) o.push(`contrast(${n(r.c)})`); if (r.s !== 1) o.push(`saturate(${n(r.s)})`);
  if (r.e) o.push(`sepia(${n(r.e)})`); if (r.g) o.push(`grayscale(${n(r.g)})`); if (r.h) o.push(`hue-rotate(${n(r.h)}deg)`);
  return o.join(" ") || "none";
}
let grao = null;
const ruido = () => { if (grao) return grao; const c = document.createElement("canvas"); c.width = c.height = 180; const g = c.getContext("2d"), d = g.createImageData(180, 180); for (let i = 0; i < d.data.length; i += 4) { const v = 70 + Math.random() * 116; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); return grao = { c, u: c.toDataURL("image/png") }; };
// camadas por cima da mídia, na tela
export function vestir(midia, camadas, f) {
  const c = css(f); if (midia && midia.style.filter !== c) midia.style.filter = c === "none" ? "" : c; if (!camadas) return;
  camadas.innerHTML = conta(f).l.map(x => `<i style="mix-blend-mode:${x.m};${x.v ? `opacity:${x.v};background:radial-gradient(ellipse at center,#fff 42%,#000 118%)` : x.r ? `opacity:${x.r * .8};background:url(${ruido().u}) 0 0/140px` : `opacity:${x.o};background:${x.c}`}"></i>`).join("");
}
// matriz equivalente, para navegadores sem ctx.filter
export const temCanvas = "filter" in CanvasRenderingContext2D.prototype;
function matriz(r) {
  const X = (a, b) => { const o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) o.push(a[i * 4] * b[j] + a[i * 4 + 1] * b[4 + j] + a[i * 4 + 2] * b[8 + j] + (j === 3 ? a[i * 4 + 3] : 0)); return o; };
  const sat = s => [.213 + .787 * s, .715 - .715 * s, .072 - .072 * s, 0, .213 - .213 * s, .715 + .285 * s, .072 - .072 * s, 0, .213 - .213 * s, .715 - .715 * s, .072 + .928 * s, 0];
  const sep = v => { const t = 1 - v; return [.393 + .607 * t, .769 - .769 * t, .189 - .189 * t, 0, .349 - .349 * t, .686 + .314 * t, .168 - .168 * t, 0, .272 - .272 * t, .534 - .534 * t, .131 + .869 * t, 0]; };
  const gra = v => { const t = 1 - v; return [.2126 + .7874 * t, .7152 - .7152 * t, .0722 - .0722 * t, 0, .2126 - .2126 * t, .7152 + .2848 * t, .0722 - .0722 * t, 0, .2126 - .2126 * t, .7152 - .7152 * t, .0722 + .9278 * t, 0]; };
  const mat = d => { const a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [.213 + c * .787 - s * .213, .715 - c * .715 - s * .715, .072 - c * .072 + s * .928, 0, .213 - c * .213 + s * .143, .715 + c * .285 + s * .14, .072 - c * .072 - s * .283, 0, .213 - c * .213 - s * .787, .715 - c * .715 + s * .715, .072 + c * .928 + s * .072, 0]; };
  let m = [r.b, 0, 0, 0, 0, r.b, 0, 0, 0, 0, r.b, 0]; const o = 127.5 * (1 - r.c); m = X([r.c, 0, 0, o, 0, r.c, 0, o, 0, 0, r.c, o], m); m = X(sat(r.s), m); if (r.e) m = X(sep(r.e), m); if (r.g) m = X(gra(r.g), m); if (r.h) m = X(mat(r.h), m); return m;
}
// desenha a mídia já com o filtro
export function pintar(g, midia, w, h, f) {
  const c = css(f);
  if (c === "none") g.drawImage(midia, 0, 0, w, h);
  else if (temCanvas) { g.save(); g.filter = c; g.drawImage(midia, 0, 0, w, h); g.restore(); }
  else { g.drawImage(midia, 0, 0, w, h); const d = g.getImageData(0, 0, w, h), a = d.data, m = matriz(conta(f).r); for (let i = 0; i < a.length; i += 4) { const x = a[i], y = a[i + 1], z = a[i + 2]; a[i] = m[0] * x + m[1] * y + m[2] * z + m[3]; a[i + 1] = m[4] * x + m[5] * y + m[6] * z + m[7]; a[i + 2] = m[8] * x + m[9] * y + m[10] * z + m[11]; } g.putImageData(d, 0, 0); }
  for (const x of conta(f).l) {
    g.save(); g.globalCompositeOperation = x.m;
    if (x.v) { g.globalAlpha = x.v; g.translate(w / 2, h / 2); g.scale(w / 2, h / 2); const q = g.createRadialGradient(0, 0, 0, 0, 0, Math.SQRT2); q.addColorStop(.42, "#fff"); q.addColorStop(1, "#3c3c3c"); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); }
    else if (x.r) { g.globalAlpha = x.r * .8; const k = w / 412 * 140 / 180; g.scale(k, k); g.fillStyle = g.createPattern(ruido().c, "repeat"); g.fillRect(0, 0, w / k, h / k); }
    else { g.globalAlpha = x.o; g.fillStyle = x.c; g.fillRect(0, 0, w, h); }
    g.restore();
  }
}
