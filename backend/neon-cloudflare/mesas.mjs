// A mesa de jogo dentro da sala direta: recebe a jogada, confere com o motor e entrega a visão de cada pessoa na hora.
// O banco só guarda um resumo (lista de partidas, convite e vez); se ele estiver fora, o jogo continua.
import { GENTE, MOTOR, nova, age, visto, prazo, tempo } from "../../app/motor.js";
import { palavra } from "./palavras.mjs";

const NOME = { damas: "Damas", xadrez: "Xadrez", ligue4: "Ligue 4", batalha: "Batalha naval", pontinhos: "Pontinhos", memoria: "Memória", domino: "Dominó", cores: "Uno", stop: "Stop", velha: "Jogo da Velha", gartic: "Gartic" };
const CONVITE = 18e5, GRACA = 12000, erro = t => Object.assign(Error(t), { recusa: true });
export class Mesas {
  constructor(sala) { this.s = sala; this.kv = sala.ctx.storage.kv; this.m = new Map(); this.ult = new Map(); this.foi = new Set(); this.tr = null; this.sujo = new Set(this.kv.get("sujo") || []); this.vez = this.kv.get("vez") || {}; }
  le(j) { if (!this.m.has(j)) this.m.set(j, this.kv.get("mesa:" + j) || null); return this.m.get(j); }
  poe(j, g) { this.m.set(j, g); this.kv.put("mesa:" + j, g); }
  olham(j) { return this.s.ctx.getWebSockets().map(w => [w, w.deserializeAttachment()]).filter(([, a]) => a?.v === 2 && a.j === j); }
  on(j) { return [...new Set(this.olham(j).map(([, a]) => a.userId))]; }
  x(j, g, u) {
    const agora = Date.now(), on = new Set(this.on(j)), vi = k => this.ult.get(j + k) || 0;
    return { agora, direta: this.s.gente().kind === "direct", perto: k => on.has(k) || !this.foi.has(j + k) && agora - vi(k) < 2500, presente: k => on.has(k) || agora - Math.max(vi(k), g?.iniciada || 0) < GRACA, palavra, novaTela: () => { this.tr = { t: -1, l: [] }; },
      diz: (k, t) => { if (k === "quase") this.s.para([u], { type: "diz", j, k }, j); else this.fala(j, { u, k: k === "errou" ? "chute" : k, t }); } };
  }
  // quem jogou recebe junto o número do próprio pedido: o aparelho sabe o que já está dentro desta resposta
  manda(j, so = null) { const g = this.le(j), on = this.on(j), agora = Date.now(); for (const [w, a] of this.olham(j)) if (!so || w === so) this.s.envia(w, { type: "mesa", j, g: g ? { ...visto(g, a.userId, agora), on } : null, on, ...(this.q?.ws === w ? { n: this.q.n } : {}) }); }
  // ---------- quem está olhando ----------
  // fechar a tela do jogo é diferente de a rede cair ou de trocar de aplicativo: quem fechou não é posto de volta na revanche, recebe um convite
  olha(ws, a, j, foi) { const antes = a.j; a.j = GENTE[j] ? j : null; ws.serializeAttachment(a); if (antes && antes !== a.j) { if (foi || a.j) this.foi.add(antes + a.userId); this.saiu(a.userId, antes); } if (!a.j) return; this.ult.delete(j + a.userId); this.foi.delete(j + a.userId); this.s.envia(ws, { type: "papos", j, l: this.kv.get("papo:" + j) || [] }); if (j === "gartic") this.desenho(ws); this.manda(j); }
  saiu(u, j) { if (this.on(j).includes(u)) return; this.ult.set(j + u, Date.now()); this.revisa(j); this.manda(j); const g = this.le(j); if (g?.status === "ativa" && g.jogadores.includes(u) && this.kv.get("gravou:" + j) !== g.id + g.versao) this.grava(j); this.agenda(); }
  // alguém saiu da tela: o que só esperava por essa pessoa anda
  revisa(j) { const g = this.le(j); if (g?.tipo !== "stop" || g.status !== "ativa") return; const x = this.x(j, g), e = g.estado; if (e.fase === "corrige" && e.ok.length && g.jogadores.every(u => e.ok.includes(u) || !x.presente(u))) { const c = structuredClone(g); MOTOR.stop.soma(c, x); c.versao++; c.em = x.agora; this.fecha(j, g, c); } }
  // ---------- pedidos ----------
  faz(j, u, a, d, q = null) { this.q = q; try { this.age(j, u, a, d); } finally { this.q = null; } }
  // o último pedido de cada pessoa fica anotado com a partida: reenviado depois de cair a rede, não é feito de novo
  repetido(j, u, marca) { return this.le(j)?.nn?.[u] === marca; }
  age(j, u, a, d) {
    if (!GENTE[j]) throw erro("jogo"); const gente = this.s.gente(); if (!gente.m?.includes(u)) throw erro("conversa"); let g = this.le(j); const x = this.x(j, g, u);
    if (a === "cria") return this.cria(j, u, d, x); if (!g) throw erro("mesa"); if (a === "chama") { if (!g.jogadores.includes(u) || g.status !== "aberta" && !(g.status === "ativa" && g.jogadores.length < GENTE[j][1])) throw erro("status"); return this.convida(g, u, d ? [d] : null); }
    const c = structuredClone(g); age(c, u, a, d, x); if (c.status === "ativa" && g.status !== "ativa") c.iniciada = x.agora; this.fecha(j, g, c, u, a, d);
  }
  cria(j, u, d, x) {
    const g = this.le(j), idade = g ? x.agora - g.em : 0; if (this.s.gente().jogos === false) throw erro("desligado"); if (g?.status === "ativa" && idade < 432e5) return; if (g?.status === "aberta" && x.agora - g.criada < CONVITE && !(g.criador === u && g.jogadores.length === 1 && x.agora - g.criada > 8000)) return;
    const { recusas, ...op } = g?.opcoes || {}, n = nova(j, this.s.c(), u, op, x); if (this.q?.marca) n.nn = { [u]: this.q.marca }; if (g && idade < 6048e5) n.placar = g.placar || {}; if (g) { n.segredo = g.tipo === "gartic" ? { usadas: g.segredo?.usadas || [] } : {}; } this.kv.put("papo:" + j, []); this.poe(j, n); this.manda(j); this.convida(n, u); this.grava(j);
  }
  // guarda, mostra a todos e avisa quem não está vendo
  fecha(j, g, c, u = null, a = "", d = null) {
    if (this.q?.marca && u) c.nn = { ...c.nn, [u]: this.q.marca }; this.poe(j, c); this.manda(j); const mudou = g.status !== c.status || g.jogadores.join() !== c.jogadores.join(), nome = NOME[j], on = this.on(j);
    if (a === "recusa") this.avisa([c.criador], { type: "jogo", k: "recusou", u, j, id: c.id }); if (g.status === "aberta" && c.jogadores.length > g.jogadores.length && u) this.avisa(c.jogadores.filter(y => y !== u && !on.includes(y)), { type: "jogo", k: "aceitou", u, j, id: c.id }, u, "Aceitou jogar " + nome);
    if (c.pedidos.length > g.pedidos.length) { const q = c.pedidos.at(-1), l = c.jogadores.filter(y => !on.includes(y)); this.avisa(l, { type: "jogo", k: "pediu", u: q, j, id: c.id }, on.some(y => c.jogadores.includes(y)) ? null : q, "Quer jogar " + nome + " com vocês"); } if (a === "aceita" && !on.includes(d)) this.avisa([d], { type: "jogo", k: "entrou", u, j, id: c.id }, u, "Aceitou você no " + nome); if (a === "nega") this.avisa([d], { type: "jogo", k: "negou", u, j, id: c.id });
    if (a === "denovo") { const foram = g.jogadores.filter(y => !c.jogadores.includes(y)); if (foram.length || c.status === "aberta") this.convida(c, u, foram.length ? foram : null); }
    // é a vez de quem não está olhando: avisa dentro do aplicativo agora e, se continuar fora, no celular daqui a pouco
    if (c.status === "ativa" && c.vez && c.vez !== g.vez && c.vez !== u && !on.includes(c.vez)) { this.avisa([c.vez], { type: "jogo", k: "vez", u: u || c.ultimo, j, id: c.id }); this.vez[j] = { u: c.vez, de: u || c.ultimo, em: Date.now() + 9000 }; this.kv.put("vez", this.vez); } else if (this.vez[j] && (c.status !== "ativa" || c.vez !== this.vez[j].u)) { delete this.vez[j]; this.kv.put("vez", this.vez); }
    // com todo mundo na mesa, o banco nem precisa acordar a cada jogada: o resumo vai quando algo muda para quem está fora
    if (mudou || this.vez[j] || c.jogadores.some(y => !on.includes(y)) && c.status === "ativa" && c.vez !== g.vez) this.grava(j); this.agenda();
  }
  convida(g, u, l = null) { const m = this.s.gente().m.filter(y => y !== u && !g.jogadores.includes(y) && (!l || l.includes(y)) && (l || !g.recusas.includes(y))); if (m.length) this.avisa(m, { type: "jogo", k: "convite", u, j: g.tipo, id: g.id, em: g.criada }, u, "Está convidando você para jogar " + NOME[g.tipo]); this.agenda(); }
  avisa(para, m, de = null, corpo = "") { if (!para.length) return; const c = this.s.c(), env = this.s.env; this.s.ctx.waitUntil((async () => { let vis = []; try { vis = (await this.s.central().avisa(para, { ...m, c })).vis; } catch (e) { console.warn("central", e?.message); } const falta = de ? para.filter(u => !vis.includes(u) && u !== de) : []; if (falta.length && env.PUSH) await env.PUSH.jogo({ c, de, para: falta, corpo, marca: m.j }).catch(e => console.warn("aviso", e?.message)); })()); }
  // ---------- o que chega de cada aparelho ----------
  recebe(ws, a, m) {
    switch (m.type) {
      case "olha": return this.olha(ws, a, String(m.j || ""), m.foi);
      case "mesa": { const j = a.j || String(m.j || ""), marca = typeof m.s === "string" && m.s.length < 40 ? m.s + "." + m.n : ""; try { if (marca && this.repetido(j, a.userId, marca)) { this.s.envia(ws, { type: "feito", n: m.n, j }); return this.manda(j, ws); } this.faz(j, a.userId, String(m.a || ""), m.d, { ws, n: m.n, marca }); this.s.envia(ws, { type: "feito", n: m.n, j }); } catch (e) { if (!e.recusa) console.error("mesa", j, m.a, e?.stack || e); this.s.envia(ws, { type: "feito", n: m.n, j, e: e.recusa ? e.message : "erro" }); this.manda(j, ws); } return; }
      case "papo": return this.papo(ws, a, m); case "traco": return this.traco(ws, a, m);
      case "voz": { const t = JSON.stringify({ type: "voz", u: a.userId, p: m.p }); for (const w of this.s.ctx.getWebSockets()) { const b = w.deserializeAttachment(); if (w !== ws && b?.v === 2 && b.j === a.j && (!m.p?.to || b.userId === m.p.to)) this.s.envia(w, t); } }
    }
  }
  // ---------- conversa e desenho ----------
  fala(j, m) { const p = { ...m, em: Date.now() }, l = [...(this.kv.get("papo:" + j) || []), p].slice(-40); this.kv.put("papo:" + j, l); for (const [w] of this.olham(j)) this.s.envia(w, { type: "papo", j, ...p }); }
  papo(ws, a, m) { const t = String(m.t || "").replace(/\s+/g, " ").trim().slice(0, 200), j = a.j, g = j && this.le(j); if (!t || !j) return; if (j === "gartic" && g?.status === "ativa") { const p = String(g.segredo.palavra || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); if (p && t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(p)) return this.s.envia(ws, { type: "diz", j, k: "segredo" }); } this.fala(j, { u: a.userId, t }); }
  telas(g) { const t = g?.estado?.turno || 0; this.tr ||= this.kv.get("tracos") || { t, l: [] }; if (this.tr.t !== t) this.tr = { t, l: [] }; return this.tr; }
  desenho(ws) { const g = this.le("gartic"); if (g?.status !== "ativa") return; const { t, l } = this.telas(g); for (let i = 0; i < l.length || !i; i += 100) this.s.envia(ws, { type: "tracos", t, i, l: l.slice(i, i + 100), fim: i + 100 >= l.length }); }
  traco(ws, a, m) {
    const g = this.le("gartic"); if (g?.status !== "ativa" || g.estado.des !== a.userId || m.t !== g.estado.turno) return; const s = m.s, T = this.telas(g); if (m.k === "vivo" || m.k === "fim") { if (!s || !Array.isArray(s.points) || !s.points.length || s.points.length > 220 || !/^#[0-9a-f]{6}$/i.test(s.color || "") || !["pen", "eraser", "fill", "line", "circle", "rectangle"].includes(s.tool) || !(s.width >= 1 && s.width <= 110)) return; if (m.k === "fim" && T.l.length < 700) T.l.push({ tool: s.tool, color: s.color, width: s.width, points: s.points }); } else if (m.k === "desfaz") T.l.splice(-Math.max(1, Math.min(20, m.n || 1))); else if (m.k === "limpa") T.l = []; else return;
    if (m.k !== "vivo") this.kv.put("tracos", T); for (const [w, b] of this.olham("gartic")) if (w !== ws) this.s.envia(w, { type: "traco", u: a.userId, t: m.t, k: m.k, ...(s ? { s } : {}), n: T.l.length }); if (m.k === "desfaz" || m.k === "limpa") this.s.envia(ws, { type: "traco", u: a.userId, t: m.t, k: m.k, n: T.l.length, eu: 1 });
  }
  // ---------- relógio ----------
  tudo() { return Object.keys(GENTE).map(j => [j, this.le(j)]).filter(([, g]) => g); }
  some(j, g) { if (g.tipo !== "gartic" || g.status !== "ativa" || this.on(j).includes(g.estado.des)) return 0; return Math.max(this.ult.get(j + g.estado.des) || 0, g.iniciada || 0, g.estado.ate - (g.opcoes.dur || 75) * 1000) + GRACA; }
  agenda() { const l = [], n = Date.now(); for (const [j, g] of this.tudo()) { const p = prazo(g); if (p) l.push(p); const s = this.some(j, g); if (s) l.push(s); if (g.status === "aberta") l.push(g.criada + CONVITE); } for (const v of Object.values(this.vez)) l.push(v.em); if (this.sujo.size) l.push(Math.max(n, this.de0 || 0)); if (!l.length) return; const t = Math.max(n + 20, Math.min(...l)); if (this.al > n && this.al <= t) return; this.al = t; this.s.ctx.storage.setAlarm(t); }
  async alarme() {
    this.al = 0; const n = Date.now() + 15; for (const [j, g] of this.tudo()) {
      if (g.status === "aberta" && n >= g.criada + CONVITE) { const c = { ...structuredClone(g), status: "cancelada", versao: g.versao + 1, em: n }; this.fecha(j, g, c); continue; } const c = structuredClone(g), x = this.x(j, c); x.agora = Math.max(x.agora, n); const some = this.some(j, g);
      if (some && n >= some) { MOTOR.gartic.vira(c, x); c.versao++; c.em = x.agora; this.fecha(j, g, c); } else if (tempo(c, x)) this.fecha(j, g, c); }
    for (const [j, v] of Object.entries(this.vez)) if (n >= v.em) { const g = this.le(j); delete this.vez[j]; if (g?.status === "ativa" && g.vez === v.u && !this.on(j).includes(v.u) && n - (this.kv.get("avisou:" + j + v.u) || 0) > 9e4) { this.kv.put("avisou:" + j + v.u, n); this.avisa([v.u], { type: "jogo", k: "vez", u: v.de, j, id: g.id, de2: 1 }, v.de, "Sua vez: " + NOME[j]); } this.kv.put("vez", this.vez); }
    if (this.sujo.size && Date.now() + 50 >= (this.de0 || 0)) await this.solta(); this.agenda();
  }
  // ---------- resumo no banco ----------
  grava(j) { if (!this.sujo.has(j)) { this.sujo.add(j); this.kv.put("sujo", [...this.sujo]); } if (!this.falhas) this.s.ctx.waitUntil(this.solta()); }
  solta() { return this.indo ||= this.leva().finally(() => { this.indo = null; if (this.sujo.size) this.agenda(); }); }
  async leva() {
    const env = this.s.env; if (!env.PUSH) { this.sujo.clear(); this.kv.put("sujo", []); return; }
    for (let volta = 0; volta < 3 && this.sujo.size; volta++) for (const j of [...this.sujo]) {
      const g = this.le(j); if (!g) { this.sujo.delete(j); continue; } const marca = g.id + g.versao;
      try { await env.PUSH.mesa({ id: g.id, c: g.c, tipo: g.tipo, criador: g.criador, jogadores: g.jogadores, status: g.status, opcoes: { rodada: g.opcoes.rodada || 0 }, recusas: g.recusas, vez: g.vez, ultimo: g.ultimo, versao: g.versao, vencedor: g.vencedor, placar: g.placar, criada: g.criada }); this.falhas = 0; const x = this.le(j); if (x.id + x.versao === marca) { this.sujo.delete(j); this.kv.put("gravou:" + j, marca); } }
      catch (e) { console.warn("resumo", e?.message); this.falhas = (this.falhas || 0) + 1; this.de0 = Date.now() + Math.min(18e5, 15000 * 2 ** this.falhas); this.kv.put("sujo", [...this.sujo]); return; }
    }
    this.de0 = this.sujo.size ? Date.now() + 5000 : 0; this.kv.put("sujo", [...this.sujo]);
  }
}
