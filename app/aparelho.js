// Conversa com o aplicativo Android: salvar arquivos, compartilhar e cor da barra. No navegador, nada muda.
const app = window.LooplyApp, manda = m => app.postMessage(JSON.stringify(m));
if (app) {
  const b64 = b => new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(",") + 1)); r.onerror = erro; r.readAsDataURL(b); });
  const clique = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (!this.download || !/^(blob|data):/.test(this.href)) return clique.call(this); const nome = this.download; fetch(this.href).then(r => r.blob()).then(async b => { manda({ t: "inicio" }); for (let i = 0; i < b.size; i += 393216) manda({ t: "parte", d: await b64(b.slice(i, i + 393216)) }); manda({ t: "fim", nome, tipo: b.type.split(";")[0] }); }); };
  if (!navigator.share) navigator.share = async o => manda({ t: "compartilhar", url: o.url || "", texto: o.text || o.title || "" });
  let antes = null; const barra = () => { const c = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim(), n = /^#([0-9a-f]{6})$/i.exec(c), claro = n ? parseInt(n[1].slice(2, 4), 16) > 128 : true, escura = document.body.classList.contains("dark-top") || Boolean(document.getElementById("splash")) || document.body.dataset.tab === "reels" && !document.body.classList.contains("deep") || !claro; if (escura !== antes) { antes = escura; manda({ t: "barra", escura }); } };
  addEventListener("DOMContentLoaded", barra); setInterval(barra, 350);
}
export const noApp = Boolean(app);
