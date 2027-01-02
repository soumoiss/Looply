// Motor dos jogos: as regras de todos eles, sem tela e sem internet. Roda na sala direta, que decide, e no aparelho, que adianta a própria jogada.
import { damas, xadrez, ligue4, pontinhos, serve } from "./regras.js";

export const GENTE = { damas: [2, 2], xadrez: [2, 2], ligue4: [2, 2], batalha: [2, 2], velha: [2, 2], pontinhos: [2, 4], memoria: [2, 4], domino: [2, 4], cores: [2, 8], stop: [2, 12], gartic: [2, 10] };
// regras do Uno que a mesa liga e desliga; as que já vêm ligadas são as mais jogadas
export const REGRAS = { zero: ["0 troca as cartas", 1], sete: ["7 também troca", 0], nove: ["9 bate a mão", 1], dupla: ["Iguais juntas", 1], soma: ["+2 e +4 acumulam", 1], corte: ["Cortar fora da vez", 1], uno: ["Falar Uno", 1], ate: ["Comprar até servir", 0] };
export const regra = (g, k) => { const v = g.opcoes?.regras?.[k]; return v === undefined ? Boolean(REGRAS[k][1]) : Boolean(v); };
export const LETRAS = "ABCDEFGIJLMNOPRSTV", TEMAS = ["Nome", "Cidade ou país", "Animal", "Comida", "Objeto", "Filme ou série", "Cor", "Profissão", "Marca", "Fruta", "Música", "Parte do corpo", "Time", "Desenho", "Minha sogra é"];

