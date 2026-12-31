// Exportar uma conversa: só o texto ou tudo, com fotos, vídeos e áudios, num arquivo .zip feito aqui mesmo no aparelho.
import { h, ic, sheet, person, nameOf, day, hour, toast, raw } from "./core.js";
import { todos, readFile } from "./api.js"; import { limpa } from "./sala.js";
import { salvarArquivo } from "./midia.js";
const te = new TextEncoder(), TAB = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })(), crc = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = TAB[(c ^ b[i]) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function zip(arqs) { // [{ nome, dados: Uint8Array }], sem compressão: fotos e vídeos já são comprimidos
  const partes = [], centro = []; let pos = 0; const d = new Date(), hora = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, data = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
  for (const a of arqs) { const n = te.encode(a.nome), c = crc(a.dados), cab = (sig, extra) => { const v = new DataView(new ArrayBuffer(extra)); v.setUint32(0, sig, true); return v; }, l = cab(0x04034b50, 30); l.setUint16(4, 20, true); l.setUint16(6, 0x800, true); l.setUint16(10, hora, true); l.setUint16(12, data, true); l.setUint32(14, c, true); l.setUint32(18, a.dados.length, true); l.setUint32(22, a.dados.length, true); l.setUint16(26, n.length, true); partes.push(l.buffer, n, a.dados); const e = cab(0x02014b50, 46); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x800, true); e.setUint16(12, hora, true); e.setUint16(14, data, true); e.setUint32(16, c, true); e.setUint32(20, a.dados.length, true); e.setUint32(24, a.dados.length, true); e.setUint16(28, n.length, true); e.setUint32(42, pos, true); centro.push(e.buffer, n); pos += 30 + n.length + a.dados.length; }
  const tam = centro.reduce((s, x) => s + x.byteLength, 0), f = new DataView(new ArrayBuffer(22)); f.setUint32(0, 0x06054b50, true); f.setUint16(8, arqs.length, true); f.setUint16(10, arqs.length, true); f.setUint32(12, tam, true); f.setUint32(16, pos, true); return new Blob([...partes, ...centro, f.buffer], { type: "application/zip" });
}
// abre um .zip e devolve os arquivos de dentro
export async function abreZip(f) {
  const v = new DataView(await f.arrayBuffer()), td = new TextDecoder(), l = []; let e = v.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw Error("zip");
  let p = v.getUint32(e + 16, true); for (let k = v.getUint16(e + 10, true); k > 0 && p + 46 <= v.byteLength && v.getUint32(p, true) === 0x02014b50; k--) {
    const met = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true), n = v.getUint16(p + 28, true), x = v.getUint16(p + 30, true), c = v.getUint16(p + 32, true), ini = v.getUint32(p + 42, true), nome = td.decode(new Uint8Array(v.buffer, p + 46, n)); p += 46 + n + x + c; if (nome.endsWith("/") || /(^|\/)(__MACOSX|\._)/.test(nome)) continue;
    const d = ini + 30 + v.getUint16(ini + 26, true) + v.getUint16(ini + 28, true), b = new Blob([new Uint8Array(v.buffer, d, tam)]); l.push({ nome: nome.split("/").pop(), blob: met === 0 ? b : met === 8 ? await new Response(b.stream().pipeThrough(new DecompressionStream("deflate-raw"))).blob() : null });
  }
  return l.filter(a => a.blob);
}
const limpo = t => String(t || "arquivo").replace(/[\/\\\x00-\x1f:*?"<>|]/g, "_").slice(0, 80);
export function exportar(id, nome, describe) {
  let dias = 0, vai = "", pct = 0; const s = sheet("", { title: "Exportar", acts: { d: v => { dias = Number(v); draw(); }, txt: () => faz(false), tudo: () => faz(true) } });
  const draw = () => s.paint(h`<div class="seg" style="--n:3;--p:${{ 7: 0, 30: 1, 0: 2 }[dias]}">${[[7, "7 dias"], [30, "30 dias"], [0, "Tudo"]].map(([v, t]) => h`<button data-a="d:${v}" class="${dias === v ? "on" : ""}">${t}</button>`)}</div><div class="rows"><button class="row" data-a="txt" ${vai ? "disabled" : ""}><span class="tile" style="--c:#0a84ff">${ic("doc_fill")}</span><b class="t">Só o texto</b>${vai === "txt" ? raw("<u class=mini></u>") : ""}</button><button class="row" data-a="tudo" ${vai ? "disabled" : ""}><span class="tile" style="--c:#34c759">${ic("archivebox_fill")}</span><b class="t">Com fotos, vídeos e áudios</b><span class="v">${vai === "zip" ? pct + "%" : ".zip"}</span></button></div>`);
  const faz = async tudo => {
    if (vai) return; vai = tudo ? "zip" : "txt"; draw();
    try {
      const l = (await todos("chat_messages", { select: "*,chat_media(*),chat_sticker_messages(sticker_id)", conversation_id: "eq." + id, ...(dias ? { created_at: "gte." + new Date(Date.now() - dias * 864e5).toISOString() } : {}), order: "created_at.asc" })).map(limpa), arqs = [], n = new Map(); let k = 0;
      if (tudo) { const md = l.flatMap(m => (m.chat_media || []).map(x => ({ m, x }))); for (const { m, x } of md) { try { const b = await readFile("looply-chat", x.storage_path), a = `midias/${String(++k).padStart(3, "0")}-${limpo(x.file_name)}`; arqs.push({ nome: a, dados: new Uint8Array(await b.arrayBuffer()) }); n.set(m.id, a); } catch {} pct = Math.round(k / md.length * 100); draw(); } }
      const t = l.map(m => `${day(m.created_at)}, ${hour(m.created_at)}  ${nameOf(person(m.sender_id))}: ${describe(m.body, m)}${n.has(m.id) ? ` [${n.get(m.id)}]` : ""}`).join("\n"), base = limpo("Conversa com " + nome);
      if (!tudo) await salvarArquivo(new File([t], base + ".txt", { type: "text/plain" })); else await salvarArquivo(new File([zip([{ nome: "conversa.txt", dados: te.encode(t) }, { nome: "conversa.json", dados: te.encode(JSON.stringify({ conversa: nome, exportada: new Date().toISOString(), mensagens: l.map(m => ({ id: m.id, de: nameOf(person(m.sender_id)), quando: m.created_at, texto: m.body, resposta_a: m.reply_to, arquivo: n.get(m.id) })) }, null, 2)) }, ...arqs])], base + ".zip", { type: "application/zip" })); s.close();
    } catch (e) { console.warn(e); toast("Não deu certo", "xmark"); } finally { vai = ""; if (s.el.isConnected) draw(); }
  };
  draw();
}
