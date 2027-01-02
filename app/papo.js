// Conversa dentro do jogo: mensagens curtas e emojis para quem está na mesa, sem sair da partida.
import { S, $, h, ic, paint, node, avatar, person, buzz, calm, rich, SPRING } from "./core.js";
const RAPIDOS = ["😂", "👏", "😱", "😭", "🔥", "😡", "❤️", "🥱"], so = t => /^(\p{Extended_Pictographic}(\u200d\p{Extended_Pictographic}|\ufe0f|\p{Emoji_Modifier})*\s?){1,4}$/u.test(t) && !/^\d/.test(t);

export function papo(el, W, { nome, tipo }) {
  let aberto = false, novas = 0, E = null; const eu = S.me.id, frase = m => m.k === "chute" ? m.t : m.k === "acertou" ? "acertou" : m.t;
  // o que a pessoa disse aparece ao lado da foto dela; emoji sobe flutuando
  const onde = u => { const r = el.getBoundingClientRect(), a = [...el.querySelectorAll(`[data-u="${u}"]`)].find(x => x.offsetParent && !x.closest(".fj"))?.getBoundingClientRect(); return a ? { x: Math.min(r.width - 24, Math.max(24, a.left - r.left + Math.min(a.width, 64) / 2)), y: a.bottom - r.top, alto: a.top - r.top } : { x: r.width / 2, y: 96, alto: 70 }; };
  const balao = (u, t, cls = "") => {
    const p = onde(u), e = so(t), n = node(h`<div class="${e ? "bal-e" : "bal"} ${cls}" data-de="${u}">${e ? t.trim() : h`<span>${t}</span>`}</div>`); if (!e) el.querySelectorAll(`.bal[data-de="${u}"]`).forEach(x => x.remove()); el.append(n); const w = n.offsetWidth, W_ = el.clientWidth; n.style.top = (e ? p.alto : p.y + 6) + "px"; n.style.left = Math.max(8, Math.min(W_ - w - 8, p.x - w / 2)) + "px"; n.style.setProperty("--px", Math.max(14, Math.min(w - 14, p.x - parseFloat(n.style.left))) + "px");
    if (calm) return setTimeout(() => n.remove(), 2600); n.animate(e ? [{ transform: "translateY(20px) scale(.3)", opacity: 0 }, { transform: "translateY(0) scale(1.1)", opacity: 1, offset: .16 }, { transform: "translateY(-26px)", opacity: 1, offset: .7 }, { transform: "translateY(-70px)", opacity: 0 }] : [{ transform: "scale(.5)", opacity: 0 }, { transform: "none", opacity: 1, offset: .07 }, { transform: "none", opacity: 1, offset: .9 }, { transform: "scale(.9)", opacity: 0 }], { duration: e ? 2100 : Math.min(7000, 2600 + t.length * 45), easing: "ease-out" }).finished.finally(() => n.remove());
  };
  const lista = () => (W()?.papos || []).slice(-40), pinta = () => { if (!E) return; const L = $(".fj-l", E), fim = L.scrollHeight - L.scrollTop - L.clientHeight < 60; paint(L, lista().length ? lista().map((m, i, a) => h`<div class="fj-m ${m.u === eu ? "me" : ""} ${m.k || ""}" data-k="${m.em}${m.u}">${m.u !== eu && a[i - 1]?.u !== m.u ? avatar(person(m.u), 26) : h`<i></i>`}<span>${m.u !== eu && a[i - 1]?.u !== m.u ? h`<b>${nome(m.u)}</b>` : ""}${so(frase(m)) ? h`<em>${frase(m)}</em>` : rich(frase(m))}</span></div>`) : ""); if (fim) L.scrollTop = L.scrollHeight; };
  const manda = t => { t = t.trim().slice(0, 200); if (!t) return; W()?.papo(t); buzz(5); };
  const abre = () => {
    if (aberto) return; aberto = true; novas = 0; E = node(h`<div class="fj"><div class="fj-c glass solid"><div class="fj-g" data-fecha><i></i></div><div class="fj-l scroll"></div><div class="fj-e">${RAPIDOS.map(e => h`<button type="button" data-e="${e}">${e}</button>`)}</div><form class="fj-f"><input class="field" name="t" autocomplete="off" maxlength="200" placeholder="Mensagem" aria-label="Mensagem" enterkeyhint="send"><button class="round go" aria-label="Enviar">${ic("arrow_up")}</button></form></div></div>`);
    el.append(E); pinta(); $(".fj-l", E).scrollTop = 1e6; E.addEventListener("click", e => { const b = e.target.closest("[data-e]"); if (b) return manda(b.dataset.e); if (e.target === E || e.target.closest("[data-fecha]")) fecha(); }); $("form", E).addEventListener("submit", e => { e.preventDefault(); e.stopPropagation(); manda(e.target.t.value); e.target.t.value = ""; }); let y = null; const c = $(".fj-g", E); c.addEventListener("pointerdown", e => { y = e.clientY; c.setPointerCapture(e.pointerId); }); c.addEventListener("pointermove", e => { if (y !== null && e.clientY - y > 40) { y = null; fecha(); } });
    if (!calm) $(".fj-c", E).animate([{ transform: "translateY(100%)" }, { transform: "none" }], { duration: 320, easing: "cubic-bezier(.32,.72,0,1)" });
  };
  const fecha = () => { if (!aberto) return; aberto = false; const x = E; E = null; if (calm) return x.remove(); x.style.pointerEvents = "none"; $(".fj-c", x).animate([{ transform: "none" }, { transform: "translateY(105%)" }], { duration: 240, easing: "ease-in", fill: "forwards" }).finished.finally(() => x.remove()); };
  return {
    get aberto() { return aberto; }, abre, fecha, troca() { aberto ? fecha() : abre(); buzz(5); },
    botao: () => h`<button class="round glass ${novas ? "nv" : ""}" data-a="papo" aria-label="Conversa do jogo">${ic("bubble_left_fill")}${novas ? h`<b class="fj-n">${novas > 9 ? "9+" : novas}</b>` : ""}</button>`,
    chega(m) { pinta(); if (!m) return; if (m.u !== eu && !aberto) { novas++; buzz(6); } if (tipo === "gartic" && m.k) return; if (!aberto || so(m.t || "")) balao(m.u, frase(m)); },
    nota: (u, t) => balao(u, t, "nota"), limpa: () => { novas = 0; pinta(); }
  };
}
