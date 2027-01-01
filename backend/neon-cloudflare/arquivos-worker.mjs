// Entrega das fotos e dos vídeos do Looply, no plano gratuito do Cloudflare.
// O plano gratuito do banco só deixa sair 5 GB por mês de lá. Aqui cada pedaço de arquivo sai do armazenamento uma única vez,
// fica guardado e é entregue quantas vezes for preciso, sem gastar mais nada daquela cota.
// Quem pede traz o endereço assinado. A assinatura é conferida no próprio armazenamento, com um pedido de 1 byte:
// a regra de quem pode ver cada arquivo continua uma só, e um arquivo apagado para de ser entregue.
const ORIGEM = "https://br-round-fog-b7pseu7j.storage.c-13.us-east-1.aws.neon.tech", DADOS = "https://ep-fancy-smoke-b7d6t1s6.apirest.c-13.us-east-1.aws.neon.tech/neondb/rest/v1";
const PARTE = 5 * 1024 * 1024, DIA = 86400, MINI = 150 * 1024;
const CAMINHO = /^\/looply-(?:avatars|stickers|gallery|media|chat|letters|announcements|secret-messages)\/[^?#\\]{3,480}$/;
const ID = "[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}", DONO = new RegExp(`^/looply-(?:gallery/gallery|stickers/stickers|avatars/avatars)/(${ID})/`, "i"), DE_POST = new RegExp(`^/looply-media/(posts|stories)/(${ID})/`, "i");
const LICENCA = { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, PUT, OPTIONS", "access-control-allow-headers": "authorization, content-type, range", "access-control-expose-headers": "content-range, content-length, etag, x-mini", "access-control-max-age": "86400" };
const diz = (erro, status) => new Response(JSON.stringify({ error: erro }), { status, headers: { ...LICENCA, "content-type": "application/json", "cache-control": "no-store", "x-content-type-options": "nosniff" } });

// endereços já conferidos por esta cópia do serviço, por até dez minutos
const vistos = new Map();
async function confere(env, caminho, busca) {
  const k = caminho + busca, v = vistos.get(k); if (v && v.ate > Date.now()) return v; vistos.delete(k);
  const r = await fetch((env.ORIGEM || ORIGEM) + k, { headers: { range: "bytes=0-0" } }); if (!r.ok) { await r.body?.cancel(); return { erro: r.status === 403 || r.status === 404 || r.status === 402 ? r.status : 502 }; } await r.arrayBuffer();
  const total = Number(/\/(\d+)$/.exec(r.headers.get("content-range") || "")?.[1] || r.headers.get("content-length") || 0), tipo = (r.headers.get("content-type") || "application/octet-stream").split(";")[0].trim().toLowerCase(), marca = (r.headers.get("etag") || "").replace(/[^\w-]/g, "").slice(0, 48) || "t" + total;
  if (!total) return { erro: 404 }; if (vistos.size > 4000) vistos.clear(); const n = { total, marca, tipo: /html|xml|javascript|svg/.test(tipo) ? "application/octet-stream" : tipo, ate: Date.now() + 6e5 }; vistos.set(k, n); return n;
}
// um pedaço: guardado aqui ou, na primeira vez, trazido do armazenamento
async function parte(env, ctx, caminho, busca, v, i) {
  const chave = `f|${v.marca}|${i}|${caminho}`, a = i * PARTE, z = Math.min(a + PARTE, v.total) - 1, tem = await env.GUARDA?.get(chave, { type: "arrayBuffer", cacheTtl: DIA }).catch(() => null); if (tem?.byteLength === z - a + 1) return tem;
  const r = await fetch((env.ORIGEM || ORIGEM) + caminho + busca, { headers: { range: `bytes=${a}-${z}` } }); if (!r.ok) { await r.body?.cancel(); throw Error("origem_" + r.status); }
  const b = await r.arrayBuffer(); if (b.byteLength !== z - a + 1) throw Error("origem_incompleta");
  const dias = caminho.startsWith("/looply-media/stories/") ? 3 : 60; if (env.GUARDA) ctx.waitUntil(env.GUARDA.put(chave, b, { expirationTtl: dias * DIA }).catch(e => console.warn("guardar", String(e?.message || e).slice(0, 120)))); return b;
}
const faixa = (h, total) => { const m = /^bytes=(\d*)-(\d*)$/.exec((h || "").trim()); if (!m || !m[1] && !m[2]) return null; const a = m[1] ? Number(m[1]) : Math.max(0, total - Number(m[2])), z = m[1] && m[2] ? Math.min(Number(m[2]), total - 1) : total - 1; return a > z || a >= total ? "fora" : [a, z]; };
const cabecalho = (v, busca) => { const d = new URLSearchParams(busca).get("response-content-disposition"); return { ...LICENCA, "content-type": v.tipo, etag: `"${v.marca}"`, "accept-ranges": "bytes", "cache-control": "private, max-age=2592000, immutable", "x-content-type-options": "nosniff", "content-security-policy": "default-src 'none'; sandbox", "cross-origin-resource-policy": "cross-origin", ...(d && /^[\x20-\x7e]{1,300}$/.test(d) ? { "content-disposition": d } : {}) }; };

async function entrega(req, env, ctx, caminho, busca, extra = {}) {
  const v = await confere(env, caminho, busca); if (v.erro) return diz("indisponivel", v.erro); const h = { ...cabecalho(v, busca), ...extra };
  if (req.headers.get("if-none-match") === h.etag) return new Response(null, { status: 304, headers: h });
  const f = faixa(req.headers.get("range"), v.total); if (f === "fora") return new Response(null, { status: 416, headers: { ...h, "content-range": ["bytes *", v.total].join("/") } });
  const [a, z] = f || [0, v.total - 1], n = z - a + 1, i0 = Math.floor(a / PARTE), i1 = Math.floor(z / PARTE), status = f ? 206 : 200; h["content-length"] = String(n); if (f) h["content-range"] = `bytes ${a}-${z}/${v.total}`;
  let b; try { b = await parte(env, ctx, caminho, busca, v, i0); } catch (e) { return diz(String(e.message), 502); }
  const corte = (buf, i) => { const c = i * PARTE, de = Math.max(a, c) - c, ate = Math.min(z, c + PARTE - 1) - c + 1; return new Uint8Array(buf, de, ate - de); };
  if (i0 === i1) return new Response(corte(b, i0), { status, headers: h });
  const { readable, writable } = globalThis.FixedLengthStream ? new globalThis.FixedLengthStream(n) : new TransformStream(), w = writable.getWriter();
  // o próximo pedaço só é buscado quando o aparelho já recebeu o anterior; se ele desiste do vídeo, para aqui
  ctx.waitUntil((async () => { try { for (let i = i0; i <= i1; i++) { await w.ready; await w.write(corte(i === i0 ? b : await parte(env, ctx, caminho, busca, v, i), i)); } await w.close(); } catch (e) { await w.abort(e).catch(() => {}); } })());
  return new Response(readable, { status, headers: h });
}

// ---------- miniaturas: feitas no aparelho de quem publicou (ou da administração) e guardadas aqui ----------
async function dados(env, rota, token, corpo) { const r = await fetch((env.NEON_DATA_API_URL || DADOS) + "/" + rota, { method: corpo ? "POST" : "GET", headers: { authorization: token, accept: "application/json", ...(corpo ? { "content-type": "application/json" } : {}) }, body: corpo }); return r.ok ? r.json().catch(() => null) : null; }
async function podeGuardar(env, caminho, token) {
  if (!/^Bearer [\w.~-]{20,8000}$/.test(token || "")) return false; const eu = (await dados(env, "v3_self_profile?select=id&limit=1", token))?.[0]?.id; if (!eu) return false; if (DONO.exec(caminho)?.[1].toLowerCase() === eu) return true;
  const p = DE_POST.exec(caminho); if (p && (await dados(env, `${p[1].toLowerCase()}?select=id&limit=1&id=eq.${p[2]}&author_id=eq.${eu}`, token))?.length) return true; return await dados(env, "rpc/v3_self_is_admin", token, "{}") === true;
}
async function mini(req, env, ctx, caminho, busca) {
  const v = await confere(env, caminho, busca); if (v.erro) return diz("indisponivel", v.erro); const chave = `m|${v.marca}|${caminho}`;
  if (req.method === "PUT") {
    if (Number(req.headers.get("content-length") || 0) > MINI) return diz("grande", 413); if (!(await podeGuardar(env, caminho, req.headers.get("authorization")))) return diz("proibido", 403);
    const b = new Uint8Array(await req.arrayBuffer()), webp = b.length > 40 && String.fromCharCode(...b.slice(0, 4), ...b.slice(8, 12)) === "RIFFWEBP"; if (!webp || b.length > MINI) return diz("formato", 415);
    try { await env.GUARDA.put(chave, b, { expirationTtl: 180 * DIA }); } catch { return diz("cheio", 503); } return new Response(null, { status: 204, headers: LICENCA });
  }
  const b = await env.GUARDA?.get(chave, { type: "arrayBuffer", cacheTtl: 3600 }).catch(() => null);
  if (b) return new Response(b, { headers: { ...cabecalho(v, ""), "content-type": "image/webp", etag: `"m${v.marca}"`, "content-length": String(b.byteLength), "x-mini": "1" } });
  return v.tipo.startsWith("image/") ? entrega(req, env, ctx, caminho, busca, { "x-mini": "0", "cache-control": "no-store" }) : diz("sem_miniatura", 404);
}

export default {
  async fetch(req, env = {}, ctx) {
    const u = new URL(req.url), m = u.pathname.startsWith("/mini/"), caminho = m ? u.pathname.slice(5) : u.pathname; if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: LICENCA });
    if (u.pathname === "/") return diz("looply", 200); if (req.method !== "GET" && !(m && req.method === "PUT")) return diz("metodo", 405);
    if (!CAMINHO.test(caminho) || caminho.includes("..") || !/^[a-f0-9]{64}$/.test(u.searchParams.get("X-Amz-Signature") || "")) return diz("endereco", 400);
    try { return m ? await mini(req, env, ctx, caminho, u.search) : await entrega(req, env, ctx, caminho, u.search); } catch (e) { console.error(String(e?.message || e).slice(0, 200)); return diz("falhou", 502); }
  }
};
