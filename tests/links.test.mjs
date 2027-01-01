import test from "node:test"; import assert from "node:assert/strict"; import { atende } from "../backend/cloudflare/links-worker.mjs";
const pede = (c, o = {}, busca) => atende(new Request("https://l.exemplo" + c, { headers: { origin: "https://soumoiss.github.io", ...o } }), { busca });
test("o ajudante de links só atende o Looply e só lê endereços da lista", async () => {
  assert.equal((await pede("/foto?u=https://i.pinimg.com/a.jpg", { origin: "https://outro.com" })).status, 403);
  const nunca = () => { throw Error("não devia buscar"); }; for (const u of ["http://i.pinimg.com/a.jpg", "https://i.pinimg.com.mal.com/a", "https://127.0.0.1/", "file:///etc/passwd", ""]) assert.equal((await pede("/foto?u=" + encodeURIComponent(u), {}, nunca)).status, 400);
  assert.equal((await pede("/pasta?u=" + encodeURIComponent("../x/y"), {}, nunca)).status, 400);
  const r = await pede("/foto?u=https://i.pinimg.com/a.jpg", {}, async () => new Response("x", { headers: { "content-type": "image/jpeg" } })); assert.equal(r.status, 200); assert.equal(r.headers.get("access-control-allow-origin"), "https://soumoiss.github.io");
  assert.equal((await pede("/foto?u=https://i.pinimg.com/a.jpg", {}, async () => new Response("<html>", { headers: { "content-type": "text/html" } }))).status, 404);
  const v = await (await pede("/vai?u=https://pin.it/abc", {}, async u => u.includes("pin.it") ? new Response(null, { status: 302, headers: { location: "https://www.pinterest.com/moises/praia/" } }) : new Response("ok"))).json(); assert.equal(v.url, "https://www.pinterest.com/moises/praia/");
  const w = await (await pede("/vai?u=https://pin.it/abc", {}, async () => new Response(null, { status: 302, headers: { location: "https://mal.com/" } }))).json(); assert.equal(w.url, "https://pin.it/abc");
  const p = await (await pede("/pasta?u=/moises/praia/", {}, async u => { assert.equal(u, "https://www.pinterest.com/moises/praia.rss"); return new Response(`<rss><channel><title>praia</title><item><title>Mar &amp; sol</title><link>https://www.pinterest.com/pin/123/</link><description>&lt;a href="/pin/123/"&gt;&lt;img src="https://i.pinimg.com/236x/a.jpg"&gt;&lt;/a&gt;oi</description></item></channel></rss>`); })).json(); assert.deepEqual(p.pins, [{ id: "123", t: "Mar & sol", f: "https://i.pinimg.com/236x/a.jpg" }]);
});
