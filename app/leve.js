// Aparelho que engasga ao rolar: o desfoque sai e entra cor cheia, sozinho. A medida vem da própria rolagem e vale por duas semanas neste aparelho.
const K = "looply.leve", raiz = document.documentElement; let ruins = 0, raf = 0, ult = 0, fim = 0, q = [], feito = false;
const liga = () => { feito = true; raiz.dataset.leve = ""; };
const julga = () => { const o = q.filter(x => x < 400).sort((a, b) => a - b); q = []; if (o.length < 22) return; ruins = o[o.length >> 1] > 23 ? ruins + 1 : Math.max(0, ruins - 1); if (ruins < 4) return; try { localStorage.setItem(K, Date.now()); } catch {} liga(); };
const laco = n => { if (ult) q.push(n - ult); ult = n; if (n < fim) raf = requestAnimationFrame(laco); else { raf = ult = 0; julga(); } };
try { if (Date.now() - Number(localStorage.getItem(K) || 0) < 12096e5) liga(); } catch {}
if (!feito) document.addEventListener("scroll", () => { if (feito) return; fim = performance.now() + 160; raf ||= requestAnimationFrame(laco); }, { capture: true, passive: true });
