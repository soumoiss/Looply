import { run, ask, limpaDegrau, S, marca, $, $$, h, ic, paint, node, own, acts, openTab, resetTabs, closeAll, go, onChange, avisaTelas, banner, buzz, person, nameOf, top, wait, SPRING, calm } from "./core.js";
import { encerra, session, rpc, get, loadMe, loadPeople, pulso, aoPulso, comecou, ativo, presente, nativo } from "./api.js"; import { cota, euSou, setFora } from "./cota.js";
import "./aparelho.js"; import { raiz as RAIZ } from "./atual.js"; import { splash } from "./splash.js"; import { fotos, renova } from "./galera.js"; import { veste } from "./icone.js";
import { authScreen } from "./entrada.js";
import "./pessoas.js"; import "./reels.js"; import { abreAgora } from "./stories.js"; import "./camera.js"; import "./estudio.js"; import "./chat.js"; import "./sala.js"; import "./jogos.js"; import "./partidas.js"; import "./cartas.js"; import "./musica.js"; import "./galeria.js"; import "./ajustes.js"; import { confere as confereAvisos } from "./notifica.js"; import "./adm.js"; import { receber, JANELA, semConta } from "./receber.js";
import { lente } from "./vidro.js"; import { rostos, esqueceRostos } from "./rostos.js"; import { verConvites } from "./convites.js"; import { exigeFoto, fechaFoto } from "./retrato.js"; import { novo } from "./novo.js"; import { notices } from "./avisos.js"; import { incoming, atenderPorFora } from "./ligacao.js"; import { describe, limpa } from "./sala.js"; import { frase } from "./feed.js";

const ABAS = [["inicio", "house", "Início"], ["reels", "play_rectangle", "Reels"], ["cartas", "envelope", "Cartas"], ["musica", "music_note_2", "Música"], ["galeria", "photo", "Galeria"]];
function dock() {
  const d = $("#dock"), F = { reels: "reels", cartas: "cartas", musica: "music", galeria: "gallery", chat: "chat" }, ok = n => S.admin || S.feat[F[n]] !== false; d.hidden = false; const b = ([n, i, t]) => h`<button data-a="tab:${n}" data-tab="${n}" aria-label="${t}" aria-current="false">${ic(i, "l")}${ic(i === "music_note_2" ? "music_note_2" : i + "_fill", "f")}<span class="badge" data-b="${n}"></span></button>`;
  paint(d, h`<div class="dock-in glass lens"><i class="blob"></i>${ABAS.filter(x => ok(x[0])).map(b)}</div>${ok("chat") ? h`<button class="solo glass lens round" data-a="tab:chat" data-tab="chat" aria-label="Conversas" aria-current="false">${ic("bubble_left", "l")}${ic("bubble_left_fill", "f")}<span class="badge" data-b="chat"></span></button>` : ""}`);
}
const blob = () => { const b = $(".dock .blob"), a = $(`.dock-in [data-tab="${S.tab}"]`); if (!b) return; b.style.opacity = a ? 1 : 0; if (a) { b.style.width = a.offsetWidth + "px"; b.style.transform = `translateX(${a.offsetLeft - 5}px)`; } };
addEventListener("looply:tab", () => { blob(); buzz(6); }); addEventListener("resize", blob);

