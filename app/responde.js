// Responder pela notificação: uma página pequena, sem nada na tela, que o aplicativo do celular abre sozinho.
// Ela usa a conta que já está no aparelho, grava a mensagem como qualquer outra e avisa quem está do outro lado na hora.
import { session, get, insQuieto, rpcQuieto, gravou, pergunta, nativo } from "./api.js";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, espera = ms => new Promise(r => setTimeout(r, ms)), repetida = e => e.code === "23505" || e.status === 409;
let eu = ""; async function quem() { if (eu) return eu; if (!await session()) throw Object.assign(Error("sem conta"), { para: true }); eu = (await get("v3_self_profile", { select: "id" }))[0]?.id || ""; if (!eu) throw Object.assign(Error("sem conta"), { para: true }); return eu; }
async function leva(x) {
  if (!ID.test(x.c || "") || !ID.test(x.id || "")) return false; const t = String(x.t || "").trim().slice(0, 4000);
  for (let i = 0; ; i++) try {
    const de = await quem(); if (t) { await insQuieto("chat_messages", { id: x.id, conversation_id: x.c, sender_id: de, body: t }).catch(e => { if (!repetida(e)) throw e; }); gravou(x.c, x.id); }
    await rpcQuieto("mark_conversation_read", { p_conversation_id: x.c }).catch(e => { if (!t) throw e; }); return true;
  } catch (e) { console.warn(e); if (e.para || i > 3 || e.status && e.status < 500 && ![401, 402, 408, 425, 429].includes(e.status)) return false; await espera(700 * 2 ** i); }
}
(async () => { const m = await pergunta("respostas", "respostas", 6000); for (const x of m?.l || []) nativo("respondeu", { id: x.id, ok: await leva(x) }); await espera(1500); nativo("acabou"); })();
