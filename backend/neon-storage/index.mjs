// Zero-dependency S3 client. Neon Functions inject the storage credentials.
const allowedOrigin = "https://soumoiss.github.io";
const BUCKETS = ["looply-avatars", "looply-stickers", "looply-gallery", "looply-media", "looply-chat", "looply-letters", "looply-announcements", "looply-secret-messages"];
const encoder = new TextEncoder();
const maxBytes = bucket => bucket === "looply-media" ? 200 * 1024 * 1024 : bucket === "looply-announcements" ? 20 * 1024 * 1024 : bucket === "looply-secret-messages" ? 10 * 1024 * 1024 : bucket === "looply-stickers"
  ? 1024 * 1024
  : bucket === "looply-avatars"
  ? 10 * 1024 * 1024
  : Math.max(25 * 1024 * 1024, Math.min(5 * 1024 * 1024 * 1024, Number(process.env.LOOPLY_MAX_UPLOAD_BYTES) || 5 * 1024 * 1024 * 1024));
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers } });
const cors = origin => ({ "access-control-allow-origin": origin, "access-control-allow-methods": "GET, PUT, POST, OPTIONS", "access-control-allow-headers": "authorization, content-type, x-looply-bucket, x-looply-path, x-looply-size", "access-control-max-age": "600", vary: "Origin" });
const rfc3986 = value => encodeURIComponent(value).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
const hex = value => [...new Uint8Array(value)].map(byte => byte.toString(16).padStart(2, "0")).join("");
const sha256 = async value => hex(await crypto.subtle.digest("SHA-256", typeof value === "string" ? encoder.encode(value) : value));
async function hmac(key, value) { const material = typeof key === "string" ? encoder.encode(key) : key; const cryptoKey = await crypto.subtle.importKey("raw", material, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]); return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(value))); }
function awsTimestamp(now = new Date()) { const compact = now.toISOString().replace(/[:-]|\.\d{3}/g, ""); return { amzDate: compact, dateStamp: compact.slice(0, 8) }; }
function objectUri(bucket, path) { const endpointPath = new URL(process.env.AWS_ENDPOINT_URL_S3).pathname.replace(/\/$/, ""); return `${endpointPath}/${rfc3986(bucket)}/${path.split("/").map(rfc3986).join("/")}`; }
async function signingKey(dateStamp) { const region = process.env.AWS_REGION; return hmac(await hmac(await hmac(await hmac(`AWS4${process.env.AWS_SECRET_ACCESS_KEY}`, dateStamp), region), "s3"), "aws4_request"); }
const porBytes = ([left], [right]) => left < right ? -1 : left > right ? 1 : 0;
async function signedRequest({ method, bucket, path, bytes = new Uint8Array(), mime = "", presignSeconds = 0, at = undefined, extra = {} }) {
  const endpoint = new URL(process.env.AWS_ENDPOINT_URL_S3), canonicalUri = objectUri(bucket, path), { amzDate, dateStamp } = awsTimestamp(at);
  const scope = `${dateStamp}/${process.env.AWS_REGION}/s3/aws4_request`, payloadHash = presignSeconds ? "UNSIGNED-PAYLOAD" : await sha256(bytes), query = new URLSearchParams();
  if (presignSeconds) { query.set("X-Amz-Algorithm", "AWS4-HMAC-SHA256"); query.set("X-Amz-Credential", `${process.env.AWS_ACCESS_KEY_ID}/${scope}`); query.set("X-Amz-Date", amzDate); query.set("X-Amz-Expires", String(presignSeconds)); query.set("X-Amz-SignedHeaders", "host"); for (const [key, value] of Object.entries(extra)) query.set(key, value); }
  const headers = { host: endpoint.host };
  if (!presignSeconds) { headers["x-amz-content-sha256"] = payloadHash; headers["x-amz-date"] = amzDate; if (mime) headers["content-type"] = mime; }
  const signedHeaders = Object.keys(headers).sort(), canonicalHeaders = signedHeaders.map(name => `${name}:${headers[name].trim()}\n`).join(""), canonicalQuery = [...query.entries()].sort(porBytes).map(([key, value]) => `${rfc3986(key)}=${rfc3986(value)}`).join("&");
  const canonicalRequest = `${method}\n${canonicalUri}\n${canonicalQuery}\n${canonicalHeaders}\n${signedHeaders.join(";")}\n${payloadHash}`;
  const signature = hex(await hmac(await signingKey(dateStamp), `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${await sha256(canonicalRequest)}`));
  if (presignSeconds) query.set("X-Amz-Signature", signature); else headers.authorization = `AWS4-HMAC-SHA256 Credential=${process.env.AWS_ACCESS_KEY_ID}/${scope}, SignedHeaders=${signedHeaders.join(";")}, Signature=${signature}`;
  const canonicalUrl = `${endpoint.origin}${canonicalUri}`;
  return { url: presignSeconds ? `${canonicalUrl}?${[...query.entries()].sort(porBytes).map(([key, value]) => `${rfc3986(key)}=${rfc3986(value)}`).join("&")}` : canonicalUrl, headers };
}
function safeObjectPath(value) { const path = String(value || ""); return path.length <= 512 && !path.startsWith("/") && !path.includes("..") && !/[\\\u0000-\u001f\u007f]/.test(path) && path.split("/").every(part => part && encodeURIComponent(decodeURIComponent(part)) === part); }
const uuidFragment = "[0-9a-f-]{36}";
const mediaMime = /^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm|quicktime))$/;
// Why Now guarda a foto ou o vídeo, a camada desenhada, a música, os itens e a cena editável.
const storyMime = /^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm|quicktime)|audio\/(mp4|mpeg|ogg|webm|wav|aac)|application\/json)$/;
const letterMime = /^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm|quicktime)|audio\/(mp4|mpeg|ogg|webm|wav|aac)|application\/(pdf|msword|rtf|zip|vnd[.][a-z0-9.+-]+)|text\/(plain|csv))$/;
// Conversas aceitam qualquer documento, menos os que um navegador executaria como página.
const chatMime = { test: mime => /^[a-z]+\/[a-z0-9.+-]{1,100}$/.test(mime) && !/^(text\/(html|xml|javascript)|application\/(xhtml\+xml|xml|javascript|x-javascript)|image\/svg\+xml)$/.test(mime) };
const galleryMime = /^(image\/(jpeg|png|gif|webp|avif|heic|heif)|video\/(mp4|webm|quicktime)|audio\/(mpeg|mp4|aac|ogg|wav|webm|opus))$/;
function inspectObject(bucket, path) {
  const gallery = /^gallery\/([0-9a-f-]{36})\/([0-9a-f-]{36})[.]([a-z0-9]{1,20})$/i.exec(path);
  const avatar = /^avatars\/([0-9a-f-]{36})\/([0-9a-f-]{36})[.](jpg|jpeg|png|webp)$/i.exec(path);
  const media = /^(posts|stories)\/([0-9a-f-]{36})\/((?:cena|musica|sobre|item)-)?([0-9a-f-]{36})[.](jpg|jpeg|png|webp|gif|mp4|webm|mov|m4a|mp3|ogg|wav|json)$/i.exec(path);
  const comment = /^comments\/([0-9a-f-]{36})\/([0-9a-f-]{36})\/(?:fig-)?([0-9a-f-]{36})[.](jpg|jpeg|png|webp|gif|mp4|webm|mov)$/i.exec(path);
  const chat = /^conversations\/([0-9a-f-]{36})\/([0-9a-f-]{36})\/([0-9a-f-]{36})[.]([a-z0-9]{1,10})$/i.exec(path);
  const wallpaper = /^chat-wallpapers\/([0-9a-f-]{36})\/([0-9a-f-]{36})\/([0-9a-f-]{36})[.](?:webp|jpg)$/i.exec(path);
  const sticker = /^stickers\/([0-9a-f-]{36})\/([0-9a-f-]{36})[.](?:webp|png|gif)$/i.exec(path);
  const letter = /^([0-9a-f-]{36})\/([0-9a-f-]{36})-([A-Za-z0-9._-]{1,120})$/.exec(path);
  const announcement = /^announcements\/([0-9a-f-]{36})\/([0-9a-f-]{36})[.](jpg|jpeg|png|webp|gif|mp4|webm)$/i.exec(path);
  const secret = /^secret-messages\/([0-9a-f-]{36})\/([0-9a-f-]{36})[.](jpg|jpeg|png|webp|gif)$/i.exec(path);
  const archive = /^legacy-archive\/midia\/(?:[^/]+|(?:misol|yara)\/[^/]+)$/i.exec(path);
  if (bucket === "looply-avatars" && avatar) return { type:"avatar", owner:avatar[1] };
  if (bucket === "looply-stickers" && sticker) return { type:"sticker", owner:sticker[1] };
  if (bucket === "looply-gallery" && gallery) return { type:"gallery",owner:gallery[1] };
  if (bucket === "looply-media" && media && (media[1] === "stories" || !media[3])) return { type:media[1],record:media[2] };
  if (bucket === "looply-media" && comment) return { type:"comments",record:comment[2],post:comment[1] };
  if (bucket === "looply-chat" && chat) return { type:"chat",conversation:chat[1],record:chat[2] };
  if (bucket === "looply-chat" && wallpaper) return { type:"wallpaper",owner:wallpaper[1],conversation:wallpaper[2] };
  if (bucket === "looply-letters" && letter) return { type:"letter",record:letter[1] };
  if (bucket === "looply-announcements" && announcement) return { type:"announcement",owner:announcement[1] };
  if (bucket === "looply-secret-messages" && secret) return { type:"secret",owner:secret[1] };
  if (bucket === "looply-media" && archive) return { type:"archive" };
  return null;
}
function allowedFile(bucket,path,mime,size,profileId) {
  const object = inspectObject(bucket,path);
  if (!object || size<=0 || size>maxBytes(bucket)) return false;
  if (object.owner && object.owner!==profileId) return false;
  if (object.type==="avatar") return ["image/jpeg","image/png","image/webp"].includes(mime);
  if (object.type==="wallpaper") return /^image\/(webp|jpeg)$/.test(mime) && size<=3*1024*1024;
  if (object.type==="sticker") return /^image\/(webp|png|gif)$/.test(mime);
  if (object.type==="announcement") return /^(image\/(jpeg|png|webp|gif)|video\/(mp4|webm))$/.test(mime);
  if (object.type==="secret") return /^image\/(jpeg|png|webp|gif)$/.test(mime);
  if (object.type==="archive") return size<=200*1024*1024 &&
    /^(image\/(jpeg|png|webp|heic)|video\/(mp4|webm)|audio\/mpeg)$/.test(mime);
  if (object.type==="gallery") return galleryMime.test(mime);
  if (object.type==="letter") return letterMime.test(mime);
  if (object.type==="stories") return storyMime.test(mime);
  if (object.type==="chat") return chatMime.test(mime);
  return mediaMime.test(mime);
}
async function rowsFor(token,table,params) {
  const qs = new URLSearchParams(params);
  // Membership has a composite key (conversation_id,user_id), not an id.
  // Selecting id here used to return HTTP 400 and falsely reject all wallpaper uploads.
  qs.set("select",table==="conversation_participants"?"conversation_id":"id");
  qs.set("limit","1");
  const reply = await fetch(process.env.NEON_DATA_API_URL+"/"+table+"?"+qs, {
    headers:{authorization:token,accept:"application/json"},cache:"no-store"
  });
  if(!reply.ok)return [];
  const rows=await reply.json().catch(()=>[]);
  return Array.isArray(rows)?rows:[];
}
async function canUploadObject(token,profileId,bucket,path,novo=false) {
  const object=inspectObject(bucket,path);
  if(!object)return false;
  if(object.type==="wallpaper")return object.owner===profileId &&
    (await rowsFor(token,"conversation_participants",{conversation_id:"eq."+object.conversation,user_id:"eq."+profileId})).length>0;
  if(object.owner)return object.owner===profileId;
  if(object.type==="archive")return isAuthenticatedAdmin(token);
  const mapping={
    posts:["posts", {id:"eq."+object.record,author_id:"eq."+profileId}],
    stories:["stories",{id:"eq."+object.record,author_id:"eq."+profileId}],
    comments:["comments",{id:"eq."+object.record,post_id:"eq."+object.post,author_id:"eq."+profileId}],
    chat:["chat_messages",{id:"eq."+object.record,conversation_id:"eq."+object.conversation,sender_id:"eq."+profileId}],
    letter:["community_letters",{id:"eq."+object.record,sender_id:"eq."+profileId}]
  };
  const query=mapping[object.type];
  if (query && (await rowsFor(token,query[0],query[1])).length) return true;
  return novo && ["letter","chat"].includes(object.type) && await freeSlot(token,profileId,object,bucket,path);
}
// Anexo de uma carta ou mensagem que vai ser criada em seguida, já completa: ela ainda não existe e o arquivo também não.
// Na conversa, só quem participa envia. O arquivo só passa a ser visto quando a carta ou a mensagem o cita.
async function freeSlot(token,profileId,object,bucket,path) {
  if (object.type==="chat" && !(await rowsFor(token,"conversation_participants",{conversation_id:"eq."+object.conversation,user_id:"eq."+profileId})).length) return false;
  if ((await rowsFor(token,object.type==="chat"?"chat_messages":"community_letters",{id:"eq."+object.record})).length) return false;
  const signed=await signedRequest({method:"HEAD",bucket,path}), reply=await fetch(signed.url,{method:"HEAD",headers:signed.headers,cache:"no-store"});
  return !reply.ok && reply.status < 500;
}
// The database validates ADM membership and an exact registered gallery path.
async function isAuthenticatedAdmin(token) {
  const response=await fetch(process.env.NEON_DATA_API_URL+"/rpc/v3_self_is_admin",{
    method:"POST",headers:{authorization:token,"content-type":"application/json"},
    body:"{}",cache:"no-store"
  });
  return response.ok && (await response.json().catch(()=>false))===true;
}
async function canAdminDeleteGalleryObject(token,bucket,path) {
  if (!["looply-gallery","looply-media"].includes(bucket)) return false;
  const response=await fetch(process.env.NEON_DATA_API_URL+"/rpc/v7_gallery_storage_delete_allowed",{
    method:"POST",headers:{authorization:token,"content-type":"application/json"},
    body:JSON.stringify({p_bucket:bucket,p_path:path}),cache:"no-store"
  });
  return response.ok && (await response.json().catch(()=>false))===true;
}
async function canAdminSignObject(token,bucket,path) {
  if(!["looply-media","looply-gallery","looply-chat"].includes(bucket))return false;
  const response=await fetch(process.env.NEON_DATA_API_URL+"/rpc/v12_admin_storage_read_allowed",{
    method:"POST",headers:{authorization:token,"content-type":"application/json"},
    body:JSON.stringify({p_bucket:bucket,p_path:path}),cache:"no-store"
  });
  return response.ok && (await response.json().catch(()=>false))===true;
}
async function canSignObject(token,profileId,bucket,path) {
  const object=inspectObject(bucket,path);
  if(!object)return false;
  if(object.type==="wallpaper")return object.owner===profileId &&
    (await rowsFor(token,"chat_ultra_preferences",{user_id:"eq."+profileId,
      conversation_id:"eq."+object.conversation,wallpaper_path:"eq."+path})).length>0;
  const tableByType={avatar:"profiles",sticker:"sticker_catalog",gallery:"community_gallery_media",posts:"post_media",
    stories:"story_media",comments:"comment_media",chat:"chat_media",letter:"community_letters",
    announcement:"global_announcements",secret:"secret_messages",archive:"archive_media"};
  const table=tableByType[object.type];
  if(!table)return false;
  if(object.type==="letter") {
    const qs = new URLSearchParams({select:"id",limit:"1"});
    qs.set("attachments","cs."+JSON.stringify([{path}]));
    const reply=await fetch(process.env.NEON_DATA_API_URL+"/"+table+"?"+qs,{
      headers:{authorization:token,accept:"application/json"},cache:"no-store"
    });
    if (reply.ok && (await reply.json().catch(()=>[])).length>0) return true;
    // quem agendou vê os próprios anexos antes da entrega
    return (await rowsFor(token,"scheduled_letters",{attachments:"cs."+JSON.stringify([{path}]),sender_id:"eq."+profileId})).length>0;
  }
  const params=object.type==="archive"?{storage_path:"eq."+path}:
    object.type==="announcement" || object.type==="secret"?{media_url:"eq."+path}:
    object.type==="sticker"?{storage_path:"eq."+path}:
    object.type==="avatar"?{avatar_path:"eq."+path}:
    object.type==="gallery"?{storage_path:"eq."+path,publication_state:"eq.published"}:
    {storage_path:"eq."+path};
  return (await rowsFor(token,table,params)).length>0;
}

