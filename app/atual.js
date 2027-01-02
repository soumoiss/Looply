// Mantém o site e o aplicativo sempre na última versão publicada, sem a pessoa precisar limpar nada.
import { top } from "./core.js";
export const versao = /\/a\/([0-9a-f]+)\//.exec(import.meta.url)?.[1] || ""; let ultima = 0, nova = "", espera = 0;
export const raiz = versao ? new URL("../../", import.meta.url).href : "";
// só troca quando não atrapalha: nada aberto por cima, ninguém escrevendo, nenhum som tocando
const livre = () => document.hidden || !top() && !/INPUT|TEXTAREA/.test(document.activeElement?.nodeName || "") && ![...document.querySelectorAll("audio,video")].some(m => !m.paused && !m.muted) && !document.querySelector("#mini,#splash,.call");
function troca() {
  clearTimeout(espera); if (!nova) return; let t = {}; try { t = JSON.parse(sessionStorage.getItem("looply.troca") || "{}"); } catch {} if (t.v === nova && Date.now() - t.em < 180000) return;
  if (!livre()) { espera = setTimeout(troca, 4000); return; } try { sessionStorage.setItem("looply.troca", JSON.stringify({ v: nova, em: Date.now() })); } catch {}
  const u = new URL(location.href); u.searchParams.set("v", nova); location.replace(u.href);
}
export async function confere(ja) { if (!versao || !ja && Date.now() - ultima < 45000) return; ultima = Date.now(); try { const { v } = await (await fetch(raiz + "versao.json?t=" + Date.now(), { cache: "no-store" })).json(); if (v && v !== versao) { nova = v; troca(); } } catch {} }
if (versao) {
  if (new URLSearchParams(location.search).get("v")) { const u = new URL(location.href); u.searchParams.delete("v"); history.replaceState(history.state, "", u.href); }
  setTimeout(() => confere(true), 1500); setInterval(confere, 120000); document.addEventListener("visibilitychange", () => { if (document.hidden) nova && troca(); else confere(); }); addEventListener("pageshow", e => e.persisted && confere(true)); addEventListener("online", () => confere(true));
  addEventListener("unhandledrejection", e => { if (/dynamically imported module|module script failed/i.test(e.reason?.message || "")) confere(true); });
}
