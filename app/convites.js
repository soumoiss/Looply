// Convite de jogo: aparece na tela em que a pessoa estiver, para aceitar ou recusar. Quem chamou é levado ao jogo quando aceitam.
import { S, $, h, paint, node, own, onChange, person, avatar, nameOf, toast, oops, buzz, top } from "./core.js";
import { rpc, loadPeople } from "./api.js";
import { NOMES, arte, abre } from "./partidas.js";

const CHAVE = "looply.convites"; // os meus convites que ainda não tiveram resposta
const le = () => { try { return new Set(JSON.parse(localStorage.getItem(CHAVE)) || []); } catch { return new Set(); } };
const grava = s => { try { localStorage.setItem(CHAVE, JSON.stringify([...s].slice(-20))); } catch {} };
let el = null, chamados = [], aceitos = [], indo = false, denovo = false; const feitos = new Set();

const primeiro = u => nameOf(person(u)).split(" ")[0];
const noJogo = x => { const t = top(); return t?.kind === "screen" && (t.name === "partida" ? t.p.id === x.c && t.p.tipo === x.tipo : t.name === x.tipo && t.p.id === x.c); };
// criando, assistindo, escrevendo ou em chamada: não arranca a pessoa de onde está
const ocupada = () => ["camera", "editor", "publicar", "escrever", "carta", "viewer", "stories", "filme"].includes(top()?.name) || Boolean(document.querySelector("#over .veil, .call:not(.mini), .rtr")) || Boolean(document.activeElement?.matches("input, textarea, [contenteditable]"));

function respondeu(x) {
  if (x.s === "recusado" && x.por) return toast(`${primeiro(x.por)} recusou`, "xmark");
  if (x.s !== "aceito") return;
  if (noJogo(x)) return;
  if (ocupada()) { aceitos.push({ ...x }); return; }
  toast(`${primeiro(x.por)} aceitou`); abre(x.c, x.tipo);
}

export async function verConvites() {
  if (!S.me) return tira();
  if (indo) { denovo = true; return; } indo = true;
  try {
    const r = await rpc("v70_convites"); if (!S.me) return tira();
    if ([...(r.para_mim || []).map(x => x.de), ...(r.meus || []).map(x => x.por)].some(u => u && !S.people.has(u))) await loadPeople().catch(() => {});
    const novos = (r.para_mim || []).filter(x => !feitos.has(x.id)); if (novos.some(x => !chamados.some(y => y.id === x.id))) buzz([30, 60, 30]); chamados = novos;
    const espero = le();
    for (const x of r.meus || []) { if (x.s === "espera") espero.add(x.id); else if (espero.delete(x.id)) respondeu(x); }
    grava(espero); desenha();
  } catch (e) { console.warn(e); } finally { indo = false; if (denovo) { denovo = false; setTimeout(verConvites, 300); } }
}

const tira = () => { el?.remove(); el = null; chamados = []; aceitos = []; };
function desenha() {
  // quem já está olhando para a sala desse convite responde ali mesmo
  const x = aceitos[0] || chamados.find(y => !noJogo(y));
  if (!x || document.querySelector(".rtr")) { el?.remove(); el = null; return; }
  if (!el) { el = node(`<div class="cvt" role="alertdialog" aria-label="Convite de jogo"></div>`); document.body.append(el); own(el, { aceita: () => responde(true), recusa: () => responde(false), joga: () => { const a = aceitos.shift(); desenha(); if (a) abre(a.c, a.tipo); }, depois: () => { aceitos.shift(); desenha(); } }); let y = null; const solta = () => { y = null; }; el.addEventListener("pointerdown", e => { y = e.clientY; e.target.setPointerCapture?.(e.pointerId); }); el.addEventListener("pointerup", solta); el.addEventListener("pointercancel", solta); el.addEventListener("pointermove", e => { if (y !== null && y - e.clientY > 30) { y = null; adia(); } }); }
  const meu = Boolean(x.s), u = meu ? x.por : x.de;
  paint(el, h`<div class="cvt-c glass solid" data-k="${x.id}">${avatar(person(u), 48)}<span class="t"><b>${nameOf(person(u))}</b><small>${meu ? "aceitou jogar" : "está convidando você para jogar"} ${x.tipo === "velha" ? "Jogo da Velha" : NOMES[x.tipo]}</small></span><span class="cvt-j">${arte(x.tipo)}</span><div class="cvt-b">${meu ? h`<button class="btn soft" data-a="depois">Depois</button><button class="btn" data-a="joga">Jogar</button>` : h`<button class="btn soft" data-a="recusa">Recusar</button><button class="btn" data-a="aceita">Aceitar</button>`}</div></div>`);
}

// arrastou o cartão para cima: sai da frente sem responder (o jogo continua esperando na aba Jogos)
function adia() { if (aceitos.length) aceitos.shift(); else { const x = chamados.find(y => !noJogo(y)); if (x) { feitos.add(x.id); chamados = chamados.filter(y => y !== x); } } desenha(); }

async function responde(aceita) {
  const x = chamados.find(y => !noJogo(y)); if (!x) return; feitos.add(x.id); chamados = chamados.filter(y => y !== x); desenha();
  try {
    const r = await rpc("v70_responde", { p_id: x.id, p_tipo: x.tipo, p_aceita: aceita });
    if (aceita) { if (!r.ok) toast("Esse convite já acabou", "xmark"); else if (!noJogo(x)) abre(x.c, x.tipo); }
  } catch (e) { feitos.delete(x.id); oops(e); verConvites(); }
}

onChange(() => verConvites(), "jogos"); // só quando algo de jogo muda: nada de consulta à toa
addEventListener("looply:push", () => verConvites());
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") verConvites(); });
