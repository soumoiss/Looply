// Consumo, economia e cópia guardada: o aplicativo abre e continua funcionando com o servidor no limite do plano gratuito ou fora do ar.
const T = window.LooplyTeste, le = k => { try { return localStorage.getItem(k) || ""; } catch { return ""; } }, grava = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
// ---------- quanto este aparelho já baixou ----------
let b = 0, q = 0, cf = 0; const hoje = () => new Date().toISOString().slice(0, 10), gasto = () => { const [d, n] = le("looply.gasto").split("|"); return d === hoje() ? Number(n) || 0 : 0; };
export const somaBytes = (n, pedidos = 1) => { if (T || !(n > 0)) return; b += Math.round(n); q += pedidos; grava("looply.gasto", hoje() + "|" + Math.round(gasto() + n)); }, somaCf = (n = 1) => { if (!T) cf += n; };
export const leva = () => { const r = { p_b: b, p_q: q, p_cf: cf }; b = q = cf = 0; return r; }, devolve = r => { b += r.p_b || 0; q += r.p_q || 0; cf += r.p_cf || 0; };
// ---------- nível de economia: 0 normal, 1 e 2 mais leve, 3 só conversa, 4 reserva do mês, 5 só o dono ----------
const [n0, t0] = le("looply.nivel").split("|"); export const cota = { nivel: Date.now() - Number(t0) < 6e6 ? Number(n0) || 0 : 0, fora: false };
export const setNivel = n => { n = Number(n) || 0; grava("looply.nivel", n ? n + "|" + Date.now() : null); if (n !== cota.nivel) { cota.nivel = n; dispatchEvent(new Event("looply:cota")); } };
const DIA = [Infinity, Infinity, 2e7, 4e6, 3e5, 0]; export const cabe = () => gasto() < (DIA[cota.nivel] ?? 0);
export const setFora = v => { if (cota.fora === v) return; cota.fora = v; document.documentElement.toggleAttribute("data-fora", v); dispatchEvent(new Event("looply:fora")); };
// ---------- cópia guardada das últimas telas ----------
const abre = () => new Promise((ok, erro) => { const r = indexedDB.open("looply:copia", 1); r.onupgradeneeded = () => r.result.createObjectStore("r", { keyPath: "k" }).createIndex("t", "t"); r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
let bd = null; const banco = () => bd ||= abre().catch(e => { bd = null; throw e; }), faz = async (modo, f) => { const t = (await banco()).transaction("r", modo), x = f(t.objectStore("r")); return new Promise((ok, erro) => { t.oncomplete = () => ok(x?.result); t.onerror = t.onabort = () => erro(t.error); }); };
const fila = new Map(); let ft = 0, limpou = 0;
export const copia = async k => fila.get(k) || await faz("readonly", s => s.get(k)).catch(() => null) || null;
export const guarda = (k, v) => { if (T) return; fila.set(k, { k, v, t: Date.now() }); clearTimeout(ft); ft = setTimeout(solta, 900); };
async function solta() {
  const l = [...fila.values()]; if (!l.length) return; try { await faz("readwrite", s => { l.forEach(x => s.put(x)); }); l.forEach(x => fila.get(x.k) === x && fila.delete(x.k)); } catch { fila.clear(); }
  if (Date.now() - limpou < 36e5) return; limpou = Date.now(); const n = await faz("readonly", s => s.count()).catch(() => 0); if (n > 700) faz("readwrite", s => { let x = n - 500; const c = s.index("t").openCursor(); c.onsuccess = () => { const r = c.result; if (r && x-- > 0) { r.delete(); r.continue(); } }; }).catch(() => {});
}
addEventListener("pagehide", () => { if (fila.size) solta(); });
export const esquece = () => { fila.clear(); setFora(false); grava("looply.eu", null); faz("readwrite", s => s.clear()).catch(() => {}); };
// quem usa este aparelho: com isso o aplicativo abre antes de o servidor responder
export const euSou = id => id ? grava("looply.eu", id) : le("looply.eu");
