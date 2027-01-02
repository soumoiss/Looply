// Convites de jogo: aparecem na tela em que a pessoa estiver, para aceitar ou recusar. Também chegam aqui os pedidos para entrar, as respostas e o "sua vez".
import { S, $, h, paint, node, own, person, avatar, nameOf, toast, oops, buzz, top, banner, avisaTelas } from "./core.js";
import { rpc, loadPeople, escuta, envia, naLinha, agoraS } from "./api.js";
import { rooms } from "./chat.js"; import { NOMES, arte, abre } from "./partidas.js";

let el = null, fila = [], indo = false, denovo = false, seq = 0; const feitos = new Map(), respostas = new Map();
const pri = u => nameOf(person(u)).split(" ")[0], chave = x => x.k + x.id + (x.k === "pedido" ? x.de : "");
const noJogo = x => { const t = top(); return t?.kind === "screen" && (t.name === "partida" ? t.p.id === x.c && t.p.tipo === x.tipo : t.name === x.tipo && t.p.id === x.c); };
// criando, assistindo, escrevendo, jogando ou em chamada: não arranca a pessoa de onde está
const ocupada = () => ["camera", "editor", "publicar", "escrever", "carta", "viewer", "stories", "filme"].includes(top()?.name) || Boolean(document.querySelector("#over .veil, .call:not(.mini), .rtr, .jogo.on")) || Boolean(document.activeElement?.matches("input, textarea, [contenteditable]"));
// já respondido não volta; chamada nova para o mesmo jogo, sim
const vale = x => !(feitos.get(chave(x)) >= x.em) && agoraS() - x.em < (x.k === "convite" ? 18e5 : 3e5), daCasa = m => rooms.find(r => r.id === m.c)?.members.includes(m.u);

// fala com a mesa sem precisar abrir o jogo
const pede = (c, j, a, d) => new Promise((ok, erro) => { const n = ++seq; if (!envia({ type: "mesa", n, c, j, a, d })) return erro(Error("network")); const t = setTimeout(() => { respostas.delete(n); erro(Error("network")); }, 7000); respostas.set(n, m => { clearTimeout(t); m.e ? erro(Object.assign(Error(m.e), { recusa: true })) : ok(); }); });
escuta("mesa-r", m => { respostas.get(m.n)?.(m); respostas.delete(m.n); });
let lt = 0; const lista = () => { clearTimeout(lt); lt = setTimeout(() => avisaTelas("jogos"), 900); };
escuta("jogo", m => {
  if (!S.me || !NOMES[m.j] || !daCasa(m)) return; const x = { k: "", id: m.id, tipo: m.j, c: m.c, de: m.u, em: agoraS() }, aqui = noJogo(x); lista();
  if (m.k === "convite") { fila = fila.filter(y => !(y.k === "convite" && y.c === x.c && y.tipo === x.tipo)); if (!aqui) poe({ ...x, k: "convite" }); }
  else if (m.k === "pediu") { if (!aqui) poe({ ...x, k: "pedido" }); } else if (m.k === "aceitou") { if (!aqui) poe({ ...x, k: "aceitou" }); } else if (m.k === "entrou") { if (!aqui) poe({ ...x, k: "entrou" }); }
  else if (m.k === "recusou") toast(`${pri(m.u)} recusou`, "xmark"); else if (m.k === "negou") { if (!aqui) toast(`${pri(m.u)} não aceitou agora`, "xmark"); }
  else if (m.k === "vez" && !aqui && !m.de2 && !ocupada()) banner(person(m.u), NOMES[m.j], "Sua vez", () => abre(m.c, m.j));
});
const poe = x => { if (!vale(x) || fila.some(y => chave(y) === chave(x))) return; fila.push(x); buzz([30, 60, 30]); desenha(); };