// Verifica de uma vez quais arquivos esta pessoa pode ver; cada consulta usa as regras de acesso dela no banco.
const TABELA = {avatar:["profiles","avatar_path"],sticker:["sticker_catalog","storage_path"],gallery:["community_gallery_media","storage_path"],posts:["post_media","storage_path"],
  stories:["story_media","storage_path"],comments:["comment_media","storage_path"],chat:["chat_media","storage_path"],announcement:["global_announcements","media_url"],secret:["secret_messages","media_url"],archive:["archive_media","storage_path"]};
async function visibleObjects(token,profileId,items) {
  const ok = new Set(), grupos = new Map(), soltos = [];
  for (const [bucket,path] of items) { const object = inspectObject(bucket,path); if (!object) continue; if (!TABELA[object.type]) { soltos.push([bucket,path]); continue; } const k = object.type; if (!grupos.has(k)) grupos.set(k,[]); grupos.get(k).push([bucket,path]); }
  const tarefas = [];
  for (const [type,l] of grupos) for (let i = 0; i < l.length; i += 25) {
    const parte = l.slice(i,i+25), [tabela,coluna] = TABELA[type];
    tarefas.push((async () => {
      const qs = new URLSearchParams({select:coluna,limit:"200"}); qs.set(coluna,"in.("+parte.map(([,p]) => '"'+p.replace(/["\\]/g,"")+'"').join(",")+")"); if (type==="gallery") qs.set("or","(publication_state.eq.published,owner_id.eq."+profileId+")");
      const r = await fetch(process.env.NEON_DATA_API_URL+"/"+tabela+"?"+qs,{headers:{authorization:token,accept:"application/json"},cache:"no-store"});
      const vistos = new Set((r.ok ? await r.json().catch(() => []) : []).map(x => x[coluna])); for (const [b,p] of parte) if (vistos.has(p)) ok.add(b+"|"+p); else soltos.push([b,p]);
    })());
  }
  await Promise.all(tarefas);
  // cartas, papel de parede e o que só a administração vê seguem a verificação individual
  await Promise.all(soltos.slice(0,40).map(async ([b,p]) => { const tipo = inspectObject(b,p).type; if (!TABELA[tipo] && await canSignObject(token,profileId,b,p) || tipo!=="wallpaper" && await canAdminSignObject(token,b,p)) ok.add(b+"|"+p); }));
  return ok;
}
// O mesmo endereço vale por horas: o navegador guarda a foto e não baixa de novo.
const JANELA = 6*3600, VALE = 24*3600;
async function signedForHours(bucket,path) {
  const inicio = Math.floor(Date.now()/1000/JANELA)*JANELA, assinado = await signedRequest({method:"GET",bucket,path,presignSeconds:VALE,at:new Date(inicio*1000)});
  return {url:assinado.url,expiresAt:(inicio+VALE)*1000};
}

// Playlist metadata is fetched server-side; the browser never calls a Supabase
// Edge Function, and no Google API key is embedded in static assets.
function parseYouTubeFeed(xml) {
  const decode = value => String(value||"").replace(/&(?:amp|lt|gt|quot|apos|#(\d+)|#x([a-f0-9]+));/gi,(full,decimal,hex)=>{
    if(decimal||hex){const cp=parseInt(decimal||hex,hex?16:10);return Number.isInteger(cp)&&cp>0&&cp<=1114111?String.fromCodePoint(cp):"";}
    return {"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"',"&apos;":"'"}[full]||full;
  });
  const entries=xml.match(/<entry\b[^>]*>[\s\S]*?<\/entry>/gi)||[];
  return entries.map((entry,index)=>{
    const videoId=/<yt:videoId>([A-Za-z0-9_-]{11})<\/yt:videoId>/.exec(entry)?.[1]||"";
    const title=decode(/<title\b[^>]*>([\s\S]*?)<\/title>/.exec(entry)?.[1]||"").trim();
    const channel=decode(/<name\b[^>]*>([\s\S]*?)<\/name>/.exec(entry)?.[1]||"").trim();
    return {videoId,title,channel,position:index,thumbnail:videoId?"https://i.ytimg.com/vi/"+videoId+"/hqdefault.jpg":""};
  }).filter(item=>item.videoId&&item.title&&!/^(Private|Deleted) video$/i.test(item.title));
}
async function youtubePlaylist(request, headers) {
  const target=new URL(request.url), playlistId=target.searchParams.get("playlistId")||"";
  const pageToken=target.searchParams.get("pageToken")||"";
  if (!/^[A-Za-z0-9_-]{11,100}$/.test(playlistId)||pageToken.length>300) return json({error:"youtube_playlist_not_allowed"},400,headers);
  try{
    if(process.env.YOUTUBE_API_KEY){
      const args=new URLSearchParams({part:"snippet",playlistId,maxResults:"50",key:process.env.YOUTUBE_API_KEY});
      if(pageToken)args.set("pageToken",pageToken);
      const response=await fetch("https://www.googleapis.com/youtube/v3/playlistItems?"+args,{signal:AbortSignal.timeout(10000)});
      const data=await response.json();
      if(!response.ok) return json({error:"youtube_upstream_failed"},502,headers);
      return json({items:(data.items||[]).map(i=>({
        videoId:i.snippet?.resourceId?.videoId||"",title:i.snippet?.title||"",
        channel:i.snippet?.videoOwnerChannelTitle||i.snippet?.channelTitle||"",
        position:i.snippet?.position||0,
        thumbnail:i.snippet?.thumbnails?.medium?.url||""
      })),nextPageToken:data.nextPageToken||""},200,{...headers,"cache-control":"private, max-age=600"});
    }
    if(pageToken)return json({items:[],nextPageToken:""},200,headers);
    const response=await fetch("https://www.youtube.com/feeds/videos.xml?playlist_id="+encodeURIComponent(playlistId),{signal:AbortSignal.timeout(10000)});
    if(!response.ok) return json({error:"youtube_public_feed_unavailable"},502,headers);
    const xml=await response.text();
    if(xml.length>300000)return json({error:"youtube_public_feed_too_large"},502,headers);
    return json({items:parseYouTubeFeed(xml),nextPageToken:"",partial:true},200,{...headers,"cache-control":"private, max-age=600"});
  }catch{return json({error:"youtube_upstream_unavailable"},503,headers);}
}
async function identity(request) { const match = /^Bearer\s+([^\s]+)$/i.exec(request.headers.get("authorization") || ""); if (!match) return null; try { const response = await fetch(`${process.env.NEON_DATA_API_URL}/v3_self_profile?select=id&limit=1`, { headers: { authorization: `Bearer ${match[1]}`, accept: "application/json" } }); const profileId = response.ok ? (await response.json())?.[0]?.id : null; return /^[0-9a-f-]{36}$/i.test(String(profileId || "")) ? profileId : null; } catch { return null; } }
let spotifyToken = null;
async function spotifyAccessToken() {
  if (spotifyToken?.expiresAt > Date.now() + 30000) return spotifyToken.value;
  if (!process.env.SPOTIFY_CLIENT_ID || !process.env.SPOTIFY_CLIENT_SECRET) return null;
  const authorization = "Basic " + btoa(`${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`);
  const response = await fetch("https://accounts.spotify.com/api/token", { method: "POST", headers: { authorization, "content-type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials", signal: AbortSignal.timeout(10000) });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) {
    const error = new Error("spotify_token_failed");
    error.spotifyCode = response.status === 401 || response.status === 400 ? "spotify_credentials_rejected" : "spotify_token_unavailable";
    throw error;
  }
  spotifyToken = { value: payload.access_token, expiresAt: Date.now() + Math.max(60, Number(payload.expires_in) || 3600) * 1000 };
  return spotifyToken.value;
}
/**
 * Keyless, read-only catalog search from an independent public metadata service.
 * No anonymous Spotify tokens, streaming links, passwords or user JWTs are
 * requested, stored, forwarded or sent to the provider. Only title/artist query.
 * Persist a validated Spotify track ID; playback uses Spotify's official embed.
 */
export async function searchSpotifyPublicCatalog(query, headers = {}, fetcher = fetch) {
  const term = String(query || "").trim().slice(0, 120);
  if (term.length < 2) return json({ error: "invalid_search_query" }, 400, headers);
  const params = new URLSearchParams({ q: term, type: "track", limit: "10" });
  try {
    const response = await fetcher("https://spotify.xwolf.space/api/search?" + params, {
      method: "GET", headers: { accept: "application/json" },
      signal: AbortSignal.timeout(10000), cache: "no-store"
    });
    if (!response.ok) throw new Error("public_catalog_http_" + response.status);
    const payload = await response.json();
    if (payload?.success !== true || !Array.isArray(payload.results)) throw new Error("public_catalog_invalid");
    const unique = new Set();
    const items = payload.results.map(track => {
      const id = String(track?.id || "");
      const name = String(track?.title || "").trim().slice(0, 180);
      const artist = String(track?.artist || "").trim().slice(0, 180);
      if (!/^[A-Za-z0-9]{22}$/.test(id) || !name || !artist || unique.has(id)) return null;
      unique.add(id);
      const cover = String(track?.thumbnail || "");
      return {
        id, name, artist,
        image: /^https:\/\/i\.scdn\.co\/image\/[A-Za-z0-9]+$/.test(cover) ? cover : "",
        previewUrl: null
      };
    }).filter(Boolean).slice(0, 10);
    return json({ items, source: "spotify_public_catalog" }, 200, {
      ...headers, "cache-control": "private, max-age=45"
    });
  } catch (error) {
    console.warn("Spotify public catalog unavailable", String(error?.message || error).slice(0, 110));
    return json({ error: "spotify_public_catalog_unavailable" }, 503, headers);
  }
}
async function spotifySearch(request, headers) {
  const query = new URL(request.url).searchParams.get("q")?.trim() || "";
  if (query.length < 2 || query.length > 120) return json({ error: "invalid_search_query" }, 400, headers);
  try {
    const token = await spotifyAccessToken();
    if (!token) return searchSpotifyPublicCatalog(query, headers);
    const params = new URLSearchParams({ q: query, type: "track", market: "BR", limit: "10" });
    const response = await fetch("https://api.spotify.com/v1/search?" + params, { headers: { authorization: "Bearer " + token }, signal: AbortSignal.timeout(10000) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const reason = response.status === 429
        ? (payload?.error?.reason === "QUOTA_EXCEEDED" ? "spotify_quota_exceeded" : "spotify_rate_limited")
        : response.status === 403 ? "spotify_access_denied"
        : response.status === 401 ? "spotify_invalid_token" : "spotify_search_failed";
      return json({ error: reason }, response.status === 429 ? 429 : 502, headers);
    }
    const items = (payload.tracks?.items || []).map(track => ({ id: track.id, name: String(track.name || "").slice(0, 180), artist: (track.artists || []).map(artist => artist.name).filter(Boolean).join(", ").slice(0, 180), image: track.album?.images?.[1]?.url || track.album?.images?.[0]?.url || "", previewUrl: typeof track.preview_url === "string" ? track.preview_url : null })).filter(track => /^[A-Za-z0-9]{22}$/.test(track.id));
    return json({ items }, 200, { ...headers, "cache-control": "private, max-age=60" });
  } catch (error) {
    console.error("Spotify search failed", error?.message || error);
    return json({ error: error?.spotifyCode || "spotify_search_unavailable" }, 503, headers);
  }
}
// Entrega o arquivo de um endereço assinado com licença para o aplicativo desenhar ou salvar. Só aceita endereços do próprio depósito.
async function pipeSigned(request,headers) {
  let target; try { target = new URL(new URL(request.url).searchParams.get("u") || ""); } catch { return json({error:"invalid_request"},400,headers); }
  const home = new URL(process.env.AWS_ENDPOINT_URL_S3), bucket = target.pathname.slice(home.pathname.replace(/\/$/,"").length).split("/")[1];
  if (target.protocol !== "https:" || target.host !== home.host || target.username || target.password || !BUCKETS.includes(bucket) || !/^[a-f0-9]{64}$/.test(target.searchParams.get("X-Amz-Signature") || "")) return json({error:"invalid_request"},400,headers);
  const upstream = await fetch(target.href,{method:"GET",redirect:"error",cache:"no-store"}).catch(() => null);
  if (!upstream?.ok) return json({error:"object_unavailable"},upstream?.status===404?404:upstream?403:502,headers);
  const type = (upstream.headers.get("content-type")||"application/octet-stream").split(";")[0].trim().toLowerCase(), length = upstream.headers.get("content-length");
  return new Response(upstream.body,{status:200,headers:{...headers,"content-type":/html|xml|javascript/.test(type)?"application/octet-stream":type,"cache-control":"private, max-age=86400","x-content-type-options":"nosniff",...(length?{"content-length":length}:{})}});
}
export default { async fetch(request) {
  const origin = request.headers.get("origin") || "", headers = cors(origin === allowedOrigin ? origin : "null");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  // This endpoint reveals only a boolean. Allow direct diagnostics without
  // sending an Origin header; CORS stays restricted to the Looply website.
  if (new URL(request.url).pathname === "/spotify/configuration" && request.method === "GET")
    return json({ configured: Boolean(process.env.SPOTIFY_CLIENT_ID && process.env.SPOTIFY_CLIENT_SECRET) }, 200, headers);
  // Independent live smoke check without a login, query data or secrets.
  // Caller receives only availability and count, not metadata or an access token.
  if (new URL(request.url).pathname === "/spotify/catalog-health" && request.method === "GET") {
    const check = await searchSpotifyPublicCatalog("Anitta", headers);
    if (!check.ok) return json({ available: false, source: "spotify_public_catalog" }, 503, headers);
    const payload = await check.json();
    return json({ available: payload.items.length > 0, source: "spotify_public_catalog",
      tracks: payload.items.length }, payload.items.length ? 200 : 503, headers);
  }
  if (origin !== allowedOrigin) return json({ error: "origin_not_allowed" }, 403, headers);
  if (![process.env.NEON_DATA_API_URL, process.env.AWS_ENDPOINT_URL_S3, process.env.AWS_ACCESS_KEY_ID, process.env.AWS_SECRET_ACCESS_KEY, process.env.AWS_REGION].every(Boolean)) return json({ error: "storage_not_configured" }, 503, headers);
  // O endereço assinado já prova a permissão: ele só é entregue depois da conferência no banco.
  if (new URL(request.url).pathname.endsWith("/storage/pipe") && request.method === "GET") return pipeSigned(request,headers);
  const profileId = await identity(request); if (!profileId) return json({ error: "unauthorized" }, 401, headers);
  if (new URL(request.url).pathname.endsWith("/youtube/playlist") && request.method === "GET") return youtubePlaylist(request,headers);
  if (new URL(request.url).pathname.endsWith("/spotify/search") && request.method === "GET") return spotifySearch(request,headers);
  if (new URL(request.url).pathname.endsWith("/storage/sign-many") && request.method === "POST") {
    const body = await request.json().catch(() => null), items = Array.isArray(body?.items) ? body.items.slice(0,60).map(x => [String(x?.[0]||""),String(x?.[1]||"")]) : null;
    if (!items?.length) return json({error:"invalid_request"},400,headers);
    const validos = items.filter(([b,p]) => BUCKETS.includes(b) && safeObjectPath(p)), ok = await visibleObjects(request.headers.get("authorization"),profileId,validos);
    let expiresAt = Date.now()+VALE*1000; const urls = await Promise.all(items.map(async ([b,p]) => { if (!ok.has(b+"|"+p)) return null; const s = await signedForHours(b,p); expiresAt = Math.min(expiresAt,s.expiresAt); return s.url; }));
    return json({urls,expiresAt},200,headers);
  }
  const bucket = request.headers.get("x-looply-bucket") || "", path = request.headers.get("x-looply-path") || "";
  if (!safeObjectPath(path) || !BUCKETS.includes(bucket)) return json({ error: "invalid_object" }, 400, headers);
  const url = new URL(request.url);
  if (url.pathname.endsWith("/storage/verify") && request.method === "POST") {
    if(!inspectObject(bucket,path) || inspectObject(bucket,path).type!=="archive"
      || !(await isAuthenticatedAdmin(request.headers.get("authorization"))))
      return json({error:"admin_forbidden"},403,headers);
    const signed=await signedRequest({method:"HEAD",bucket,path});
    const reply=await fetch(signed.url,{method:"HEAD",headers:signed.headers});
    if(reply.status===404)return json({exists:false,byteSize:0},200,headers);
    if(!reply.ok)return json({error:"storage_verification_failed"},502,headers);
    const byteSize=Number(reply.headers.get("content-length")||0);
    return json({exists:true,byteSize},200,headers);
  }
  if (url.pathname.endsWith("/storage/upload-url") && request.method === "POST") {
    const mime = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const size = Number(request.headers.get("x-looply-size") || 0);
    if (!Number.isSafeInteger(size) || !allowedFile(bucket, path, mime, size, profileId)) return json({ error: "file_not_allowed" }, 400, headers);
    if (!(await canUploadObject(request.headers.get("authorization"),profileId,bucket,path,true))) return json({error:"not_owner_of_media_parent"},403,headers);
    const signed = await signedRequest({ method: "PUT", bucket, path, mime, presignSeconds: 900 });
    return json({ path, uploadUrl: signed.url, expiresIn: 900 }, 200, headers);
  }
  if (url.pathname.endsWith("/storage/upload") && request.method === "PUT") {
    const mime = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase(), bytes = new Uint8Array(await request.arrayBuffer());
    if (!allowedFile(bucket, path, mime, bytes.length, profileId)) return json({ error: "file_not_allowed" }, 400, headers);
    if (!(await canUploadObject(request.headers.get("authorization"),profileId,bucket,path,true))) return json({error:"not_owner_of_media_parent"},403,headers);
    const signed = await signedRequest({ method: "PUT", bucket, path, bytes, mime }), response = await fetch(signed.url, { method: "PUT", headers: signed.headers, body: bytes });
    if (!response.ok) { console.error("S3 object write failed", response.status); return json({ error: "storage_write_failed" }, 502, headers); }
    return json({ path }, 200, headers);
  }
  if (url.pathname.endsWith("/storage/remove") && request.method === "POST") {
    const object=inspectObject(bucket,path);
    // Legacy archive deletions use the existing audited gallery authorization;
    // never allow direct S3 deletion solely because the caller has an ADM role.
    const owned=object?.type==="archive" ? false
      : await canUploadObject(request.headers.get("authorization"),profileId,bucket,path);
    if (!owned && !(await canAdminDeleteGalleryObject(request.headers.get("authorization"),bucket,path))) return json({ error: "forbidden" }, 403, headers);
    const signed = await signedRequest({ method: "DELETE", bucket, path }), response = await fetch(signed.url, { method: "DELETE", headers: signed.headers });
    if (!response.ok) { console.error("S3 object removal failed", response.status); return json({ error: "storage_remove_failed" }, 502, headers); }
    return json({ path }, 200, headers);
  }
  // O arquivo inteiro, com permissão para o aplicativo desenhar, salvar ou reenviar.
  // Usa exatamente a mesma regra de quem pode ver em /storage/sign e nunca aceita endereços de fora.
  if (url.pathname.endsWith("/storage/read") && request.method === "POST") {
    if (!inspectObject(bucket,path)) return json({error:"invalid_object"},400,headers);
    if (!(await visibleObjects(request.headers.get("authorization"),profileId,[[bucket,path]])).has(bucket+"|"+path)) return json({error:"object_not_visible"},403,headers);
    try {
      const signed = await signedRequest({method:"GET",bucket,path}), upstream = await fetch(signed.url,{method:"GET",headers:signed.headers,cache:"no-store"});
      if (!upstream.ok) return json({error:"object_unavailable"},upstream.status===404?404:502,headers);
      const type = (upstream.headers.get("content-type")||"application/octet-stream").split(";")[0].trim().toLowerCase(), length = upstream.headers.get("content-length");
      return new Response(upstream.body,{status:200,headers:{...headers,"content-type":/html|xml|javascript/.test(type)?"application/octet-stream":type,"cache-control":"private, max-age=3600","x-content-type-options":"nosniff",...(length?{"content-length":length}:{})}});
    } catch(error) { console.error("Authenticated read failed",error?.message||error); return json({error:"object_read_unavailable"},502,headers); }
  }
  if (url.pathname.endsWith("/storage/sign") && request.method === "POST") {
    const permitted=await canSignObject(request.headers.get("authorization"),profileId,bucket,path)
      || (inspectObject(bucket,path)?.type!=="wallpaper" && await canAdminSignObject(request.headers.get("authorization"),bucket,path));
    if (!permitted) return json({ error: "object_not_visible" }, 403, headers);
    const payload = await request.json().catch(() => ({})), signed = await signedRequest({ method: "GET", bucket, path, presignSeconds: Math.max(2, Math.min(1800, Number(payload.expiresIn) || 1800)) });
    return json({ signedUrl: signed.url }, 200, headers);
  }
  return json({ error: "not_found" }, 404, headers);
} };
