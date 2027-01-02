// A sala de jogo de verdade, com aparelhos de mentira que caem, voltam, pedem para entrar e desistem a qualquer hora.
import { GENTE, MEIO, nova, age, visto, prazo, tempo, adianta, serveUno, corta, REGRAS, TEMAS } from "../app/motor.js";
import { damas, xadrez, frota } from "../app/regras.js"; import { Mesas } from "../backend/neon-cloudflare/mesas.mjs";
import test from "node:test"; import assert from "node:assert/strict";
const R = n => Math.floor(Math.random() * n); let relogio = 1.8e12; Date.now = () => relogio; console.warn = () => {};
const cor = (g, u) => u === g.jogadores[((g.opcoes.rodada || 1) - 1) % 2] ? "b" : "p";
function jogada(g) {
  const v = g.vez, e = g.estado, s = g.segredo; 
  switch (g.tipo) {
    case "damas": { const l = damas.lances(e.t || damas.ini(), cor(g, v)); return [v, "joga", l[R(l.length)]]; }
    case "xadrez": { const l = xadrez.lances(e.t ? e : { t: xadrez.ini(), r: "KQkq", e: -1 }, cor(g, v)); return [v, "joga", l[R(l.length)]]; }
    case "ligue4": return [v, "joga", R(7)]; case "velha": return [v, "joga", R(9)];
    case "pontinhos": { const l = ["h", "v"].flatMap(k => [...(e[k] || "0".repeat(30))].map((c, i) => c === "0" ? k + "/" + i : "").filter(Boolean)); return [v, "joga", l[R(l.length)]]; }
    case "memoria": return [v, "joga", R(24)];
    case "batalha": if (e.fase === "frota") { const u = g.jogadores.find(y => !s.frotas[y]); return [u, "frota", frota()]; } { const ja = new Set((e.tiros[v] || []).map(t => t[0])), l = [...Array(100).keys()].filter(i => !ja.has(i)); return [v, "joga", l[R(l.length)]]; }
    case "domino": { const m = s.maos[v], i = m.findIndex(p => !e.pontas ? e.saida == null || p[0] === p[1] && p[0] === e.saida : p.some(n => e.pontas.includes(n))); return i >= 0 ? [v, "joga", { i, l: "ed"[R(2)] }] : [v, "compra"]; }
    case "cores": {
      if (e.tapa) { const u = g.jogadores.filter(y => !e.tapa.bateu.includes(y)); return [u[R(u.length)], "tapa"]; } if (e.uno && R(3)) { if (R(2)) return [e.uno.u, "uno"]; relogio += 1500; return [g.jogadores.find(y => y !== e.uno.u), "pega"]; }
      const fora = g.jogadores.filter(y => y !== v && s.maos[y].some(c => corta(c, g, y))); if (fora.length && R(2)) { const u = fora[0], i = s.maos[u].findIndex(c => corta(c, g, u)); return [u, "joga", { i, com: g.jogadores[R(g.jogadores.length)] }]; }
      const m = s.maos[v], ok = m.map((c, i) => i).filter(i => serveUno(m[i], e)); if (!ok.length) return e.comprou ? [v, "passa"] : [v, "compra"]; const i = ok[R(ok.length)], ig = m.map((c, k) => k).filter(k => m[k] === m[i]); return [v, "joga", { i: m[i][0] !== "x" && ig.length > 1 && R(2) ? ig.slice(0, 2) : i, x: "abcd"[R(4)], com: R(3) ? g.jogadores[R(g.jogadores.length)] : undefined }]; }
    case "stop": { const u = g.jogadores[R(g.jogadores.length)], f = (g.opcoes.temas || TEMAS.slice(0, 6)).map(() => (e.letra || "A") + "abc"[R(3)]); if (["espera", "pontos"].includes(e.fase)) return [u, "letra"]; if (e.fase === "escreve") return [u, e.parou ? "folha" : ["joga", "folha"][R(2)], f]; return R(3) ? [u, "ok"] : [u, "contra", R(6) + ":" + g.jogadores[R(g.jogadores.length)]]; }
    case "gartic": { const q = g.jogadores.filter(y => y !== e.des && !e.acertos.includes(y)), u = q[R(q.length)]; if (!R(5)) return [e.des, "dica"]; return [u, "chute", R(3) ? "xyz" : s.palavra]; }
  }
}

