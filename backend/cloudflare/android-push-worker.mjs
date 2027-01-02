// Looply FCM delivery worker. Hourly safety net ("0 * * * *"); live alerts
// use /chat-notify, /call-ring and /activity-drain.
// Least-privilege Neon dispatcher role (queue reads + delivery claim/update).
// Never ship NEON_PUSH_DATABASE_URL or Firebase service-account JSON to
// an APK or public web bundle.
const encoder = new TextEncoder();
let cachedOauth = null;
const b64url = data => {
  const bytes = typeof data === "string" ? encoder.encode(data) : new Uint8Array(data);
  let string = ""; for(const byte of bytes) string += String.fromCharCode(byte);
  return btoa(string).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
};
// Google service account JSON is sometimes stored with literal \n sequences
// (an extra JSON-escaping layer in CI/CD secrets). Normalize the PEM rather
// than passing a backslash-containing string into atob. Never log secret bytes.
export function decodeFcmPrivateKey(pem, decode = atob) {
  if (typeof pem !== "string" || !pem.trim()) throw Error("fcm_private_key_missing");
  let normalized = pem.trim().replace(/^\uFEFF/, "");
  for (let i = 0; i < 3; i++) {
    normalized = normalized.replace(/\\+r\\+n|\\+n|\\+r/g, "\n");
  }
  const body = normalized.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----/g, "")
    .replace(/[\s\uFEFF]/g, "");
  if (body.length < 100) throw Error("fcm_private_key_too_short");
  if (!/^[A-Za-z0-9+/]+={0,8}$/.test(body)) throw Error("fcm_private_key_non_base64_characters");
  // The transport sometimes adds inappropriate trailing padding. Normalize
  // padding, but do not accept a malformed RSA key: importKey still validates
  // the complete DER structure before any OAuth request can be made.
  const unpadded = body.replace(/=+$/, "");
  if (unpadded.length % 4 === 1) throw Error("fcm_private_key_bad_length");
  const padded = unpadded.padEnd(Math.ceil(unpadded.length / 4) * 4, "=");
  try {
    return Uint8Array.from(decode(padded), character => character.charCodeAt(0));
  } catch {
    throw Error("fcm_private_key_invalid_base64");
  }
}
// Accept JSON-stringified or secret-manager wrapped service-account JSON.
// Android's public google-services.json cannot authenticate an FCM sender.
export function parseFcmServiceAccount(value, projectId) {
  let account=value;
  for (let attempt=0;attempt<5;attempt++) {
    if (typeof account==="string") {
      try { account=JSON.parse(account.trim()); }
      catch { throw Error("fcm_service_account_invalid_json"); }
      continue;
    }
    if (account && typeof account==="object" && !Array.isArray(account)) {
      if (account.project_info && Array.isArray(account.client))
        throw Error("fcm_android_config_not_service_account");
      if (typeof account.private_key==="string" || typeof account.privateKey==="string")
        break;
      const key=["service_account","serviceAccount","firebase_service_account",
        "firebaseServiceAccount","credentials","FCM_SERVICE_ACCOUNT_JSON"]
        .find(k=>account[k] && (typeof account[k]==="object" || typeof account[k]==="string"));
      if(key) { account=account[key];continue; }
    }
    break;
  }
  if(!account || typeof account!=="object" || Array.isArray(account))
    throw Error("fcm_service_account_invalid_fields");
  const normalized={...account,
    project_id:account.project_id||account.projectId,
    client_email:account.client_email||account.clientEmail,
    private_key:account.private_key||account.privateKey};
  if(typeof normalized.client_email!=="string" || !normalized.client_email.includes("@"))
    throw Error("fcm_service_account_missing_client_email");
  if(typeof normalized.private_key!=="string" || !normalized.private_key.trim())
    throw Error("fcm_service_account_missing_private_key");
  if(normalized.project_id!==projectId)throw Error("fcm_project_mismatch");
  return normalized;
}
async function googleAccessToken(env){
  if(cachedOauth && cachedOauth.expiresAt > Date.now()+60_000) return cachedOauth.accessToken;
  if(!env.FCM_PROJECT_ID) throw Error("missing_fcm_config");
  const account = parseFcmServiceAccount(env.FCM_SERVICE_ACCOUNT_JSON,env.FCM_PROJECT_ID);
  const keyBytes = decodeFcmPrivateKey(account.private_key);
  const key = await crypto.subtle.importKey("pkcs8",keyBytes,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
  const now = Math.floor(Date.now()/1000);
  const part = b64url(JSON.stringify({alg:"RS256",typ:"JWT"}))+"."+
    b64url(JSON.stringify({iss:account.client_email,scope:"https://www.googleapis.com/auth/firebase.messaging",
      aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600}));
  const sig=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,encoder.encode(part));
  const response=await fetch("https://oauth2.googleapis.com/token",{
    method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:part+"."+b64url(sig)})
  });
  if(!response.ok)throw Error("fcm_oauth_rejected:"+response.status);
  const payload=await response.json();
  if(typeof payload.access_token!=="string")throw Error("fcm_oauth_invalid");
  cachedOauth={accessToken:payload.access_token,expiresAt:Date.now()+Math.min(3300,Number(payload.expires_in)||3300)*1000};
  return cachedOauth.accessToken;
}
async function neonQuery(env,query,params=[]){
  const conn=String(env.NEON_PUSH_DATABASE_URL||"");
  const url=new URL(conn);
  if(!["postgresql:","postgres:"].includes(url.protocol)||!url.hostname.endsWith(".neon.tech"))throw Error("neon_secret_unavailable");
  // Refuse any previously configured Neon role with administrative powers.
  // Never accept the older, privileged looply_push_dispatcher role.
  if(decodeURIComponent(url.username)!=="looply_push_relay_limited")
    throw Error("neon_push_role_not_limited");
  const host=url.hostname.replace(/-pooler(?=\.)/,"");
  const response=await fetch("https://"+host+"/sql",{
    method:"POST",headers:{"content-type":"application/json","Neon-Connection-String":conn},
    body:JSON.stringify({query,params})
  });
  if(!response.ok)throw Error("neon_query_failed:"+response.status);
  const payload=await response.json();
  if(!Array.isArray(payload.rows))throw Error("neon_invalid_rows");
  return payload.rows;
}
// ---------- navegadores: iPhone com o Looply na tela inicial, computador e Chrome ----------
const unb64=t=>Uint8Array.from(atob(String(t).replace(/-/g,"+").replace(/_/g,"/")+"===".slice((String(t).length+3)%4)),c=>c.charCodeAt(0));
const junta=(...l)=>{const r=new Uint8Array(l.reduce((a,x)=>a+x.length,0));let o=0;for(const x of l){r.set(x,o);o+=x.length;}return r;};
let vapidKey=null;
async function vapid(env,origem){
  const pub=unb64(env.VAPID_PUBLIC_KEY),x=b64url(pub.slice(1,33)),y=b64url(pub.slice(33,65));
  vapidKey||=crypto.subtle.importKey("jwk",{kty:"EC",crv:"P-256",x,y,d:env.VAPID_PRIVATE_KEY,ext:true},{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
  const corpo=b64url(JSON.stringify({typ:"JWT",alg:"ES256"}))+"."+b64url(JSON.stringify({aud:origem,exp:Math.floor(Date.now()/1000)+43200,sub:"https://soumoiss.github.io/Looply/"}));
  return "vapid t="+corpo+"."+b64url(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},await vapidKey,encoder.encode(corpo)))+", k="+env.VAPID_PUBLIC_KEY;
}
export async function cifraWeb(dados,p256dh,auth,{sal=crypto.getRandomValues(new Uint8Array(16)),par=null}={}){
  const deles=unb64(p256dh),segredo=unb64(auth),meu=par||await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},true,["deriveBits"]);
  const minha=new Uint8Array(await crypto.subtle.exportKey("raw",meu.publicKey)),chave=await crypto.subtle.importKey("raw",deles,{name:"ECDH",namedCurve:"P-256"},false,[]);
  const ecdh=new Uint8Array(await crypto.subtle.deriveBits({name:"ECDH",public:chave},meu.privateKey,256));
  const hkdf=async(salt,ikm,info,n)=>new Uint8Array(await crypto.subtle.deriveBits({name:"HKDF",hash:"SHA-256",salt,info},await crypto.subtle.importKey("raw",ikm,"HKDF",false,["deriveBits"]),n*8));
  const ikm=await hkdf(segredo,ecdh,junta(encoder.encode("WebPush: info\0"),deles,minha),32);
  const cek=await hkdf(sal,ikm,encoder.encode("Content-Encoding: aes128gcm\0"),16),nonce=await hkdf(sal,ikm,encoder.encode("Content-Encoding: nonce\0"),12);
  const k=await crypto.subtle.importKey("raw",cek,"AES-GCM",false,["encrypt"]);
  const c=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce},k,junta(encoder.encode(dados),new Uint8Array([2]))));
  return junta(sal,new Uint8Array([0,0,16,0,65]),minha,c);
}
// Endereço que o aviso abre, igual ao do aplicativo.
export function destino(data){
  const c=data.conversationId,r=data.resourceId;
  switch(data.kind){
    case "call": case "message": case "voice": return c?"#/c/"+c:"#/chat";
    case "letter": return r?"#/carta/"+r:"#/cartas";
    case "dedication": return r?"#/dedicatoria/"+r:"#/musica";
    case "story": case "mention": return r?"#/agora/"+r:"#/agora";
    case "post": case "reel": case "like": case "comment": return r?"#/p/"+r:"#/atividade";
    case "gallery": return "#/galeria";
    case "follow": return r?"#/u/"+r:"#/atividade";
    case "game": return c?data.game?"#/partida/"+c+"/"+data.game:"#/c/"+c:"#/chat";
    default: return "#/atividade";
  }
}
export async function sendWeb(env,assinatura,data,{sendFetch=fetch}={}){
  if(!env.VAPID_PUBLIC_KEY||!env.VAPID_PRIVATE_KEY)return null;
  const a=JSON.parse(assinatura),u=new URL(a.endpoint); if(u.protocol!=="https:")return null;
  const corpo=await cifraWeb(JSON.stringify({title:data.title,body:data.body,kind:data.kind,url:destino(data),tag:data.conversationId?(data.kind==="call"?"liga-":data.kind==="game"?"jogo-":"c-")+data.conversationId:undefined,actorId:data.actorId}),a.p256dh,a.auth);
  return sendFetch(a.endpoint,{method:"POST",headers:{authorization:await vapid(env,u.origin),"content-encoding":"aes128gcm","content-type":"application/octet-stream",ttl:data.kind==="call"?"30":"86400",urgency:"high"},body:corpo});
}