const nao = t => { throw Object.assign(Error(t), { recusa: true }); }, sorte = n => crypto.getRandomValues(new Uint32Array(1))[0] % n;
export const mistura = l => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = sorte(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const segue = (g, u, p = 1) => { const j = g.jogadores, n = j.length, i = j.indexOf(u); return n ? j[((i + p) % n + n) % n] : null; };
const outro = (g, u) => g.jogadores.find(x => x !== u) || null, conta = (t, c) => [...t].filter(x => x === c).length;
export const sem = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const termina = (g, v = null) => { g.status = "fim"; g.vez = null; g.vencedor = v; g.ordem = [...g.jogadores]; if (v) g.placar = { ...g.placar, [v]: (g.placar[v] || 0) + 1 }; };
// quem tem mais; empate não tem vencedor
const maior = p => { const l = p.sort((a, b) => b[0] - a[0]); return l.length > 1 && l[0][0] === l[1][0] ? null : l[0]?.[1] || null; };
// no fim, a tela continua mostrando quem jogou, mesmo que alguém já tenha ido embora
export const naTela = g => g.status === "fim" && g.ordem?.length ? [...g.ordem, ...g.jogadores.filter(u => !g.ordem.includes(u))] : g.jogadores;
export const primeiro = g => naTela(g)[((g.opcoes.rodada || 1) - 1) % 2], cor = (g, u) => u === primeiro(g) ? "b" : "p";

// ---------- Uno ----------
const BARALHO = () => [..."abcd"].flatMap(c => [..."0123456789123456789ppvvmm"].map(v => c + v)).concat(Array(4).fill("xc"), Array(4).fill("xq"));
const tira = (g, u, n) => { const s = g.segredo, l = []; while (l.length < n) { if (!s.monte.length) { if (!s.descarte.length) break; s.monte = mistura(s.descarte); s.descarte = []; } l.push(s.monte.shift()); } s.maos[u] = [...(s.maos[u] || []), ...l]; return l; };
// com uma compra acumulada, só outra carta de compra segura
export const serveUno = (c, e) => e.pena ? c === "xq" || c[1] === "m" && c[0] !== "x" && e.penaT === "m" : serve(c, e);
export const corta = (c, g, u) => regra(g, "corte") && g.status === "ativa" && g.vez !== u && !g.estado.tapa && c === g.estado.mesa && c[0] !== "x";
const uno = {
  ini(g) { let b = mistura(BARALHO()); const maos = {}; for (const u of g.jogadores) maos[u] = b.splice(0, 7); const k = b.findIndex(c => /^[abcd][1-8]$/.test(c)), [m] = b.splice(k, 1); g.segredo = { monte: b, maos, descarte: [] }; g.estado = { mesa: m, cor: m[0], sentido: 1, comprou: false, pena: 0 }; },
  joga(g, u, d, x) {
    const e = g.estado, mao = g.segredo.maos[u] || [], is = [...new Set([].concat(d?.i ?? -1).map(Number))], cs = is.map(i => mao[i]), c = cs[0]; if (e.tapa) nao("tapa"); if (!c || cs.some(y => y !== c)) nao("carta"); const k = cs.length; if (k > 1 && (!regra(g, "dupla") || c[0] === "x")) nao("dupla");
    const corte = g.vez !== u; if (corte ? !corta(c, g, u) : !serveUno(c, e)) nao("carta"); const curinga = c[0] === "x"; if (curinga && !"abcd".includes(d.x || "-")) nao("cor");
    const v = c[1], resta = mao.filter((_, i) => !is.includes(i)), n = g.jogadores.length; g.segredo.maos[u] = resta; g.segredo.descarte.push(e.mesa, ...Array(k - 1).fill(c));
    let passo = 1, s = e.sentido, pena = e.pena || 0, penaT = e.penaT || null; if (!curinga && v === "v") n === 2 ? passo = 2 : s *= k % 2 ? -1 : 1; if (!curinga && v === "p") passo = n === 2 ? 2 : 1 + k; if (!curinga && v === "m") { pena += 2 * k; penaT = "m"; } if (c === "xq") { pena += 4; penaT = "q"; }
    const fez = { q: u, a: "joga", c, k, ...(corte ? { corte: 1 } : {}) }; g.estado = { mesa: c, cor: curinga ? d.x : c[0], sentido: s, comprou: false, pena, penaT, fez }; g.ultimo = u; if (!resta.length) return termina(g, u);
    const alvo = d.com && d.com !== u && g.jogadores.includes(d.com) ? d.com : null; if (!curinga && (v === "0" && regra(g, "zero") || v === "7" && regra(g, "sete")) && alvo) { const m = g.segredo.maos; [m[u], m[alvo]] = [m[alvo], m[u]]; fez.troca = alvo; }
    g.vez = segue(g, u, s * passo); if (regra(g, "uno") && g.segredo.maos[u].length === 1 && !fez.troca) g.estado.uno = { u, em: x.agora };
    if (!curinga && v === "9" && regra(g, "nove")) { g.estado.tapa = { de: u, bateu: [], ate: x.agora + 6000 }; return; } uno.cobra(g, x);
  },
  // quem recebe a compra e não tem como segurar compra na hora e perde a vez
  cobra(g, x) { const e = g.estado, u = g.vez; if (!e.pena || g.status !== "ativa" || x.cego && u !== x.cego) return; if (regra(g, "soma") && g.segredo.maos[u].some(c => serveUno(c, e))) return; uno.paga(g, u); },
  paga(g, u) { const e = g.estado, n = e.pena; tira(g, u, n); e.pena = 0; e.penaT = null; e.comprou = false; e.pagou = { u, n, v: g.versao + 1 }; if (e.uno?.u === u) delete e.uno; g.vez = segue(g, u, e.sentido); },
  compra(g, u, d, x) {
    const e = g.estado; if (g.vez !== u || e.tapa) nao("vez"); if (e.pena) { const n = e.pena; uno.paga(g, u); e.fez = { q: u, a: "compra", n }; g.ultimo = u; return; } if (e.comprou) nao("comprou");
    let n = 0; do { if (!tira(g, u, 1).length) break; n++; } while (regra(g, "ate") && !x.cego && !serve(g.segredo.maos[u].at(-1), e) && n < 30); e.comprou = true; delete e.uno; e.fez = { q: u, a: "compra", n }; g.ultimo = u; if (x.cego) return; if (!g.segredo.maos[u].some(c => serve(c, e))) { e.comprou = false; e.fez.passou = 1; g.vez = segue(g, u, e.sentido); }
  },
  passa(g, u) { const e = g.estado; if (g.vez !== u || !e.comprou) nao("vez"); e.comprou = false; e.fez = { q: u, a: "passa" }; g.ultimo = u; g.vez = segue(g, u, e.sentido); },
  tapa(g, u, d, x) { const t = g.estado.tapa; if (!t || t.bateu.includes(u)) nao("tapa"); t.bateu.push(u); if (t.bateu.length >= g.jogadores.length - 1) uno.julga(g, x); },
  julga(g, x) { const e = g.estado, t = e.tapa; if (!t) return; const falta = g.jogadores.filter(u => !t.bateu.includes(u)), perdeu = t.bateu.length ? falta : []; if (!x.cego) perdeu.forEach(u => tira(g, u, 1)); delete e.tapa; e.lento = { us: perdeu, v: g.versao + 1 }; if (e.uno && perdeu.includes(e.uno.u)) delete e.uno; uno.cobra(g, x); },
  uno(g, u) { const e = g.estado; if (e.uno?.u !== u) nao("uno"); delete e.uno; e.disse = { u, v: g.versao + 1 }; },
  pega(g, u, d, x) { const e = g.estado; if (!e.uno || e.uno.u === u || x.agora - e.uno.em < 1400) nao("uno"); const q = e.uno.u; delete e.uno; tira(g, q, 2); e.pego = { u: q, por: u, v: g.versao + 1 }; },
  prazo: g => g.estado.tapa?.ate || 0, tempo(g, x) { uno.julga(g, x); },
  entra(g, u, n) { g.segredo.maos[u] = []; tira(g, u, n || 7); }, sai(g, u) { const m = g.segredo.maos[u] || [], e = g.estado; g.segredo.monte.push(...m); delete g.segredo.maos[u]; if (e.uno?.u === u) delete e.uno; if (e.tapa) { e.tapa.bateu = e.tapa.bateu.filter(y => y !== u); } return m.length; },
  pula(g) { const e = g.estado, u = g.vez; if (e.pena) return uno.paga(g, u); e.comprou = false; e.fez = { q: u, a: "passa" }; g.vez = segue(g, u, e.sentido); }
};
// ---------- dominó ----------
const encaixa = (p, e) => !e.pontas ? e.saida == null || p[0] === p[1] && p[0] === e.saida : p.includes(e.pontas[0]) || p.includes(e.pontas[1]);
const domino = {
  ini(g) { const b = []; for (let a = 0; a < 7; a++) for (let c = a; c < 7; c++) b.push([a, c]); const m = mistura(b), maos = {}; let dupla = -1; for (const u of g.jogadores) { maos[u] = m.splice(0, 7); for (const [a, c] of maos[u]) if (a === c && a > dupla) { dupla = a; g.vez = u; } } g.segredo = { monte: m, maos }; g.estado = { mesa: [], pontas: null, e: 0, saida: dupla < 0 ? null : dupla, passou: [] }; },
  joga(g, u, d, x) {
    const e = g.estado, mao = g.segredo.maos[u] || [], p = mao[d?.i]; if (g.vez !== u) nao("vez"); if (!p || !encaixa(p, e)) nao("peca"); let [a, b] = p, l = d.l;
    if (!e.pontas) { e.mesa = [[a, b]]; e.pontas = [a, b]; e.e = 0; l = "d"; } else { const [pa, pb] = e.pontas, ve = p.includes(pa), vd = p.includes(pb); if (l !== "e" && l !== "d" || l === "e" && !ve || l === "d" && !vd) l = vd ? "d" : "e"; if (l === "e") { if (b !== pa) [a, b] = [b, a]; e.mesa = [[a, b], ...e.mesa]; e.pontas = [a, pb]; e.e++; } else { if (a !== pb) [a, b] = [b, a]; e.mesa = [...e.mesa, [a, b]]; e.pontas = [pa, b]; } }
    g.segredo.maos[u] = mao.filter((_, i) => i !== Number(d.i)); e.fez = { q: u, a: "joga", l }; e.passou = []; g.ultimo = u; if (!g.segredo.maos[u].length) return termina(g, u); g.vez = segue(g, u); domino.adianta(g, x);
  },
  compra(g, u, d, x) { const e = g.estado, m = g.segredo; if (g.vez !== u || !e.pontas || !m.monte.length || m.maos[u].some(p => p && encaixa(p, e))) nao("compra"); m.maos[u] = [...m.maos[u], m.monte.shift()]; e.fez = { q: u, a: "compra" }; e.passou = []; g.ultimo = u; if (!x.cego) domino.adianta(g, x); },
  // sem peça que sirva e sem monte, a vez passa sozinha; se ninguém puder jogar, ganha quem tem menos pontos
  adianta(g, x) { const e = g.estado, m = g.segredo; if (x.cego) return; for (let n = 0; !m.monte.length && e.pontas && !m.maos[g.vez].some(p => encaixa(p, e)); n++) { if (n >= g.jogadores.length) { e.fechado = true; return termina(g, maior(g.jogadores.map(u => [-m.maos[u].reduce((s, [a, b]) => s + a + b, 0), u]))); } e.passou = [...new Set([...e.passou, g.vez])]; g.vez = segue(g, g.vez); } },
  cabe: g => g.segredo.monte.length >= 7, entra(g, u, n) { g.segredo.maos[u] = g.segredo.monte.splice(0, n || 7); }, sai(g, u) { const m = g.segredo.maos[u] || []; g.segredo.monte.push(...m); delete g.segredo.maos[u]; return m.length; },
  // antes da primeira peça sai quem tem a maior dupla; se alguém entrou, saiu ou foi pulado, a conta é refeita
  abre(g, menos) { let dupla = -1, v = null; for (const u of g.jogadores) if (u !== menos) for (const [a, c] of g.segredo.maos[u] || []) if (a === c && a > dupla) { dupla = a; v = u; } g.estado.saida = dupla < 0 ? null : dupla; g.vez = v || (menos ? segue(g, menos) : g.vez); },
  depois(g, x) { if (x.cego) return; if (g.estado.pontas) domino.adianta(g, x); else domino.abre(g); },
  pula(g, x) { const u = g.vez, e = g.estado; e.fez = { q: u, a: "passa" }; if (!e.pontas) return domino.abre(g, u); e.passou = [u]; g.vez = segue(g, u); domino.adianta(g, x); }
};
// ---------- batalha naval ----------
const batalha = {
  ini(g) { g.estado = { fase: "frota", tiros: {}, afundados: {} }; g.segredo = { frotas: {} }; },
  frota(g, u, d) { const e = g.estado; if (e.fase !== "frota" || !g.jogadores.includes(u)) nao("fase"); const ok = Array.isArray(d) && d.length === 5 && d.map(n => n.length).sort().join() === "2,3,3,4,5", cel = ok ? d.flat() : []; if (!ok || new Set(cel).size !== 17 || cel.some(i => !Number.isInteger(i) || i < 0 || i > 99) || d.some(n => { const s = [...n].sort((a, b) => a - b), p = s[1] - s[0]; return p !== 1 && p !== 10 || s.some((c, i) => i && c - s[i - 1] !== p) || p === 1 && Math.floor(s[0] / 10) !== Math.floor(s.at(-1) / 10); })) nao("frota"); g.segredo.frotas[u] = d; if (g.segredo.frotas[outro(g, u)]) e.fase = "tiros"; },
  joga(g, u, d) { const e = g.estado, o = outro(g, u), k = Number(d); if (e.fase !== "tiros" || g.vez !== u) nao("vez"); const t = e.tiros[u] || []; if (!(k >= 0 && k < 100) || t.some(x => x[0] === k)) nao("tiro"); const f = g.segredo.frotas[o], n = f.find(y => y.includes(k)), todos = new Set([...t.map(y => y[0]), k]), fundo = Boolean(n && n.every(c => todos.has(c))); e.tiros = { ...e.tiros, [u]: [...t, [k, Boolean(n)]] }; if (fundo) e.afundados = { ...e.afundados, [u]: [...(e.afundados[u] || []), n] }; e.fez = { q: u, k, ok: Boolean(n), fundo }; g.ultimo = u; if (fundo && e.afundados[u].length === 5) return termina(g, u); if (!n) g.vez = o; }
};
// ---------- stop ----------
export const temas = g => g.opcoes.temas || TEMAS.slice(0, 6);
const stop = {
  ini(g) { g.estado = { fase: "espera", rodada: 0, usadas: "", pontos: {} }; g.segredo = { folhas: {} }; g.vez = null; },
  letra(g, u, d, x) { const e = g.estado; if (!["espera", "pontos"].includes(e.fase)) nao("fase"); let l = [...LETRAS].filter(y => !e.usadas.includes(y)); if (!l.length) { l = [...LETRAS]; e.usadas = ""; } const c = l[sorte(l.length)]; g.estado = { fase: "escreve", letra: c, usadas: e.usadas + c, rodada: e.rodada + 1, pontos: e.pontos, ate: x.agora + 100000, contra: {}, ok: [] }; g.segredo = { folhas: {} }; },
  guarda(g, u, d) { if (g.estado.fase !== "escreve" || !Array.isArray(d)) nao("fase"); g.segredo.folhas[u] = d.slice(0, 12).map(t => String(t ?? "").trim().slice(0, 40)); },
  folha(g, u, d, x) { stop.guarda(g, u, d); const s = g.segredo.pronta ||= []; if (!s.includes(u)) s.push(u); if (g.estado.parou && g.jogadores.every(y => s.includes(y) || !x.presente(y))) stop.tempo(g, x); },
  joga(g, u, d, x) { stop.guarda(g, u, d); (g.segredo.pronta ||= []).push(u); const e = g.estado; if (!e.parou) { e.parou = u; e.ate = x.agora + 3500; } if (g.jogadores.every(y => g.segredo.pronta.includes(y) || !x.presente(y))) stop.tempo(g, x); },
  contra(g, u, d) { const e = g.estado, [i, q] = String(d).split(":"); if (e.fase !== "corrige" || !(i >= 0 && i < temas(g).length) || !g.jogadores.includes(q)) nao("fase"); const l = e.contra[d] || []; e.contra = { ...e.contra, [d]: l.includes(u) ? l.filter(y => y !== u) : [...l, u] }; },
  ok(g, u, d, x) { const e = g.estado; if (e.fase !== "corrige") nao("fase"); if (!e.ok.includes(u)) e.ok = [...e.ok, u]; if (g.jogadores.every(y => e.ok.includes(y) || !x.presente(y))) stop.soma(g, x); },
  soma(g, x) { const e = g.estado, L = sem(e.letra), T = temas(g), r = (u, i) => sem(e.folhas[u]?.[i]), ganho = {}, pontos = { ...e.pontos }; for (const u of g.jogadores) { let s = 0; T.forEach((_, i) => { const a = r(u, i); if (!a || a[0] !== L || (e.contra[i + ":" + u]?.length || 0) * 2 >= g.jogadores.length) return; s += g.jogadores.some(y => y !== u && r(y, i) === a) ? 5 : 10; }); ganho[u] = s; pontos[u] = (pontos[u] || 0) + s; } Object.assign(e, { fase: "pontos", ganho, pontos, ate: 0 }); if (e.rodada >= (g.opcoes.rodadas || 3)) termina(g, maior(g.jogadores.map(u => [pontos[u], u]))); },
  prazo: g => ["escreve", "corrige"].includes(g.estado.fase) ? g.estado.ate + (g.estado.fase === "escreve" ? 900 : 0) : 0,
  tempo(g, x) { const e = g.estado; if (e.fase === "escreve") Object.assign(e, { fase: "corrige", folhas: { ...g.segredo.folhas }, ok: [], ate: x.agora + 90000 }); else if (e.fase === "corrige") stop.soma(g, x); },
  entra() {}, sai() { return 0; }
};
// ---------- gartic ----------
const limpo = t => sem(t).replace(/[^a-z0-9]/g, "");
export const distancia = (a, b) => { let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(p[j] + 1, n[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = n; } return p[b.length]; };
const gartic = {
  ini(g, x) { g.vez = null; g.estado = { turno: 0, pontos: {}, acertos: [] }; g.segredo = { usadas: g.segredo?.usadas || [] }; gartic.vira(g, x); },
  vira(g, x) {
    const e = g.estado, s = g.segredo, n = g.jogadores.length, tot = n * (g.opcoes.ciclos || 2); let t = e.turno; while (t < tot && !x.presente(g.jogadores[t % n])) t++; if (n < 2 || t >= tot || e.turno >= tot) { e.ultima = s.palavra; termina(g, maior(g.jogadores.map(u => [e.pontos[u] || 0, u]))); return; }
    const p = x.palavra(g.opcoes.cat || "animais", s.usadas); s.usadas = [...s.usadas, p].slice(-60); g.estado = { turno: t + 1, des: g.jogadores[t % n], ate: x.agora + (g.opcoes.dur || 75) * 1000, acertos: [], pontos: e.pontos, ultima: s.palavra || null, dicas: 0 }; g.segredo = { usadas: s.usadas, palavra: p, rev: [] }; x.novaTela?.();
  },
  chute(g, u, d, x) {
    const e = g.estado, t = String(d || "").trim().slice(0, 96), a = limpo(t), p = limpo(g.segredo.palavra); if (!t || e.des === u || x.agora >= e.ate || e.acertos.includes(u)) nao("chute"); const k = distancia(a, p); if (a !== p && !(p.length >= 5 && k <= (p.length >= 10 ? 2 : 1))) { x.diz?.(k <= (p.length >= 9 ? 3 : 2) ? "quase" : "errou", t); return false; }
    const falta = Math.max(0, e.ate - x.agora) / 1000, dur = g.opcoes.dur || 75, v = Math.max(15, 100 + Math.ceil(falta * 100 / dur) - e.dicas * 10) + (e.acertos.length ? 0 : 20); e.acertos = [...e.acertos, u]; e.pontos = { ...e.pontos, [u]: (e.pontos[u] || 0) + v, [e.des]: (e.pontos[e.des] || 0) + 25 }; x.diz?.("acertou", ""); if (g.jogadores.every(y => y === e.des || e.acertos.includes(y) || !x.presente(y))) gartic.vira(g, x);
  },
  dica(g, u) { const e = g.estado, s = g.segredo, l = [...s.palavra]; if (e.des !== u || e.acertos.length || s.rev.length >= Math.max(1, Math.floor(l.length / 2))) nao("dica"); const q = l.map((c, i) => i).filter(i => /[\p{L}\p{N}]/u.test(l[i]) && !s.rev.includes(i)); if (!q.length) nao("dica"); s.rev.push(q[sorte(q.length)]); e.dicas = s.rev.length; },
  passa(g, u, d, x) { if (g.estado.des !== u || g.estado.acertos.length) nao("vez"); gartic.vira(g, x); },
  prazo: g => g.estado.ate || 0, tempo(g, x) { gartic.vira(g, x); }, entra() {}, sai(g, u, x) { if (g.estado.des === u && g.jogadores.length > 1) x.viraJa = true; return 0; }, depois(g, x) { const e = g.estado; if (x.viraJa || e.acertos.length && g.jogadores.every(y => y === e.des || e.acertos.includes(y))) gartic.vira(g, x); }
};
export const mascara = (p, rev, tudo) => [...String(p || "")].map((c, i) => tudo || rev?.includes(i) || !/[\p{L}\p{N}]/u.test(c) ? c : "•").join("");

// ---------- cada jogo: como começa e o que pode fazer ----------
const vezDe = (g, u) => g.vez === u || nao("vez");
export const MOTOR = {
  damas: { ini(g) { g.estado = {}; g.segredo = {}; }, joga(g, u, d) { vezDe(g, u); const e = g.estado, t0 = e.t || damas.ini(), c = cor(g, u), o = c === "b" ? "p" : "b", m = damas.lances(t0, c).find(x => x.cam.join() === [].concat(d?.cam || []).join()) || nao("lance"), t = damas.faz(t0, m), q = t0[m.cam[0]] !== c && !m.mortos.length ? (e.q || 0) + 1 : 0; g.estado = { t, q, u: { a: m.cam[0], z: m.cam.at(-1), cam: m.cam } }; g.ultimo = u; if (!damas.lances(t, o).length) return termina(g, u); if (q >= 40) return termina(g); g.vez = outro(g, u); } },
  xadrez: { ini(g) { g.estado = {}; g.segredo = {}; }, joga(g, u, d) { vezDe(g, u); const a = g.estado.t ? g.estado : { t: xadrez.ini(), r: "KQkq", e: -1 }, c = cor(g, u), o = c === "b" ? "p" : "b", l = xadrez.lances(a, c, d?.a).filter(x => x.z === d?.z), m = l.find(x => !x.v || x.v === (d.v || "q")) || nao("lance"), r = xadrez.faz(a, m, c), muda = a.t[m.a].toLowerCase() === "p" || a.t[m.z] !== "."; let x = 7; for (const k of r.t + c + r.r + r.e) x = x * 31 + k.charCodeAt(0) >>> 0; const h = [...(muda ? [] : a.h || []), x.toString(36)], q = muda ? 0 : (a.q || 0) + 1; g.estado = { ...r, q, h, u: { a: m.a, z: m.z } }; g.ultimo = u; if (!xadrez.lances(r, o).length) return termina(g, xadrez.xeque(r.t, o) ? u : null); if (q >= 100 || h.filter(y => y === h.at(-1)).length > 2 || xadrez.falta(r.t)) return termina(g); g.vez = outro(g, u); } },
  ligue4: { ini(g) { g.estado = {}; g.segredo = {}; }, joga(g, u, d) { vezDe(g, u); const t = g.estado.t || ligue4.ini(), c = Number(d), i = c >= 0 && c < 7 ? ligue4.cai(t, c) : -1; if (i < 0) nao("coluna"); const n = t.slice(0, i) + "ab"[g.jogadores.indexOf(u)] + t.slice(i + 1), v = ligue4.ganhou(n, i); g.estado = { t: n, u: i, v }; g.ultimo = u; if (v) return termina(g, u); if (!n.includes(".")) return termina(g); g.vez = outro(g, u); } },
  velha: { ini(g) { g.estado = { t: ".........", w: null }; g.segredo = {}; }, joga(g, u, d) { vezDe(g, u); const i = Number(d), t = g.estado.t; if (!(i >= 0 && i < 9) || t[i] !== ".") nao("casa"); const n = t.slice(0, i) + (cor(g, u) === "b" ? "x" : "o") + t.slice(i + 1), w = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]].find(l => n[l[0]] !== "." && n[l[0]] === n[l[1]] && n[l[0]] === n[l[2]]) || null; g.estado = { t: n, w, u: i }; g.ultimo = u; if (w) return termina(g, u); if (!n.includes(".")) { g.placar = { ...g.placar, velha: (g.placar.velha || 0) + 1 }; return termina(g); } g.vez = outro(g, u); } },
  pontinhos: { ini(g) { g.estado = { ...pontinhos.ini(), do: {} }; g.segredo = {}; }, joga(g, u, d) { vezDe(g, u); const [k, i] = String(d).split("/"), e = g.estado; if (!"hv".includes(k) || e[k]?.[i] !== "0") nao("traco"); const dono = Object.entries(e.do).find(([, x]) => x === u)?.[0] || String(Object.keys(e.do).length + 1), { novas, ...r } = pontinhos.risca({ h: e.h, v: e.v, c: e.c }, k, Number(i), dono); g.estado = { ...r, do: { ...e.do, [dono]: u }, u: d }; g.ultimo = u; if (!r.c.includes("0")) return termina(g, maior(g.jogadores.map(y => [conta(r.c, Object.entries(g.estado.do).find(([, x]) => x === y)?.[0] || "-"), y]))); g.vez = novas.length ? u : segue(g, u); }, entra() {}, sai() { return 0; } },
  memoria: { ini(g) { const s = mistura([...Array(28).keys()]).slice(0, 12); g.estado = { cartas: mistura([...s, ...s]), achadas: {}, abertas: [] }; g.segredo = {}; }, joga(g, u, d) { vezDe(g, u); const i = Number(d), e = g.estado, a = e.abertas.length === 1 ? e.abertas : []; if (!(i >= 0 && i < e.cartas.length) || e.achadas[i] !== undefined || a.includes(i)) nao("carta"); g.ultimo = u; if (!a.length) { e.abertas = [i]; return; } if (e.cartas[a[0]] !== e.cartas[i]) { e.abertas = [a[0], i]; g.vez = segue(g, u); return; } e.achadas = { ...e.achadas, [a[0]]: u, [i]: u }; e.abertas = []; if (Object.keys(e.achadas).length === e.cartas.length) termina(g, maior(g.jogadores.map(y => [Object.values(e.achadas).filter(x => x === y).length, y]))); }, entra() {}, sai(g) { if (g.estado.abertas.length === 1) g.estado.abertas = []; return 0; } },
  cores: uno, domino, batalha, stop, gartic
};
const LIVRES = { cores: ["joga", "compra", "passa", "tapa", "uno", "pega"], domino: ["joga", "compra"], batalha: ["joga", "frota"], stop: ["letra", "folha", "joga", "contra", "ok"], gartic: ["chute", "dica", "passa"] };
export const MEIO = new Set(["cores", "domino", "memoria", "pontinhos", "stop", "gartic"]); // nestes dá para entrar com a partida andando

