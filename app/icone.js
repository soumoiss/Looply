// Ícone do aplicativo: muda a aba do navegador, a instalação pela web e, no aplicativo Android, a tela inicial.
import { raiz } from "./atual.js"; import { noApp } from "./aparelho.js";
export const ICONES = [["original", "Original"], ["original-noite", "Original noite"], ["tinta", "Tinta"], ["grafite", "Grafite"], ["branco", "Branco"]];
export const qual = () => { try { const i = localStorage.getItem("looply.icone"); return ICONES.some(x => x[0] === i) ? i : "original"; } catch { return "original"; } };
export const figura = (i, t = "") => (raiz || "app/") + "icone/" + i + (t || ".webp");
// o aplicativo troca o ícone a partir da versão 4.2
export const trocaNoApp = () => { const v = /Looply(?:Teste)?\/(\d+)\.(\d+)(?:\.(\d+))?/.exec(navigator.userAgent); return noApp && v && (/LooplyTeste/.test(navigator.userAgent) ? Number(v[3]) > 11 : Number(v[1]) * 100 + Number(v[2]) >= 402); };
export function veste(i = qual()) { const h = document.head, l = (r, u) => { const e = h.querySelector(`link[rel="${r}"]`); if (e) e.href = u; }; if (i === "original") { l("icon", figura("64", ".png")); l("apple-touch-icon", figura("180", ".png")); if (raiz) l("manifest", raiz + "manifest.webmanifest"); } else { l("icon", figura(i)); l("apple-touch-icon", figura(i, "-180.png")); if (raiz) l("manifest", raiz + `manifest-${i}.webmanifest`); } }
// aplicativo instalado antes da 4.2: pede a senha toda hora e não mostra fotos nas notificações, então o Início oferece o novo
export const APK = window.LooplyTeste?.apk || "https://github.com/soumoiss/Looply/releases/latest/download/Looply.apk", antigo = () => { const v = /Looply\/(\d+)\.(\d+)/.exec(navigator.userAgent); return noApp && v && Number(v[1]) * 100 + Number(v[2]) < 402; };
// a partir da 4.2 o aplicativo se fecha e o Android troca o ícone na mesma hora
export const fechaETroca = () => { const v = /Looply\/(\d+)\.(\d+)/.exec(navigator.userAgent); return noApp && v && Number(v[1]) * 100 + Number(v[2]) >= 402; };
export function troca(i) { try { localStorage.setItem("looply.icone", i); } catch {} veste(i); if (trocaNoApp()) window.LooplyApp.postMessage(JSON.stringify({ t: "icone", n: i, ja: Boolean(fechaETroca()) })); }
