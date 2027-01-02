// Voz nos jogos: quem liga o microfone é ouvido por todo mundo que está na sala, mesmo por quem está com o dele desligado.
import { S, h, ic, toast, buzz, uid } from "./core.js"; import { nativo } from "./api.js"; import { tocador, MIC, ICE, semFolga, micVivo, parado } from "./som.js";
export function voz(w, conv, muda = () => {}) {
  const me = S.me.id, P = new Map(), G = new Map(); let loc = null, ligando = false, vivo = true, pnt = null, dito = false, mv = {}; const manda = x => w.voz(x), precisa = u => Boolean(loc || G.get(u)?.mic), faixa = () => loc?.getAudioTracks()[0] || null;
  const tira = (u, segue) => { const p = P.get(u); if (!p) return; P.delete(u); clearTimeout(p.t); p.pc.onconnectionstatechange = null; p.pc.close(); p.som.fim(); if (!segue && ![...P.values()].some(x => x.rel)) { pnt?.fecha(); pnt = null; } };
  // enquanto não há caminho direto entre os dois aparelhos, a voz passa pelo servidor do Looply: ninguém espera para ouvir
  const ponte = async (u, avisa = true) => { const p = P.get(u) || novo(u); if (p.rel) return; p.rel = true; p.relEm = Date.now(); p.som.mudo(true); if (avisa) manda({ a: "ponte", to: u }); const m = await import("./ponte.js"); if (!vivo || !P.get(u)?.rel || pnt) return; pnt = m.abre({ conv, id: conv, eu: me, som: () => loc, loc: () => loc, video: () => null, chega: x => { const q = P.get(x); if (q?.rel) q.ok = true; }, quadro: (x, b) => b.close(), aceita: x => Boolean(P.get(x)?.rel), falhou: () => { for (const [x, q] of P) if (q.rel) tira(x); } }); };
  const volta = p => { if (!p.rel) return; p.rel = false; p.som.mudo(false); if (![...P.values()].some(x => x.rel)) { pnt?.fecha(); pnt = null; } };
  const novo = u => {
    const rel = Boolean(P.get(u)?.rel); tira(u, rel); const pc = new RTCPeerConnection({ iceServers: ICE(), bundlePolicy: "max-bundle" }), p = { pc, som: tocador(), f: [], c: [], ok: rel, rel, relEm: Date.now(), em: Date.now() }; P.set(u, p); p.som.mudo(rel);
    pc.ontrack = e => { p.som.faixa(e.track); semFolga(pc); };
    pc.onicecandidate = e => { if (!e.candidate) return; p.c.push(e.candidate.toJSON()); p.ct ||= setTimeout(() => { p.ct = 0; if (P.get(u) === p) manda({ a: "c", to: u, k: p.k, c: p.c.splice(0) }); }, 60); };
    pc.onconnectionstatechange = () => { if (P.get(u) !== p) return; const s = pc.connectionState; if (s === "connected") { p.ok = true; p.rv = performance.now(); clearTimeout(p.t); volta(p); } else if (s === "failed") ponte(u); else if (s === "disconnected") p.t = setTimeout(() => P.get(u) === p && pc.connectionState !== "connected" && ponte(u), 1200); };
    p.t = setTimeout(() => P.get(u) === p && !p.ok && ponte(u), 700); return p;
  };
  const poe = p => { const t = p.pc.getTransceivers()[0]; if (!t) return; if (t.direction !== "sendrecv") t.direction = "sendrecv"; return t.sender.replaceTrack(faixa()); };
  // cada tentativa tem um número: a resposta de uma nunca entra na outra
  const oferta = async u => { const p = novo(u); p.k = uid().slice(0, 8); p.pc.addTransceiver("audio", { direction: "sendrecv" }); await poe(p); await p.pc.setLocalDescription(await p.pc.createOffer()); if (P.get(u) === p) manda({ a: "s", to: u, k: p.k, d: p.pc.localDescription.toJSON() }); }, mesma = (p, m) => p && (!m.k || !p.k || m.k === p.k);
  const escoa = async p => { for (const c of p.f.splice(0)) await p.pc.addIceCandidate(c).catch(() => {}); };
  let reabrindo = false; const reabre = async () => { if (reabrindo || !loc || !vivo) return; reabrindo = true; try { const l = await navigator.mediaDevices.getUserMedia({ audio: MIC }); if (!vivo || !loc) return l.getTracks().forEach(t => t.stop()); loc = l; mv = {}; for (const p of P.values()) await poe(p)?.catch(() => {}); } catch (e) { console.warn(e); } finally { reabrindo = false; } };
  // uma ligação por par, sempre começada pelo mesmo lado: ninguém liga em cima do outro
  const arruma = () => { if (!vivo) return; for (const [u, x] of G) { if (Date.now() - x.em > 65000) { V.saiu(u); continue; } const p = P.get(u); if (!precisa(u)) { if (p) tira(u); continue; } if (p) { if (me < u && p.rel && p.pc.connectionState !== "connected" && Date.now() - p.em > 20000 && (x.de2 || 0) < 4) { x.de2 = (x.de2 || 0) + 1; oferta(u).catch(e => console.warn(e)); } continue; } if (me < u) oferta(u).catch(e => console.warn(e)); else if (!(Date.now() - x.pedi < 1200)) { x.pedi = Date.now(); manda({ a: "quero", to: u }); } } };
  const t1 = setInterval(() => { if (loc && loc.getAudioTracks()[0]?.readyState === "ended") reabre(); arruma(); const p = [...P.values()].find(x => x.ok && !x.rel); if (loc && p) micVivo(p.pc, loc, mv).then(n => { if (n) { if (!loc) return n.stop(); for (const q of P.values()) poe(q)?.catch(() => {}); } }); }, 1200), t2 = setInterval(() => manda({ a: "oi", mic: Boolean(loc) }), 15000), t3 = setInterval(() => { for (const [u, p] of P) { const g = G.get(u), q = parado(p), vivo_ = p.pc.connectionState === "connected"; if (g?.mic && !p.rel && vivo_ && q > 1800) ponte(u); else if (p.rel && vivo_ && g?.mic && q < 400 && Date.now() - p.relEm > 30000) volta(p); if (g) g.fala = g.mic && (p.rel ? pnt?.nivel(u) || 0 : p.nivel) > .02; } document.querySelectorAll(".jogo [data-u]").forEach(e => e.classList.toggle("fala", Boolean(G.get(e.dataset.u)?.fala))); }, 300);
  const V = {
    get on() { return Boolean(loc); }, mic: u => Boolean(G.get(u)?.mic),
    async troca() {
      if (ligando) return; if (loc) { const l = loc; loc = null; for (const p of P.values()) poe(p)?.catch(() => {}); l.getTracks().forEach(t => t.stop()); nativo("voz", { on: false }); manda({ a: "oi", mic: false }); buzz(6); muda(); setTimeout(arruma, 300); return; }
      if ((await import("./ligacao.js")).inCall()) return toast("Já em chamada", "phone_fill"); ligando = true; try { const l = await navigator.mediaDevices.getUserMedia({ audio: MIC }); if (!vivo) return l.getTracks().forEach(t => t.stop()); loc = l; mv = {}; nativo("voz", { on: true }); for (const p of P.values()) await poe(p)?.catch(() => {}); manda({ a: "oi", mic: true }); arruma(); buzz(10); muda(); } catch { toast("Libere o microfone", "mic_slash"); } finally { ligando = false; }
    },
    oi() { manda({ a: "oi", mic: Boolean(loc), novo: !dito }); dito = true; },
    saiu(u) { if (G.delete(u)) { tira(u); muda(); } },
    async ouve(u, m) {
      if (!vivo || u === me || m.to && m.to !== me) return; const g = G.get(u) || { mic: false }; if (m.a === "tchau") return V.saiu(u); G.set(u, g); g.em = Date.now();
      if (m.a === "oi" || m.a === "aqui") { const mudou = g.mic !== Boolean(m.mic); g.mic = Boolean(m.mic); if (mudou && P.get(u)) P.get(u).rv = performance.now(); if (m.novo) tira(u); if (m.a === "oi") manda({ a: "aqui", to: u, mic: Boolean(loc) }); arruma(); if (mudou) muda(); }
      else if (m.a === "quero") { if (me < u && !(Date.now() - P.get(u)?.em < 3000)) await oferta(u); }
      else if (m.a === "ponte") { await ponte(u, false); }
      else if (m.a === "c") { const p = P.get(u); if (mesma(p, m)) for (const c of m.c || []) p.pc.remoteDescription ? await p.pc.addIceCandidate(c).catch(() => {}) : p.f.push(c); }
      else if (m.a === "s" && m.d?.type === "offer") { const p = novo(u); p.k = m.k; await p.pc.setRemoteDescription(m.d); await poe(p); await escoa(p); await p.pc.setLocalDescription(await p.pc.createAnswer()); if (P.get(u) === p) manda({ a: "s", to: u, k: p.k, d: p.pc.localDescription.toJSON() }); }
      else if (m.a === "s" && m.d?.type === "answer") { const p = P.get(u); if (mesma(p, m) && !p.resp && p.pc.signalingState === "have-local-offer") { p.resp = true; await p.pc.setRemoteDescription(m.d); await escoa(p); } }
    },
    fim() { if (!vivo) return; manda({ a: "tchau" }); vivo = false; for (const t of [t1, t2, t3]) clearInterval(t); for (const u of [...P.keys()]) tira(u); if (loc) { loc.getTracks().forEach(t => t.stop()); loc = null; nativo("voz", { on: false }); } }
  }; return V;
}
export const botaoVoz = V => h`<button class="round glass ${V?.on ? "go" : ""}" data-a="voz" aria-label="${V?.on ? "Desligar o microfone" : "Ligar o microfone"}">${ic(V?.on ? "mic_fill" : "mic_slash")}</button>`;
