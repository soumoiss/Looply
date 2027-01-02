import { run, ask, limpaDegrau, S, marca, $, $$, h, ic, paint, node, own, acts, openTab, resetTabs, closeAll, go, onChange, avisaTelas, banner, buzz, person, nameOf, top, wait, SPRING, calm } from "./core.js";
import { encerra, session, renova as renovaCracha, rpc, entrada, entradaGuardada, usaEntrada, loadPeople, pulso, aoPulso, comecou, ativo, presente, nativo, naLinha } from "./api.js"; import { cota, euSou, setFora, setNivel } from "./cota.js"; import { aoChegar, retomaSaida, esqueceCorreio } from "./correio.js"; import { rooms, naoLidas, loadRooms, salasDaCopia, esqueceSalas } from "./chat.js";
import "./aparelho.js"; import "./leve.js"; import { raiz as RAIZ } from "./atual.js"; import { splash } from "./splash.js"; import { fotos, renova } from "./galera.js"; import { veste } from "./icone.js";
import { authScreen } from "./entrada.js";
import "./pessoas.js"; import "./reels.js"; import { abreAgora } from "./stories.js"; import "./camera.js"; import "./estudio.js"; import "./chat.js"; import "./sala.js"; import "./jogos.js"; import "./partidas.js"; import "./cartas.js"; import "./musica.js"; import "./galeria.js"; import "./ajustes.js"; import { confere as confereAvisos } from "./notifica.js"; import "./adm.js"; import { receber, JANELA, semConta } from "./receber.js";
import { lente } from "./vidro.js"; import { rostos, esqueceRostos } from "./rostos.js"; import { verConvites } from "./convites.js"; import { exigeFoto, fechaFoto } from "./retrato.js"; import { novo } from "./novo.js"; import { notices } from "./avisos.js"; import { incoming, atenderPorFora } from "./ligacao.js"; import { describe, limpa } from "./sala.js"; import { frase } from "./feed.js"; import { NOMES, abre as abreJogo } from "./partidas.js";

const ABAS = [["inicio", "house", "Início"], ["reels", "play_rectangle", "Reels"], ["cartas", "envelope", "Cartas"], ["musica", "music_note_2", "Música"], ["galeria", "photo", "Galeria"]];
function dock() {
  const d = $("#dock"), F = { reels: "reels", cartas: "cartas", musica: "music", galeria: "gallery", chat: "chat" }, ok = n => S.admin || S.feat[F[n]] !== false; d.hidden = false; const b = ([n, i, t]) => h`<button data-a="tab:${n}" data-tab="${n}" aria-label="${t}" aria-current="false">${ic(i, "l")}${ic(i === "music_note_2" ? "music_note_2" : i + "_fill", "f")}<span class="badge" data-b="${n}"></span></button>`;
  paint(d, h`<div class="dock-in glass lens"><i class="blob"></i>${ABAS.filter(x => ok(x[0])).map(b)}</div>${ok("chat") ? h`<button class="solo glass lens round" data-a="tab:chat" data-tab="chat" aria-label="Conversas" aria-current="false">${ic("bubble_left", "l")}${ic("bubble_left_fill", "f")}<span class="badge" data-b="chat"></span></button>` : ""}`);
}
const blob = () => { const b = $(".dock .blob"), a = $(`.dock-in [data-tab="${S.tab}"]`); if (!b) return; b.style.opacity = a ? 1 : 0; if (a) { b.style.width = a.offsetWidth + "px"; b.style.transform = `translateX(${a.offsetLeft - 5}px)`; } };
addEventListener("looply:tab", () => { blob(); buzz(6); }); addEventListener("resize", blob);

