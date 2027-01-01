// O som que chega das outras pessoas: um tocador por pessoa, fora das telas, para continuar tocando quando a chamada é recolhida ou a tela muda.
let casa = null; const vivos = new Set();
const toca = a => { if (a.srcObject && a.paused) a.play().catch(() => {}); };
// se o navegador segurar o som, o próximo toque na tela libera
for (const e of ["pointerdown", "keydown"]) addEventListener(e, () => vivos.forEach(toca), { passive: true, capture: true });
addEventListener("looply:voltou", () => vivos.forEach(toca)); document.addEventListener("visibilitychange", () => vivos.forEach(toca));
export function tocador() {
  if (!casa) { casa = Object.assign(document.createElement("div"), { id: "sons", hidden: true }); document.body.append(casa); }
  const a = Object.assign(document.createElement("audio"), { autoplay: true }); a.setAttribute("playsinline", ""); casa.append(a); vivos.add(a); let f = null; const t = setInterval(() => toca(a), 1200);
  return { a, faixa(n) { if (n === f) return; f = n; a.srcObject = n ? new MediaStream([n]) : null; toca(a); if (n) n.addEventListener("unmute", () => toca(a)); }, mudo(m) { a.muted = m; }, fim() { clearInterval(t); vivos.delete(a); a.srcObject = null; a.remove(); } };
}
export const MIC = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
export const ICE = () => [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }, ...(window.LOOPLY_CONFIG?.rtcIceServers || [])];
// sem folga guardada: o que chega toca na hora
export const semFolga = pc => { for (const r of pc.getReceivers()) try { const v = r.track.kind === "video"; if ("jitterBufferTarget" in r) r.jitterBufferTarget = v ? 0 : 40; else if ("playoutDelayHint" in r) r.playoutDelayHint = v ? 0 : .04; } catch {} };
