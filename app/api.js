// Conversa com o servidor: mesmos endereços e regras do Looply. No ambiente de teste, um simulador responde.
import { createClient, SupabaseAuthAdapter } from "./servidor.js";
import { S, setSigner, uid, wait, avisaTelas, setPonte, link } from "./core.js";
import { cota, setNivel, setFora, somaBytes, somaCf, leva, devolve, cabe, copia, guarda as guardaCopia, esquece, euSou } from "./cota.js";
const T = window.LooplyTeste, HOST = "ep-fancy-smoke-b7d6t1s6", REGION = "c-13.us-east-1.aws.neon.tech";
export const DATA = `https://${HOST}.apirest.${REGION}/neondb/rest/v1`, FILES = `https://br-round-fog-b7pseu7j-looplystorage.compute.${REGION}`, LIVE = "https://looply-original-realtime-staging.s0upoetamoiss.workers.dev", PUSH = "https://looply-android-push.s0upoetamoiss.workers.dev";
const AUTH = `https://${HOST}.neonauth.${REGION}/neondb/auth`;
export const client = createClient({ auth: { url: AUTH, adapter: SupabaseAuthAdapter() }, dataApi: { url: DATA } });

// ---------- sessão: o crachá vence a cada poucos minutos e é trocado antes disso ----------
let token = null, vence = 0, trocando = null;
const validade = t => { try { return JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).exp * 1000 || 0; } catch { return 0; } };
// um "não há sessão" passageiro não tira ninguém da conta: quem já entrou só sai se o servidor repetir
const sessao = async () => { const { data, error } = await client.auth.getSession(), s = data?.session || null; if (!s && error && ![401, 403, 404].includes(Number(error.status))) throw Object.assign(Error("network"), { status: error.status }); return s; };
export async function session() { let s = await sessao(); if (!s && !T && (token || euSou())) { await wait(1100); s = await sessao(); } if (s) { setFora(false); if (!T && s.user?.id) euSou(s.user.id); } token = s?.access_token || null; vence = token && !T ? validade(token) : 0; return s; }
export const bearer = () => token;
export const renova = () => trocando ||= session().finally(() => { trocando = null; });
const emDia = () => token && vence && vence - Date.now() < 40000 ? renova().catch(() => {}) : null;
// sair por vontade própria apaga tudo; se foi só a sessão que venceu, a entrada guardada continua e a pessoa volta sozinha
export const encerra = async (porVontade = true) => { try { await desliga(); } catch {} token = null; vence = 0; marcas = null; if (porVontade) { limpaEnderecos(); esquece(); nativo("saiu"); if (!T) navigator.credentials?.preventSilentAccess?.().catch(() => {}); } await client.auth.signOut(); };