// ao abrir o aplicativo: convites que chegaram com ele fechado
export async function verConvites() {
  if (!S.me) return tira(); if (indo) { denovo = true; return; } indo = true;
  try {
    const r = await rpc("v70_convites"); if (!S.me) return tira(); const l = (r.para_mim || []).map(x => ({ k: "convite", id: x.id, tipo: x.tipo, c: x.c, de: x.de, em: Date.parse(x.em) || agoraS() }));
    if (l.some(x => x.de && !S.people.has(x.de))) await loadPeople().catch(() => {}); fila = fila.filter(x => x.k !== "convite" || agoraS() - x.em < 15000 || l.some(y => y.id === x.id)); for (const x of l) if (!noJogo(x)) poe(x); desenha();
  } catch (e) { console.warn(e); } finally { indo = false; if (denovo) { denovo = false; setTimeout(verConvites, 300); } }
}

let visto = "", desde = 0; const tira = () => { el?.remove(); el = null; fila = []; }, atual = () => { fila = fila.filter(vale); return fila.find(x => !noJogo(x) && (x.k === "convite" || !ocupada())); };
const DIZ = { convite: "está convidando você para jogar", pedido: "quer jogar", aceitou: "aceitou jogar", entrou: "aceitou você no" };
function desenha() {
  const x = atual(); if (!x || document.querySelector(".rtr")) { el?.remove(); el = null; if (fila.length) { clearTimeout(desenha.t); desenha.t = setTimeout(desenha, 2500); } return; }
  if (!el || visto !== chave(x)) { visto = chave(x); desde = Date.now(); }
  if (!el) { el = node(`<div class="cvt" role="alertdialog" aria-label="Convite de jogo"></div>`); document.body.append(el); own(el, { sim: () => responde(true), nao: () => responde(false) }); let y = null; const solta = () => { y = null; }; el.addEventListener("pointerdown", e => { y = e.clientY; }); el.addEventListener("pointerup", solta); el.addEventListener("pointercancel", solta); el.addEventListener("pointermove", e => { if (y !== null && y - e.clientY > 30) { y = null; adia(); } }); }
  const resp = x.k === "convite" || x.k === "pedido"; paint(el, h`<div class="cvt-c glass solid" data-k="${chave(x)}">${avatar(person(x.de), 48)}<span class="t"><b>${nameOf(person(x.de))}</b><small>${DIZ[x.k]} ${x.tipo === "velha" ? "Jogo da Velha" : NOMES[x.tipo]}</small></span><span class="cvt-j">${arte(x.tipo)}</span><div class="cvt-b">${resp ? h`<button class="btn soft" data-a="nao">Recusar</button><button class="btn" data-a="sim">Aceitar</button>` : h`<button class="btn soft" data-a="nao">Depois</button><button class="btn" data-a="sim">Jogar</button>`}</div></div>`);
}
// arrastou o cartão para cima: sai da frente sem responder (o jogo continua esperando na aba Jogos)
function adia() { const x = atual(); if (x) feitos.set(chave(x), agoraS()); desenha(); }
// viu e seguiu usando o aplicativo: o cartão não fica tampando a tela
document.addEventListener("pointerdown", e => { if (el && !el.contains(e.target) && Date.now() - desde > 9000) adia(); }, { capture: true, passive: true });
async function responde(sim) {
  const x = atual(); if (!x) return; feitos.set(chave(x), agoraS()); fila = fila.filter(y => y !== x); desenha(); buzz(8);
  try {
    if (x.k === "pedido") return await pede(x.c, x.tipo, sim ? "aceita" : "nega", x.de); if (x.k !== "convite") return sim ? abre(x.c, x.tipo) : null;
    if (!naLinha()) return sim ? abre(x.c, x.tipo, "entra") : await rpc("v70_responde", { p_id: x.id, p_tipo: x.tipo, p_aceita: false }).catch(() => {});
    if (!sim) return await pede(x.c, x.tipo, "recusa"); const p = pede(x.c, x.tipo, "entra"); abre(x.c, x.tipo); await p;
  } catch (e) { if (!e.recusa) { if (x.k !== "convite") { feitos.delete(chave(x)); oops(e); } return; } if (sim && e.message !== "dentro") toast(x.k === "pedido" ? "A partida já acabou" : "Esse convite já acabou", "xmark"); } finally { lista(); }
}
addEventListener("looply:push", () => verConvites()); let vt = 0; document.addEventListener("visibilitychange", () => { if (document.visibilityState !== "visible" || Date.now() - vt < 6e4) return; vt = Date.now(); verConvites(); }); setInterval(() => fila.length && desenha(), 20000);
