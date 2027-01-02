// Foto de perfil: é preciso ter uma para usar o aplicativo.
import { S, h, ic, paint, node, own, avatar, toast, oops, pick, changed } from "./core.js";
import { rpc, upload, removeFile, loadPeople, newId } from "./api.js";
import { cota } from "./cota.js";

// escolhe ou tira a foto, corta em círculo e guarda
export async function trocaFoto(cam) {
  const [f] = await pick("image/*", { camera: cam }); if (!f) return false;
  const { cropSheet } = await import("./camera.js"); const b = await cropSheet(f, { ratio: 1, round: true, size: 640 }); if (!b) return false;
  const path = `avatars/${S.me.id}/${newId()}.jpg`, old = S.me.avatar_path;
  await upload("looply-avatars", path, b); await rpc("v9_save_self_avatar", { p_previous_avatar: old || null, p_next_avatar: path }); if (old) removeFile("looply-avatars", old);
  await loadPeople(); changed(); return true;
}

let el = null;
export const fechaFoto = () => { el?.remove(); el = null; };
export function exigeFoto(sair, depois) {
  // sem internet ou com o servidor no limite, o aplicativo segue: a foto é pedida na próxima vez
  if (!S.me || S.me.avatar_path || cota.fora || el) return;
  let falhou = false, indo = false; const eu = el = node(`<div class="rtr" role="dialog" aria-modal="true" aria-label="Foto de perfil"></div>`); document.body.append(el);
  const draw = () => paint(eu, h`<div class="rtr-a">${avatar(S.me, 156)}<i class="round glass">${ic("camera_fill")}</i></div><h1>Sua foto</h1><div class="rtr-b"><button class="btn ${indo ? "busy" : ""}" data-a="escolhe">Escolher foto</button><button class="btn soft" data-a="tira">Tirar foto</button></div><button class="rtr-s" data-a="${falhou ? "depois" : "sair"}">${falhou ? "Continuar por agora" : "Sair"}</button>`);
  const fim = () => { fechaFoto(); depois?.(); };
  const vai = async cam => { if (indo) return; try { indo = true; draw(); if (await trocaFoto(cam)) { toast("Foto salva"); return fim(); } } catch (e) { falhou = true; oops(e); } finally { indo = false; } draw(); };
  own(el, { escolhe: () => vai(), tira: () => vai("user"), sair: () => { fechaFoto(); sair?.(); }, depois: fim });
  draw();
}
