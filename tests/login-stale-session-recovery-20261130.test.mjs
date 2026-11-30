import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("login routes remain accessible even with a stale session and Neon HTTP 402",()=>{
 const source=read("src/maintenance-gate.js");
 const method=source.slice(source.indexOf("async function verifyAccess() {"),source.indexOf("async function check()"));
 assert.ok(method.includes("login|login-neon|login-teste"));
 assert.ok(method.includes("location.pathname)) return true;"));
 assert.ok(method.indexOf("return true;")<method.indexOf("await activeSession()"),"login must be exempt before session lookup");
 assert.ok(method.indexOf("return true;")<method.indexOf("v54_self_account_access"),"login form must not be hidden by account access RPC outage");
 assert.match(method,/await evaluateMaintenanceAccess\(/);
 assert.match(method,/v54_self_account_access/);
 assert.match(method,/new URL\("login.html"/);
 assert.doesNotMatch(method,/home\.html.*return true/);
});
test("protected pages retain fail-closed maintenance & suspension gate",()=>{
 const source=read("src/maintenance-gate.js");
 assert.match(source,/if \(!allowed\) maintenanceScreen\(suspended \? "suspended" : serviceUnavailable \? "service" : "maintenance"\)/);
 assert.match(source,/if \(access\?\.suspended === true\) throw Error\("user_suspended"\)/);
 assert.match(source,/await evaluateMaintenanceAccess\(/);
 assert.match(source,/const CHECK_EVERY_MS = 60000/);
 assert.match(source,/archive\.href = new URL\("contingencia.html", document\.baseURI\)\.href/);
 assert.match(source,/Consultar acervo original \(Supabase\)/);
 assert.doesNotMatch(source,/sessionStorage\.clear\(|localStorage\.clear\(/);
});
test("actual credentials still require verified Neon Auth and server-side profile",()=>{
 const login=read("src/neon-production-login.js");
 assert.match(login,/neon\.auth\.signInWithPassword/);
 assert.match(login,/await selfProfile\(result\.data\.session\)/);
 assert.match(login,/classifyNeonLoginFailure/);
 assert.doesNotMatch(login,/supabase\.auth\.signInWithPassword/);
});
