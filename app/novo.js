// Aplicativo novo: no Android, pelo site ou por um aplicativo antigo, a pessoa atualiza antes de continuar.
import { $, h, node, marca, buzz } from "./core.js"; import { nativo } from "./api.js"; import { noApp } from "./aparelho.js"; import { raiz } from "./atual.js";
const LINK = "github.com/soumoiss/Looply/releases/latest/download/Looply.apk", APK = "https://" + LINK, CHROME = "googlechrome://navigate?url=" + APK, INTENT = `intent://${LINK}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(APK)};end`;
const UA = navigator.userAgent, N = s => { const m = /(\d+)\.(\d+)\.(\d+)/.exec(s || ""); return m ? m[1] * 1e6 + m[2] * 1e3 + Number(m[3]) : 0; }, meu = N((/Looply\/([\d.]+)/.exec(UA) || [])[1]), wv = /; wv\)/.test(UA);
// o próprio Chrome baixa direto; nos outros navegadores e no aplicativo, o Chrome é chamado pelo nome
const noChrome = /Chrome\//.test(UA) && !wv && !/SamsungBrowser|EdgA|OPR|OPT\/|Firefox|GSA|Instagram|FBA[NV]|YaBrowser|UCBrowser|DuckDuckGo|MiuiBrowser|HeyTap|Vivaldi/.test(UA), dentro = noApp && meu > 0 && / Instala\/1/.test(UA);
let aberto = null, saiu = false; for (const e of ["blur", "pagehide"]) addEventListener(e, () => { saiu = true; }); document.addEventListener("visibilitychange", () => { if (document.hidden) saiu = true; });
function abre() {
  const passos = noChrome ? [() => { location.href = APK; }] : meu ? [() => { location.href = CHROME; }, () => { location.href = APK; }] : wv ? [() => window.open(CHROME), () => { location.href = INTENT; }, () => { location.href = APK; }] : [() => { location.href = INTENT; }];
  let i = 0; saiu = false; const segue = () => { const p = passos[i++]; if (saiu || !p) return; p(); setTimeout(segue, 2200); }; segue();
}
async function copia(b) {
  try { await navigator.clipboard.writeText(APK); } catch { const t = document.createElement("textarea"); t.value = APK; t.style.cssText = "position:fixed;opacity:0"; aberto.append(t); t.select(); try { document.execCommand("copy"); } catch {} t.remove(); }
  b.textContent = "Copiado"; setTimeout(() => { b.textContent = "Copiar link"; }, 1800);
}
function instala(b) {
  if (b.disabled) return; b.disabled = true; b.textContent = "0%"; const a = window.LooplyApp; let t;
  const fim = s => { clearTimeout(t); a.removeEventListener("message", f); b.disabled = false; b.style.removeProperty("--p"); b.textContent = s; }, vivo = () => { clearTimeout(t); t = setTimeout(() => fim("Tentar de novo"), 45000); };
  const f = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t !== "atualiza") return; if (m.erro) return fim("Tentar de novo"); if (m.ok) return fim("Instalar"); vivo(); b.textContent = m.p + "%"; b.style.setProperty("--p", m.p + "%"); };
  a.addEventListener("message", f); vivo(); nativo("atualiza");
}
const ocupado = () => $("#splash") || document.querySelector(".call");
export async function novo() {
  if (window.LooplyTeste || aberto || !/Android/.test(UA)) return; const ligando = /\/atende/.test(location.hash);
  let v; try { v = (await (await fetch((raiz || "") + "apk.json", { cache: "no-store" })).json()).v; } catch { return; } if (!N(v) || meu >= N(v)) return;
  // espera a abertura terminar; no meio de uma ligação, espera a ligação terminar
  if (ligando) await new Promise(r => setTimeout(r, 15000)); while (ocupado()) await new Promise(r => setTimeout(r, 250)); if (aberto) return;
  aberto = node(h`<div class="nv-f" id="novo" role="dialog" aria-modal="true" aria-label="Atualize o Looply"><div class="nv-c">${marca(84)}<h2>Atualize o Looply</h2><p>Baixe e toque em Instalar</p>${dentro ? h`<button class="btn wide nv-i" data-n="i">Instalar</button>` : ""}<button class="btn wide ${dentro ? "soft" : ""}" data-n="a">Abrir link</button><button class="nv-l" data-n="c">Copiar link</button></div></div>`);
  for (const e of document.body.children) e.inert = true; document.body.append(aberto);
  aberto.addEventListener("click", e => { const b = e.target.closest("[data-n]"); if (!b) return; buzz(8); ({ i: instala, a: abre, c: copia })[b.dataset.n](b); });
}
