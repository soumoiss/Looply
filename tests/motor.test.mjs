// As regras dos jogos: partidas inteiras ao acaso em todos eles e cada regra do Uno.
import test from "node:test"; import assert from "node:assert/strict";
import { GENTE, MEIO, nova, age, visto, prazo, tempo, adianta, serveUno, corta, REGRAS, TEMAS } from "../app/motor.js";
import { damas, xadrez, frota } from "../app/regras.js";
const R = n => Math.floor(Math.random() * n), P = Array.from({ length: 12 }, (_, i) => `0000000${i.toString(16)}-0000-4000-8000-000000000000`), W = ["gato", "abacaxi", "guarda-chuva", "pão de queijo", "sol"];
let relogio = 1e12; const x = (g, extra = {}) => ({ agora: relogio, direta: false, presente: () => true, palavra: () => W[R(W.length)], ...extra });
const faz = (g, u, a, d, e) => { const c = structuredClone(g); try { const r = age(c, u, a, d, x(c, e)); if (r !== false) Object.assign(g, c); return true; } catch (er) { if (!er.recusa) { throw new Error("erro " + g.tipo + " " + a + " " + er.stack); } return er.message; } };
const cor = (g, u) => u === g.jogadores[((g.opcoes.rodada || 1) - 1) % 2] ? "b" : "p";
function jogada(g) {
  const v = g.vez, e = g.estado, s = g.segredo; relogio += 300 + R(2500);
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
const total = g => g.tipo === "cores" ? g.segredo.monte.length + g.segredo.descarte.length + 1 + Object.values(g.segredo.maos).reduce((a, m) => a + m.length, 0) : g.tipo === "domino" ? g.segredo.monte.length + g.estado.mesa.length + Object.values(g.segredo.maos).reduce((a, m) => a + m.length, 0) : null;

for (const tipo of Object.keys(GENTE)) test(`partidas inteiras de ${tipo}: nada trava, some ou vaza`, () => { const prev = { ok: 0, dif: 0 }, st = { partidas: 0, lances: 0, recusas: 0, venc: 0, emp: 0, max: 0 }; const N = tipo === "xadrez" ? 8 : 60;
  for (let k = 0; k < N; k++) {
    const [min, max] = GENTE[tipo], n = min + R(max - min + 1), g = nova(tipo, "c", P[0], {}, x()); if (tipo === "cores") g.opcoes.regras = Object.fromEntries(Object.keys(REGRAS).map(r => [r, R(2)]));
    for (let i = 1; i < n; i++) if (faz(g, P[i], "entra") !== true) throw Error("entra " + tipo); if (g.status === "aberta" && faz(g, P[0], "comeca") !== true) throw Error("comeca " + tipo); const q0 = total(g); let p = 0, seguidas = 0; if (MEIO.has(tipo) && g.jogadores.length > 2 && !R(3)) faz(g, g.vez || g.jogadores[R(g.jogadores.length)], "sai");
    while (g.status === "ativa" && p < 6000) { p++; if (prazo(g) && relogio >= prazo(g)) { if (!tempo(g, x())) throw Error("tempo"); continue; }
      // gente que sai, pede para entrar e volta no meio
      if (MEIO.has(tipo) && !R(40)) { const u = P[R(12)]; if (g.jogadores.includes(u)) { if (g.jogadores.length > 2) faz(g, u, "sai"); } else if (faz(g, u, "pede") === true && g.pedidos.includes(u)) faz(g, g.jogadores[0], R(4) ? "aceita" : "nega", u); if (g.status !== "ativa") break; if (total(g) !== q0) throw Error(tipo + " perdeu carta ao entrar ou sair: " + total(g) + " de " + q0); continue; }
      // alguém dormiu na vez e os outros pulam
      if (g.vez && g.jogadores.length > 2 && !R(50)) { relogio += 61000; if (prazo(g) && relogio >= prazo(g)) continue; const r = faz(g, g.jogadores.find(y => y !== g.vez), "pula"); if (r !== true) throw Error(tipo + " não pulou: " + r); if (total(g) !== q0) throw Error(tipo + " perdeu carta ao pular"); continue; }
      const [u, a, d] = jogada(g), antes = structuredClone(g), vis = visto(antes, u, relogio), pr = ["joga"].includes(a) ? adianta(vis, u, a, d) : null, r = faz(g, u, a, d); st.lances++; if (r !== true) { st.recusas++; if (++seguidas > 400) throw new Error("travou " + tipo + " " + r + " " + a + " " + JSON.stringify(g).slice(0, 600)); if (tipo === "stop" || tipo === "gartic") relogio += 800; continue; } seguidas = 0;
      if (q0 !== null && total(g) !== q0) throw new Error("sumiu carta " + tipo + " " + a + " " + q0 + " " + total(g));
      if (pr) { const z = visto(g, u, relogio); if (JSON.stringify([pr.estado.mesa, pr.estado.t, pr.minha]) === JSON.stringify([z.estado.mesa, z.estado.t, z.minha]) || z.estado.fez?.troca || z.estado.pagou) prev.ok++; else prev.dif++; }
      // nada secreto na visão dos outros
      for (const o of [...g.jogadores, P[11]]) { const z = visto(g, o, 0); if ("segredo" in z || "fora" in z) throw Error("vazou"); if (g.status === "ativa" && z.maos) throw Error("vazou mãos"); if (tipo === "gartic" && g.status === "ativa" && o !== g.estado.des && !g.estado.acertos.includes(o) && (z.palavra || JSON.stringify(z).includes('"' + g.segredo.palavra + '"') && g.estado.ultima !== g.segredo.palavra)) throw Error("vazou palavra"); }
      if (g.status === "ativa" && g.vez && !g.jogadores.includes(g.vez)) throw Error(tipo + " vez de quem não está"); }
    if (p >= 6000) throw new Error("não acabou " + tipo + " " + JSON.stringify(g.estado).slice(0, 300)); st.partidas++; st.max = Math.max(st.max, p); g.vencedor ? st.venc++ : st.emp++;
    // revanche com quem ficou na fila
    if (g.status === "fim" && g.jogadores.length >= 2) { const f = P.find(y => !g.jogadores.includes(y)); g.fila = R(2) && f ? [f] : []; const r = faz(g, g.jogadores[0], "denovo"); if (r !== true || g.status !== "ativa") throw Error("denovo " + tipo + " " + r); } }
  assert.equal(st.partidas, N); assert.ok(prev.dif <= prev.ok * .02, "a jogada adiantada no aparelho é igual à da sala"); });

// ---------- regras do Uno ----------
const A = P[0], B = P[1], C = P[2], mesa = (mesa_, maos, op = {}) => { const g = nova("cores", "c", A, {}, x()); g.jogadores = Object.keys(maos); g.status = "ativa"; g.vez = A; g.opcoes.regras = op; g.estado = { mesa: mesa_, cor: mesa_[0], sentido: 1, comprou: false, pena: 0 }; g.segredo = { maos, descarte: [], monte: Array.from({ length: 40 }, (_, i) => "d" + (i % 7 + 1)) }; return g; };
const n = (g, u) => g.segredo.maos[u].length;
test("0 troca as cartas com quem o jogador escolher", () => { const g = mesa("b3", { [A]: ["b0", "a1"], [B]: ["a2", "a3", "a4"], [C]: ["c1", "c2"] }); assert.equal(faz(g, A, "joga", { i: 0, com: B }), true); assert.equal(n(g, A), 3); assert.equal(n(g, B), 1); assert.equal(g.vez, B); });
test("9: quem bate a mão por último pega uma carta", () => { const g = mesa("b3", { [A]: ["b9", "a1", "a1"], [B]: ["a2", "a3"], [C]: ["c1", "c2"] }); faz(g, A, "joga", { i: 0 }); assert.ok(g.estado.tapa); assert.notEqual(faz(g, B, "joga", { i: 0 }), true); faz(g, C, "tapa"); faz(g, A, "tapa"); assert.equal(n(g, B), 3); assert.equal(n(g, A), 2); assert.equal(n(g, C), 2); assert.equal(g.estado.tapa, undefined); });
test("duas cartas iguais saem juntas", () => { const g = mesa("a3", { [A]: ["a5", "a5", "b1"], [B]: ["a2"], [C]: ["c1"] }); assert.equal(faz(g, A, "joga", { i: [0, 1] }), true); assert.equal(n(g, A), 1); const h = mesa("a3", { [A]: ["a5", "b5"], [B]: ["a2"] }); assert.notEqual(faz(h, A, "joga", { i: [0, 1] }), true); });
test("+2 em cima de +2 acumula e quem não tem compra tudo", () => { const g = mesa("a3", { [A]: ["am", "b1"], [B]: ["bm", "a1"], [C]: ["c1", "c2"] }); faz(g, A, "joga", { i: 0 }); assert.equal(g.estado.pena, 2); assert.equal(g.vez, B); faz(g, B, "joga", { i: 0 }); assert.equal(n(g, C), 6); assert.equal(g.vez, A); });
test("cortar: a carta igual sai fora da vez", () => { const g = mesa("a3", { [A]: ["a1", "b1"], [B]: ["a2", "a4"], [C]: ["a3", "c2"] }); assert.equal(faz(g, C, "joga", { i: 0 }), true); assert.equal(g.vez, A); const h = mesa("a3", { [A]: ["a1"], [B]: ["a3", "a4"] }, { corte: 0 }); assert.notEqual(faz(h, B, "joga", { i: 0 }), true); });
test("quem esquece de falar Uno pega duas", () => { const g = mesa("a3", { [A]: ["a5", "b1"], [B]: ["c2", "a4"] }); faz(g, A, "joga", { i: 0 }); assert.equal(g.estado.uno.u, A); assert.notEqual(faz(g, B, "pega"), true); relogio += 2000; assert.equal(faz(g, B, "pega"), true); assert.equal(n(g, A), 3); });
test("quem desiste sai, os outros continuam e ele pode voltar com o mesmo tanto de cartas", () => { const g = mesa("a3", { [A]: ["a5", "b1"], [B]: ["c2", "a4", "a6"], [C]: ["c1", "c3"] }); faz(g, B, "sai"); assert.deepEqual(g.jogadores, [A, C]); assert.equal(faz(g, B, "pede"), true); assert.ok(g.jogadores.includes(B)); assert.equal(n(g, B), 3); });
test("quem está de fora só entra se alguém da partida aceitar", () => { const g = mesa("a3", { [A]: ["a5", "b1"], [B]: ["c2", "a4"] }); faz(g, C, "pede"); assert.ok(!g.jogadores.includes(C)); assert.notEqual(faz(g, C, "aceita", C), true); assert.equal(faz(g, B, "aceita", C), true); assert.equal(n(g, C), 7); });
test("jogar de novo: quem já saiu da tela recebe convite, não entra à força", () => {
  const g = mesa("a3", { [A]: ["a5"], [B]: ["c2", "a4"] }); g.tipo = "velha"; g.status = "fim"; g.placar = { [A]: 2 }; assert.equal(faz(g, A, "denovo", undefined, { perto: u => u === A }), true); assert.equal(g.status, "aberta"); assert.deepEqual(g.jogadores, [A]); assert.equal(g.criador, A); assert.deepEqual(g.placar, { [A]: 2 });
  assert.equal(faz(g, B, "entra", undefined, { direta: true }), true); assert.equal(g.status, "ativa"); assert.deepEqual(g.jogadores, [A, B]);
  const h = mesa("a3", { [A]: ["a5"], [B]: ["c2"], [C]: ["c1"] }); h.status = "fim"; assert.equal(faz(h, A, "denovo", undefined, { perto: u => u !== C }), true); assert.equal(h.status, "ativa"); assert.deepEqual(h.jogadores, [A, B]); assert.equal(faz(h, C, "entra"), true); assert.equal(n(h, C), 7); assert.ok(h.jogadores.includes(C));
  const i = mesa("a3", { [A]: ["a5"], [B]: ["c2"] }); i.status = "fim"; assert.equal(faz(i, B, "denovo", undefined, { perto: () => true }), true); assert.equal(i.status, "ativa"); assert.deepEqual(i.jogadores, [A, B]);
});
test("dominó: quem ia abrir foi embora, outro abre; quem entrou levou o resto do monte, ninguém fica preso", () => {
  for (let k = 0; k < 300; k++) { const g = nova("domino", "c", A, {}, x()); faz(g, B, "entra"); faz(g, C, "entra"); faz(g, A, "comeca"); const q = g.vez; faz(g, q, "sai"); const v = g.vez, m = g.segredo.maos[v]; assert.ok(g.jogadores.includes(v)); assert.ok(g.estado.saida === null || m.some(p => p[0] === p[1] && p[0] === g.estado.saida)); const i = m.findIndex(p => g.estado.saida === null || p[0] === p[1] && p[0] === g.estado.saida); assert.equal(faz(g, v, "joga", { i, l: "d" }), true); }
  const g = mesa("a3", {}); g.tipo = "domino"; g.jogadores = [A, B]; g.vez = A; g.pedidos = [C]; g.estado = { mesa: [[6, 6]], pontas: [6, 6], e: 0, saida: 6, passou: [] }; g.segredo = { maos: { [A]: [[1, 2]], [B]: [[3, 6], [0, 1]] }, monte: [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [5, 5], [0, 2]] }; assert.equal(faz(g, B, "aceita", C), true); assert.equal(g.segredo.monte.length, 0); assert.equal(g.vez, B); assert.deepEqual(g.estado.passou, [A]);
});
test("dominó: pular quem ia abrir passa para quem tem a maior dupla", () => { for (let k = 0; k < 200; k++) { const g = nova("domino", "c", A, {}, x()); faz(g, B, "entra"); faz(g, C, "entra"); faz(g, A, "comeca"); const q = g.vez; relogio += 61000; assert.equal(faz(g, g.jogadores.find(y => y !== q), "pula"), true); assert.notEqual(g.vez, q); const m = g.segredo.maos[g.vez]; assert.ok(m.some(p => g.estado.saida === null || p[0] === p[1] && p[0] === g.estado.saida)); } });