// Runs on the same one-minute Cron Trigger using the pre-existing restricted
// Neon connection. The DB function owns row locks and exactly-once delivery.
// No scheduled content, passwords or recipient identifiers are returned.
export async function dispatchScheduledLetters(env,{query=neonQuery}={}){
  const rows=await query(env,"SELECT processed,delivered,failed FROM public.v24_dispatch_scheduled_letters($1)",[50]);
  return rows[0]||{processed:0,delivered:0,failed:0};
}
/* Chat scheduled delivery uses the same already-configured Cron and drain,
 * private Neon connection, server-owned identity and insert notification trigger.
 * No chat content is logged, returned or exposed to Cloudflare logs. */
export async function dispatchScheduledChat(env,{query=neonQuery}={}){
  const rows=await query(env,"SELECT processed,sent,failed FROM public.v39_dispatch_scheduled_chat($1)",[50]);
  return rows[0]||{processed:0,sent:0,failed:0};
}

// Uma lista só, para aplicativo e navegador: nomes, prévias e escolhas de cada pessoa são conferidos dentro do banco.
const pendingSql = `
SELECT source,event_id,kind,resource_id,conversation_id,token_id,fcm_token,created_at,actor_name,call_mode,tipo,actor_id,message_preview,sala
FROM public.v63_push_candidatos() events
WHERE created_at > now()-interval '2 hours'
AND (events.source<>'incoming-call' OR created_at>now()-interval '30 seconds')
AND NOT EXISTS (
  SELECT 1 FROM public.android_fcm_deliveries d
  WHERE d.source=events.source AND d.event_id=events.event_id AND d.token_id=events.token_id
  AND (d.status='sent' OR d.updated_at > now()-CASE WHEN d.status='pending' THEN interval '90 seconds' ELSE interval '5 minutes' END)
)
ORDER BY created_at ASC LIMIT 80
`;
const directCallSql=pendingSql
  .replace("WHERE created_at > now()-interval '2 hours'",
    "WHERE created_at > now()-interval '35 seconds' AND events.source='incoming-call' "+
    "AND events.conversation_id=$1::uuid "+
    "AND events.event_id=md5('cs:'||$2::text)::uuid");