// ---------- avisos ao vivo ----------
let known = null; const selo = (n, v) => { const b = $(`[data-b="${n}"]`); if (b && b.textContent !== v) { b.textContent = v; if (v && !calm) b.animate([{ transform: "scale(0)" }, { transform: "scale(1)" }], { duration: 380, easing: SPRING }); } }, seloChat = () => selo("chat", naoLidas() ? String(naoLidas()) : "");
const ocupada = () => Boolean(document.querySelector("#stack>.camera,#stack>.story,.viewer,.call:not(.mini),.jogo.on")), mostra = (c, de, m) => { const r = rooms.find(x => x.id === c), p = person(de), n = nameOf(p); banner(p, r?.kind === "group" ? n.split(" ")[0] + " · " + r.name : n, describe(m.body, m), () => { openTab("chat"); go("sala", { id: c }); }); };
// pela linha direta a mensagem aparece na hora; a conferência de segurança não repete o aviso
const chegaram = []; aoChegar((c, m, lida) => { chegaram.push([c, m.sender_id, Date.parse(m.created_at)]); if (chegaram.length > 40) chegaram.shift(); if (lida || !S.me) return; seloChat(); const r = rooms.find(x => x.id === c); if (r?.pref.is_muted || S.quiet || ocupada()) return; mostra(c, m.sender_id, m); }); onChange(() => S.me && seloChat(), "salas");
aoPulso(async p => {
  if (!S.me) return; if (rooms.length) seloChat(); else selo("chat", p.n.chat ? String(p.n.chat) : ""); selo("cartas", p.n.cartas ? String(p.n.cartas) : ""); S.unseen = p.n.avisos; $$("[data-heart]").forEach(e => e.classList.toggle("dot", p.n.avisos > 0)); if (p.liga) await incoming(p.liga);
  const ids = [...p.chat, ...p.avisos, ...p.cartas].map(x => x.id); if (known) { const t = top(), here = t?.name === "sala" ? t.p.id : null, novo = x => !known.has(x.id), jaVi = x => chegaram.some(([c, u, em]) => c === x.c && u === x.de && Math.abs(em - Date.parse(x.em)) < 2e4), m = p.chat.find(x => novo(x) && !x.mudo && x.c !== here && !jaVi(x)), c = p.cartas.find(novo), n = p.avisos.find(x => novo(x) && x.tipo !== "story_view");
    if (ocupada()) { /* criando, jogando ou assistindo a um Why Now: os avisos esperam no sino */ } else if (m && !S.quiet) mostra(m.c, m.de, limpa({ body: m.texto, chat_media: m.tipo ? [{ mime_type: m.tipo }] : [], chat_sticker_messages: m.figura ? [1] : [] }));
    else if (c) banner(person(c.de), nameOf(person(c.de)), "Mandou uma carta", () => { openTab("cartas"); go("carta", { id: c.carta }); }); else if (n && !S.quiet) banner(person(n.de), nameOf(person(n.de)), frase(n.texto), () => go("atividade")); }
  known = new Set([...(known || []), ...ids]);
});
export async function leave(venceu) { if (!S.me) return; S.me = null; known = null; fechaFoto(); verConvites(); closeAll(); $("#over").innerHTML = ""; resetTabs(); $("#dock").hidden = true; esqueceCorreio(!venceu); esqueceSalas(); if (!venceu) esqueceRostos(); await encerra(!venceu).catch(() => {}); authScreen(start); }
acts({ sair: async () => { if (await ask({ title: "Sair da conta?", ok: "Sair", red: true })) leave(); } }); window.addEventListener("looply:sair", () => leave(true));

// a opção escolhida numa faixa que rola fica sempre à vista
document.addEventListener("click", e => { const b = e.target.closest?.(".chips>.pill"), f = b?.parentElement; if (b) setTimeout(() => b.isConnected && f.scrollTo({ left: b.offsetLeft - f.offsetLeft - (f.clientWidth - b.offsetWidth) / 2, behavior: calm ? "auto" : "smooth" }), 50); });
// no computador, Esc volta um passo, igual ao botão voltar do celular
addEventListener("keydown", e => { if (e.key === "Escape" && !e.defaultPrevented && top()) { e.preventDefault(); document.activeElement?.blur?.(); history.back(); } });