const P = Array.from({ length: 6 }, (_, i) => `0000000${i + 1}-0000-4000-8000-000000000000`), clona = v => v === undefined ? undefined : structuredClone(v);
function sala(kind, m) {
  const kv = new Map(), ws = new Set(); let al = null, erros = 0; const avisos = [], pushes = [];
  const S = { ctx: { storage: { kv: { get: k => clona(kv.get(k)), put: (k, v) => kv.set(k, clona(v)), delete: k => kv.delete(k) }, setAlarm: t => { al = t; } }, getWebSockets: () => [...ws], waitUntil: p => { Promise.resolve(p).catch(e => { console.log("waitUntil", e); erros++; }); } }, env: { PUSH: { jogo: async x => { pushes.push(x); }, mesa: async x => { if (Math.random() < .05) throw Error("banco fora"); JSON.stringify(x); } } },
    gente: () => ({ m, kind, jogos: true }), c: () => "b0000000-0000-4000-8000-000000000001", envia: (w, x) => { if (!w.vivo) return; const t = typeof x === "string" ? x : JSON.stringify(x); w.l.push(JSON.parse(t)); if (w.l.length > 6) w.l.shift(); const z = JSON.parse(t); if (z.type === "mesa" && z.g) w.g = z.g; }, para(ids, x, j) { for (const w of ws) { const a = w.a; if (ids.includes(a.userId) && (!j || a.j === j)) S.envia(w, x); } }, central: () => ({ avisa: async (ids, x) => { avisos.push([ids, x]); const on = ids.filter(u => [...ws].some(w => w.a.userId === u)); return { vis: on, on }; } }) };
  S.mesas = new Mesas(S); S.renasce = () => { S.mesas = new Mesas(S); }; // como depois de dormir
  return Object.assign(S, { kv, ws, avisos, pushes, al: () => al, zeraAl: () => { al = null; }, erros: () => erros, liga(u) { const w = { a: { userId: u, v: 2, j: null }, l: [], vivo: true, deserializeAttachment() { return clona(this.a); }, serializeAttachment(x) { this.a = clona(x); } }; ws.add(w); return w; }, cai(w) { w.vivo = false; ws.delete(w); const j = w.a.j; w.a = { ...w.a, j: null }; if (j) S.mesas.saiu(w.a.userId, j); } });
}
const VOLTAS = Number(process.env.VOLTAS || 24); let ruim = 0; const erro_ = console.error; console.error = (...a) => { ruim++; erro_(...a.map(x => String(x).slice(0, 700))); };
for (const j of Object.keys(GENTE)) test(`sala de ${j} com gente caindo, entrando, saindo e o banco falhando: nunca trava`, async () => { ruim = 0; const T = { fins: 0, passos: 0, presos: 0, revanches: 0, alarmes: 0 };
  for (let v = 0; v < VOLTAS; v++) {
    const dupla = R(2), m = dupla ? P.slice(0, 2) : P.slice(0, 3 + R(4)), S = sala(dupla ? "direct" : "group", m), W = new Map(), entra = u => { const w = S.liga(u); W.set(u, w); S.mesas.recebe(w, clona(w.a), { type: "olha", j }); return w; }, n = {}; const manda = (u, a, d) => { const w = W.get(u); if (!w) return null; n[u] = (n[u] || 0) + 1; S.mesas.recebe(w, clona(w.a), { type: "mesa", j, n: n[u], s: "s" + u.slice(0, 8), a, d }); const r = w.l.findLast(z => z.type === "feito"); return r?.e || true; };
    for (const u of m) if (R(4) || u === m[0]) entra(u); manda(m[0], "cria"); let g = S.mesas.le(j); if (!g) { console.log("não criou", j); ruim++; continue; } let parado = 0, ver = -1, passo = 0, fins = 0;
    for (; passo < 2500 && fins < 2; passo++) {
      relogio += 200 + R(1800); if (S.al() && relogio >= S.al()) { S.zeraAl(); T.alarmes++; await S.mesas.alarme(); } if (!R(60)) S.renasce(); g = S.mesas.le(j); if (!g) break;
      if (g.versao + g.id !== ver) { ver = g.versao + g.id; parado = 0; } else parado++;
      if (parado > 420) { T.presos++; if (T.presos < 3) console.log("PRESO", j, JSON.stringify({ ...g, nn: 0 }).slice(0, 1500), "na tela", [...W.keys()].map(x => x.slice(0, 8)).join(), "alarme", S.al() && S.al() - relogio); break; }
      const s = R(100), u = m[R(m.length)], dentro = g.jogadores.includes(u), on = W.has(u);
      if (s < 2) { if (on && W.size > 1) { S.cai(W.get(u)); W.delete(u); } } else if (s < 7) { if (!on) entra(u); } else if (s < 8 && MEIO.has(j)) { if (on && dentro && g.status === "ativa" && g.jogadores.length > 2) manda(u, "sai"); }
      if (g.status === "aberta") { const x = [...W.keys()]; if (!g.jogadores.some(y => W.has(y))) { const y = g.jogadores[0]; if (y && !W.has(y)) entra(y); } for (const y of x) if (!g.jogadores.includes(y) && R(2)) manda(y, R(12) ? "entra" : "recusa"); g = S.mesas.le(j); if (g.status === "aberta" && g.jogadores.length >= GENTE[j][0] && W.has(g.jogadores[0])) manda(g.jogadores[0], "comeca"); }
      else if (g.status === "cancelada") { const y = [...W.keys()][0]; if (y) manda(y, "cria"); } else if (g.status === "fim") { fins++; T.fins++; const y = g.jogadores.find(z => W.has(z)); if (y) { manda(y, "denovo"); T.revanches++; } else { const z = [...W.keys()][0]; if (z) manda(z, "cria"); } }
      else { if (!g.jogadores.includes(u) && on && !R(3)) manda(u, "pede"); for (const q of [...g.pedidos]) { const y = g.jogadores.find(z => W.has(z)); if (y) manda(y, R(4) ? "aceita" : "nega", q); } g = S.mesas.le(j); if (g.status !== "ativa") continue; if (g.vez && !W.has(g.vez)) { const y = g.jogadores.find(z => W.has(z)); if (y && g.jogadores.length > 2) { manda(y, "pula"); } else if (!R(4)) entra(g.vez); } const [q, a, d] = jogada(g) || []; if (q && W.has(q)) manda(q, a, d); else if (q && !g.vez && !R(6)) entra(q); }
      // a visão de cada um nunca leva segredo e cabe no fio
      for (const w of S.ws) if (w.g && ("segredo" in w.g || "nn" in w.g)) { console.log("vazou", j); ruim++; }
    }
    T.passos += passo; ruim += S.erros(); }
  assert.equal(T.presos, 0); assert.equal(ruim, 0); assert.ok(T.fins >= VOLTAS); });
