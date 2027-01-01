// Conferências rápidas que rodam antes de cada publicação.
import { test } from "node:test"; import assert from "node:assert/strict"; import { readFile, readdir, stat } from "node:fs/promises"; import { execFileSync } from "node:child_process"; import path from "node:path"; import { fileURLToPath } from "node:url";
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), le = p => readFile(path.join(R, p), "utf8"), tem = p => stat(path.join(R, p)).then(() => true, () => false);
const js = (await readdir(path.join(R, "app"))).filter(f => f.endsWith(".js")), codigo = Object.fromEntries(await Promise.all(js.map(async f => [f, await le("app/" + f)]))), tudo = Object.values(codigo).join("\n");

test("todo módulo do aplicativo é válido", () => { for (const f of js) execFileSync(process.execPath, ["--check", path.join(R, "app", f)]); });

test("o site montado tem as páginas, os ícones e os endereços antigos", async () => {
  const { v } = JSON.parse(await le("dist/versao.json")), html = await le("dist/index.html"); assert.match(html, new RegExp(`a/${v}/main\\.js`));
  for (const m of html.matchAll(/(?:src|href)="((?:a|icone)\/[^"]+|manifest\.webmanifest)"/g)) assert.ok(await tem("dist/" + m[1]), m[1]);
  for (const p of ["home", "reels", "chat", "conversa", "cartas", "musicas", "galeria", "notificacoes", "configuracoes", "perfil", "usuarios", "admin", "login", "share", "why-now", "404"]) assert.match(await le(`dist/${p}.html`), /location\.replace/, p);
  for (const p of ["car", "mu", "admin/cartas", "admin/musicas"]) assert.ok(await tem(`dist/${p}/index.html`), p);
});

test("o site fala com o servidor verdadeiro e não leva nada do ambiente de teste", async () => {
  assert.match(codigo["servidor.js"], /neon-js/); assert.doesNotMatch(await le("dist/index.html"), /teste\/ambiente/); assert.doesNotMatch(tudo, /Looply-Teste/);
});

test("a logomarca gira em toda tela, mesmo com as animações do aparelho desligadas", async () => {
  const css = await le("app/ui.css"), todos = (await Promise.all((await readdir(path.join(R, "app"))).filter(f => f.endsWith(".css")).map(f => le("app/" + f)))).join("\n"); assert.deepEqual(todos.match(/@keyframes gira\{.*?\}\}/g), ["@keyframes gira{to{transform:rotate(360deg)}}"]); assert.match(css, /\.marca\{[^}]*animation:gira 3s linear infinite/); assert.match(css, /prefers-reduced-motion:reduce[\s\S]*\.marca\{animation-duration:3s!important;animation-iteration-count:infinite!important\}/); assert.match(await le("index.html"), /id="splash"[\s\S]*class="marca"/);
});

test("toda função do banco usada pelo aplicativo existe nas migrações", async () => {
  const pastas = ["supabase/migrations", "migration", "migrations", "database/migrations"], sql = (await Promise.all(pastas.map(async p => (await Promise.all((await readdir(path.join(R, p)).catch(() => [])).filter(f => f.endsWith(".sql")).map(f => le(p + "/" + f)))).join("\n")))).join("\n").toLowerCase();
  const usadas = new Set([...tudo.matchAll(/\brpc\(\s*"([a-z0-9_]+)"/g)].map(m => m[1]).filter(n => n !== "v60_admin_quick_user" /* só no simulador */)); assert.ok(usadas.size > 60);
  assert.deepEqual([...usadas].filter(n => !new RegExp(`function\\s+(?:public\\.)?"?${n}"?\\s*\\(`).test(sql)), []);
});

test("nenhum texto explicativo volta para as telas", () => { for (const t of ["A cada 14 dias", "Só você continua entrando", "Volta tudo ao início", "para confirmar.", "Só quem você quiser", "se quiser trocar"]) assert.ok(!tudo.includes(t), t); });

test("o serviço de arquivos só entrega e aceita o que a pessoa pode ver ou enviar", async () => {
  Object.assign(process.env, { AWS_ENDPOINT_URL_S3: "https://s3.exemplo.neon.tech", AWS_ACCESS_KEY_ID: "a", AWS_SECRET_ACCESS_KEY: "b", AWS_REGION: "r", NEON_DATA_API_URL: "https://dados.exemplo.neon.tech/rest/v1" });
  const eu = "11111111-1111-4111-8111-111111111111", outro = "22222222-2222-4222-8222-222222222222", foto = `avatars/${outro}/33333333-3333-4333-8333-333333333333.jpg`, oculta = `gallery/${outro}/44444444-4444-4444-8444-444444444444.jpg`, antes = globalThis.fetch;
  globalThis.fetch = async u => { const x = new URL(u); if (x.hostname.startsWith("s3")) return new Response("", { status: 404 }); if (x.pathname.endsWith("/v3_self_profile")) return Response.json([{ id: eu }]); if (x.pathname.endsWith("/profiles")) return Response.json([{ avatar_path: foto }]); return Response.json([]); };
  try {
    const f = (await import("../backend/neon-storage/index.mjs")).default, pede = (c, o) => (f.fetch || f)(new Request("https://f.exemplo.neon.tech" + c, { method: "POST", headers: { origin: "https://soumoiss.github.io", authorization: "Bearer " + "x".repeat(40), "content-type": "application/json", ...o.h }, body: o.b }));
    const r = await (await pede("/storage/sign-many", { b: JSON.stringify({ items: [["looply-avatars", foto], ["looply-gallery", oculta], ["looply-avatars", "../fora"]] }) })).json();
    assert.match(r.urls[0], /^https:\/\/s3\.exemplo\.neon\.tech\/looply-avatars\//); assert.equal(r.urls[1], null); assert.equal(r.urls[2], null); assert.ok(r.expiresAt > Date.now() + 17 * 3600e3);
    const envia = (b, p, m) => pede("/storage/upload-url", { h: { "x-looply-bucket": b, "x-looply-path": p, "x-looply-size": "10", "content-type": m } }).then(r => r.status);
    assert.equal(await envia("looply-avatars", `avatars/${eu}/33333333-3333-4333-8333-333333333333.jpg`, "image/jpeg"), 200); assert.notEqual(await envia("looply-avatars", foto, "image/jpeg"), 200); assert.equal(await envia("looply-chat", `conversations/${outro}/${eu}/33333333-3333-4333-8333-333333333333.html`, "text/html"), 400);
  } finally { globalThis.fetch = antes; }
});
