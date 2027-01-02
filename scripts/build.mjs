// Monta o site em dist/. Cada publicação usa uma pasta nova (a/<versão>), então ninguém fica preso a arquivos antigos.
import { cp, mkdir, rm, readFile, writeFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path"; import { fileURLToPath } from "node:url";
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), D = path.join(raiz, "dist"), R = (...p) => path.join(raiz, ...p);
await rm(D, { recursive: true, force: true }); await mkdir(D, { recursive: true });
const nomes = (await readdir(R("app"))).filter(f => /\.(js|css)$/.test(f)).sort(), soma = createHash("sha256"); for (const n of [...nomes.map(n => R("app", n)), R("index.html"), R("sw.js"), R("responde.html")]) soma.update(await readFile(n));
const v = soma.digest("hex").slice(0, 10), A = `a/${v}`; await cp(R("app"), path.join(D, A), { recursive: true }); await rm(path.join(D, A, "icone"), { recursive: true, force: true }); await cp(R("app", "icone"), path.join(D, "icone"), { recursive: true });
let html = await readFile(R("index.html"), "utf8"); html = html.replaceAll("app/icone/", "icone/").replaceAll('"app/', `"${A}/`).replace("</head>", nomes.filter(n => n.endsWith(".js") && !["temas.js", "main.js", "nomes.js", "montagem.js", "exportar.js", "responde.js"].includes(n)).map(n => `<link rel="modulepreload" href="${A}/${n}">`).join("") + "\n</head>");
await writeFile(path.join(D, "index.html"), html); await writeFile(path.join(D, "versao.json"), JSON.stringify({ v, em: new Date().toISOString() })); await cp(R("sw.js"), path.join(D, "sw.js")); // um manifesto para cada ícone escolhido, para quem instala pelo navegador
{ const m = await readFile(R("manifest.webmanifest"), "utf8"); for (const f of (await readdir(R("app", "icone"))).filter(f => f.endsWith(".webp"))) { const k = JSON.parse(m), s = "icone/" + f; k.icons = [{ src: s, sizes: "512x512", type: "image/webp" }, { src: s, sizes: "512x512", type: "image/webp", purpose: "maskable" }]; await writeFile(path.join(D, `manifest-${f.slice(0, -5)}.webmanifest`), JSON.stringify(k)); } }
// a página sem tela que o aplicativo do celular usa para responder pela notificação
await writeFile(path.join(D, "responde.html"), (await readFile(R("responde.html"), "utf8")).replaceAll('"app/', `"${A}/`));
await writeFile(path.join(D, "manifest.webmanifest"), await readFile(R("manifest.webmanifest"), "utf8")); await writeFile(path.join(D, ".nojekyll"), "");
// Endereços das páginas antigas (atalhos, notificações e links já enviados) abrem o lugar certo no aplicativo novo.
const pagina = (prof, corpo) => `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Looply</title><style>html{background:#2f45e8}</style><script>(function(){var q=new URLSearchParams(location.search),h=location.hash.slice(1),r=${JSON.stringify(prof)};function vai(x,s){location.replace(r+(s||"")+(x?"#/"+x:""))}${corpo}})()</script></html>`, id = "[0-9a-fA-F-]{36}";
const antigos = {
  home: `var m=/^post-(${id})/.exec(h);if(m)return vai("p/"+m[1]);var s=q.get("storyId");if(s)return vai("agora/"+s);vai(h==="stories"?"agora":"")`, reels: `var m=/^post-(${id})/.exec(h);vai(m?"p/"+m[1]:"reels")`,
  conversa: `var i=q.get("id"),a=q.get("nativeCallAction");vai(i?"c/"+i+(a?"/"+(a==="accept"?"atende":"recusa"):""):"chat")`, chat: `vai("chat")`, cartas: `var i=q.get("letterId")||q.get("id");vai(i?"carta/"+i:"cartas")`, musicas: `var m=/^dedication-(${id})/.exec(h);vai(m?"dedicatoria/"+m[1]:"musica")`,
  galeria: `vai("galeria")`, notificacoes: `vai("atividade")`, configuracoes: `vai("ajustes")`, admin: `vai("adm")`, perfil: `var i=q.get("id")||q.get("userId");vai(i?"pessoa/"+i:"eu")`, usuarios: `vai("buscar")`, "why-now": `vai("agora")`,
  share: `var t=[q.get("title"),q.get("text"),q.get("url")].filter(Boolean).join("\\n");vai("receber",t?"?texto="+encodeURIComponent(t):"")`, login: `vai("")`, "login-neon": `vai("")`, "login-teste": `vai("")`, contingencia: `vai("")`, "realtime-neon": `vai("")`, "admin-importar-figurinhas": `vai("adm")`, "admin-senhas-neon": `vai("adm")`, "admin-passwords-neon": `vai("adm")`
};
for (const [n, c] of Object.entries(antigos)) await writeFile(path.join(D, n + ".html"), pagina("./", c));
for (const [p, prof, c] of [["car", "../", `vai("cartas")`], ["mu", "../", `vai("musica")`], ["admin/cartas", "../../", `vai("adm")`], ["admin/musicas", "../../", `vai("adm")`]]) { await mkdir(path.join(D, p), { recursive: true }); await writeFile(path.join(D, p, "index.html"), pagina(prof, c)); }
await writeFile(path.join(D, "404.html"), pagina("/Looply/", `vai("")`)); console.log("versão", v);
