// Mesa: a ligação deste aparelho com a sala de um jogo. A própria jogada aparece na hora; a sala confere, decide e mostra a todos.
import { S, uid } from "./core.js"; import { salaWs } from "./api.js"; import { adianta } from "./motor.js";

export function mesa(c, j, { muda = () => {}, papo = () => {}, voz = () => {}, traco = () => {}, diz = () => {}, pronta = () => {}, segura = () => false } = {}) {
  const eu = S.me.id, sessao = uid().slice(0, 8), fila = [], ouvido = new Set(); let ws = null, aberta = false, vivo = true, olhando = false, falhas = 0, vt = 0, visto = 0, n = 0, g = null, on = [], desvio = 0, papos = [], prova = 0, ja = false, cache = null;
  const poe = m => { if (!aberta || ws?.readyState !== 1) return false; try { ws.send(JSON.stringify(m)); return true; } catch { return false; } };
  const tira = p => { const i = fila.indexOf(p); if (i >= 0) fila.splice(i, 1); clearTimeout(p.t); cache = null; };
  const manda = p => { if (!poe({ type: "mesa", n: p.n, s: sessao, a: p.a, d: p.d })) return; clearTimeout(p.t); p.t = setTimeout(() => fila.includes(p) && troca(), 3000); };
  const olha = () => { olhando = vivo && (document.visibilityState === "visible" || segura()); poe({ type: "olha", j: olhando ? j : "" }); };
  const volta = ms => { clearTimeout(vt); if (vivo) vt = setTimeout(abre, ms); };
  // a rede morreu sem avisar: troca de ligação sem perder a jogada
  const troca = () => { const w = ws; ws = null; aberta = false; try { w?.close(); } catch {} volta(30); };
  async function abre() {
    if (!vivo || ws) return; let w; try { w = await salaWs(c); } catch { return volta(Math.min(8000, 400 * 2 ** Math.min(5, falhas++))); } if (!vivo || ws) return w.close(); ws = w; const limite = setTimeout(() => ws === w && !aberta && troca(), 8000);
    w.addEventListener("message", e => {
      if (ws !== w) return; visto = Date.now(); if (e.data === "pong") { prova = 0; return; } let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.type === "connected") { clearTimeout(limite); aberta = true; falhas = 0; olha(); for (const p of fila) manda(p); pronta(); return; }
      if (m.j && m.j !== j && m.type !== "traco" && m.type !== "tracos") return;
      if (m.type === "mesa") { if (m.n) for (const p of fila.filter(p => p.n <= m.n)) { p.dentro = true; tira(p); } const antes = g; g = m.g; on = m.on || []; cache = null; if (g?.agora) desvio = g.agora - Date.now(); ja = true; muda(antes, g); }
      else if (m.type === "feito") { const p = m.n && [...fila, ...ouvido].find(p => p.n === m.n); if (!p) return; tira(p); ouvido.delete(p); m.e ? p.erro(Object.assign(Error(m.e), { recusa: true })) : p.ok(g); if (m.e) muda(g, g); }
      else if (m.type === "papos") { papos = m.l || []; papo(null); } else if (m.type === "papo") { const { type, j: _, ...x } = m; papos.push(x); if (papos.length > 60) papos.shift(); papo(x); }
      else if (m.type === "voz") voz(m.u, m.p); else if (m.type === "traco" || m.type === "tracos") traco(m); else if (m.type === "diz") diz(m.k);
    });
    const fim = () => { clearTimeout(limite); if (ws !== w) return; const era = aberta; ws = null; aberta = false; if (era) muda(g, g); volta(era ? 120 : Math.min(8000, 400 * 2 ** Math.min(5, falhas++))); }; w.addEventListener("close", fim); w.addEventListener("error", fim);
  }
  const bate = setInterval(() => { if (!vivo) return; if (!ws) return; if (prova && Date.now() - prova > 4000) { prova = 0; return troca(); } if (aberta && Date.now() - visto > 9000) { prova ||= Date.now(); try { ws.send("ping"); } catch {} } }, 3000);
  const rede = () => { if (!vivo) return; falhas = 0; ws ? troca() : volta(20); }, tela = () => { if (!vivo) return; if (!aberta) return volta(20); olha(); if (document.visibilityState === "visible") { prova = Date.now(); try { ws.send("ping"); } catch {} } }; addEventListener("online", rede); document.addEventListener("visibilitychange", tela); abre();
  return {
    get aberta() { return aberta; }, get pronta() { return ja; }, get on() { return on; }, get papos() { return papos; }, get esperando() { return fila.length > 0; }, agora: () => Date.now() + desvio,
    // o que a sala disse por último, com as jogadas daqui que ainda estão a caminho
    get g() { if (cache) return cache; let v = g; if (v) for (const p of fila) v = p.v0 === false ? v : adianta(v, eu, p.a, p.d) || v; return cache = v; },
    faz(a, d) { const p = { n: ++n, a, d }; p.p = new Promise((ok, erro) => { p.ok = ok; p.erro = erro; }); fila.push(p); ouvido.add(p); if (ouvido.size > 30) ouvido.delete([...ouvido][0]); cache = null; manda(p); muda(g, g, true); return p.p; },
    papo: t => poe({ type: "papo", t }), voz: p => poe({ type: "voz", p }), traco: m => poe({ type: "traco", ...m }), olha,
    fim() { if (!vivo) return; poe({ type: "olha", j: "", foi: 1 }); vivo = false; clearInterval(bate); clearTimeout(vt); for (const p of fila) { clearTimeout(p.t); p.p.catch(() => {}); } removeEventListener("online", rede); document.removeEventListener("visibilitychange", tela); const w = ws; setTimeout(() => { try { w?.close(1000, "tchau"); } catch {} }, 120); }
  };
}
