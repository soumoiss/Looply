// Entrada da função de arquivos: busca o código deste repositório numa versão fixa,
// confere a impressão digital (SHA-256) e só então usa. Se um endereço falhar, vale o outro.
import { createHash } from "crypto";
const V = "36382cff4b8456f522868cbde925a8f0a6bed609", H = "4453b0a1d1dd4fdf24f5d84df1dbd815e53e6e893650f76d9085ac633f343b6d", P = "/backend/neon-storage/index.mjs";
const DE = ["https://cdn.jsdelivr.net/gh/soumoiss/Looply@" + V + P, "https://raw.githubusercontent.com/soumoiss/Looply/" + V + P];
let m;
const le = async u => { const r = await fetch(u), b = Buffer.from(await r.arrayBuffer()); if (createHash("sha256").update(b).digest("hex") !== H) throw Error(r.status + " " + u); return b; };
const abre = () => m ||= Promise.any(DE.map(le)).then(async b => (await import("data:text/javascript;base64," + b.toString("base64"))).default).catch(e => { m = 0; throw e; });
abre().catch(e => console.error(e));
export default { async fetch(q, ...x) { try { return await (await abre()).fetch(q, ...x); } catch (e) { console.error(e); return new Response('{"error":"unavailable"}', { status: 503, headers: { "content-type": "application/json", "access-control-allow-origin": "https://soumoiss.github.io" } }); } } };
