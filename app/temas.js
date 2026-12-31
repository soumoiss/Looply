/* Temas, modo claro/escuro e fontes. Tudo no aplicativo lê estas variáveis. */
(() => {
  "use strict";
  // chave: [nome, cor principal, segunda cor, tom do fundo, modo fixo?, papel de parede?]
  const T = {
    tinta: ["Tinta", "#2f45e8", "#6a5cff", "#2f45e8"], grafite: ["Grafite", "#1c1c1e", "#5b5b62", "#7a7a80"], oceano: ["Oceano", "#0a7cc4", "#13b5c9", "#0a7cc4"], ceu: ["Céu", "#0a84ff", "#5ac8fa", "#5ac8fa"],
    menta: ["Menta", "#00a58a", "#3ed6b0", "#00c7a5"], floresta: ["Floresta", "#1f7a45", "#7bb342", "#2e7d4f"], sol: ["Sol", "#f0a500", "#ff7a00", "#ffc83d"], tangerina: ["Tangerina", "#ff6a00", "#ff3d3d", "#ff8a3d"],
    coral: ["Coral", "#ff5a52", "#ff8f6b", "#ff7a70"], cereja: ["Cereja", "#d9143f", "#ff4f7a", "#d9143f"], rosa: ["Rosa", "#ff2d6f", "#ff7ab0", "#ff7ab0"], orquidea: ["Orquídea", "#c02bd6", "#ff6ad5", "#d05ae0"],
    lilas: ["Lilás", "#7a4be0", "#b58bff", "#9a78f0"], uva: ["Uva", "#4b2aa8", "#8a4bd6", "#5a35bd"], vinho: ["Vinho", "#8c1d3f", "#c94f6d", "#8c1d3f"], cafe: ["Café", "#8a5a33", "#c08a56", "#a9784d"],
    aurora: ["Aurora", "#29d3a5", "#6b7bff", "#1aa58a", "escuro", "radial-gradient(90% 55% at 15% 0%,#0f6b5c 0,transparent 70%),radial-gradient(80% 60% at 100% 12%,#3b2f8f 0,transparent 70%),radial-gradient(90% 60% at 60% 100%,#0b3f57 0,transparent 75%)"],
    poente: ["Poente", "#ff6b3d", "#ff2f7d", "#ff9a5a", "claro", "linear-gradient(180deg,#ffd9b8 0,#ffc2c4 45%,#e9c3ee 100%)"], vapor: ["Vapor", "#ff5fd2", "#38e0ff", "#a04bff", "escuro", "linear-gradient(180deg,#23104a 0,#5a1a6e 55%,#0d2b5c 100%)"],
    neon: ["Neon", "#ffe600", "#00f0ff", "#0b1a2a", "escuro", "radial-gradient(100% 50% at 0% 0%,#10233f 0,transparent 70%),radial-gradient(100% 50% at 100% 100%,#3a0838 0,transparent 70%)"], terminal: ["Terminal", "#2cff7a", "#9dffb8", "#04140a", "escuro"],
    papel: ["Papel", "#7a3e1d", "#b0713f", "#d9b98a", "claro", "linear-gradient(#f7eedb,#f1e4c9)"], noite: ["Meia-noite", "#ffffff", "#8e8e93", "#000000", "escuro"], gelo: ["Gelo", "#3b7ea6", "#8fc7e8", "#bfe1f2", "claro", "linear-gradient(180deg,#eef8fd 0,#dcedf7 60%,#e9e6f7 100%)"]
  };
  const F = { sistema: ["Sistema", "-apple-system,BlinkMacSystemFont,'Inter L',system-ui,sans-serif"], inter: ["Inter", "'Inter L',sans-serif"], figtree: ["Figtree", "Figtree,sans-serif"], onest: ["Onest", "Onest,sans-serif"], instrument: ["Instrument", "'Instrument L',sans-serif"],
    geist: ["Geist", "Geist,sans-serif"], jakarta: ["Jakarta", "Jakarta,sans-serif"], manrope: ["Manrope", "Manrope,sans-serif"], outfit: ["Outfit", "Outfit,sans-serif"], urbanist: ["Urbanist", "Urbanist,sans-serif"], dmsans: ["DM Sans", "'DM L',sans-serif"], bricolage: ["Bricolage", "Bricolage,sans-serif"],
    grotesk: ["Grotesk", "Grotesk,sans-serif"], rubik: ["Rubik", "Rubik,sans-serif"], nunito: ["Nunito", "Nunito,sans-serif"], quicksand: ["Quicksand", "Quicksand,sans-serif"], newsreader: ["Newsreader", "Newsreader,serif"], serif4: ["Source Serif", "'Serif 4',serif"], lora: ["Lora", "Lora,serif"], courier: ["Courier", "'Courier L',monospace"] };
  const num = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hex = c => "#" + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
  const mix = (a, b, t) => { a = num(a); b = num(b); return hex(a.map((v, i) => v + (b[i] - v) * t)); };
  const luz = h => { const [r, g, b] = num(h).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const contraste = (a, b) => { const x = luz(a), y = luz(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const legivel = (cor, fundo, alvo) => { const p = luz(fundo) > .4 ? "#000000" : "#ffffff"; let c = cor; for (let i = 0; i < 14 && contraste(c, fundo) < alvo; i++) c = mix(c, p, .1); return c; };
  const escuroDoSistema = matchMedia("(prefers-color-scheme: dark)");
  const ler = () => { try { return { tema: "tinta", modo: "auto", fonte: "sistema", tamanho: "normal", ...JSON.parse(localStorage.getItem("looply.aparencia") || "{}") }; } catch { return { tema: "tinta", modo: "auto", fonte: "sistema", tamanho: "normal" }; } };
  const cores = (chave, escuro) => { const [, ac, ac2, tom] = T[chave] || T.tinta; let a = ac;
    if (chave === "grafite" && escuro) a = "#f2f2f7";
    const fundo = escuro ? (chave === "noite" ? "#000000" : mix("#000000", tom, .07)) : mix("#ffffff", tom, chave === "papel" ? .3 : .012), fundo2 = escuro ? (chave === "noite" ? "#000000" : mix("#0b0b0d", tom, .09)) : mix("#f2f2f7", tom, chave === "papel" ? .3 : .026), carta = escuro ? (chave === "noite" ? "#121214" : mix("#1c1c1f", tom, .1)) : chave === "papel" ? "#fffaf0" : "#ffffff";
    return { ac: a, ac2, on: contraste(a, "#ffffff") >= 2.7 ? "#ffffff" : "#0b0b0d", act: legivel(a, escuro ? carta : "#ffffff", 4.2), fundo, fundo2, carta }; };
  const aplicar = (ap = ler(), guardar = false) => {
    if (!T[ap.tema]) ap.tema = "tinta"; if (!F[ap.fonte]) ap.fonte = "sistema"; const t = T[ap.tema], fixo = t[4], escuro = fixo ? fixo === "escuro" : ap.modo === "escuro" || (ap.modo === "auto" && escuroDoSistema.matches), c = cores(ap.tema, escuro), r = document.documentElement, s = r.style;
    r.dataset.modo = escuro ? "escuro" : "claro"; r.dataset.tema = ap.tema; r.toggleAttribute("data-parede", Boolean(t[5])); const p = (k, v) => s.setProperty(k, v);
    p("--ac", c.ac); p("--ac2", c.ac2); p("--on", c.on); p("--act", c.act); p("--bg", c.fundo); p("--bg2", c.fundo2); p("--card", c.carta); p("--wall", t[5] || "none"); p("--font", F[ap.fonte][1]);
    r.style.fontSize = { pequeno: "93.75%", normal: "100%", grande: "109.375%", enorme: "118.75%" }[ap.tamanho] || "100%";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", c.fundo);
    if (guardar) localStorage.setItem("looply.aparencia", JSON.stringify(ap)); return ap;
  };
  escuroDoSistema.addEventListener("change", () => aplicar());
  window.Temas = { T, F, ler, aplicar, cores, mix, contraste }; aplicar();
})();