// ---------- avisos ao vivo ----------
let known = null;
aoPulso(async p => {
  if (!S.me) return; const set = (n, v) => { const b = $(`[data-b="${n}"]`); if (b && b.textContent !== v) { b.textContent = v; if (v && !calm) b.animate([{ transform: "scale(0)" }, { transform: "scale(1)" }], { duration: 380, easing: SPRING }); } };
  set("chat", p.n.chat ? String(p.n.chat) : ""); set("cartas", p.n.cartas ? String(p.n.cartas) : ""); S.unseen = p.n.avisos; $$("[data-heart]").forEach(e => e.classList.toggle("dot", p.n.avisos > 0)); if (p.liga) await incoming(p.liga);
  const ids = [...p.chat, ...p.avisos, ...p.cartas].map(x => x.id); if (known) { const t = top(), ocupada = Boolean(document.querySelector("#stack>.camera,#stack>.story,.viewer,.call:not(.mini)")), here = t?.name === "sala" ? t.p.id : null, novo = x => !known.has(x.id), m = p.chat.find(x => novo(x) && !x.mudo && x.c !== here), c = p.cartas.find(novo), n = p.avisos.find(x => novo(x) && x.tipo !== "story_view");
    if (ocupada) { /* criando ou assistindo a um Why Now: os avisos esperam no sino */ } else if (m && !S.quiet) banner(person(m.de), nameOf(person(m.de)), describe(limpa({ body: m.texto, chat_media: m.tipo ? [{ mime_type: m.tipo }] : [], chat_sticker_messages: m.figura ? [1] : [] }).body, { chat_media: m.tipo ? [{ mime_type: m.tipo }] : [], chat_sticker_messages: m.figura ? [1] : [] }), () => { openTab("chat"); go("sala", { id: m.c }); });
    else if (c) banner(person(c.de), nameOf(person(c.de)), "Mandou uma carta", () => { openTab("cartas"); go("carta", { id: c.carta }); }); else if (n && !S.quiet) banner(person(n.de), nameOf(person(n.de)), frase(n.texto), () => go("atividade")); }
  known = new Set([...(known || []), ...ids]);
});
export async function leave(venceu) { if (!S.me) return; S.me = null; known = null; fechaFoto(); verConvites(); closeAll(); $("#over").innerHTML = ""; resetTabs(); $("#dock").hidden = true; if (!venceu) esqueceRostos(); await encerra(!venceu).catch(() => {}); authScreen(start); }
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
  else if (a === "carta") { openTab("cartas"); if (i) go("carta", { id: i }); } else if (a === "dedicatoria") { openTab("musica"); if (i) go("dedicatoria", { id: i }); }
  else if (["reels", "cartas", "musica", "galeria", "chat"].includes(a)) openTab(a); else if (a === "receber") receber(); else if (a === "novo") b === "carta" ? go("escrever") : run("agora", document.body); else if (["atividade", "ajustes", "buscar"].includes(a)) go(a); else if (a === "adm" && S.admin) go("adm");
}
export async function start() {
  await session().catch(e => { if (!euSou()) throw e; setFora(true); }); await loadMe(); await loadPeople(); if (!S.admin) { await Promise.race([presente(), wait(5000)]); if (cota.nivel === 5) return reservado(); } const [fl, inv] = await Promise.all([get("looply_admin_feature_flags", { select: "feature,enabled" }).catch(() => []), rpc("v60_invites_state").catch(() => ({}))]); S.feat = Object.fromEntries(fl.map(f => [f.feature, f.enabled])); S.adminId = inv.admin_id; const m = S.admin ? null : await rpc("looply_maintenance_status").catch(() => null); if (m?.blocked) { const [x] = await get("app_settings", { select: "maintenance_message" }).catch(() => []); $("#auth")?.remove(); $("#app").append(node(h`<section id="auth" class="off"><div class="auth-in"><h1 class="logo">${marca(66)}<span>Looply</span></h1><p class="mut">${x?.maintenance_message || "Voltamos já"}</p><button class="btn soft" data-a="sair">Sair</button></div></section>`)); const t = setInterval(async () => { if (!$("#auth.off [data-a=sair]")) return clearInterval(t); if (document.hidden) return; const m = await rpc("looply_maintenance_status").catch(() => null); if (m && !m.blocked) { clearInterval(t); start().catch(parado); } }, 20000); return; }
  if (location.hash.startsWith("#/convite/")) history.replaceState(history.state, "", location.pathname + location.search);
  if (JANELA) { $("#auth")?.remove(); setTimeout(() => !$("#over .veil") && !$("#stack>*") && nativo("fecha"), 9000); return receber(); }
  $("#auth")?.remove(); dock(); S.tab = ""; openTab("inicio"); novo(); exigeFoto(() => leave(), verConvites); verConvites(); requestAnimationFrame(() => { blob(); $$(".lens").forEach(e => lente(e)); }); rpc("v28_register_app_open", { p_session_id: crypto.randomUUID() }).catch(() => {}); comecou(); T_presence(); setTimeout(() => confereAvisos().catch(e => console.warn(e)), 5200); setTimeout(() => notices().catch(() => {}), 3600); galera(8000); rostos(); if (pendente) { const p = pendente; pendente = ""; route(p); } if (window.LooplyApp || /[?&]texto=/.test(location.search)) setTimeout(receber, 700);
}
let pt = 0; function T_presence() { clearInterval(pt); const f = () => S.me && ativo() && document.visibilityState === "visible" && presente().then(() => avisaTelas("presenca")).catch(() => {}); f(); pt = setInterval(f, window.LooplyTeste ? 30000 : 60000); }
document.addEventListener("visibilitychange", () => { if (!S.me) return; document.visibilityState === "hidden" ? !document.querySelector(".call") && presente(true) : presente(); }); addEventListener("pagehide", () => S.me && presente(true));
// o dono reservou o aplicativo: as outras pessoas esperam e voltam sozinhas
let rt = 0; function reservado() { closeAll(); $("#over").innerHTML = ""; $("#dock").hidden = true; $("#auth")?.remove(); $("#app").append(node(h`<section id="auth" class="off"><div class="auth-in"><h1 class="logo">${marca(66)}<span>Looply</span></h1><p class="mut">Voltamos já</p><button class="btn soft" data-a="sair">Sair</button></div></section>`)); clearInterval(rt); rt = setInterval(async () => { if (!S.me || !$("#auth.off")) return clearInterval(rt); if (document.hidden) return; await presente(); if (cota.nivel < 5) { clearInterval(rt); location.reload(); } }, 90000); }
addEventListener("looply:cota", () => { if (S.me && !S.admin && cota.nivel === 5 && !$("#auth.off")) reservado(); });
// aberto com a cópia guardada: assim que o servidor responde, tudo se atualiza sozinho
let ft = 0; addEventListener("looply:fora", () => { clearInterval(ft); if (!cota.fora) { if (S.me) { pulso(); avisaTelas("feed", "chat", "cartas", "galeria", "agora", "musica", "avisos", "geral"); } return; } ft = setInterval(async () => { if (!S.me || document.hidden) return; try { if (await session()) { setFora(false); comecou(); } else leave(true); } catch {} }, 20000); });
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
const entra = async () => {
  for (let i = 0; ; i++) try { const s = await session().catch(e => { if (!i || !euSou() || convite) throw e; return true; }); if (s && !convite) { await start(); vez = 4000; return; } if (convite) pendente = ""; $("#auth")?.remove(); if (JANELA) return semConta(); return authScreen(start, convite); }
  catch (e) { console.warn(e); if (S.me && e.message === "sem perfil" || e.message === "sem perfil") { await encerra().catch(() => {}); S.me = null; return authScreen(start); } if (i > 1) return parado(); await wait(700 * (i + 1)); }
};
const boot = entra(); if (!JANELA && !convite) novo();
if (!window.LooplyTeste && "serviceWorker" in navigator && RAIZ) navigator.serviceWorker.register(RAIZ + "sw.js", { scope: RAIZ, updateViaCache: "none" }).catch(() => {}), navigator.serviceWorker.addEventListener("message", e => e.data?.t === "novidade" && dispatchEvent(new Event("looply:push")));
const sp = $("#splash"); let visto = false; try { visto = sessionStorage.getItem("looply.abriu") === "1"; sessionStorage.setItem("looply.abriu", "1"); } catch {}
if (visto) boot.finally(() => sp.remove()); else splash(sp, boot).catch(e => { console.warn(e); sp.remove(); });
