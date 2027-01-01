/* Temas, modo claro/escuro e fontes. Tudo no aplicativo lê estas variáveis. */
(() => {
  "use strict";
  const LUGAR = new URL("./", document.currentScript.src).href;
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
  // tema montado pela pessoa: a foto dela de fundo e a cor tirada da foto, guardadas só neste aparelho
  let de = "", url = ""; const minha = () => { try { const m = JSON.parse(localStorage.getItem("looply.minha") || "null"); if (m?.foto) { if (de !== m.foto) { if (url) URL.revokeObjectURL(url); const b = atob(m.foto.slice(m.foto.indexOf(",") + 1)), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); url = URL.createObjectURL(new Blob([u], { type: /^data:([^;]+)/.exec(m.foto)?.[1] || "image/webp" })); de = m.foto; } T.minha = ["Minha foto", m.ac, m.ac2, m.ac, , `url("${url}")`]; return m; } } catch {} delete T.minha; return null; };
  minha();
  // mundos: [nome, modo, cores, letra dos textos, letra dos títulos, efeito, ícone]; gerado por arte/mundos.py
  const MU = {
    palco: ["Palco", "escuro", {"ac": "#c77bff", "ac2": "#ff7ae6", "on": "#1a0638", "act": "#dcb0ff", "bg": "#1a0b42", "bg2": "#1f0e4e", "card": "#2c1763"}, "jakarta", "audiowide", "luzes", "palco"],
    rose: ["Rosé", "escuro", {"ac": "#ff4f9a", "ac2": "#ffb3d3", "on": "#20000e", "act": "#ff8dbd", "bg": "#0d0509", "bg2": "#12070c", "card": "#211017"}, "urbanist", "abril", "brilho", "rosa-noite"],
    lua: ["Lua cheia", "escuro", {"ac": "#f2d58a", "ac2": "#9db9e8", "on": "#1a1606", "act": "#f5dda0", "bg": "#0f1a34", "bg2": "#121f3d", "card": "#1b2b4e"}, "crimson", "special", "vagalumes", "lua"],
    mar: ["Fundo do mar", "claro", {"ac": "#ff7a59", "ac2": "#ffc53d", "on": "#ffffff", "act": "#c9462a", "bg": "#d9f4fb", "bg2": "#cdeff8", "card": "#ffffff"}, "fredoka", "lilita", "bolhas", "mar"],
    heroi: ["Quadrinho", "claro", {"ac": "#ff2e4c", "ac2": "#ffd60a", "on": "#ffffff", "act": "#d3112f", "bg": "#eaf8ff", "bg2": "#e2f5ff", "card": "#ffffff"}, "grandstander", "bangers", "estalos", "quadrinho"],
    cerejeira: ["Cerejeira", "claro", {"ac": "#e8487f", "ac2": "#ff9dbb", "on": "#ffffff", "act": "#c42a62", "bg": "#fff4f7", "bg2": "#ffeff4", "card": "#ffffff"}, "delius", "parisienne", "petalas", "cerejeira"],
    galaxia: ["Galáxia", "escuro", {"ac": "#8a7bff", "ac2": "#ff8a5c", "on": "#ffffff", "act": "#b5abff", "bg": "#0c0729", "bg2": "#100a33", "card": "#1d1550"}, "exo", "orbitron", "cadentes", "galaxia"],
    pixel: ["8 bits", "escuro", {"ac": "#37e6a0", "ac2": "#ffd23f", "on": "#04231a", "act": "#5cf0b6", "bg": "#1a1142", "bg2": "#1e144c", "card": "#2b1f66"}, "pixelify", "silkscreen", "pixels", "pixel"],
    cordel: ["Cordel", "claro", {"ac": "#c5301f", "ac2": "#1d1410", "on": "#fff6e0", "act": "#a8230f", "bg": "#f3e6c8", "bg2": "#efe0bd", "card": "#fbf2dc"}, "zilla", "amatic", "folhas", "cordel"],
    delta: ["Delta", "claro", {"ac": "#d8352c", "ac2": "#1f9a92", "on": "#ffffff", "act": "#b9251d", "bg": "#fff3df", "bg2": "#ffefd6", "card": "#fffdf8"}, "quicksand", "righteous", "guaras", "delta"],
    sjoao: ["São João", "escuro", {"ac": "#ffb52e", "ac2": "#ff4d6d", "on": "#2b1600", "act": "#ffc861", "bg": "#1c1c52", "bg2": "#211f5a", "card": "#2f2b70"}, "baloo", "lobster", "fagulhas", "sao-joao"],
    chuva: ["Chuva", "escuro", {"ac": "#ff9ecb", "ac2": "#8fb7ff", "on": "#2a0a1b", "act": "#ffb6d8", "bg": "#131d36", "bg2": "#17223e", "card": "#223050"}, "cormorant", "italiana", "chuva", "chuva"],
    jardim: ["Jardim", "claro", {"ac": "#2f8f5a", "ac2": "#ff8fa8", "on": "#ffffff", "act": "#1f7145", "bg": "#f7fbef", "bg2": "#f2f8e6", "card": "#ffffff"}, "nunito", "playwrite", "borboletas", "jardim"],
    caderno: ["Caderno", "claro", {"ac": "#2f45e8", "ac2": "#ff3b6b", "on": "#ffffff", "act": "#2f45e8", "bg": "#fdfcf6", "bg2": "#f9f7ee", "card": "#ffffff"}, "patrick", "sketch", "rabiscos", "caderno"]
  };
  // letras: [nome, família, estilo, tamanho como título]; a lista vem de arte/fontes.py
  const F = {
    sistema: ["Sistema", "-apple-system,BlinkMacSystemFont,'Inter L',system-ui,sans-serif", "simples", .9], inter: ["Inter", "'Inter L',sans-serif", "simples"], figtree: ["Figtree", "'Figtree',sans-serif", "simples", 0.94], onest: ["Onest", "'Onest',sans-serif", "simples", 0.94],
    instrument: ["Instrument", "'Instrument L',sans-serif", "simples", 0.93], geist: ["Geist", "'Geist',sans-serif", "simples", 0.96], jakarta: ["Jakarta", "'Jakarta',sans-serif", "simples", 0.93], manrope: ["Manrope", "'Manrope',sans-serif", "simples"],
    outfit: ["Outfit", "'Outfit',sans-serif", "simples", 0.9], urbanist: ["Urbanist", "'Urbanist',sans-serif", "simples"], dmsans: ["DM Sans", "'DM L',sans-serif", "simples", 0.91], bricolage: ["Bricolage", "'Bricolage',sans-serif", "simples", 0.92],
    rubik: ["Rubik", "'Rubik',sans-serif", "simples", 0.95], nunito: ["Nunito", "'Nunito',sans-serif", "simples", 0.92], quicksand: ["Quicksand", "'Quicksand',sans-serif", "simples", 0.93], poppins: ["Poppins", "'Poppins L',sans-serif", "simples"],
    sora: ["Sora", "'Sora L',sans-serif", "simples", 0.89], lexend: ["Lexend", "'Lexend L',sans-serif", "simples", 0.91], montserrat: ["Montserrat", "'Montserrat L',sans-serif", "simples", 0.9], raleway: ["Raleway", "'Raleway L',sans-serif", "simples", 0.92],
    josefin: ["Josefin", "'Josefin L',sans-serif", "simples", 0.9], oswald: ["Oswald", "'Oswald L',sans-serif", "simples"], grotesk: ["Space Grotesk", "'Grotesk',sans-serif", "tecno", 0.85], orbitron: ["Orbitron", "'Orbitron L',sans-serif", "tecno", 0.86],
    exo: ["Exo", "'Exo L',sans-serif", "tecno", 0.91], rajdhani: ["Rajdhani", "'Rajdhani L',sans-serif", "tecno"], chakra: ["Chakra", "'Chakra L',sans-serif", "tecno", 0.93], oxanium: ["Oxanium", "'Oxanium L',sans-serif", "tecno"],
    audiowide: ["Audiowide", "'Audiowide L',sans-serif", "tecno", 0.79], michroma: ["Michroma", "'Michroma L',sans-serif", "tecno", 0.76], tektur: ["Tektur", "'Tektur L',sans-serif", "tecno"], quantico: ["Quantico", "'Quantico L',sans-serif", "tecno", 0.92],
    syne: ["Syne", "'Syne L',sans-serif", "tecno", 0.95], unbounded: ["Unbounded", "'Unbounded L',sans-serif", "tecno", 0.8], jetbrains: ["JetBrains", "'JetBrains L',sans-serif", "tecno", 0.87], sharetech: ["Share Tech", "'ShareTech L',sans-serif", "tecno", 0.88],
    pixelify: ["Pixelify", "'Pixelify L',sans-serif", "tecno", 0.81], silkscreen: ["Silkscreen", "'Silkscreen L',sans-serif", "tecno", 0.69], vt323: ["Terminal", "'VT L',sans-serif", "tecno", 0.95], newsreader: ["Newsreader", "'Newsreader',serif", "serifa", 0.87],
    serif4: ["Source Serif", "'Serif 4',serif", "serifa", 0.87], lora: ["Lora", "'Lora',serif", "serifa", 0.9], courier: ["Courier", "'Courier L',serif", "serifa", 0.71], playfair: ["Playfair", "'Playfair L',serif", "serifa", 0.96],
    merriweather: ["Merriweather", "'Merriweather L',serif", "serifa", 0.96], garamond: ["Garamond", "'Garamond L',serif", "serifa", 0.9], fraunces: ["Fraunces", "'Fraunces L',serif", "serifa", 0.79], crimson: ["Crimson", "'Crimson L',serif", "serifa", 0.88],
    baskerville: ["Baskerville", "'Baskerville L',serif", "serifa", 0.82], bitter: ["Bitter", "'Bitter L',serif", "serifa"], zilla: ["Zilla Slab", "'Zilla L',serif", "serifa", 0.87], dmserif: ["DM Serif", "'DMSerif L',serif", "serifa", 0.9],
    abril: ["Abril", "'Abril L',serif", "serifa", 0.87], cormorant: ["Cormorant", "'Cormorant L',serif", "elegante", 0.93], cinzel: ["Cinzel", "'Cinzel L',serif", "elegante", 0.89], bodoni: ["Bodoni", "'Bodoni L',serif", "elegante", 0.84],
    marcellus: ["Marcellus", "'Marcellus L',serif", "elegante", 0.95], italiana: ["Italiana", "'Italiana L',serif", "elegante"], tenor: ["Tenor", "'Tenor L',serif", "elegante", 0.88], poiret: ["Poiret", "'Poiret L',serif", "elegante", 0.93],
    forum: ["Forum", "'Forum L',serif", "elegante", 0.87], philosopher: ["Philosopher", "'Philosopher L',serif", "elegante", 0.92], gilda: ["Gilda", "'Gilda L',serif", "elegante", 0.9], julius: ["Julius", "'Julius L',serif", "elegante"],
    caveat: ["Caveat", "'Caveat',cursive", "mao"], vibes: ["Great Vibes", "'Great Vibes',cursive", "mao"], dancing: ["Dancing Script", "'Dancing L',cursive", "mao", 0.93], parisienne: ["Parisienne", "'Parisienne L',cursive", "mao", 0.93],
    allura: ["Allura", "'Allura L',cursive", "mao", 0.94], sacramento: ["Sacramento", "'Sacramento L',cursive", "mao", 0.94], alexbrush: ["Alex Brush", "'AlexBrush L',cursive", "mao"], tangerine: ["Tangerine", "'Tangerine L',cursive", "mao", 0.94],
    satisfy: ["Satisfy", "'Satisfy L',cursive", "mao"], courgette: ["Courgette", "'Courgette L',cursive", "mao", 0.95], playwrite: ["Caderno", "'Playwrite L',cursive", "mao", 0.93], homemade: ["Homemade", "'Homemade L',cursive", "mao", 0.94],
    kalam: ["Kalam", "'Kalam L',cursive", "mao"], patrick: ["Patrick", "'Patrick L',cursive", "mao"], shadows: ["Shadows", "'Shadows L',cursive", "mao", 0.93], indie: ["Indie Flower", "'Indie L',cursive", "mao"],
    handlee: ["Handlee", "'Handlee L',cursive", "mao"], reenie: ["Reenie", "'Reenie L',cursive", "mao"], delius: ["Delius", "'Delius L',cursive", "mao"], sketch: ["Cabin Sketch", "'Cabin Sketch',cursive", "festa"],
    comfortaa: ["Comfortaa", "'Comfortaa L',cursive", "festa", 0.88], fredoka: ["Fredoka", "'Fredoka L',cursive", "festa", 0.89], baloo: ["Baloo", "'Baloo L',cursive", "festa", 0.92], grandstander: ["Grandstander", "'Grandstander L',cursive", "festa"],
    pacifico: ["Pacifico", "'Pacifico L',cursive", "festa", 0.93], lobster: ["Lobster", "'Lobster L',cursive", "festa"], bangers: ["Bangers", "'Bangers L',cursive", "festa"], luckiest: ["Luckiest", "'Luckiest L',cursive", "festa"],
    lilita: ["Lilita", "'Lilita L',cursive", "festa"], bungee: ["Bungee", "'Bungee L',cursive", "festa", 0.82], righteous: ["Righteous", "'Righteous L',cursive", "festa", 0.96], bebas: ["Bebas", "'Bebas L',cursive", "festa"],
    gloria: ["Gloria", "'Gloria L',cursive", "festa"], marker: ["Marcador", "'Marker L',cursive", "festa"], amatic: ["Amatic", "'Amatic L',cursive", "festa"], special: ["Máquina", "'Special L',cursive", "festa", 0.78],
    gotica: ["Gótica", "'Gotica L',cursive", "festa"], monoton: ["Monoton", "'Monoton L',cursive", "festa", 0.83]
  };
  const num = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), hex = c => "#" + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
  const mix = (a, b, t) => { a = num(a); b = num(b); return hex(a.map((v, i) => v + (b[i] - v) * t)); };
  const luz = h => { const [r, g, b] = num(h).map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const contraste = (a, b) => { const x = luz(a), y = luz(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const legivel = (cor, fundo, alvo) => { const p = luz(fundo) > .4 ? "#000000" : "#ffffff"; let c = cor; for (let i = 0; i < 14 && contraste(c, fundo) < alvo; i++) c = mix(c, p, .1); return c; };
  const escuroDoSistema = matchMedia("(prefers-color-scheme: dark)");
  const ler = () => { try { return { tema: "tinta", modo: "auto", fonte: "sistema", titulo: "sketch", tamanho: "normal", ...JSON.parse(localStorage.getItem("looply.aparencia") || "{}") }; } catch { return { tema: "tinta", modo: "auto", fonte: "sistema", titulo: "sketch", tamanho: "normal" }; } };
  const cores = (chave, escuro) => { if (MU[chave]) { const c = MU[chave][2]; return { ...c, fundo: c.bg, fundo2: c.bg2, carta: c.card }; } const [, ac, ac2, tom] = T[chave] || T.tinta; let a = ac;
    if (chave === "grafite" && escuro) a = "#f2f2f7";
    const fundo = escuro ? (chave === "noite" ? "#000000" : mix("#000000", tom, .07)) : mix("#ffffff", tom, chave === "papel" ? .3 : .012), fundo2 = escuro ? (chave === "noite" ? "#000000" : mix("#0b0b0d", tom, .09)) : mix("#f2f2f7", tom, chave === "papel" ? .3 : .026), carta = escuro ? (chave === "noite" ? "#121214" : mix("#1c1c1f", tom, .1)) : chave === "papel" ? "#fffaf0" : "#ffffff";
    return { ac: a, ac2, on: contraste(a, "#ffffff") >= 2.7 ? "#ffffff" : "#0b0b0d", act: legivel(a, escuro ? carta : "#ffffff", 4.2), fundo, fundo2, carta }; };
  const aplicar = (ap = ler(), guardar = false) => {
    if (!T[ap.tema] && !MU[ap.tema]) ap.tema = "tinta"; if (!F[ap.fonte]) ap.fonte = "sistema"; if (!F[ap.titulo]) ap.titulo = "sketch"; const mu = MU[ap.tema], t = mu ? [mu[0], "", "", "", mu[1]] : T[ap.tema], fixo = t[4], escuro = fixo ? fixo === "escuro" : ap.modo === "escuro" || (ap.modo === "auto" && escuroDoSistema.matches), c = cores(ap.tema, escuro), r = document.documentElement, s = r.style;
    r.dataset.modo = escuro ? "escuro" : "claro"; r.dataset.tema = ap.tema; r.toggleAttribute("data-parede", Boolean(t[5] || mu)); mu || ap.tema === "minha" ? r.dataset.mundo = ap.tema : delete r.dataset.mundo; const p = (k, v) => s.setProperty(k, v);
    p("--ac", c.ac); p("--ac2", c.ac2); p("--on", c.on); p("--act", c.act); p("--bg", c.fundo); p("--bg2", c.fundo2); p("--card", c.carta); if (mu) { s.removeProperty("--wall"); p("--wp", `url("${LUGAR}mundos/${ap.tema}.webp")`); p("--wl", `url("${LUGAR}mundos/${ap.tema}-l.webp")`); for (const n of [1, 2, 3]) p("--f" + n, `url("${LUGAR}mundos/${ap.tema}-f${n}.webp")`); } else { p("--wall", t[5] || "none"); for (const n of ["--wp", "--wl", "--f1", "--f2", "--f3"]) s.removeProperty(n); } p("--font", F[ap.fonte][1]); p("--title", F[ap.titulo][1]); p("--tt", F[ap.titulo][3] || 1);
    r.style.fontSize = { pequeno: "93.75%", normal: "100%", grande: "109.375%", enorme: "118.75%" }[ap.tamanho] || "100%";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", c.fundo);
    if (guardar) localStorage.setItem("looply.aparencia", JSON.stringify(ap)); dispatchEvent(new Event("looply:tema")); return ap;
  };
  escuroDoSistema.addEventListener("change", () => aplicar());
  window.Temas = { T, F, MU, minha, LUGAR, ler, aplicar, cores, mix, contraste }; aplicar();
})();