// ---------- pedidos ----------
let pausaAte = 0;
const fail = async r => { const b = await r.json().catch(() => ({})); if (r.status === 402) pausaAte = Date.now() + 3e5; return Object.assign(Error(b.message || b.error || "http_" + r.status), { code: b.code, status: r.status }); };
async function manda(url, o, repete) { try { return await fetch(url, { cache: "no-store", ...(AbortSignal.timeout ? { signal: AbortSignal.timeout(o.prazo || 30000) } : {}), ...o }); } catch (e) { if (repete) { await wait(650); return manda(url, o, false); } throw Object.assign(Error("network"), { causa: e }); } }
// antes de entrar, um crachá de visitante: só serve para conferir convite, @ livre e anotar senha errada para a administração
let visita = null; const visitante = async () => { if (!visita || visita.expires_at * 1000 - Date.now() < 60000) { const r = await manda(AUTH + "/token/anonymous", { method: "GET" }, true); if (!r.ok) throw await fail(r); visita = await r.json(); } return visita.token; };
// o que cada tela leu por último fica no aparelho: vale quando o servidor não responde e, na economia, no lugar de baixar tudo de novo
const NAO_GUARDA = /^rpc\/(v71_salas?\b|v60_(pulse|username_available|login_alias|invite_info)|v3_call_signal|v63_|v37_|v41_|v48_|v67_|v26_gartic|v13_unlock|v27_letter_unlock|v64_adm|v12_admin|v28_)/, CONVERSA = /^(chat_|conversation|community_letters|scheduled_letters|rpc\/(v60_(rooms|unread)|v27_|v38_|v42_|v43_|v44_|v65_))/;
let escrevi = 0; const falta = e => e.message === "network" || e.status === 402 || e.status >= 500, chave = (p, m, b, le) => T || !(m === "GET" || le) || NAO_GUARDA.test(p) ? "" : euSou() + "|" + p.replace(/\d{4}-\d\d-\d\dT[\d.]+(?:%3A|:)[\d.]+(?:%3A|:)[\d.]+Z/g, d => Math.abs(Date.now() - Date.parse(decodeURIComponent(d))) < 3e5 ? "agora" : d) + (b ? "|" + JSON.stringify(b) : "");
// na economia a cópia vale por horas, a não ser que a linha direta tenha contado que aquele assunto mudou: aí ela é trocada, no máximo a cada cinco minutos
const mudou = new Map(), logo = new Map(), velha = (p, t, d) => { if (cota.nivel !== 3) return false; const g = ASSUNTO.find(x => x[0].test(p.replace(/^rpc\//, "")))[1]; if (!((mudou.get(g) || 0) > t)) return false; if (d > 3e5) return true; if (!logo.has(g)) logo.set(g, setTimeout(() => { logo.delete(g); avisaTelas(g); }, 3e5 - d + 800)); return false; };
const vale = (p, t) => { const n = cota.nivel, d = Date.now() - t; if (n < 2 || S.admin || t < escrevi) return false; return !cabe() || !velha(p, t, d) && (d < (CONVERSA.test(p) ? n > 3 ? 6e4 : 0 : [0, 0, 6e5, 216e5, 864e5, 864e5][n])); };
export async function call(path, o = {}) {
  const k = chave(path, o.method || "GET", o.body, o.le), x = k && (cota.nivel > 1 || cota.fora || Date.now() < pausaAte) ? await copia(k) : null; if (x && (vale(path, x.t) || Date.now() < pausaAte)) return x.v;
  try { const v = await pede(path, o); if (k) guardaCopia(k, v); return v; }
  catch (e) { const c = k && falta(e) ? x || await copia(k) : null; if (!c) throw e; if (e.status === 402 || e.message === "network") setFora(true); return c.v; }
}
let tentou = 0; async function pede(path, { method = "GET", body, prefer, le, fica } = {}) {
  await emDia(); if (!token && !T && S.me) { if (trocando || Date.now() - tentou > 8000) { tentou = Date.now(); await renova().catch(() => {}); } if (!token) throw Error("network"); }
  const deFora = !token && !T && /^rpc\/(v60_(username_available|login_alias|invite_info)|v48_record_failed_login)\b/.test(path) ? await visitante() : null, vai = () => manda(DATA + "/" + path, { method, headers: { accept: "application/json", ...(token || deFora ? { authorization: "Bearer " + (token || deFora) } : {}), ...(body ? { "content-type": "application/json" } : {}), ...(prefer ? { prefer } : {}) }, body: body ? JSON.stringify(body) : undefined, ...(fica ? { keepalive: true } : {}) }, method === "GET" || le);
  let r = await vai(); if (r.status === 401 && token && !T) { await renova(); if (token) r = await vai(); }
  if (!r.ok) throw await fail(r); setFora(false); if (r.status === 204) { somaBytes(400); return null; } const t = await r.text(); somaBytes((Number(r.headers.get("content-length")) || t.length) + 500); return t ? JSON.parse(t) : null;
}
const qs = q => { const p = new URLSearchParams(); for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null) p.append(k, v); return p.toString(); };
// Só leitura: pode repetir se a rede falhar e não avisa ninguém.
const LEITURA = /^(v71_(sala|salas|entrada)$|v3_self|v63_call_(lista|entrada|ativas|presenca)|v63_push_|v64_adm_|v65_(jogo_ver|jogos)|v70_convites|v66_ligados|v67_(aqui|adm_presenca|adm_uso|adm_lixo|lembra)|v3_call_signal_(inbox|list)|v11_profile|v12_admin_read|v13_post_engagement|v13_unlock|v25_ttt_state|v26_hidden_sent|v26_scheduled_recipient|v26_admin_safe|v27_letter|v28_|v37_|v38_chat_poll_votes|v39_list|v41_chat_typing|v41_hidden_chat|v42_chat_message_flags|v43_chat_block_states|v44_chat_room_state|v45_|v47_admin_export|v47_feature|v48_record|v60_(pulse|rooms|unread_letters|my_invites|invites_state|invite_info|username_state|username_available|login_alias|admin_invites|admin_neon_id|admin_audit|admin_week)|mark_conversations_delivered|looply_maintenance_status)/;
export const rpc = async (n, a = {}) => { const le = LEITURA.test(n) || n === "v26_gartic_action" && /^(state|tick)$/.test(a.p_action) || /_actions?$/.test(n) && /(_list|^stats)$/.test(a.p_action || ""), r = await call("rpc/" + n, { method: "POST", body: a, le }); if (!le) escreveu(n, a, r); return r; };
// o que vem junto (fotos, reações, participantes) é sempre lista, mesmo quando o servidor manda um só ou nenhum
const listas = (r, sel) => { const ks = [...String(sel || "").matchAll(/([a-z_]+)(?:![a-z_]+)?\(/g)].map(m => m[1]); if (!ks.length) return r; const f = x => { if (Array.isArray(x)) return x.forEach(f); if (x && typeof x === "object") for (const k of ks) if (k in x) { if (!Array.isArray(x[k])) x[k] = x[k] ? [x[k]] : []; x[k].forEach(f); } }; f(r); return r; };
export const get = async (t, q = {}) => listas(await call(`${t}?${qs(q)}`), q.select);
// listas compridas, em partes
export const todos = async (t, q = {}, max = 20000) => { const l = []; for (let i = 0; i < max; i += 1000) { const p = await get(t, { ...q, limit: 1000, offset: i }); l.push(...p); if (p.length < 1000) break; } return l; };
export const ins = async (t, row, q = {}) => { const [r] = await call(`${t}?${qs({ select: "*", ...q })}`, { method: "POST", body: row, prefer: "return=representation" }); escreveu(t, row, r); return r; };
export const ups = async (t, row, key) => { const [r] = await call(`${t}?${qs({ select: "*", on_conflict: key })}`, { method: "POST", body: row, prefer: "return=representation,resolution=merge-duplicates" }); escreveu(t, row, r); return r; };
export const upd = async (t, q, row) => { const r = await call(`${t}?${qs({ select: "*", ...q })}`, { method: "PATCH", body: row, prefer: "return=representation" }); escreveu(t, q, r?.[0]); return r; };
export const del = async (t, q) => { const r = await call(`${t}?${qs({ select: "*", ...q })}`, { method: "DELETE", prefer: "return=representation" }); escreveu(t, q, r?.[0]); return r; };
export const list = v => `in.(${v.map(x => `"${x}"`).join(",")})`;

// ---------- arquivos ----------
const store = async (action, bucket, path, body, extra) => { await emDia(); const envio = action === "upload" || action === "upload-url", vai = () => manda(`${FILES}/storage/${action}`, { method: action === "upload" ? "PUT" : "POST", prazo: action === "upload" ? 18e4 : 45000, headers: { authorization: "Bearer " + token, "content-type": envio ? body.type || "application/octet-stream" : "application/json", "x-looply-bucket": bucket, "x-looply-path": path, ...(body?.size ? { "x-looply-size": String(body.size) } : {}) }, body: action === "upload" ? body : JSON.stringify(action === "upload-url" ? {} : { expiresIn: 1800, ...extra }) }, !envio && action !== "remove"); let r = await vai(); if (r.status === 401 && token && !T) { await renova(); r = await vai(); } if (!r.ok) throw await fail(r); return r; };
export async function upload(bucket, path, blob) {
  if (blob.type.includes(";")) blob = new Blob([blob], { type: blob.type.split(";")[0] }); const { uploadUrl } = await (await store("upload-url", bucket, path, blob)).json();
  for (let i = 0; ; i++) { try { const r = await manda(uploadUrl, { method: "PUT", prazo: 6e5, headers: { "content-type": blob.type }, body: blob }); if (r.ok) { somaBytes(blob.size); return path; } if (r.status < 500 || i) break; } catch (e) { if (i || !navigator.onLine) break; } await wait(900); }
  if (blob.size > 25e6 || T) throw Error("envio"); await store("upload", bucket, path, blob); somaBytes(blob.size); return path;
}
export const removeFile = (b, p) => store("remove", b, p).catch(() => {}); export const apagaArquivo = (b, p) => store("remove", b, p).then(() => true, e => e.status === 404);
// os arquivos saem antes da linha que os usa: depois dela o serviço já não sabe de quem eram, recusa, e eles ficariam ocupando espaço para sempre
export const limpaArquivos = (b, l) => Promise.race([Promise.all(l.map(p => removeFile(b, p))), wait(6000)]);
const endereco = async (b, p) => { const g = ends[b + "|" + p]; return g && g[1] > Date.now() ? g[0] : (await assina(b, p)).u; };
export const readFile = async (b, p) => { if (!T) { const u = await endereco(b, p); for (const x of [perto(u), FILES + "/storage/pipe?u=" + encodeURIComponent(u)]) { const r = await fetch(x).catch(() => null); if (r?.ok) return r.blob(); } } return (await store("read", b, p)).blob(); };
// Fotos e vídeos passam por uma entrega guardada: cada arquivo sai do armazenamento do banco uma vez só, e a cota gratuita de lá não acaba.
// Se a entrega falhar, o aplicativo usa o endereço direto por alguns minutos.
const PERTO = "https://looply-arquivos.s0upoetamoiss.workers.dev"; let longe = 0, vendo = null, direto = 0;
const perto = (u, pasta = "") => { if (Date.now() < longe && cota.nivel < 1 && direto < 6e7) { direto += 4e5; somaBytes(4e5); return u; } somaCf(); return u.replace(/^https:\/\/[^/]+/, PERTO + pasta); }, caiu = () => { vendo ||= fetch(PERTO + "/", { cache: "no-store" }).then(r => r.ok).catch(() => false).then(ok => { if (!ok) longe = Date.now() + 3e5; }).finally(() => setTimeout(() => { vendo = null; }, 2e4)); };
// O arquivo inteiro, para desenhar, salvar ou reenviar. Aceita "balde|caminho", endereço local ou de fora.
export const arquivo = async m => { if (!m.includes("|") || /^(blob|fora|aqui)\|/.test(m)) return (await fetch(m.includes("|") ? await link(m) : m)).blob(); const [b, ...p] = m.split("#")[0].split("|"); return readFile(b, p.join("|")); };
const aqui = new Map(); export const linkAqui = m => { if (!aqui.has(m)) aqui.set(m, arquivo(m).then(b => URL.createObjectURL(b)).catch(e => { aqui.delete(m); throw e; })); return aqui.get(m); };
// Endereços para ver fotos e vídeos: pedidos em grupo e guardados até vencer, para abrir na hora.
const GUARDA = "looply.enderecos"; let ends = {}, gt = 0; if (!T) try { ends = JSON.parse(localStorage.getItem(GUARDA)) || {}; } catch {}
const guarda = () => { clearTimeout(gt); gt = setTimeout(() => { const n = Date.now(), l = Object.entries(ends).filter(([, x]) => x[1] > n).sort((a, b) => b[1][2] - a[1][2]).slice(0, 700); ends = Object.fromEntries(l); try { localStorage.setItem(GUARDA, JSON.stringify(ends)); } catch { ends = {}; } }, 1500); }, limpaEnderecos = () => { ends = {}; clearTimeout(gt); try { localStorage.removeItem(GUARDA); if (window.caches && !T) for (const c of ["looply-mini", "looply-fotos"]) caches.delete(c); } catch {} };
let fila = [], ft = 0; const assina = (b, p) => new Promise((ok, erro) => { fila.push({ b, p, ok, erro }); if (fila.length === 1) ft = setTimeout(solta, 18); });
async function solta() {
  const l = fila.splice(0, 60); if (fila.length) ft = setTimeout(solta, 0);
  try { const { urls, expiresAt } = await (await store("sign-many", "", "", null, { items: l.map(x => [x.b, x.p]) })).json(); l.forEach((x, i) => { if (!urls[i]) return x.erro(Error("object_not_visible")); ends[x.b + "|" + x.p] = [urls[i], expiresAt - 6e4, Date.now()]; x.ok({ u: urls[i], ate: expiresAt - 6e4 }); }); guarda(); }
  catch (e) { l.forEach(x => x.erro(e)); }
}
// Miniaturas: figurinhas, grades e capas de vídeo. Quem publicou (ou a administração) faz a miniatura uma vez e guarda para todos; sem ela, cada aparelho faz a sua.
let vagas = 6; const espera = []; const vez = () => vagas > 0 ? (vagas--, Promise.resolve()) : new Promise(r => espera.push(r)), livre = () => { const f = espera.shift(); f ? f() : vagas++; };
const reduz = async (o, lado) => { const w = o.videoWidth || o.width, h = o.videoHeight || o.height, e = Math.min(1, lado / Math.max(w, h)), cv = Object.assign(document.createElement("canvas"), { width: Math.max(1, Math.round(w * e)), height: Math.max(1, Math.round(h * e)) }), x = cv.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(o, 0, 0, cv.width, cv.height); return new Promise(r => cv.toBlob(r, "image/webp", .78)); };
const capaDe = u => new Promise((ok, erro) => { const v = Object.assign(document.createElement("video"), { crossOrigin: "anonymous", muted: true, playsInline: true, preload: "auto" }), t = setTimeout(() => fim(Error("capa")), 25000), fim = (e, b) => { clearTimeout(t); v.removeAttribute("src"); v.load(); e || !b ? erro(e || Error("capa")) : ok(b); }; v.onerror = () => fim(Error("capa")); v.onseeked = () => reduz(v, 480).then(b => fim(null, b), fim); v.onloadeddata = () => { v.currentTime = Math.min(.6, (v.duration || 1) / 3); }; v.src = u; });
const guardaMini = (u, m) => { if (m?.type === "image/webp" && m.size < 150000 && Date.now() >= longe) fetch(perto(u, "/mini"), { method: "PUT", headers: { authorization: "Bearer " + token, "content-type": "image/webp" }, body: m }).catch(() => {}); };
async function miniatura(b, p) {
  const c = window.caches && await caches.open("looply-mini").catch(() => null), k = "/mini/" + encodeURIComponent(p), tem = await c?.match(k).catch(() => null); if (tem) return URL.createObjectURL(await tem.blob());
  const u = await endereco(b, p), video = /\.(mp4|webm|mov|m4v)$/i.test(p), posso = S.admin || p.split("/")[1] === S.me?.id; await vez();
  try {
    const r = Date.now() < longe ? null : await fetch(perto(u, "/mini")).catch(() => null); let m;
    if (r?.ok && r.headers.get("x-mini") === "1") m = await r.blob();
    else if (video) { if (!posso) throw Error("sem_miniatura"); m = await capaDe(perto(u)); guardaMini(u, m); }
    else { const f = r?.ok ? await r.blob() : await readFile(b, p), im = await createImageBitmap(f); m = await reduz(im, b === "looply-stickers" ? 176 : 480) || f; im.close(); if (m !== f && posso) guardaMini(u, m); }
    await c?.put(k, new Response(m, { headers: { "content-type": m.type } })).catch(() => {}); return URL.createObjectURL(m);
  } finally { livre(); }
}
setSigner(async (b, p, mini, modo) => {
  if (b === "aqui") return p; if (b === "fora") return (await import("./externo.js")).capaFora(p); if (T) { if (mini && /\.(mp4|webm|mov|m4v)$/i.test(p)) throw Error("sem_miniatura"); return (await (await store("sign", b, p, null, mini ? { variant: "mini" } : {})).json()).signedUrl; }
  if (mini) return { u: await miniatura(b, p), ate: Infinity }; const k = b + "|" + p; if (modo === 2) delete ends[k]; const g = ends[k]; let x; if (g && g[1] > Date.now()) { g[2] = Date.now(); x = { u: g[0], ate: g[1] }; } else x = await assina(b, p);
  if (modo === 1) { caiu(); return x; } return { u: perto(x.u), ate: x.ate };
});
export const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov", "audio/webm": "webm", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/ogg": "ogg", "audio/wav": "wav", "application/pdf": "pdf" };
export const kindOf = t => t.startsWith("video") ? "video" : t.startsWith("audio") ? "audio" : t.startsWith("image") ? "image" : "file";
// Fotos são reduzidas antes de subir: carrega mais rápido e gasta menos.
export async function shrinkImage(file, max = 1600, q = .84) { if (!/^image\/(jpeg|png|webp|heic|heif|avif)/.test(file.type)) return file; try { const b = await createImageBitmap(file, { imageOrientation: "from-image" }), k = Math.min(1, max / Math.max(b.width, b.height)); if (k === 1 && file.size < 5e5 && file.type === "image/jpeg") return file; const c = document.createElement("canvas"); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext("2d").drawImage(b, 0, 0, c.width, c.height); b.close(); const out = await new Promise(r => c.toBlob(r, "image/jpeg", q)); return out || file; } catch { return file; } }
export const toFile = (blob, name) => new File([blob], name, { type: blob.type });

// ---------- quem sou eu ----------
// tudo para abrir em um pedido só; a última resposta fica guardada e o aplicativo abre com ela antes de o servidor responder
export async function entrada() { const r = await rpc("v71_entrada"); if (!r?.me) throw Error("sem perfil"); return r; }
export const entradaGuardada = () => T ? Promise.resolve(null) : copia(euSou() + "|rpc/v71_entrada|{}").then(x => x?.v?.me?.id ? x.v : null).catch(() => null);
export function usaEntrada(r) { S.me = r.me; S.admin = Boolean(r.admin); S.feat = r.feat || {}; S.adminId = r.convites?.admin_id; if (r.gente?.length || !S.people.size) S.people = new Map((r.gente || []).map(p => [p.id, p])); if (!S.people.has(S.me.id)) S.people.set(S.me.id, S.me); }
export async function loadMe() { const [p] = await get("v3_self_profile", { select: "id,username,display_name,bio,theme,avatar_path" }); if (!p) throw Error("sem perfil"); const [full] = await get("profiles", { select: "*", id: "eq." + p.id }); S.me = { ...p, ...full }; S.admin = await rpc("v3_self_is_admin"); return S.me; }
export async function loadPeople() { const l = await get("profiles", { select: "id,username,display_name,avatar_path,bio,profile_visibility,playlist_url,created_at", limit: 1000 }); S.people = new Map(l.map(p => [p.id, p])); if (S.me) Object.assign(S.me, S.people.get(S.me.id)); return S.people; }

// ---------- novidades: nada de pedidos com o aplicativo esquecido aberto ----------
let mexeu = Date.now(), emUso = () => false; export const setEmUso = f => { emUso = f; };
export const ativo = () => Boolean(T) || emUso() || Date.now() > pausaAte && document.visibilityState === "visible" && Date.now() - mexeu < 6e5;
for (const e of ["pointerdown", "keydown", "touchstart", "wheel"]) addEventListener(e, () => { const parado = Date.now() - mexeu > 6e5; mexeu = Date.now(); if (parado) acorda(); }, { passive: true, capture: true });
// De qual assunto trata cada gravação: a tela certa recarrega na hora e os outros aparelhos ficam sabendo.
const ASSUNTO = [[/^v(3_call_signal_send|63_call_envia)/, "liga"], [/^(v25_ttt|v26_gartic|v65_|v70_)/, "jogos"], [/^send_story_reply/, "chat"], [/^(chat_|conversation|group_covers|mark_conversation|v4_create_conversation|v36_|v38_|v39_|v41_|v42_|v43_|v44_|v46_|v10_|v52_)/, "chat"], [/^(stor|v5_create_story|v5_attach_story|v5_add_story|record_story)/, "agora"], [/^(post|comment|v5_create_post|v5_attach_post|v4_create_selected|v13_set|v11_set_follow)/, "feed"], [/^(community_letters|letter_|looply_letter|scheduled_|archived_|v24_|v29_|v23_mark_community|v26_hide_sent|v60_schedule|looply_register)/, "cartas"], [/^(community_gallery|gallery_|archive_media|set_gallery|v8_|v3_cleanup|v60_gallery)/, "galeria"], [/^(music_|v6_|v7_|v66_)/, "musica"], [/^v67_adm_(reserva|apaga)/, "geral"], [/^v6(7_adm_|9_chamada)/, "adm"], [/^notifications/, "avisos"], [/^v11_edit_profile/, "feed"], [/./, "geral"]];
const tocados = new Set(); let lt = 0, membros = () => null; export const setMembros = f => { membros = f; };
const sala = x => { const v = x?.conversation_id || x?.p_conversation_id || (Array.isArray(x?.p_conversation_ids) && x.p_conversation_ids.length === 1 ? x.p_conversation_ids[0] : ""); return String(v || "").replace(/^eq\./, ""); };
function escreveu(n, a, r) {
  escrevi = Date.now(); if (T) return; const g = ASSUNTO.find(x => x[0].test(n))[1], c = sala(a) || sala(r) || (/^v(65|70)_/.test(n) && r?.c) || ""; tocados.add(g); if (/^v11_edit_profile|^v8_|^v5_create_story/.test(n)) tocados.add("galeria"); clearTimeout(lt); lt = setTimeout(() => refaz(), 90);
  conta({ g: [...(g === "chat" || g === "jogos" || g === "liga" ? [g] : [g, "avisos"])], c }); if (/^v(4_create_conversation|36_add_group)/.test(n)) recracha(c || r); alerta(n, a, r);
}
// grava sem recarregar tela nenhuma: o conteúdo já está na tela daqui e na de quem recebeu
export const insQuieto = async (t, row) => { const [r] = await call(`${t}?select=*`, { method: "POST", body: row, prefer: "return=representation" }); escrevi = Date.now(); return r; };
export const quieto = { ups: async (t, row, key) => { const [r] = await call(`${t}?${qs({ select: "*", on_conflict: key })}`, { method: "POST", body: row, prefer: "return=representation,resolution=merge-duplicates" }); escrevi = Date.now(); return r; }, upd: async (t, q, row) => { const r = await call(`${t}?${qs({ select: "*", ...q })}`, { method: "PATCH", body: row, prefer: "return=representation" }); escrevi = Date.now(); return r; }, del: async (t, q) => { const r = await call(`${t}?${qs({ select: "*", ...q })}`, { method: "DELETE", prefer: "return=representation" }); escrevi = Date.now(); return r; } };
export const rpcQuieto = (n, a) => call("rpc/" + n, { method: "POST", body: a }).then(r => { escrevi = Date.now(); return r; });
// se algo pedir atualização sem parar, as telas esperam: o servidor nunca recebe pedidos em série
let ondas = [];
let ultimos = [], uq = 0; const refaz = (...g) => { clearTimeout(lt); const h = Date.now(); ondas = ondas.filter(t => h - t < 10000); if (ondas.length > 14) { g.forEach(x => tocados.add(x)); lt = setTimeout(() => refaz(), 6000); return; } ondas.push(h); let t = [...tocados, ...g]; tocados.clear(); if (t.length) { ultimos = t; uq = Date.now(); } else if (Date.now() - uq < 3000) t = ultimos; avisaTelas(...t); };
if (!T) setPonte(refaz);

const recem = new Map(); let marcas = null, pulsando = null, denovo = false, pt = 0; const ouvem = new Set(); export const aoPulso = f => { ouvem.add(f); }; export let ultimo = null;
// Um pedido pequeno diz o que mudou para esta pessoa; só isso é recarregado.
export function pulso() {
  if (!S.me || !token) return Promise.resolve(null); if (pulsando) { denovo = true; return pulsando; }
  return pulsando = (async () => { const r = await rpc("v60_pulse"), g = marcas ? Object.keys(r.m || {}).filter(k => r.m[k] !== marcas[k] && Date.now() - (recem.get(k) || 0) > 4000) : []; if (marcas && JSON.stringify(r.digita) !== JSON.stringify(ultimo?.digita)) g.push("digita"); if (r.m) marcas = r.m; ultimo = r; if (g.length) avisaTelas(...g); for (const f of ouvem) await f(r); return r; })().catch(async e => { if (e.message === "login_required" || (e.status === 401 || e.code === "PGRST301") && !await session().catch(() => true)) dispatchEvent(new Event("looply:sair")); else console.warn(e); return null; }).finally(() => { pulsando = null; if (denovo) { denovo = false; setTimeout(pulso, 60); } });
}
const jaja = ms => { clearTimeout(pt); pt = setTimeout(() => ativo() && pulso(), ms); };
function acorda() { if (T || !S.me) return; liga(); pulso(); }
// com a linha direta ligada, as novidades chegam por ela: a conferência de segurança é espaçada, e na economia mais ainda
const RITMO = [6e5, 7e5, 12e5, 18e5, 24e5, 24e5]; let ultimoTic = 0; if (!T) setInterval(() => { if (!S.me || !ativo()) return; const ms = linha.ok ? RITMO[cota.nivel] : [5000, 15000, 30000, 9e4, 3e5, 3e5][cota.nivel]; if (Date.now() - ultimoTic < ms - 400) return; ultimoTic = Date.now(); liga(); pulso(); }, 2500);
let saiuEm = 0; document.addEventListener("visibilitychange", () => { if (T || !S.me) return; envia({ type: "vis", on: visivel() }); if (visivel()) { mexeu = Date.now(); if (linha.ok) prova(); const fora = Date.now() - saiuEm; liga(); if (!linha.ok || fora > 6e4) pulso(); } else { saiuEm = Date.now(); setTimeout(() => { if (!visivel() && Date.now() - saiuEm > 88000 && !emUso()) corta(); }, 9e4); } });
addEventListener("online", () => { if (!S.me) return; refazLinha(); pulso(); });

// ---------- linha direta entre os aparelhos: mensagens, recibos, ligações, convites e presença passam por aqui na hora; o banco guarda depois ----------
const linha = { ws: null, ok: false, indo: false, falhas: 0, volta: 0, visto: 0, prova: 0 }, ouvintes = new Map(), digitam = new Map(); let desvio = 0;
export const naLinha = () => linha.ok, agoraS = () => Date.now() + desvio;
export const escuta = (t, f) => { const l = ouvintes.get(t) || new Set(); ouvintes.set(t, l); l.add(f); return () => l.delete(f); };
const espalha = m => { for (const f of [...(ouvintes.get(m.type) || [])]) try { f(m); } catch (e) { console.warn(e); } }; if (T) T.recado = espalha;
export const envia = m => { if (!linha.ok || linha.ws?.readyState !== 1) return false; try { linha.ws.send(JSON.stringify(m)); return true; } catch { return false; } };
const abreWs = cam => new WebSocket(LIVE.replace(/^http/, "ws") + cam, ["looply.v2", "looply.jwt." + token]);
// sala da conversa (jogos) e ponte de som: a mesma entrada, sem pedir bilhete antes
export const salaWs = async conv => { await emDia(); return abreWs("/api/sala?c=" + conv); };
export const ponteWs = async (conv, id) => { await emDia(); const ws = abreWs("/api/som?c=" + conv + "&id=" + id); ws.binaryType = "arraybuffer"; return ws; };
const corta = () => { clearTimeout(linha.volta); clearInterval(linha.bate); const w = linha.ws; linha.ws = null; if (linha.ok) { linha.ok = false; espalha({ type: "caiu" }); } try { w?.close(1000, "tchau"); } catch {} };
const visivel = () => document.visibilityState === "visible";
async function liga() {
  if (T || linha.ws || linha.indo || !S.me || !token || !ativo()) return; linha.indo = true; clearTimeout(linha.volta);
  try {
    await emDia(); const w = linha.ws = abreWs("/api/linha"), t0 = Date.now(); const fim = () => { if (linha.ws !== w) return; clearInterval(linha.bate); linha.ws = null; const era = linha.ok; linha.ok = false; if (era) espalha({ type: "caiu" }); linha.falhas++; if (S.me && ativo()) linha.volta = setTimeout(liga, era ? 120 : Math.min(60000, 500 * 2 ** Math.min(7, linha.falhas))); };
    const t = setTimeout(() => { if (linha.ws === w && !linha.ok) { try { w.close(); } catch {} fim(); } }, 9000);
    w.addEventListener("message", e => { if (linha.ws !== w) return; linha.visto = Date.now(); if (e.data === "pong") { linha.prova = 0; return; } let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.type === "connected") { clearTimeout(t); const ida = (Date.now() - t0) / 2; if (m.agora) { desvio = m.agora + Math.min(400, ida / 2) - Date.now(); if (Math.abs(desvio) < 1500) desvio = 0; } const volta = linha.falhas > 0 || linha.jafoi; linha.ok = true; linha.jafoi = true; linha.falhas = 0; if (!visivel()) envia({ type: "vis", on: false }); espalha({ type: "quem", on: m.on || [] }); espalha({ type: "pronta" }); if (volta) jaja(60); return; } ouve(m); });
    w.addEventListener("close", () => { clearTimeout(t); fim(); }); w.addEventListener("error", () => { try { w.close(); } catch {} clearTimeout(t); fim(); });
    linha.visto = Date.now(); clearInterval(linha.bate); linha.bate = setInterval(() => { if (linha.ws !== w) return; if (Date.now() - linha.visto > 62000) return refazLinha(); try { w.send("ping"); } catch {} }, 25000);
  } catch { linha.falhas++; linha.ws = null; linha.volta = setTimeout(liga, Math.min(60000, 800 * 2 ** Math.min(6, linha.falhas))); } finally { linha.indo = false; }
}
// a rede do celular às vezes morre sem avisar: na dúvida, troca de linha na hora
export const refazLinha = () => { const w = linha.ws; if (!w) return liga(); linha.ws = null; clearInterval(linha.bate); const era = linha.ok; linha.ok = false; try { w.close(); } catch {} if (era) espalha({ type: "caiu" }); liga(); };
const prova = () => { const w = linha.ws; if (!w || w.readyState !== 1) return; linha.prova = Date.now(); try { w.send("ping"); } catch {} setTimeout(() => { if (linha.ws === w && linha.prova) { linha.prova = 0; refazLinha(); } }, 2500); };
// quem conversa com quem mudou (conversa nova, gente nova no grupo): a linha confere de novo
let crt = 0; export const recracha = () => { clearTimeout(crt); crt = setTimeout(async () => { await emDia(); envia({ type: "cracha", t: token }); }, 150); };
function ouve(m) {
  if (m.type === "typing" && m.c) { const d = digitam.get(m.c) || new Map(); m.on ? d.set(m.user_id, Date.now()) : d.delete(m.user_id); digitam.set(m.c, d); avisaTelas("digita"); if (m.on) setTimeout(() => avisaTelas("digita"), 9100); return; }
  if (m.type !== "pulse") return espalha(m); if (m.leve) return; for (const x of m.g || []) mudou.set(x, Date.now()); espalha(m); if (m.g?.includes("liga")) dispatchEvent(new Event("looply:liga")); if (!visivel() && !emUso()) return; const g = m.g.filter(x => x !== "liga"); g.forEach(x => recem.set(x, Date.now())); avisaTelas(...g); if (g.some(x => x !== "jogos")) jaja(500 + Math.random() * 900);
}
export const parou = (c, u) => { if (digitam.get(c)?.delete(u)) avisaTelas("digita"); };
const conta = m => { const c = m.c, to = c ? membros(c) : null; envia({ type: "pulse", ...m, ...(to ? { to } : {}) }); };
export const avisaSala = (c, leve) => conta({ g: ["chat"], c, ...(leve ? { leve: 1 } : {}) });
const digitaAgora = c => [...(digitam.get(c) || [])].filter(([, t]) => Date.now() - t < 9000).map(([u]) => u);
export const digitando = async c => { if (linha.ok || !T && !navigator.onLine) return digitaAgora(c); return (await rpc("v41_chat_typing_visible", { p_conversation_id: c })).map(x => x.user_id); };
export const digito = (c, on) => { const to = membros(c); if (to && envia({ type: "typing", c, on, to })) return Promise.resolve(); return rpc("v41_chat_typing_update", { p_conversation_id: c, p_typing: on }).catch(() => {}); };

// ---------- notificações no celular ----------
export const avisaJa = () => bate("/activity-drain", {});
// o banco já guardou a mensagem: quem não está com a conversa na tela recebe a notificação
export const gravou = (c, id, mudo) => { const to = membros(c); if (!envia({ type: "gravou", c, id, ...(to ? { to } : {}), ...(mudo ? { mudo: 1 } : {}) }) && !mudo) semLinha(c, id); };
// linha fora: o aviso vai por um pedido comum, e quem está com a linha ligada recebe na hora do mesmo jeito
const semLinha = async (c, id) => { if (T || !token) return; somaCf(); try { const r = await fetch(LIVE + "/api/gravou", { method: "POST", cache: "no-store", credentials: "omit", keepalive: true, headers: { authorization: "Bearer " + token, "content-type": "application/json" }, body: JSON.stringify({ c, id }) }); if (r.ok) return; } catch {} bate("/chat-notify", { messageId: id }); };
const bate = async (rota, corpo, keepalive) => { if (T || !token) return; somaCf(); try { await fetch(PUSH + rota, { method: "POST", cache: "no-store", credentials: "omit", keepalive: Boolean(keepalive), headers: { authorization: "Bearer " + token, "content-type": "application/json", accept: "application/json" }, body: JSON.stringify(corpo || {}) }); } catch {} };
const AVISA = /^(posts|comments|post_likes|comment_likes|stories|story_likes|community_letters|music_dedications|music_comments|music_page_comments|music_track_comments|admin_music_track_comments|community_gallery_media|gallery_media_people|v\d+_.*(create|publish|attach|reaction|share|mention|scheduled|schedule|admin_action|final_actions)|send_story_reply|record_story|v60_signup|v65_jogo)/;
let dt = 0, pendente = false; const drena = k => { clearTimeout(dt); dt = 0; if (!pendente) return; pendente = false; bate("/activity-drain", {}, k); };
function alerta(n, a, r) {
  if (n === "chat_messages" && r?.id) return gravou(r.conversation_id, r.id);
  if (n === "send_story_reply" && r?.message_id) return gravou(r.conversation_id, r.message_id);
  if (n === "v63_call_envia") { if (a.p_payload?.type === "ring" && !envia({ type: "toca", c: a.p_conversation_id })) bate("/call-ring", { conversationId: a.p_conversation_id }); return; }
  if (!AVISA.test(n)) return; pendente = true; if (!dt) dt = setTimeout(drena, 4000);
}
if (!T) { document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && drena(true)); addEventListener("pagehide", () => drena(true)); let volta = 0; setInterval(() => { if (S.me && ativo() && ++volta % [1, 2, 4, 8, 16, 16][cota.nivel] === 0) { pendente = true; drena(); } }, 18e4); }
// Este aparelho recebe notificações da conta que está usando o aplicativo agora.
let aparelho = null, ligado = ""; async function registra(tentativa = 0) { const f = aparelho; if (T || !f?.token || !f.deviceId || !S.me || !token) return; const k = f.deviceId + f.token + S.me.id; if (k === ligado) return; try { if (await call("rpc/v16_register_android_fcm_token", { method: "POST", body: { p_device_id: f.deviceId, p_fcm_token: f.token } }) !== true) throw Error("aparelho"); ligado = k; } catch (e) { if (tentativa < 5) setTimeout(() => registra(tentativa + 1), 1500 * 2 ** tentativa); } }
async function desliga() { corta(); if (T || !token) return; let w = ""; try { w = (localStorage.getItem("looply.avisos") || "").split("|").slice(1).join("|"); localStorage.removeItem("looply.avisos"); } catch {} if (w) await Promise.race([call("rpc/v63_push_sai", { method: "POST", body: { p_endpoint: w } }).catch(() => {}), wait(1500)]); if (!aparelho?.deviceId) return; await Promise.race([call("rpc/v16_unregister_android_fcm_token", { method: "POST", body: { p_device_id: aparelho.deviceId } }).catch(() => {}), wait(1500)]); ligado = ""; }
if (!T) { addEventListener("looply:android-fcm-token", e => { aparelho = e.detail; registra(); }); if (window.__looplyNativeFcmToken) aparelho = window.__looplyNativeFcmToken; }
// recados para o aplicativo Android (no site, nada acontece)
export const nativo = (t, o = {}) => { try { window.LooplyApp?.postMessage(JSON.stringify({ t, ...o })); } catch {} };
if (!T) addEventListener("looply:push", () => { mexeu = Date.now(); pulso(); });
// está aqui agora (ou acabou de sair) e quanto este aparelho baixou; a resposta diz o nível de economia
const quem = (() => { const u = navigator.userAgent; return /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android [\d.]+; ([^;)]+?)(?: Build|[;)])/.exec(u)?.[1].replace(/^K$/, "Android") || (/Windows/.test(u) ? "Windows" : /Mac OS/.test(u) ? "Mac" : /CrOS/.test(u) ? "Chromebook" : /Linux/.test(u) ? "Linux" : "Navegador"); })(); let modelo = quem; navigator.userAgentData?.getHighEntropyValues?.(["model"]).then(x => { if (x.model) modelo = x.model; }).catch(() => {});
export const noAparelho = /Looply\/\d/.test(navigator.userAgent); let eraFora = null;
// pergunta ao aplicativo do celular e espera a resposta
export const pergunta = (t, r, ms = 4000) => new Promise(ok => { const a = window.LooplyApp; if (!a?.addEventListener) { nativo(t); return ok(null); } const fim = m => { a.removeEventListener("message", f); clearTimeout(x); ok(m); }, f = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === r) fim(m); }, x = setTimeout(() => fim(null), ms); a.addEventListener("message", f); nativo(t); });
export async function presente(fora = false) { if (!S.me || !token && !T || fora && eraFora) return; eraFora = fora; const m = leva(); try { const r = await call("rpc/v67_aqui", { method: "POST", le: true, fica: fora, body: { ...m, p_ap: modelo, p_app: noAparelho, p_fora: fora } }); if (!fora) setNivel(r?.nivel); } catch { devolve(m); } }
// no aplicativo do celular a entrada não vence: uma vez por dia o prazo é renovado
const lembra = async () => { if (T || !noAparelho || !(await pergunta("entrou", "entrada"))?.longa) return; const d = new Date().toDateString(); try { if (localStorage.getItem("looply.lembra") === d) return; if (await rpc("v67_lembra") === true) localStorage.setItem("looply.lembra", d); } catch {} };
export const comecou = () => { mexeu = Date.now(); if (!T && noAparelho) lembra(); else nativo("entrou"); if (window.__looplyNativeFcmToken) aparelho = window.__looplyNativeFcmToken; registra(); liga(); return pulso(); };