// ---------- a mesa ----------
export const nova = (tipo, c, u, opcoes, x) => ({ id: crypto.randomUUID(), c, tipo, criador: u, jogadores: [u], status: "aberta", opcoes: { ...(opcoes || {}) }, estado: {}, segredo: {}, vez: null, ultimo: null, versao: 0, vencedor: null, placar: {}, pedidos: [], fila: [], fora: {}, recusas: [], criada: x.agora, em: x.agora });
function inicia(g, x) {
  const [min, max] = GENTE[g.tipo]; g.fila = (g.fila || []).filter(u => !g.jogadores.includes(u));
  // quem esperava entra; nos jogos de dois, no lugar de quem perdeu
  if (max === 2 && g.fila.length && g.jogadores.length > 1) g.jogadores = [g.vencedor && g.jogadores.includes(g.vencedor) ? g.vencedor : g.jogadores[0]]; while (g.fila.length && g.jogadores.length < max) g.jogadores.push(g.fila.shift()); if (g.jogadores.length < min) nao("gente");
  const r = g.opcoes.rodada || 0; g.status = "ativa"; g.vencedor = null; g.ultimo = null; g.ordem = null; g.fora = {}; g.pedidos = []; g.recusas = []; g.vez = g.jogadores[r % g.jogadores.length]; g.opcoes = { ...g.opcoes, rodada: r + 1 }; MOTOR[g.tipo].ini(g, x);
}
const entraMeio = (g, u, x) => { const [, max] = GENTE[g.tipo], M = MOTOR[g.tipo]; g.pedidos = g.pedidos.filter(y => y !== u); if (g.status === "aberta" && g.jogadores.length < max) { g.jogadores.push(u); return; } if (g.status !== "ativa" || !MEIO.has(g.tipo) || g.jogadores.length >= max || M.cabe && !M.cabe(g)) { if (!g.fila.includes(u)) g.fila.push(u); return; } g.jogadores.push(u); M.entra(g, u, g.fora[u]); delete g.fora[u]; M.depois?.(g, x); };
const sai = (g, u, x) => {
  g.fila = g.fila.filter(y => y !== u); g.pedidos = g.pedidos.filter(y => y !== u); if (!g.jogadores.includes(u)) return; const resta = g.jogadores.filter(y => y !== u);
  if (g.status === "aberta" || g.status === "fim") { g.jogadores = resta; if (!resta.length) g.status = "cancelada"; else if (g.criador === u) g.criador = resta[0]; return; }
  if (g.status !== "ativa") return; if (resta.length < 2) { g.estado = { ...g.estado, desistiu: u }; return termina(g, resta[0] || null); }
  const M = MOTOR[g.tipo]; if (g.vez === u) { g.vez = g.tipo === "cores" ? segue(g, u, g.estado.sentido) : segue(g, u); if (g.estado.comprou) g.estado.comprou = false; } const n = M.sai?.(g, u, x) || 0; g.fora[u] = n; g.jogadores = resta; if (g.criador === u) g.criador = resta[0]; g.estado = { ...g.estado, saiu: { u, v: g.versao + 1 } }; M.depois?.(g, x); if (g.estado.tapa && g.estado.tapa.bateu.length >= resta.length - 1) uno.julga(g, x);
};
// faz uma ação na mesa; se não puder, lança um erro com "recusa" e nada muda (quem chama trabalha numa cópia)
export function age(g, u, a, d, x) {
  const [min, max] = GENTE[g.tipo], dentro = g.jogadores.includes(u); let mexe = true;
  switch (a) {
    case "entra": if (dentro) nao("dentro"); if (g.status === "aberta") { if (g.jogadores.length >= max) nao("cheia"); g.jogadores.push(u); g.recusas = g.recusas.filter(y => y !== u); if (max === 2 || x.direta) inicia(g, x); break; }
    // falls through
    case "pede": if (dentro || !["ativa", "aberta", "fim"].includes(g.status)) nao("dentro"); if (g.fila.includes(u) || g.pedidos.includes(u)) nao("pediu"); if (g.fora[u] !== undefined || g.status === "fim" && g.jogadores.length < max) { g.status === "fim" ? g.jogadores.push(u) : entraMeio(g, u, x); break; } g.pedidos.push(u); break;
    case "recusa": if (g.status !== "aberta" || dentro) nao("status"); if (!g.recusas.includes(u)) g.recusas.push(u); if (x.direta) g.status = "cancelada"; break;
    case "aceita": if (!dentro || !g.pedidos.includes(d)) nao("pedido"); entraMeio(g, d, x); break;
    case "nega": if (!dentro || !g.pedidos.includes(d)) nao("pedido"); g.pedidos = g.pedidos.filter(y => y !== d); break;
    case "desiste": if (!g.pedidos.includes(u) && !g.fila.includes(u)) nao("pedido"); g.pedidos = g.pedidos.filter(y => y !== u); g.fila = g.fila.filter(y => y !== u); break;
    case "sai": if (!dentro) nao("fora"); sai(g, u, x); break;
    case "comeca": if (!dentro || g.status !== "aberta") nao("status"); if (g.jogadores.length < min) nao("gente"); inicia(g, x); break;
    // quem já saiu da tela não é posto em outra partida à força: recebe o convite de novo e entra se quiser
    case "denovo": { if (!dentro || g.status !== "fim") nao("status"); const foram = x.perto ? g.jogadores.filter(y => y !== u && !x.perto(y)) : []; g.jogadores = g.jogadores.filter(y => !foram.includes(y)); if (g.jogadores.length + g.fila.length < min) { g.status = "aberta"; g.estado = {}; g.segredo = {}; g.vencedor = null; g.criador = u; g.criada = x.agora; g.recusas = []; break; } inicia(g, x); for (const y of foram) if (!g.jogadores.includes(y)) g.fora[y] = 0; break; }
    case "pula": if (!dentro || g.status !== "ativa" || !g.vez || g.vez === u || x.agora - g.em < (x.presente(g.vez) ? 60000 : 15000)) nao("cedo"); if (MOTOR[g.tipo].pula) MOTOR[g.tipo].pula(g, x); else { g.estado = { ...g.estado, fez: { q: g.vez, a: "passa" } }; if (g.estado.abertas?.length === 1) g.estado.abertas = []; g.vez = segue(g, g.vez); } break;
    case "opcoes": if (g.criador !== u || g.status === "ativa" && g.tipo !== "cores") nao("dono"); { const o = {}, e = d && typeof d === "object" ? d : {}; if (Array.isArray(e.temas) && e.temas.length >= 3 && e.temas.length <= 10 && e.temas.every(t => TEMAS.includes(t))) o.temas = e.temas; if ([2, 3, 5, 8].includes(e.rodadas)) o.rodadas = e.rodadas; if (typeof e.cat === "string" && /^[a-z]{3,20}$/.test(e.cat)) o.cat = e.cat; if ([45, 60, 75, 90].includes(e.dur)) o.dur = e.dur; if ([1, 2, 3, 4, 5].includes(e.ciclos)) o.ciclos = e.ciclos; if (e.regras && typeof e.regras === "object") o.regras = { ...(g.opcoes.regras || {}), ...Object.fromEntries(Object.entries(e.regras).filter(([k]) => k in REGRAS).map(([k, v]) => [k, v ? 1 : 0])) }; if (!Object.keys(o).length) nao("opcoes"); g.opcoes = { ...g.opcoes, ...o }; } break;
    default: { const M = MOTOR[g.tipo]; if (!(LIVRES[g.tipo] || ["joga"]).includes(a) || !Object.hasOwn(M, a)) nao("acao"); if (!dentro || g.status !== "ativa") nao("fora"); mexe = M[a](g, u, d, x) !== false; }
  }
  if (mexe) { g.versao++; g.em = x.agora; } return mexe;
}
export const prazo = g => g.status === "ativa" ? MOTOR[g.tipo].prazo?.(g) || 0 : 0;
export const tempo = (g, x) => { const p = prazo(g); if (!p || x.agora < p) return false; MOTOR[g.tipo].tempo(g, x); g.versao++; g.em = x.agora; return true; };
// o que cada pessoa pode ver: as cartas, a frota e a palavra dos outros nunca saem da sala
export function visto(g, u, agora) {
  const s = g.segredo || {}, fim = g.status === "fim", o = { id: g.id, c: g.c, tipo: g.tipo, criador: g.criador, jogadores: g.jogadores, status: g.status, opcoes: g.opcoes, estado: g.estado, vez: g.vez, ultimo: g.ultimo, versao: g.versao, vencedor: g.vencedor, placar: g.placar, pedidos: g.pedidos, fila: g.fila, recusas: g.recusas, voltam: Object.keys(g.fora || {}), ...(fim ? { ordem: g.ordem } : {}), criada: g.criada, em: g.em, agora };
  if (s.maos) Object.assign(o, { minha: s.maos[u] || null, conta: Object.fromEntries(Object.entries(s.maos).map(([k, v]) => [k, v.length])), monte: s.monte.length, ...(fim ? { maos: s.maos } : {}) }); if (s.frotas) Object.assign(o, { minha: s.frotas[u] || null, prontos: Object.keys(s.frotas), ...(fim ? { frotas: s.frotas } : {}) }); if (s.folhas) o.minha = s.folhas[u] || null;
  if (g.tipo === "gartic" && s.palavra) { const v = fim || g.estado.des === u || g.estado.acertos?.includes(u); o.masc = mascara(s.palavra, s.rev, v); if (v) o.palavra = s.palavra; } return o;
}
// no aparelho: a própria jogada aparece na hora; o que não dá para saber (as cartas dos outros) fica em branco até a sala confirmar
export function adianta(v, u, a, d) {
  const g = structuredClone(v), n = k => Array(Math.max(0, k || 0)).fill("??"); g.fora ||= {}; g.segredo = g.conta ? { monte: n(g.monte), descarte: [], maos: Object.fromEntries(Object.entries(g.conta).map(([k, q]) => [k, k === u ? g.minha || [] : n(q)])) } : {};
  if (g.tipo === "domino") for (const k in g.segredo.maos) if (k !== u) g.segredo.maos[k] = g.segredo.maos[k].map(() => [-1, -1]); try { age(g, u, a, d, { agora: Date.now(), cego: u, direta: false, presente: () => true, perto: k => !v.on || v.on.includes(k) }); } catch { return null; }
  const r = visto(g, u, v.agora); return { ...r, on: v.on, previa: true };
}
