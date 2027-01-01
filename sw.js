// Notificações e limpeza das versões antigas. As telas vêm sempre da rede: cada publicação tem a própria pasta.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => /^looply-(shell|pages)-/.test(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()).then(() => atualiza())));
// quem ainda está numa tela antiga passa para a de agora; sem esperar, porque a tela nova só abre depois que este arquivo assume
async function atualiza() { const l = await self.clients.matchAll({ type: "window" }); for (const c of l) if (/(?<!\/share)\.html$/.test(new URL(c.url).pathname)) c.navigate(self.registration.scope).catch(() => {}); }
// Os aplicativos 3.x trazem uma cópia das telas dentro do APK: por aqui elas passam a vir do site no ar, que mostra a tela de atualizar.
const COPIA = /; wv\)/.test(navigator.userAgent) && !/Looply\//.test(navigator.userAgent), NO_AR = /^(?:(?:a|app|icone)\/.+|[\w-]+\.html|(?:apk|versao)\.json|manifest[\w.-]*)?$/;
self.addEventListener("fetch", e => {
  const r = e.request, u = new URL(r.url), b = new URL(self.registration.scope); if (!COPIA || r.method !== "GET" || u.origin !== b.origin || !u.pathname.startsWith(b.pathname) || !NO_AR.test(u.pathname.slice(b.pathname.length))) return;
  e.respondWith(r.mode === "navigate" ? fetch(u.href, { cache: "no-cache" }).then(x => x.ok ? x : fetch(b.href, { cache: "no-cache" })) : fetch(r));
});
// conteúdo compartilhado por outros aplicativos com o Looply instalado
async function receber(req) {
  try {
    const f = await req.formData(), db = await new Promise((ok, erro) => { const r = indexedDB.open("looply:recebido", 1); r.onupgradeneeded = () => r.result.createObjectStore("itens"); r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error); });
    await new Promise((ok, erro) => { const t = db.transaction("itens", "readwrite"); t.objectStore("itens").put({ titulo: f.get("titulo") || "", texto: f.get("texto") || "", url: f.get("url") || "", fs: f.getAll("arquivos").filter(x => x && x.size) }, "atual"); t.oncomplete = ok; t.onerror = () => erro(t.error); }); db.close();
  } catch (e) { console.warn(e); }
  return Response.redirect(new URL("./#/receber", self.registration.scope).href, 303);
}
self.addEventListener("fetch", e => { const u = new URL(e.request.url); if (e.request.method === "POST" && u.origin === location.origin && u.pathname.endsWith("/receber")) e.respondWith(receber(e.request)); });
// Fotos já vistas ficam no aparelho, pelo caminho do arquivo: a assinatura do endereço muda a cada poucas horas, a foto não. Sair da conta apaga tudo.
const FOTOS = "looply-fotos", ENTREGA = /^https:\/\/looply-arquivos\.[^/]+\/looply-/;
async function foto(e) {
  const r = e.request, k = r.url.split("?")[0], c = await caches.open(FOTOS).catch(() => null), tem = await c?.match(k).catch(() => null); if (tem) return tem;
  const x = await fetch(r.url, { mode: "cors", credentials: "omit" }).catch(() => null); if (!x) return Response.error();
  if (c && x.status === 200 && Number(x.headers.get("content-length") || 9e9) < 4e6) { const g = x.clone(); e.waitUntil(c.put(k, g).then(async () => { const l = await c.keys(); if (l.length > 280) for (const q of l.slice(0, l.length - 240)) await c.delete(q); }).catch(() => {})); }
  return x;
}
self.addEventListener("fetch", e => { if (e.request.method === "GET" && e.request.destination === "image" && ENTREGA.test(e.request.url)) e.respondWith(foto(e)); });
const ONDE = /^(?:#\/|(?:home|reels|chat|conversa|cartas|musicas|galeria|notificacoes)\.html(?:[?#]|$))/;
// Com o Looply aberto na frente, a própria tela avisa. No iPhone a notificação precisa aparecer sempre.
const IOS = /iPhone|iPad|Macintosh.*Safari/.test(navigator.userAgent) && !/Chrome|Firefox/.test(navigator.userAgent);
async function mostra(d, url) {
  const l = await self.clients.matchAll({ type: "window", includeUncontrolled: true }), perto = l.find(c => c.visibilityState === "visible" && c.focused); l.forEach(c => c.postMessage({ t: "novidade" })); if (perto && !IOS) return;
  const liga = d.kind === "call", tag = typeof d.tag === "string" ? d.tag.slice(0, 80) : undefined;
  // a foto de quem fez, guardada pela página neste aparelho
  const rosto = /^[0-9a-f-]{36}$/i.test(d.actorId || "") ? await caches.match("/rosto/" + d.actorId, { cacheName: "looply-rostos" }).then(r => r?.text()).catch(() => "") : "";
  await self.registration.showNotification(String(d.title || "Looply").slice(0, 80), { body: String(d.body || "").slice(0, 180), icon: rosto || "icone/192.png", badge: "icone/64.png", data: { url }, ...(tag ? { tag, renotify: true } : {}), ...(liga ? { requireInteraction: true, vibrate: [400, 200, 400, 200, 400, 200, 400] } : {}) });
}
self.addEventListener("push", e => { let d = {}; try { d = e.data?.json() || {}; } catch { d = { body: e.data?.text() || "" }; } const url = typeof d.url === "string" && ONDE.test(d.url) ? d.url : "#/atividade"; e.waitUntil(mostra(d, url)); });
self.addEventListener("notificationclick", e => { e.notification.close(); const u = new URL(e.notification.data?.url || "./", self.registration.scope).href; e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => l[0] ? l[0].focus().then(c => c.navigate(u)) : self.clients.openWindow(u))); });
