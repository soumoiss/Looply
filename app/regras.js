// Regras puras dos jogos de tabuleiro: sem tela e sem internet, para poderem ser conferidas sozinhas.
const L = i => i >> 3, K = i => i & 7, dentro = (l, c) => l >= 0 && l < 8 && c >= 0 && c < 8, troca = (t, m) => { const a = [...t]; for (const [i, v] of Object.entries(m)) a[i] = v; return a.join(""); };
// ---------- damas brasileiras: captura obrigatória, lei da maioria e dama voadora ----------
export const damas = {
  ini: () => [...Array(64)].map((_, i) => (L(i) + K(i)) % 2 ? L(i) < 3 ? "p" : L(i) > 4 ? "b" : "." : ".").join(""),
  cor: x => x === "." ? "" : x.toLowerCase(),
  capturas(t, i) {
    const eu = this.cor(t[i]), dama = t[i] !== eu, out = [], D = [[1, 1], [1, -1], [-1, 1], [-1, -1]], vazio = j => t[j] === "." || j === i;
    const anda = (pos, cam, mortos) => { let achou = false; for (const [a, b] of D) { let l = L(pos) + a, c = K(pos) + b; if (dama) while (dentro(l, c) && vazio(l * 8 + c)) { l += a; c += b; } if (!dentro(l, c)) continue; const m = l * 8 + c; if (vazio(m) || this.cor(t[m]) === eu || mortos.includes(m)) continue; l += a; c += b; while (dentro(l, c) && vazio(l * 8 + c)) { achou = true; anda(l * 8 + c, [...cam, l * 8 + c], [...mortos, m]); if (!dama) break; l += a; c += b; } } if (!achou && mortos.length) out.push({ cam, mortos }); };
    anda(i, [i], []); return out;
  },
  lances(t, cor) {
    let l = []; for (let i = 0; i < 64; i++) if (this.cor(t[i]) === cor) l.push(...this.capturas(t, i)); if (l.length) { const m = Math.max(...l.map(x => x.mortos.length)); return l.filter(x => x.mortos.length === m); }
    for (let i = 0; i < 64; i++) { if (this.cor(t[i]) !== cor) continue; const dama = t[i] !== cor, f = cor === "b" ? -1 : 1; for (const [a, b] of dama ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : [[f, 1], [f, -1]]) { let y = L(i) + a, x = K(i) + b; while (dentro(y, x) && t[y * 8 + x] === ".") { l.push({ cam: [i, y * 8 + x], mortos: [] }); if (!dama) break; y += a; x += b; } } } return l;
  },
  faz(t, m) { const a = m.cam[0], z = m.cam.at(-1), o = Object.fromEntries(m.mortos.map(x => [x, "."])); let p = t[a]; if (p === "b" && L(z) === 0) p = "B"; if (p === "p" && L(z) === 7) p = "P"; return troca(t, { ...o, [a]: ".", [z]: p }); }
};
// ---------- xadrez ----------
const branca = x => x !== "." && x === x.toUpperCase(), lado = x => x === "." ? "" : branca(x) ? "b" : "p", RETO = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], CAV = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
export const xadrez = {
  ini: () => "rnbqkbnrpppppppp" + ".".repeat(32) + "PPPPPPPPRNBQKBNR",
  ataca(t, i, por) { // a casa i está na mira de quem é "por"?
    const l = L(i), c = K(i), q = (a, b) => dentro(l + a, c + b) ? t[(l + a) * 8 + c + b] : "", e = (x, p) => x && lado(x) === por && p.includes(x.toLowerCase()), f = por === "b" ? 1 : -1;
    if (e(q(f, 1), "p") || e(q(f, -1), "p") || CAV.some(([a, b]) => e(q(a, b), "n")) || [...RETO, ...DIAG].some(([a, b]) => e(q(a, b), "k"))) return true;
    for (const [D, p] of [[RETO, "rq"], [DIAG, "bq"]]) for (const [a, b] of D) { let n = 1; while (q(a * n, b * n) === ".") n++; if (e(q(a * n, b * n), p)) return true; } return false;
  },
  xeque(t, cor) { return this.ataca(t, t.indexOf(cor === "b" ? "K" : "k"), cor === "b" ? "p" : "b"); },
  // s = { t: tabuleiro, r: roques, e: casa de passagem }
  lances(s, cor, so = null) {
    const { t } = s, out = [], ou = cor === "b" ? "p" : "b", f = cor === "b" ? -1 : 1, poe = (a, z, x = {}) => { const d = this.faz(s, { a, z, ...x }, cor); if (!this.xeque(d.t, cor)) out.push({ a, z, ...x }); };
    for (let i = 0; i < 64; i++) { if (so !== null && i !== so || lado(t[i]) !== cor) continue; const p = t[i].toLowerCase(), l = L(i), c = K(i);
      if (p === "p") { const sobe = z => L(z) === (cor === "b" ? 0 : 7) ? ["q", "r", "b", "n"].forEach(v => poe(i, z, { v })) : poe(i, z); if (t[i + 8 * f] === ".") { sobe(i + 8 * f); if (l === (cor === "b" ? 6 : 1) && t[i + 16 * f] === ".") poe(i, i + 16 * f, { d: 1 }); } for (const b of [1, -1]) if (dentro(l + f, c + b)) { const z = i + 8 * f + b; if (lado(t[z]) === ou) sobe(z); else if (z === s.e) poe(i, z, { p: 1 }); } continue; }
      if (p === "n" || p === "k") { for (const [a, b] of p === "n" ? CAV : [...RETO, ...DIAG]) if (dentro(l + a, c + b) && lado(t[(l + a) * 8 + c + b]) !== cor) poe(i, (l + a) * 8 + c + b); if (p === "k" && !this.xeque(t, cor)) { const q = cor === "b" ? ["K", "Q"] : ["k", "q"]; if (s.r.includes(q[0]) && t[i + 1] === "." && t[i + 2] === "." && !this.ataca(t, i + 1, ou)) poe(i, i + 2, { o: 1 }); if (s.r.includes(q[1]) && t[i - 1] === "." && t[i - 2] === "." && t[i - 3] === "." && !this.ataca(t, i - 1, ou)) poe(i, i - 2, { o: 1 }); } continue; }
      for (const [a, b] of p === "r" ? RETO : p === "b" ? DIAG : [...RETO, ...DIAG]) { let y = l + a, x = c + b; while (dentro(y, x)) { const z = y * 8 + x; if (lado(t[z]) === cor) break; poe(i, z); if (t[z] !== ".") break; y += a; x += b; } } }
    return out;
  },
  faz(s, m, cor) { const { t } = s, x = { [m.a]: ".", [m.z]: m.v ? cor === "b" ? m.v.toUpperCase() : m.v : t[m.a] }; if (m.p) x[m.z + (cor === "b" ? 8 : -8)] = "."; if (m.o) { const d = m.z > m.a; x[d ? m.a + 3 : m.a - 4] = "."; x[d ? m.a + 1 : m.a - 1] = cor === "b" ? "R" : "r"; } let r = s.r; for (const [i, k] of [[60, "KQ"], [4, "kq"], [63, "K"], [56, "Q"], [7, "k"], [0, "q"]]) if (m.a === i || m.z === i) r = r.replace(new RegExp(`[${k}]`, "g"), ""); return { t: troca(t, x), r, e: m.d ? (m.a + m.z) / 2 : -1 }; },
  falta: t => { const p = [...t].filter(x => !".kK".includes(x)).map(x => x.toLowerCase()); return !p.length || p.length === 1 && "nb".includes(p[0]); }
};
// ---------- ligue 4: sete colunas por seis linhas ----------
export const ligue4 = {
  ini: () => ".".repeat(42), cai: (t, c) => { for (let l = 5; l >= 0; l--) if (t[l * 7 + c] === ".") return l * 7 + c; return -1; },
  ganhou(t, i) { const x = t[i], l = Math.floor(i / 7), c = i % 7; for (const [a, b] of [[0, 1], [1, 0], [1, 1], [1, -1]]) { const r = [i]; for (const s of [1, -1]) for (let n = 1; n < 4; n++) { const y = l + a * n * s, z = c + b * n * s; if (y < 0 || y > 5 || z < 0 || z > 6 || t[y * 7 + z] !== x) break; r.push(y * 7 + z); } if (r.length > 3) return r; } return null; }
};
// ---------- pontinhos: caixas de 5 por 5; h tem 6 linhas de 5 traços e v tem 5 linhas de 6 ----------
export const pontinhos = {
  ini: () => ({ h: "0".repeat(30), v: "0".repeat(30), c: "0".repeat(25) }),
  risca(s, d, i, n) { const x = { ...s, [d]: s[d].slice(0, i) + n + s[d].slice(i + 1) }, novas = []; for (let l = 0; l < 5; l++) for (let c = 0; c < 5; c++) if (x.c[l * 5 + c] === "0" && x.h[l * 5 + c] !== "0" && x.h[(l + 1) * 5 + c] !== "0" && x.v[l * 6 + c] !== "0" && x.v[l * 6 + c + 1] !== "0") novas.push(l * 5 + c); for (const k of novas) x.c = x.c.slice(0, k) + n + x.c.slice(k + 1); return { ...x, novas }; }
};
// ---------- cores: a carta serve? ----------
export const serve = (c, e) => c[0] === "x" || c[0] === e.cor || e.mesa[0] !== "x" && c[1] === e.mesa[1];
// ---------- frota da batalha naval ----------
export const frota = () => { for (;;) { const u = new Set(), f = []; for (const n of [5, 4, 3, 3, 2]) for (let k = 0; k < 400; k++) { const d = Math.random() < .5, l = Math.floor(Math.random() * (d ? 10 : 11 - n)), c = Math.floor(Math.random() * (d ? 11 - n : 10)), x = [...Array(n)].map((_, i) => d ? l * 10 + c + i : (l + i) * 10 + c); if (x.some(i => u.has(i))) continue; x.forEach(i => u.add(i)); f.push(x); break; } if (f.length === 5) return f; } };