// ---------- contas ----------
const erroDe = e => Object.assign(Error(e?.message || "conta"), { status: e?.status, code: e?.code });
export const trocaSenha = async (atual, nova) => { const r = await client.auth.changePassword({ currentPassword: atual, newPassword: nova }); if (r?.error || !r) throw erroDe(r?.error); if (!T && noAparelho) nativo("guarda", { p: nova }); };
export const trocaSenhaDe = async (id, nova) => { const r = await client.auth.admin.setUserPassword({ userId: T ? id : await rpc("v60_admin_neon_id", { p_profile_id: id }), newPassword: nova }); if (r?.error || !r) throw erroDe(r?.error); };
export async function criaConta({ code, username, password, name }) { // por convite
  if (T) return rpc("v60_signup", { p_code: code, p_username: username, p_password: password, p_name: name }); const u = username.trim().toLowerCase(); if (!await rpc("v60_username_available", { p_username: u })) throw Error("username_taken"); if (password.length < 8) throw Error("password_short");
  const r = await client.auth.signUp({ email: u + "@loooply.app", password, name }); if (r?.error) throw Error(/exist/i.test(r.error.message + r.error.code) ? "username_taken" : /password/i.test(r.error.code || "") ? "password_short" : "network"); await session(); if (!token) { const e = await client.auth.signInWithPassword({ email: u + "@loooply.app", password }); if (e?.error) throw erroDe(e.error); await session(); } return rpc("v60_signup", { p_code: code, p_username: u, p_name: name });
}
const letras = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
export async function criaPessoa({ name, username, password }) { // pela administração
  if (T) return rpc("v60_admin_quick_user", { p_name: name, p_username: username, p_password: password }); const base = (username || name.normalize("NFD").replace(/[^\x20-\x7e]/g, "").toLowerCase().split(" ")[0]).replace(/[^a-z0-9_]/g, "").slice(0, 16).padEnd(3, "0"); let u = base; for (let i = 2; !await rpc("v60_username_available", { p_username: u }); i++) { if (username || i > 60) throw Error("username_taken"); u = base + i; }
  const senha = password || base.slice(0, 8) + "-" + letras(5); if (senha.length < 8) throw Error("password_short"); const r = await client.auth.admin.createUser({ email: u + "@loooply.app", password: senha, name, role: "user" }); if (r?.error) throw erroDe(r.error); const id = r?.data?.user?.id || r?.data?.id; const x = await rpc("v60_admin_link_user", { p_neon_user_id: id, p_username: u, p_name: name }); return { ...x, password: senha };
}
export const newId = uid;