const claimSql=`
INSERT INTO public.android_fcm_deliveries(source,event_id,token_id,status)
VALUES ($1,$2::uuid,$3::uuid,'pending')
ON CONFLICT(source,event_id,token_id) DO UPDATE
  SET status='pending',updated_at=now()
  WHERE (public.android_fcm_deliveries.status='failed' AND public.android_fcm_deliveries.updated_at < now()-interval '5 minutes')
     OR (public.android_fcm_deliveries.status='pending' AND public.android_fcm_deliveries.updated_at < now()-interval '90 seconds')
RETURNING event_id
`;
const doneSql=`UPDATE public.android_fcm_deliveries SET status=$4,updated_at=now()
WHERE source=$1 AND event_id=$2::uuid AND token_id=$3::uuid RETURNING event_id`;
function kindFor(row){
  const kind=String(row.kind||"activity");
  if(row.source==="admin_event")
    return kind==="admin_online"?kind:"activity";
  if(row.source==="chat")return kind==="call"?"call":kind==="voice"?"voice":"message";
  if(row.source==="letter" || row.source==="community-letter")return "letter";
  if(row.source==="story")return "story";
  if(row.source==="follow")return "follow";
  if(row.source==="jogo")return "game";
  if(row.source==="teste")return "activity";
  if(row.source==="post-mention")return "post";
  if(["gallery","gallery-comment","gallery-like","gallery-mention","gallery-tag","archive-gallery-comment","archive-gallery-mention"].includes(row.source))
    return "gallery";
  if(kind==="admin_broadcast")return "activity";
  if(kind==="story_mention")return "mention";
  if(kind==="story_like" || kind==="story_view")return "story";
  if(kind==="gallery_like" || kind==="gallery_mention" || kind==="gallery_comment")return "gallery";
  if(kind==="dedication")return "dedication";
  if(kind==="story_like")return "story";
  if(kind==="music_dedication")return "dedication";
  if(["comment","reply","post","post_like","like","reel","story","mention","call"].includes(kind))return kind==="post_like"?"like":kind;
  return "activity";
}
// Um aviso para um aparelho. Nunca registra endereço de aparelho nem texto de mensagem.
async function entregaUm(env,item,data,{query,accessToken,sendFetch}){
  const morto=()=>query(env,"SELECT public.v63_push_morto($1::uuid) AS saiu",[String(item.token_id)]).catch(()=>{});
  if(item.tipo==="web"){
    const r=await sendWeb(env,item.fcm_token,data,{sendFetch}).catch(()=>null);
    // endereço cancelado pelo navegador: sai da lista
    if(r&&(r.status===404||r.status===410))await morto();
    return Boolean(r?.ok);
  }
  const message={token:item.fcm_token,data,android:{priority:"HIGH",ttl:data.kind==="call"?"30s":"86400s"}};
  for(let vez=0;vez<2;vez++){
    try{
      const response=await sendFetch("https://fcm.googleapis.com/v1/projects/"+encodeURIComponent(env.FCM_PROJECT_ID)+"/messages:send",{
        method:"POST",headers:{authorization:"Bearer "+accessToken,"content-type":"application/json"},body:JSON.stringify({message})
      });
      if(response.ok)return true;
      // Log a Firebase error category only; never log destination tokens
      // or message bodies, even when Google includes them in a response.
      const detail=await response.json().catch(()=>null),status=String(detail?.error?.status||"unknown").slice(0,48);
      console.warn("Looply FCM delivery rejected",response.status,/^[A-Z_]+$/.test(status)?status:"unknown");
      // aplicativo desinstalado ou endereço trocado: o Google avisa, e ele sai da lista
      if(response.status===404&&JSON.stringify(detail||"").includes("UNREGISTERED")){await morto();return false;}
      if(response.status<500&&response.status!==429)return false;
    }catch{console.warn("Looply FCM network unavailable");}
    if(!vez)await new Promise(r=>setTimeout(r,300));
  }
  return false;
}
// ---------- avisos que a linha direta pede pela ligação interna entre os dois serviços ----------
// O texto, o nome e quem pode receber saem sempre do banco: quem pede só diz qual é a mensagem.
const limpo=(t,n)=>String(t||"").replace(/\s+/g," ").trim().slice(0,n),lista=l=>"{"+(Array.isArray(l)?l:[]).filter(x=>UUID.test(x)).slice(0,260).join(",")+"}";
async function entregaTudo(env,rows,monta,{source=null,query=neonQuery,accessTokenProvider=googleAccessToken,sendFetch=fetch}={}){
  if(!rows.length)return {eligible:0,sent:0,failed:0};
  const accessToken=rows.some(r=>r.tipo!=="web")?await accessTokenProvider(env):"",falhou=[]; let sent=0;
  // o plano gratuito permite 50 pedidos por vez: o que passar disso fica para a próxima rodada
  await Promise.all(rows.map(async(r,i)=>{if(i<42&&await entregaUm(env,r,monta(r),{query,accessToken,sendFetch}))sent++;else falhou.push([r.event_id,r.token_id]);}));
  if(source&&falhou.length)await query(env,"SELECT public.v71_push_falhou($1,$2::jsonb) AS n",[source,JSON.stringify(falhou)]).catch(()=>{});
  return {eligible:rows.length,sent,failed:falhou.length};
}
const quando=t=>{const d=new Date(t);return Number.isNaN(d.valueOf())?{}:{occurredAt:d.toISOString()};};
export async function avisaChat(env,{id,de=null,pula=[]}={},o={}){
  if(!UUID.test(id||"")||de!==null&&!UUID.test(de||""))return {eligible:0,sent:0,failed:0};
  const rows=await (o.query||neonQuery)(env,"SELECT * FROM public.v71_push_chat($1::uuid,$2::uuid,$3::uuid[])",[id,de,lista(pula)]);
  return entregaTudo(env,rows,r=>{const sala=limpo(r.sala,48),voz=r.kind==="voice";return {kind:voz?"voice":"message",conversationId:String(r.conversation_id),actorId:String(r.actor_id),resourceId:id,...quando(r.created_at),title:sala?r.actor_name+" · "+sala:String(r.actor_name),body:voz?"Enviou uma mensagem de voz":limpo(r.message_preview,140)||"Enviou uma mensagem"};},{...o,source:"chat"});
}
export async function avisaLiga(env,{c,de}={},o={}){
  if(!UUID.test(c||"")||!UUID.test(de||""))return {eligible:0,sent:0,failed:0};
  const rows=await (o.query||neonQuery)(env,"SELECT * FROM public.v71_push_liga($1::uuid,$2::uuid)",[c,de]);
  return entregaTudo(env,rows,r=>{const sala=limpo(r.sala,48),video=r.modo==="video",nome=sala?r.actor_name+" · "+sala:String(r.actor_name);return {kind:"call",conversationId:c,actorId:de,...quando(r.created_at),title:"Chamada de "+(video?"vídeo":"voz"),callerName:nome,callMode:video?"video":"audio",...(sala?{group:"1"}:{}),body:nome+" está ligando por "+(video?"vídeo":"voz")};},{...o,source:"incoming-call"});
}
export async function avisaJogo(env,{c,de,para,corpo,marca}={},o={}){
  if(!UUID.test(c||"")||!UUID.test(de||""))return {eligible:0,sent:0,failed:0};
  const rows=await (o.query||neonQuery)(env,"SELECT * FROM public.v71_push_jogo($1::uuid,$2::uuid,$3::uuid[])",[c,de,lista(para)]);
  return entregaTudo(env,rows,r=>({kind:"game",conversationId:c,actorId:de,...(/^[a-z0-9]{3,12}$/.test(marca||"")?{game:marca}:{}),...quando(Date.now()),title:String(r.actor_name),body:limpo(corpo,120)||"Chamou você para jogar"}),o);
}
export async function guardaMesa(env,p,{query=neonQuery}={}){
  const r=await query(env,"SELECT public.v71_mesa_grava($1::jsonb) AS ok",[JSON.stringify(p)]); return r[0]?.ok===true;
}
// Inject transports only from unit tests; production uses the actual Neon
// HTTP SQL API and Google OAuth/FCM endpoints.
export async function deliverNotifications(env,{
  query=neonQuery, accessTokenProvider=googleAccessToken, sendFetch=fetch,
  pendingQuerySql=pendingSql,pendingQueryParams=[]
}={}){
  const rows=await query(env,pendingQuerySql,pendingQueryParams);
  if(!rows.length)return {eligible:0,sent:0,failed:0};
  const accessToken=rows.some(r=>r.tipo!=="web")?await accessTokenProvider(env):"";
  let sent=0,failed=0;
  // Bounded concurrency: one slow device cannot hold back other ringing phones.
  // Unique SQL claims still protect against duplicate deliveries.
  for(let offset=0;offset<rows.length;offset+=5){
    await Promise.all(rows.slice(offset,offset+5).map(async item=>{
    const values=[String(item.source),String(item.event_id),String(item.token_id)];
    const claim=await query(env,claimSql,values);
    if(!claim.length)return;
    const kind=kindFor(item);
    const data={kind};
    if(item.conversation_id)data.conversationId=String(item.conversation_id);
    if(/^[0-9a-f-]{36}$/i.test(String(item.actor_id||'')))
      data.actorId=String(item.actor_id);
    if(item.resource_id)data.resourceId=String(item.resource_id);
    // Names are sourced from Neon after recipient visibility checks. Never
    // trust senderName from the client signaling payload.
    const actor=String(item.actor_name||"").replace(/\s+/g," ").trim().slice(0,64) || "Alguém";
    const happened=new Date(item.created_at);
    const happenedLabel=Number.isNaN(happened.valueOf())?"":new Intl.DateTimeFormat("pt-BR",{
      timeZone:"America/Fortaleza",day:"2-digit",month:"2-digit",year:"numeric",
      hour:"2-digit",minute:"2-digit"
    }).format(happened);
    if(!Number.isNaN(happened.valueOf()))data.occurredAt=happened.toISOString();
    const callMode=item.call_mode==="video"?"video":"audio";
    // Only show actual text when a server-side RPC independently authorizes
    // the preview for this recipient's FCM device token.
    const actionBySource={
      "admin_event":kind==="admin_online"?"Entrou no aplicativo":
        "Atividade administrativa",
      "feed":"Publicou no feed",
      "post-mention":"Mencionou você em uma publicação",
      "feed-comment":"Comentou uma publicação",
      "gallery":"Publicou na galeria",
      "gallery-comment":"Comentou uma foto da galeria",
      "gallery-like":"Curtiu sua foto na galeria",
      "gallery-mention":"Mencionou você em um comentário da galeria",
      "gallery-tag":"Marcou você em uma foto",
      "archive-gallery-comment":"Comentou uma mídia da galeria histórica",
      "archive-gallery-mention":"Mencionou você na galeria histórica",
      "story":"Publicou um Why Now",
      "follow":"Começou a seguir você",
      "jogo":"Chamou você para jogar",
      "teste":"As notificações estão funcionando",
      "story-mention":"Mencionou você em um Why Now",
      "story-like":"Curtiu seu Why Now",
      "post-like":"Curtiu sua publicação",
      "letter":"Enviou uma carta para você",
      "community-letter":"Enviou uma carta para você",
      "music-dedication":"Dedicou uma música para você",
      "music-comment":"Comentou uma dedicatória musical",
      "music-page-comment":"Comentou uma música",
      "music-admin-comment":"Comentou uma música"
    };
    const genericByKind={
      "voice":"Enviou uma mensagem de voz","message":"Enviou uma mensagem",
      "letter":"Enviou uma carta para você","comment":"Comentou sua publicação",
      "reply":"Respondeu ao seu comentário","mention":"Mencionou você",
      "story_mention":"Mencionou você em um Why Now",
      "story_like":"Curtiu seu Why Now","story_view":"Viu seu Why Now","post_like":"Curtiu sua publicação",
      "dedication":"Dedicou uma música para você","music_dedication":"Dedicou uma música para você",
      "post":"Publicou no feed","reel":"Publicou um Reel",
      "like":"Curtiu sua publicação","gallery":"Publicou na galeria"
    };
    const action=String(item.kind)==="admin_broadcast"?"Comunicado do Looply":
      kind==="call"?"Está ligando por "+(callMode==="video"?"vídeo":"voz"):
      item.source==="chat"?(kind==="voice"?"Enviou uma mensagem de voz":"Enviou uma mensagem"):
      item.source==="activity"?(genericByKind[String(item.kind)]||"Interagiu com você"):
      actionBySource[String(item.source)]||genericByKind[String(item.kind)]||"Interagiu com você";
    const sala=String(item.sala||"").replace(/\s+/g," ").trim().slice(0,48);
    data.title=String(item.kind)==="admin_broadcast"||item.source==="teste"?"Looply":
      kind==="call"?"Chamada de "+(callMode==="video"?"vídeo":"voz"):sala?actor+" · "+sala:actor;
    if(kind==="call"){data.callerName=sala?actor+" · "+sala:actor;data.callMode=callMode;if(sala)data.group="1";}
    // V27 chat and V35 comment previews are both token scoped and server verified.
    // Do not trust client-supplied preview bodies.
    const limpa=String(item.message_preview||"").replace(/\s+/g," ").trim().slice(0,140);
    const preview=(kind==="message"&&item.source==="chat")||(kind==="comment"&&item.source==="feed-comment")?limpa:
      (kind==="letter"||item.source==="music-dedication")&&limpa?action+": “"+limpa+"”":
      (item.source==="activity"||item.source==="jogo")&&limpa?limpa.charAt(0).toUpperCase()+limpa.slice(1):"";
    data.body=String(item.kind)==="admin_broadcast"?
      String(item.message_preview||"Comunicado do Looply").replace(/\s+/g," ").trim().slice(0,120):
      kind==="call"?data.callerName+" está ligando por "+(callMode==="video"?"vídeo":"voz"):
      preview|| (item.source==="admin_event"&&happenedLabel?action+" · "+happenedLabel:action);
    // All other notification kinds retain generic actions without private text.
    const ok=await entregaUm(env,item,data,{query,accessToken,sendFetch});
    await query(env,doneSql,[...values,ok?"sent":"failed"]);
    if(ok)sent++;else failed++;
    }));
  }
  return {eligible:rows.length,sent,failed};
}

