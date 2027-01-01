// Fotos de perfil guardadas no aparelho: as notificações e as chamadas mostram o rosto de quem fez, mesmo com o Looply fechado.
import { S, onChange, wait } from "./core.js"; import { arquivo, nativo, noAparelho } from "./api.js"; import { noApp } from "./aparelho.js";
const T = window.LooplyTeste, CHAVE = "looply.rostos", lidos = () => { try { return JSON.parse(localStorage.getItem(CHAVE)) || {}; } catch { return {}; } }, grava = l => { try { localStorage.setItem(CHAVE, JSON.stringify(l)); } catch {} };
const web = !noApp && "serviceWorker" in navigator && "caches" in window && "Notification" in window;
const mini = async path => { const im = await createImageBitmap(await arquivo("looply-avatars|" + path)), l = Math.min(im.width, im.height), c = Object.assign(document.createElement("canvas"), { width: 224, height: 224 }); c.getContext("2d").drawImage(im, (im.width - l) / 2, (im.height - l) / 2, l, l, 0, 0, 224, 224); im.close(); return c.toDataURL("image/jpeg", .86); };
let indo = false; async function confere() {
  if (T || indo || !S.me || !(noApp && noAparelho || web && Notification.permission === "granted")) return; indo = true;
  try {
    const l = lidos(); let n = 0; for (const p of S.people.values()) { const a = p.avatar_path || ""; if ((l[p.id] || "") === a || p.username.startsWith("deleted_")) continue;
      try { const u = a ? await mini(a) : ""; if (noApp) nativo("rosto", { u: p.id, d: u.slice(u.indexOf(",") + 1) }); else { const c = await caches.open("looply-rostos"); u ? await c.put("/rosto/" + p.id, new Response(u, { headers: { "content-type": "text/plain" } })) : await c.delete("/rosto/" + p.id); } l[p.id] = a; grava(l); } catch (e) { console.warn(e); } await wait(90); if (!S.me || ++n > 200) break; }
  } finally { indo = false; }
}
export const rostos = (ms = 3000) => setTimeout(confere, ms);
export const esqueceRostos = () => { try { localStorage.removeItem(CHAVE); } catch {} if (web) caches.delete("looply-rostos").catch(() => {}); };
let t = 0; onChange(() => { clearTimeout(t); t = setTimeout(confere, 4000); }, "geral");