// ---------- endereços ----------
const ID = /^[0-9a-f-]{36}$/i;
async function route(hash) {
  const [, a, b, c] = decodeURIComponent(hash || "").split("/"); if (!a) return; history.replaceState(history.state, "", location.pathname + location.search); const i = ID.test(b || "") ? b.toLowerCase() : "";
  if (a === "u" || a === "pessoa" || a === "eu") { const p = a === "eu" ? S.me : [...S.people.values()].find(x => a === "u" ? x.username === b?.toLowerCase() : x.id === i); if (p) go("perfil", { id: p.id }); }
  else if (a === "p") i && go("post", { id: i }); else if (a === "agora") i ? abreAgora(i) : openTab("inicio"); else if (a === "c") { openTab("chat"); if (!i) return; if (c === "atende" || c === "recusa") return atenderPorFora(i, c === "atende"); go("sala", { id: i }); }
  else if (a === "carta") { openTab("cartas"); if (i) go("carta", { id: i }); } else if (a === "partida") { if (i && NOMES[c]) abreJogo(i, c); } else if (a === "dedicatoria") { openTab("musica"); if (i) go("dedicatoria", { id: i }); }
  else if (["reels", "cartas", "musica", "galeria", "chat"].includes(a)) openTab(a); else if (a === "receber") receber(); else if (a === "novo") b === "carta" ? go("escrever") : run("agora", document.body); else if (["atividade", "ajustes", "buscar"].includes(a)) go(a); else if (a === "adm" && S.admin) go("adm");
}
// uma resposta só traz tudo: quem eu sou, as pessoas, o que está ligado, o nível de economia e se há manutenção
async function confirma() { const r = await entrada(); usaEntrada(r); if (!S.admin) setNivel(r.nivel); return r; }
export async function start() {
  await session().catch(e => { if (!euSou()) throw e; setFora(true); }); const r = await confirma(); if (cota.nivel === 5 && !S.admin) return reservado(); if (r.manut?.blocked && !S.admin) return manutencao(r.aviso); monta(); depois();
}
function manutencao(aviso) { closeAll(); $("#dock").hidden = true; $("#auth")?.remove(); $("#app").append(node(h`<section id="auth" class="off"><div class="auth-in"><h1 class="logo">${marca(66)}<span>Looply</span></h1><p class="mut">${aviso || "Voltamos já"}</p><button class="btn soft" data-a="sair">Sair</button></div></section>`)); const t = setInterval(async () => { if (!$("#auth.off [data-a=sair]")) return clearInterval(t); if (document.hidden) return; const m = await rpc("looply_maintenance_status").catch(() => null); if (m && !m.blocked) { clearInterval(t); start().catch(parado); } }, 20000); }
// desenha o aplicativo; funciona também com a cópia guardada, antes de o servidor responder
function monta() {
  if (location.hash.startsWith("#/convite/")) history.replaceState(history.state, "", location.pathname + location.search);
  if (JANELA) { $("#auth")?.remove(); setTimeout(() => !$("#over .veil") && !$("#stack>*") && nativo("fecha"), 9000); return receber(); }
  $("#auth")?.remove(); dock(); S.tab = ""; openTab("inicio"); salasDaCopia().catch(() => {}); requestAnimationFrame(() => { blob(); $$(".lens").forEach(e => lente(e)); });
}
// o que precisa do servidor, depois que a tela já está aberta
function depois() {
  if (JANELA) return; comecou(); novo(); exigeFoto(() => leave(), verConvites); verConvites(); loadRooms().then(seloChat).catch(() => {}); retomaSaida().catch(e => console.warn(e)); rpc("v28_register_app_open", { p_session_id: crypto.randomUUID() }).catch(() => {}); T_presence(); setTimeout(() => confereAvisos().catch(e => console.warn(e)), 5200); setTimeout(() => notices().catch(() => {}), 3600); galera(8000); rostos(); if (pendente) { const p = pendente; pendente = ""; route(p); } if (window.LooplyApp || /[?&]texto=/.test(location.search)) setTimeout(receber, 700);
}
// com a linha direta ligada, quem está aqui já aparece na hora: o servidor só anota de tempos em tempos
let pt = 0, pu = 0; function T_presence() { clearInterval(pt); const f = () => { if (!S.me || !ativo() || document.visibilityState !== "visible" || naLinha() && Date.now() - pu < 57e4) return; pu = Date.now(); presente().then(() => avisaTelas("presenca")).catch(() => {}); }; f(); pt = setInterval(f, window.LooplyTeste ? 30000 : 60000); }
document.addEventListener("visibilitychange", () => { if (!S.me) return; if (document.visibilityState === "hidden") { if (!document.querySelector(".call")) { pu = 0; presente(true); } } else setTimeout(() => { if (document.visibilityState === "visible" && S.me && Date.now() - pu > 57e4) { pu = Date.now(); presente(); } }, 1500); }); addEventListener("pagehide", () => S.me && presente(true));
// o dono reservou o aplicativo: as outras pessoas esperam e voltam sozinhas
let rt = 0, reserva = false; function reservado() { reserva = true; closeAll(); $("#over").innerHTML = ""; $("#dock").hidden = true; $("#auth")?.remove(); $("#app").append(node(h`<section id="auth" class="off"><div class="auth-in"><h1 class="logo">${marca(66)}<span>Looply</span></h1><p class="mut">Voltamos já</p><button class="btn soft" data-a="sair">Sair</button></div></section>`)); clearInterval(rt); rt = setInterval(async () => { if (!S.me || !$("#auth.off")) return clearInterval(rt); if (document.hidden) return; await presente(); if (cota.nivel < 5) { clearInterval(rt); location.reload(); } }, 90000); }
addEventListener("looply:cota", () => { if (!S.me || S.admin) return; if (cota.nivel === 5) { if (!$("#auth.off")) reservado(); } else if (reserva && $("#auth.off")) location.reload(); });
// a administração mudou algo que vale para todos (economia, reserva): cada aparelho confere na hora, sem esperar a próxima batida
let nt = 0; onChange(() => { if (!S.me || S.admin) return; clearTimeout(nt); nt = setTimeout(() => { if (S.me && document.visibilityState === "visible") { pu = Date.now(); presente().catch(() => {}); } }, 700 + Math.random() * 900); }, "geral");
// aberto com a cópia guardada: assim que o servidor responde, tudo se atualiza sozinho
let ft = 0; addEventListener("looply:fora", () => { clearInterval(ft); if (!cota.fora) { if (S.me) { pulso(); avisaTelas("feed", "chat", "cartas", "galeria", "agora", "musica", "avisos", "geral"); } return; } ft = setInterval(async () => { if (!S.me || document.hidden) return; try { if (await session()) { setFora(false); await confirma().catch(() => {}); comecou(); } else leave(true); } catch {} }, 20000); });
// as fotos da galera que aparecem na abertura ficam guardadas no aparelho
// efeitos do tema: pétalas, bolhas, chuva… só quando o tema tem e a pessoa deixa ligado
veste(); let gt = 0; function galera(ms) { clearTimeout(gt); const ja = !visto && !fotos().length && Boolean($("#splash")); gt = setTimeout(() => S.me && renova(ja).catch(e => console.warn(e)), ja ? 0 : ms); } onChange(() => galera(15000), "galeria");
if (window.LooplyTeste) onChange(pulso); onChange(() => setTimeout(() => notices().catch(() => {}), 500), "geral"); let pp = 0; onChange(() => { clearTimeout(pp); pp = setTimeout(() => S.me && loadPeople().catch(() => {}), 1500); }, "geral");
addEventListener("hashchange", () => { const h_ = location.hash; if (!h_.startsWith("#/")) return; if (h_.startsWith("#/convite/")) { if (!S.me) authScreen(start, h_.split("/")[2]); return; } if (S.me) Promise.resolve(route(h_)).finally(limpaDegrau); else pendente = h_; });