const PUSH_NEON_API="https://ep-fancy-smoke-b7d6t1s6.apirest.c-13.us-east-1.aws.neon.tech/neondb/rest/v1";
const CALL_ORIGIN="https://soumoiss.github.io";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function dispatchImmediateCall(env,{
  request, authFetch=fetch, deliver=deliverNotifications
}={}){
  const origin=request.headers.get("origin");
  const cors={"access-control-allow-origin":CALL_ORIGIN,
    "access-control-allow-methods":"POST,OPTIONS",
    "access-control-allow-headers":"authorization,content-type",
    "cache-control":"no-store","vary":"Origin"};
  if(origin!==CALL_ORIGIN) return Response.json({error:"forbidden_origin"},{status:403});
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(request.method!=="POST")return Response.json({error:"method_not_allowed"},{status:405,headers:cors});
  const bearer=request.headers.get("authorization")||"";
  if(!/^Bearer [A-Za-z0-9_.-]{32,8192}$/.test(bearer))
    return Response.json({error:"login_required"},{status:401,headers:cors});
  let body;
  try{body=await request.json();}catch{return Response.json({error:"invalid_body"},{status:400,headers:cors});}
  const conversation=body?.conversationId;
  if(!UUID.test(conversation||""))
    return Response.json({error:"invalid_conversation"},{status:400,headers:cors});
  // A bearer is never decoded or trusted locally; the Neon authenticated RPC
  // checks auth.uid, direct membership, offer age, mode and hangup/answer state.
  let validation;
  try{
    validation=await authFetch(PUSH_NEON_API+"/rpc/v63_call_toca",{
      method:"POST",headers:{authorization:bearer,"content-type":"application/json",
        accept:"application/json"},body:JSON.stringify({p_conversation_id:conversation}),
      signal:AbortSignal.timeout(2500)
    });
  }catch{return Response.json({error:"validation_unavailable"},{status:503,headers:cors});}
  if(!validation.ok)return Response.json({error:"call_not_authorized"},{status:403,headers:cors});
  const offerId=await validation.json().catch(()=>null);
  if(!Number.isSafeInteger(offerId)||offerId<1)
    return Response.json({error:"call_not_available"},{status:409,headers:cors});
  let result;
  try{
    result=await deliver(env,{pendingQuerySql:directCallSql,
      pendingQueryParams:[conversation,String(offerId)]});
  }catch(error){
    console.warn("Looply immediate FCM dispatch failed",String(error?.message||"unavailable").slice(0,75));
    return Response.json({error:"push_unavailable"},{status:503,headers:cors});
  }
  return Response.json({accepted:result.sent,failed:result.failed},{headers:cors});
}

