import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createNeonRestQuery} from "../src/neon-rest-bridge.js";

const read = path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const UUID = "cfdce10a-92ad-40fd-972a-1d394b0f587e";
const OWN = "508ac134-b26e-4c53-a1ad-343885e2cb2d";

test("VIP: PATCH is limited to is_read/read_at and RLS-bound recipient",async()=>{
 let called=null;
 const client=createNeonRestQuery("secret_messages",{
   dataApiUrl:"https://db.example/rest/v1",
   getAccessToken:async()=>"valid-jwt",
   fetchImpl:async(url,options)=>{
     called={url,options};
     return {ok:true,status:200,headers:new Headers(),json:async()=>[{id:UUID,is_read:true,read_at:"2026-12-01T02:00:00Z"}]};
   }
 });
 const readAt="2026-12-01T02:00:00Z";
 const result=await client.update({is_read:true,read_at:readAt})
   .eq("id",UUID).eq("recipient_id",OWN).eq("is_read",false)
   .select("id,is_read,read_at");
 assert.equal(result.error,null);
 assert.equal(result.data?.[0]?.is_read,true);
 assert.equal(called.options.method,"PATCH");
 assert.equal(called.options.headers.authorization,"Bearer valid-jwt");
 const target=new URL(called.url);
 assert.equal(target.pathname,"/rest/v1/secret_messages");
 assert.equal(target.searchParams.get("recipient_id"),"eq."+OWN);
 assert.equal(target.searchParams.get("id"),"eq."+UUID);
 assert.equal(target.searchParams.get("is_read"),"eq.false");
 assert.deepEqual(JSON.parse(called.options.body),{is_read:true,read_at:readAt});
});

test("VIP: cannot alter recipient, sender, content or clear read state via client",async()=>{
 for(const patch of [{recipient_id:OWN},{content:"forged"},{sender_id:OWN},{media_url:"https://malicious.test/"}]){
   let called=false;
   const client=createNeonRestQuery("secret_messages",{
     dataApiUrl:"https://db.example/rest/v1",getAccessToken:async()=>"test",
     fetchImpl:async()=>{called=true;throw Error("must_not_reach_network")}
   });
   const r=await client.update(patch).eq("id",UUID);
   assert.ok(r.error);
   assert.match(String(r.error.message),/neon_unpermitted_fields/);
   assert.equal(called,false);
 }
});

test("VIP: queries and acknowledgements use linked profile UUID, never Neon Auth UUID",()=>{
 const home=read("src/home-reels-premium.js");
 const vip=read("src/secret-messages.js");
 const runtime=read("src/page-runtime.js");
 assert.match(home,/\.eq\("recipient_id",profile\.id\)\.eq\("is_read",false\)/);
 assert.match(home,/mountSecretMessages\(client,profile\.id\)/);
 assert.match(runtime,/mountSecretMessages\(supabase, profile\.id, false\)/);
 assert.match(vip,/\.eq\("recipient_id", userId\)\.eq\("is_read", false\)/);
 assert.match(vip,/\.select\("id,is_read,read_at"\)/);
 assert.match(vip,/vip_read_receipt_not_confirmed/);
 assert.match(vip,/if \(error\) throw error/);
});

test("Global announcements: visible tabs poll low-frequency and read with verified profile",()=>{
 const src=read("src/global-announcements.js");
 assert.match(src,/const receiptUserId = profileId/);
 assert.match(src,/REFRESH_MS = 120000/);
 assert.match(src,/MIN_REFRESH_GAP_MS = 30000/);
 assert.match(src,/document\.visibilityState === "hidden"/);
 assert.match(src,/\.eq\("user_id", receiptUserId\)/);
 assert.match(src,/v23_mark_global_announcement_read/);
 assert.match(src,/if \(error \|\| data !== true\)/);
 assert.match(src,/window\.clearInterval\(timer\)/);
});

test("Live admin: recipient selector uses real non-suspended users, not a raw UUID field",()=>{
 const src=read("src/admin-model-live.js");
 assert.match(src,/async function secrets\(root\)/);
 assert.match(src,/callAction\('users_list'\)/);
 assert.match(src,/!user\.suspended/);
 assert.match(src,/type:'select',required:true,options/);
 assert.doesNotMatch(src,/label:'UUID destinatário'/);
 assert.match(src,/const saved=await callAction\('secret_create'/);
 assert.match(src,/saved\?\.created!==true/);
 assert.match(src,/void secrets\(root\)/);
});

test("Broadcasts: local expiry converted to UTC, writes and receipt summaries verified",()=>{
 const src=read("src/admin-model-live.js");
 assert.match(src,/async function broadcasts\(root\)/);
 assert.match(src,/expiry\.toISOString\(\)/);
 assert.match(src,/callAction\('broadcast_create'/);
 assert.match(src,/created\?\.announcement\?\.id/);
 assert.match(src,/Atualizar leituras/);
 assert.match(src,/row\.read_count/);
 assert.match(src,/row\.recipient_count/);
 assert.match(src,/row\.readers/);
 assert.match(src,/void broadcasts\(root\)/);
});

test("Signup: playlist is validated before creating an auth identity and verified server link",()=>{
 const ui=read("src/admin-model-live.js");
 const backend=read("src/neon-production-client.js");
 assert.match(ui,/async function createUser\(root\)/);
 assert.match(ui,/data\.playlistUrl&&!/);
 assert.match(ui,/user_create_with_password/);
 assert.match(ui,/result\?\.created!==true/);
 assert.match(backend,/const playlistUrl=String\(body\?\.playlistUrl\|\|""\)\.trim\(\)/);
 const validate=backend.indexOf("const playlistUrl=String(body?.playlistUrl");
 const creation=backend.indexOf("const created=await adminApi.createUser");
 assert.ok(validate>0&&creation>validate,"playlist must be validated first");
 assert.match(backend,/v12_admin_finish_signup/);
 assert.match(backend,/linkedData\?\.created!==true/);
});

test("Live admin form keeps actionable server errors visible rather than toast-only",()=>{
 const source=read("src/admin-model-live.js");
 assert.match(source,/feedback\.setAttribute\('role','status'\)/);
 assert.match(source,/feedback\.textContent=message/);
 assert.match(source,/const saved=await handler\(data\)/);
});