let pendente = location.hash.startsWith("#/") ? location.hash : "";
const convite = pendente.startsWith("#/convite/") ? pendente.split("/")[2] : "";
// sem rede (ou com o servidor em pausa) a pessoa continua com a conta dela: é só tentar de novo
const parado = () => { $("#auth")?.remove(); $("#app").append(node(h`<section id="auth" class="off"><div class="auth-in"><h1 class="logo">${marca(66)}<span>Looply</span></h1><button class="btn soft" data-a="de-novo">${ic("arrow_clockwise")}Tentar de novo</button></div></section>`)); volta(); };
acts({ "de-novo": async (v, b) => { b.classList.add("busy"); await entra(); } });
// volta sozinho: confere de tempos em tempos (cada vez mais espaçado) e na hora em que a internet retorna
let vt = 0, vez = 4000; const esperando = () => Boolean($("#auth.off [data-a=de-novo]:not(.busy)")), retoma = async () => { if (!esperando()) return; try { await session(); } catch { return volta(); } if (esperando()) await entra(); };
const volta = () => { clearTimeout(vt); vt = setTimeout(() => esperando() && (document.hidden ? volta() : retoma()), vez); vez = Math.min(60000, vez * 1.6); };
addEventListener("online", () => { vez = 4000; clearTimeout(vt); setTimeout(retoma, 400); }); document.addEventListener("visibilitychange", () => { if (!document.hidden && esperando()) { vez = 4000; retoma(); } });
// abre na hora com o que está no aparelho e confirma a conta em seguida
async function abreJa() {
  if (convite || JANELA || window.LooplyTeste || S.me || !euSou()) return false; const g = await entradaGuardada(); if (!g || g.me.id !== euSou() || g.manut?.blocked && !g.admin || g.nivel === 5 && !g.admin) return false;
  usaEntrada(g); monta();
  (async () => { let s; try { s = await renovaCracha(); } catch { setFora(true); return depois(); } if (!S.me) return; if (!s) return leave(true); const antes = JSON.stringify(S.feat); const r = await confirma().catch(e => { if (e.message === "sem perfil") throw e; console.warn(e); return null; }); if (!S.me) return; if (cota.nivel === 5 && !S.admin) return reservado(); if (r?.manut?.blocked && !S.admin) return manutencao(r.aviso); if (JSON.stringify(S.feat) !== antes) { dock(); blob(); } depois(); avisaTelas("geral"); })().catch(e => { console.warn(e); if (e.message === "sem perfil") leave(); else depois(); }); return true;
}
const entra = async () => {
  if (await abreJa().catch(e => { console.warn(e); return false; })) return;
  for (let i = 0; ; i++) try { const s = await session().catch(e => { if (!i || !euSou() || convite) throw e; return true; }); if (s && !convite) { await start(); vez = 4000; return; } if (convite) pendente = ""; $("#auth")?.remove(); if (JANELA) return semConta(); return authScreen(start, convite); }
  catch (e) { console.warn(e); if (e.message === "sem perfil") { await encerra().catch(() => {}); S.me = null; return authScreen(start); } if (i > 1) return parado(); await wait(700 * (i + 1)); }
};
const boot = entra(); if (!JANELA && !convite) novo();
if (!window.LooplyTeste && "serviceWorker" in navigator && RAIZ) navigator.serviceWorker.register(RAIZ + "sw.js", { scope: RAIZ, updateViaCache: "none" }).catch(() => {}), navigator.serviceWorker.addEventListener("message", e => e.data?.t === "novidade" && dispatchEvent(new Event("looply:push"))),
  // com o código guardado no aparelho, da próxima vez o aplicativo abre na hora
  setTimeout(() => navigator.serviceWorker.ready.then(r => r.active?.postMessage({ t: "guarda", l: [...new Set([...document.querySelectorAll("link[rel=modulepreload],link[rel=stylesheet],script[src]")].map(x => x.href || x.src).concat(performance.getEntriesByType("resource").map(x => x.name)))] })).catch(() => {}), 7000);
const sp = $("#splash"); let visto = false; try { visto = sessionStorage.getItem("looply.abriu") === "1"; sessionStorage.setItem("looply.abriu", "1"); } catch {}
if (visto) boot.finally(() => sp.remove()); else splash(sp, boot).catch(e => { console.warn(e); sp.remove(); });