// Chat message push does not wait for the hourly cron. JWT identity,
// message age, sender and notification creation are all checked in Neon.
export async function dispatchImmediateChat(env,{
  request,authFetch=fetch,deliver=avisaChat
}={}){
  const cors={"access-control-allow-origin":CALL_ORIGIN,
    "access-control-allow-methods":"POST,OPTIONS",
    "access-control-allow-headers":"authorization,content-type",
    "cache-control":"no-store","vary":"Origin"};
  // Android's authenticated Direct Reply POST has no browser Origin.
  // Keep browser origins restricted, but authorize originless native requests
  // strictly through the Neon JWT/RLS RPC below.
  const origin=request.headers.get("origin");
  if(origin && origin!==CALL_ORIGIN)
    return Response.json({error:"forbidden_origin"},{status:403});
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(request.method!=="POST")
    return Response.json({error:"method_not_allowed"},{status:405,headers:cors});
  const bearer=request.headers.get("authorization")||"";
  if(!/^Bearer [A-Za-z0-9_.-]{32,8192}$/.test(bearer))
    return Response.json({error:"login_required"},{status:401,headers:cors});
  const requestBody=await request.json().catch(()=>null);
  const messageId=requestBody?.messageId;
  if(!UUID.test(messageId||""))
    return Response.json({error:"invalid_message"},{status:400,headers:cors});
  let response;
  try{
    response=await authFetch(PUSH_NEON_API+"/rpc/v27_fcm_authorize_chat_message",{
      method:"POST",cache:"no-store",
      headers:{authorization:bearer,"content-type":"application/json",accept:"application/json"},
      body:JSON.stringify({p_message_id:messageId}),signal:AbortSignal.timeout(2500)
    });
  }catch{return Response.json({error:"validation_unavailable"},{status:503,headers:cors});}
  if(!response.ok)return Response.json({error:"unauthorized"},{status:403,headers:cors});
  const verified=await response.json().catch(()=>null);
  if(verified!==messageId)return Response.json({error:"message_not_available"},{status:409,headers:cors});
  try{
    const result=await deliver(env,{id:messageId});
    return Response.json({accepted:result.sent,failed:result.failed},{headers:cors});
  }catch(error){
    console.warn("Looply immediate chat push unavailable",error?.name||"network");
    return Response.json({error:"push_unavailable"},{status:503,headers:cors});
  }
}

