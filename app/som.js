// O som que chega das outras pessoas: um tocador por pessoa, fora das telas, para continuar tocando quando a chamada é recolhida ou a tela muda.
let casa = null; const vivos = new Set();
const toca = a => { if (a.srcObject && a.paused) a.play().catch(() => {}); };
// se o navegador segurar o som, o próximo toque na tela libera
for (const e of ["pointerdown", "keydown"]) addEventListener(e, () => vivos.forEach(toca), { passive: true, capture: true });
addEventListener("looply:voltou", () => vivos.forEach(toca)); document.addEventListener("visibilitychange", () => vivos.forEach(toca));
export function tocador() {
  if (!casa) { casa = Object.assign(document.createElement("div"), { id: "sons", hidden: true }); document.body.append(casa); }
  const a = Object.assign(document.createElement("audio"), { autoplay: true }); a.setAttribute("playsinline", ""); casa.append(a); vivos.add(a); let f = null, em = -1, preso = 0;
  // som que parou de andar é recomeçado
  const t = setInterval(() => { toca(a); if (!f || f.muted || a.paused) { em = -1; preso = 0; return; } preso = a.currentTime === em ? preso + 1 : 0; em = a.currentTime; if (preso > 2) { preso = 0; a.srcObject = new MediaStream([f]); a.play().catch(() => {}); } }, 1200);
  return { a, faixa(n) { if (n === f) return; f = n; a.srcObject = n ? new MediaStream([n]) : null; toca(a); if (n) n.addEventListener("unmute", () => toca(a)); }, mudo(m) { a.muted = m; }, fim() { clearInterval(t); vivos.delete(a); a.srcObject = null; a.remove(); } };
}
export const MIC = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
export const ICE = () => [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }, ...(window.LOOPLY_CONFIG?.rtcIceServers || [])];
// sem folga guardada: o que chega toca na hora
export const semFolga = pc => { for (const r of pc.getReceivers()) try { const v = r.track.kind === "video"; if ("jitterBufferTarget" in r) r.jitterBufferTarget = v ? 0 : 40; else if ("playoutDelayHint" in r) r.playoutDelayHint = v ? 0 : .04; } catch {} };
// há quanto tempo não chega som de alguém: na troca de Wi-Fi para a internet do celular a ligação direta emudece sem avisar
export const parado = (p, n = performance.now()) => { const f = p.pc.getReceivers?.().find(x => x.track.kind === "audio")?.getSynchronizationSources?.()[0]; if (f && f.rtpTimestamp !== p.rt) { p.rt = f.rtpTimestamp; p.rv = n; } const q = p.rt === undefined ? 0 : n - p.rv; p.nivel = q < 700 && f?.audioLevel || 0; return q; };
// Alguns celulares entregam o microfone ligado, mas mudo. Se em alguns segundos não vier nenhum som, nem chiado, ele é aberto de outro jeito.
const JEITOS = [{ audio: true }, { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } }];
export async function micVivo(pc, loc, estado) {
  if (estado.ok || estado.indo || (estado.n || 0) >= JEITOS.length) return; const t = loc?.getAudioTracks()[0]; if (!t || !t.enabled || t.readyState !== "live") return;
  if (!estado.t) { estado.t = Date.now(); return; } let e = null; (await pc.getStats().catch(() => null))?.forEach(x => { if (x.type === "media-source" && x.kind === "audio") e = x.totalAudioEnergy || 0; }); if (e === null || Date.now() - estado.t < 2500) return; if (e > 1e-7) { estado.ok = true; return; }
  estado.indo = true; try { const j = JEITOS[estado.n || 0]; estado.n = (estado.n || 0) + 1; estado.t = Date.now(); loc.removeTrack(t); t.stop(); const n = (await navigator.mediaDevices.getUserMedia(j)).getAudioTracks()[0]; n.enabled = true; loc.addTrack(n); return n; } catch (x) { console.warn(x); } finally { estado.indo = false; }
}
