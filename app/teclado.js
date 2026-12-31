// Teclado de emojis e figurinhas das conversas. O catálogo é o mesmo do Why Now.
import { S, $, h, ic, paint, own, buzz, empty, node, sheet } from "./core.js";
import { catalog, figurinhas, stickerPath, stickerUrl, emojis, fold, lembrar, daAba, procura, celula, grade, abas, acoesFig, pacotes } from "./figuras.js";
export { catalog, stickerPath, stickerUrl };
let ultima = "";
export async function emojiPanel(el, o = {}) {
  let t = o.start || "emoji", q = "", g = 0, a = ultima && ultima !== "rec" ? ultima : "tudo", E = []; const box = node(`<div class="kb"></div>`); el.append(box); const topo = () => { const s = $(".kb-s", box); if (s) s.scrollTop = 0; };
  own(box, { ...acoesFig(x => { if (x?.id) a = ultima = pacotes().some(p => p[0] === "Minhas") ? "Minhas" : x.source_name || "tudo"; draw(); }),
    t: async v => { t = v; q = ""; draw(); if (v !== "emoji") { await catalog(); if (!daAba(a).length) a = "tudo"; draw(); } }, q: (v, i) => { q = i.value; draw(); }, e: v => { lembrar("emojis", v); buzz(4); o.emoji(v); }, g: v => { g = Number(v); draw(); topo(); }, aba: v => { a = ultima = v; buzz(5); draw(); topo(); }, fig: id => { lembrar("figs", id); buzz(6); o.sticker(figurinhas().find(x => x.id === id)); }, del: () => o.erase?.() });
  const draw = () => {
    const f = fold(q), l = q.trim() && t !== "emoji" ? procura(q) : daAba(a);
    paint(box, h`<div class="kb-h">${o.sticker ? h`<div class="seg" style="--n:2;--p:${t === "emoji" ? 0 : 1}"><button data-a="t:emoji" class="${t === "emoji" ? "on" : ""}" aria-label="Emojis">${ic("smiley")}</button><button data-a="t:fig" class="${t === "fig" ? "on" : ""}" aria-label="Figurinhas">${ic("figura")}</button></div>` : ""}<label class="search">${ic("search")}<input type="search" placeholder="Buscar" data-i="q" aria-label="${t === "emoji" ? "Buscar emoji" : "Buscar figurinha"}"></label>${t === "fig" ? h`<button class="round" data-a="criar" aria-label="Criar figurinha">${ic("plus")}</button>` : o.erase ? h`<button class="round" data-a="del" aria-label="Apagar">${ic("delete_left")}</button>` : ""}</div>
    ${t === "emoji" ? h`<div class="kb-s scroll" data-k="es"><div class="kb-e">${(q ? E.flatMap(x => x[1]).filter(([, n]) => fold(n).includes(f)).slice(0, 160) : g === 0 ? [...lembrar("emojis").map(e => [e, ""]), ...(E[0]?.[1] || [])] : E[g - 1][1]).map(([e, n]) => h`<button data-a="e:${e}" aria-label="${n || e}">${e}</button>`)}</div></div>${q ? "" : h`<div class="kb-g">${[0, ...E.map((_, i) => i + 1)].map(i => h`<button data-a="g:${i}" class="${g === i ? "on" : ""}" aria-label="Grupo">${i ? h`<span>${E[i - 1][1][0][0]}</span>` : ic("clock")}</button>`)}</div>`}`
    : h`<div class="kb-s scroll" data-k="fs" data-rola>${figurinhas().length ? h`${q.trim() ? "" : abas(a)}${l.length ? q.trim() ? h`<div class="fg-g" data-k="g2">${l.map(celula)}</div>` : grade(a, l) : empty(q.trim() ? "search" : a === "fav" ? "star" : "clock", q.trim() ? "Nada encontrado" : a === "fav" ? "Nenhuma favorita" : "Nenhuma recente")}` : h`<div class="spin"></div>`}</div>`}`);
  };
  draw(); emojis().then(x => { E = x; draw(); }).catch(() => {}); if (t !== "emoji") catalog().then(() => { if (!daAba(a).length) a = "tudo"; draw(); }); return { draw };
}
// um emoji qualquer, para reagir
export const emojiDe = () => new Promise(done => { let out = null; const s = sheet(h`<div class="ek" data-keep="1"></div>`, { title: "Reagir", full: true, onClose: () => done(out) }); emojiPanel($(".ek", s.body), { emoji: e => { out = e; s.close(); } }); });