// Deliver everything already due. Each step is independent.
export async function runPendingWork(env,{
  letters=dispatchScheduledLetters,chat=dispatchScheduledChat,deliver=deliverNotifications
}={}){
  for(const [label,step] of [["scheduled letters",letters],["scheduled chat",chat],["scheduled FCM",deliver]]){
    try { await step(env); }
    catch(error) {
      console.error("Looply "+label+" failed",String(error?.message||"unavailable").slice(0,120));
    }
  }
}

// Called by the app after a real action, while Neon is already awake.
// Any valid Looply session may ask; nobody chooses recipients or content.
const DRAIN_GAP_MS=10000;
let lastDrainAt=0,marcada=false;
export async function dispatchActivityDrain(env,{
  request,ctx,authFetch=fetch,work=runPendingWork,now=Date.now
}={}){
  const cors={"access-control-allow-origin":CALL_ORIGIN,
    "access-control-allow-methods":"POST,OPTIONS",
    "access-control-allow-headers":"authorization,content-type",
    "cache-control":"no-store","vary":"Origin"};
  if(request.headers.get("origin")!==CALL_ORIGIN)
    return Response.json({error:"forbidden_origin"},{status:403});
  if(request.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
  if(request.method!=="POST")
    return Response.json({error:"method_not_allowed"},{status:405,headers:cors});
  const bearer=request.headers.get("authorization")||"";
  if(!/^Bearer [A-Za-z0-9_.-]{32,8192}$/.test(bearer))
    return Response.json({error:"login_required"},{status:401,headers:cors});
  if(now()-lastDrainAt<DRAIN_GAP_MS){
    // já houve uma rodada agora há pouco: marca só mais uma para daqui a instantes, com tudo que chegou nesse meio-tempo
    if(!marcada&&ctx?.waitUntil){marcada=true;ctx.waitUntil(new Promise(r=>setTimeout(r,Math.max(500,DRAIN_GAP_MS-(now()-lastDrainAt)))).then(()=>{marcada=false;lastDrainAt=now();return work(env);}));}
    return Response.json({accepted:false,throttled:true},{headers:cors});
  }
  let profile;
  try{
    profile=await authFetch(PUSH_NEON_API+"/v3_self_profile?select=id&limit=1",{
      cache:"no-store",headers:{authorization:bearer,accept:"application/json"},
      signal:AbortSignal.timeout(4000)
    });
  }catch{return Response.json({error:"validation_unavailable"},{status:503,headers:cors});}
  const rows=profile.ok?await profile.json().catch(()=>null):null;
  if(!Array.isArray(rows)||!UUID.test(rows[0]?.id||""))
    return Response.json({error:"not_authorized"},{status:403,headers:cors});
  lastDrainAt=now();
  const job=work(env);
  if(ctx?.waitUntil)ctx.waitUntil(job);else await job;
  return Response.json({accepted:true},{status:202,headers:cors});
}

export default {
  async fetch(request,env,ctx){
    if(new URL(request.url).pathname==="/activity-drain")
      return dispatchActivityDrain(env,{request,ctx});
    if(new URL(request.url).pathname==="/chat-notify")
      return dispatchImmediateChat(env,{request});
    if(new URL(request.url).pathname==="/call-ring")
      return dispatchImmediateCall(env,{request});

    if(request.method==="GET"&&new URL(request.url).pathname==="/health") {
      let ready=false,status="missing_configuration";
      const codes=new Set(["fcm_service_account_invalid_json",
        "fcm_android_config_not_service_account","fcm_service_account_invalid_fields",
        "fcm_service_account_missing_client_email","fcm_service_account_missing_private_key",
        "fcm_project_mismatch","fcm_private_key_missing",
        "fcm_private_key_too_short","fcm_private_key_non_base64_characters",
        "fcm_private_key_bad_length","fcm_private_key_invalid_base64"]);
      try {
        if (env.FCM_SERVICE_ACCOUNT_JSON && env.NEON_PUSH_DATABASE_URL && env.FCM_PROJECT_ID) {
          const account=parseFcmServiceAccount(env.FCM_SERVICE_ACCOUNT_JSON,env.FCM_PROJECT_ID);
          const keyBytes=decodeFcmPrivateKey(account.private_key);
          await crypto.subtle.importKey("pkcs8",keyBytes,
            {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
          ready=true; status="ready";
        }
      } catch (error) { status=codes.has(error?.message)?error.message:"fcm_private_key_invalid_pkcs8"; }
      // Only a fixed diagnostic code is returned; never tokens, credentials,
      // email addresses, user IDs or raw Google error payloads.
      return Response.json({service:"looply-android-fcm",ready,status},
        {headers:{"cache-control":"no-store"}});
    }
    return Response.json({error:"not_found"},{status:404});
  },
  async scheduled(_controller,env,ctx){
    ctx.waitUntil(runPendingWork(env));
  }
};
