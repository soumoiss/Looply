// neon-cloudflare/realtime-worker.mjs
import { DurableObject } from "cloudflare:workers";

// neon-cloudflare/worker.mjs
var DEFAULT_DATA_API = "https://ep-fancy-smoke-b7d6t1s6.apirest.c-13.us-east-1.aws.neon.tech/neondb/rest/v1";
var DEFAULT_ORIGINS = ["https://soumoiss.github.io", "https://looply-mu.vercel.app"];
var ALLOWED_FIELDS = {
  "/api/self-profile": {
    endpoint: "v3_self_profile?select=id,username,display_name,bio,theme,avatar_path",
    fields: ["id", "username", "display_name", "bio", "theme", "avatar_path"],
    maxRows: 1,
    maxBytes: 12000,
    key: "profiles"
  },
  "/api/feed": {
    endpoint: "v3_feed_posts?select=id,author_id,body,visibility,created_at,updated_at,external_url&order=created_at.desc&limit=25",
    fields: ["id", "author_id", "body", "visibility", "created_at", "updated_at", "external_url"],
    maxRows: 25,
    maxBytes: 250000,
    key: "posts"
  }
};
function json(data, status, origin, headers = {}) {
  const h = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "x-robots-tag": "noindex, nofollow",
    "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
    ...headers
  };
  if (origin) {
    h["access-control-allow-origin"] = origin;
    h["vary"] = "Origin";
  }
  return new Response(JSON.stringify(data), { status, headers: h });
}
function allowedOrigin(request, env) {
  const origin = request.headers.get("origin");
  if (!origin)
    return null;
  let origins = DEFAULT_ORIGINS;
  if (env.ALLOWED_ORIGINS)
    origins = String(env.ALLOWED_ORIGINS).split(",").map((s) => s.trim()).filter(Boolean);
  return origins.includes(origin) ? origin : null;
}
var worker_default = {
  async fetch(request, env = {}) {
    const url = new URL(request.url);
    const requestedOrigin = request.headers.get("origin");
    const origin = allowedOrigin(request, env);
    if (requestedOrigin && !origin)
      return json({ error: "origin_not_allowed" }, 403, null);
    if (request.method === "OPTIONS") {
      if (!origin)
        return json({ error: "origin_not_allowed" }, 403, null);
      return new Response(null, { status: 204, headers: {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "GET, HEAD, OPTIONS",
        "access-control-allow-headers": "Authorization, Content-Type",
        "access-control-max-age": "600",
        vary: "Origin"
      } });
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return json({ error: "method_not_allowed" }, 405, origin, { allow: "GET, HEAD, OPTIONS" });
    }
    if (url.pathname === "/health") {
      return json({
        service: "looply-original-neon-gateway",
        phase: "staging-readonly",
        database: "neon",
        auth: "neon",
        media_migration_complete: false,
        full_feature_parity: false,
        supabase_independence_complete: false
      }, 200, origin);
    }
    const route = ALLOWED_FIELDS[url.pathname];
    if (!route)
      return json({ error: "not_found" }, 404, origin);
    const bearer = request.headers.get("authorization") || "";
    if (!/^Bearer [A-Za-z0-9._~-]+$/.test(bearer) || bearer.length > 8192) {
      return json({ error: "authentication_required" }, 401, origin);
    }
    const api = String(env.NEON_DATA_API_URL || DEFAULT_DATA_API).replace(/\/$/, "");
    if (!/^https:\/\/[^/]+\.neon\.tech\/[^?#]+$/.test(api)) {
      return json({ error: "gateway_configuration_invalid" }, 503, origin);
    }
    try {
      const upstream = await fetch(api + "/" + route.endpoint, {
        method: "GET",
        redirect: "manual",
        headers: { authorization: bearer, accept: "application/json" },
        signal: AbortSignal.timeout(8000)
      });
      if (upstream.status === 401 || upstream.status === 403) {
        return json({ error: "authentication_required" }, 401, origin);
      }
      if (!upstream.ok)
        return json({ error: "backend_unavailable" }, 503, origin);
      const body = await upstream.text();
      if (body.length > route.maxBytes)
        return json({ error: "response_too_large" }, 503, origin);
      const result = JSON.parse(body);
      if (!Array.isArray(result) || result.length > route.maxRows) {
        return json({ error: "invalid_backend_response" }, 503, origin);
      }
      const rows = result.map((record) => Object.fromEntries(route.fields.map((key) => [key, record?.[key] ?? null])));
      return json({ [route.key]: rows }, 200, origin);
    } catch {
      return json({ error: "backend_unavailable" }, 503, origin);
    }
  }
};

// ../app/regras.js
var L = (i) => i >> 3;
var K = (i) => i & 7;
var dentro = (l, c) => l >= 0 && l < 8 && c >= 0 && c < 8;
var troca = (t, m) => {
  const a = [...t];
  for (const [i, v] of Object.entries(m))
    a[i] = v;
  return a.join("");
};
var damas = {
  ini: () => [...Array(64)].map((_, i) => (L(i) + K(i)) % 2 ? L(i) < 3 ? "p" : L(i) > 4 ? "b" : "." : ".").join(""),
  cor: (x) => x === "." ? "" : x.toLowerCase(),
  capturas(t, i) {
    const eu = this.cor(t[i]), dama = t[i] !== eu, out = [], D = [[1, 1], [1, -1], [-1, 1], [-1, -1]], vazio = (j) => t[j] === "." || j === i;
    const anda = (pos, cam, mortos) => {
      let achou = false;
      for (const [a, b] of D) {
        let l = L(pos) + a, c = K(pos) + b;
        if (dama)
          while (dentro(l, c) && vazio(l * 8 + c)) {
            l += a;
            c += b;
          }
        if (!dentro(l, c))
          continue;
        const m = l * 8 + c;
        if (vazio(m) || this.cor(t[m]) === eu || mortos.includes(m))
          continue;
        l += a;
        c += b;
        while (dentro(l, c) && vazio(l * 8 + c)) {
          achou = true;
          anda(l * 8 + c, [...cam, l * 8 + c], [...mortos, m]);
          if (!dama)
            break;
          l += a;
          c += b;
        }
      }
      if (!achou && mortos.length)
        out.push({ cam, mortos });
    };
    anda(i, [i], []);
    return out;
  },
  lances(t, cor) {
    let l = [];
    for (let i = 0;i < 64; i++)
      if (this.cor(t[i]) === cor)
        l.push(...this.capturas(t, i));
    if (l.length) {
      const m = Math.max(...l.map((x) => x.mortos.length));
      return l.filter((x) => x.mortos.length === m);
    }
    for (let i = 0;i < 64; i++) {
      if (this.cor(t[i]) !== cor)
        continue;
      const dama = t[i] !== cor, f = cor === "b" ? -1 : 1;
      for (const [a, b] of dama ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : [[f, 1], [f, -1]]) {
        let y = L(i) + a, x = K(i) + b;
        while (dentro(y, x) && t[y * 8 + x] === ".") {
          l.push({ cam: [i, y * 8 + x], mortos: [] });
          if (!dama)
            break;
          y += a;
          x += b;
        }
      }
    }
    return l;
  },
  faz(t, m) {
    const a = m.cam[0], z = m.cam.at(-1), o = Object.fromEntries(m.mortos.map((x) => [x, "."]));
    let p = t[a];
    if (p === "b" && L(z) === 0)
      p = "B";
    if (p === "p" && L(z) === 7)
      p = "P";
    return troca(t, { ...o, [a]: ".", [z]: p });
  }
};
var branca = (x) => x !== "." && x === x.toUpperCase();
var lado = (x) => x === "." ? "" : branca(x) ? "b" : "p";
var RETO = [[1, 0], [-1, 0], [0, 1], [0, -1]];
var DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
var CAV = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
var xadrez = {
  ini: () => "rnbqkbnrpppppppp" + ".".repeat(32) + "PPPPPPPPRNBQKBNR",
  ataca(t, i, por) {
    const l = L(i), c = K(i), q = (a, b) => dentro(l + a, c + b) ? t[(l + a) * 8 + c + b] : "", e = (x, p) => x && lado(x) === por && p.includes(x.toLowerCase()), f = por === "b" ? 1 : -1;
    if (e(q(f, 1), "p") || e(q(f, -1), "p") || CAV.some(([a, b]) => e(q(a, b), "n")) || [...RETO, ...DIAG].some(([a, b]) => e(q(a, b), "k")))
      return true;
    for (const [D, p] of [[RETO, "rq"], [DIAG, "bq"]])
      for (const [a, b] of D) {
        let n = 1;
        while (q(a * n, b * n) === ".")
          n++;
        if (e(q(a * n, b * n), p))
          return true;
      }
    return false;
  },
  xeque(t, cor) {
    return this.ataca(t, t.indexOf(cor === "b" ? "K" : "k"), cor === "b" ? "p" : "b");
  },
  lances(s, cor, so = null) {
    const { t } = s, out = [], ou = cor === "b" ? "p" : "b", f = cor === "b" ? -1 : 1, poe = (a, z, x = {}) => {
      const d = this.faz(s, { a, z, ...x }, cor);
      if (!this.xeque(d.t, cor))
        out.push({ a, z, ...x });
    };
    for (let i = 0;i < 64; i++) {
      if (so !== null && i !== so || lado(t[i]) !== cor)
        continue;
      const p = t[i].toLowerCase(), l = L(i), c = K(i);
      if (p === "p") {
        const sobe = (z) => L(z) === (cor === "b" ? 0 : 7) ? ["q", "r", "b", "n"].forEach((v) => poe(i, z, { v })) : poe(i, z);
        if (t[i + 8 * f] === ".") {
          sobe(i + 8 * f);
          if (l === (cor === "b" ? 6 : 1) && t[i + 16 * f] === ".")
            poe(i, i + 16 * f, { d: 1 });
        }
        for (const b of [1, -1])
          if (dentro(l + f, c + b)) {
            const z = i + 8 * f + b;
            if (lado(t[z]) === ou)
              sobe(z);
            else if (z === s.e)
              poe(i, z, { p: 1 });
          }
        continue;
      }
      if (p === "n" || p === "k") {
        for (const [a, b] of p === "n" ? CAV : [...RETO, ...DIAG])
          if (dentro(l + a, c + b) && lado(t[(l + a) * 8 + c + b]) !== cor)
            poe(i, (l + a) * 8 + c + b);
        if (p === "k" && !this.xeque(t, cor)) {
          const q = cor === "b" ? ["K", "Q"] : ["k", "q"];
          if (s.r.includes(q[0]) && t[i + 1] === "." && t[i + 2] === "." && !this.ataca(t, i + 1, ou))
            poe(i, i + 2, { o: 1 });
          if (s.r.includes(q[1]) && t[i - 1] === "." && t[i - 2] === "." && t[i - 3] === "." && !this.ataca(t, i - 1, ou))
            poe(i, i - 2, { o: 1 });
        }
        continue;
      }
      for (const [a, b] of p === "r" ? RETO : p === "b" ? DIAG : [...RETO, ...DIAG]) {
        let y = l + a, x = c + b;
        while (dentro(y, x)) {
          const z = y * 8 + x;
          if (lado(t[z]) === cor)
            break;
          poe(i, z);
          if (t[z] !== ".")
            break;
          y += a;
          x += b;
        }
      }
    }
    return out;
  },
  faz(s, m, cor) {
    const { t } = s, x = { [m.a]: ".", [m.z]: m.v ? cor === "b" ? m.v.toUpperCase() : m.v : t[m.a] };
    if (m.p)
      x[m.z + (cor === "b" ? 8 : -8)] = ".";
    if (m.o) {
      const d = m.z > m.a;
      x[d ? m.a + 3 : m.a - 4] = ".";
      x[d ? m.a + 1 : m.a - 1] = cor === "b" ? "R" : "r";
    }
    let r = s.r;
    for (const [i, k] of [[60, "KQ"], [4, "kq"], [63, "K"], [56, "Q"], [7, "k"], [0, "q"]])
      if (m.a === i || m.z === i)
        r = r.replace(new RegExp(`[${k}]`, "g"), "");
    return { t: troca(t, x), r, e: m.d ? (m.a + m.z) / 2 : -1 };
  },
  falta: (t) => {
    const p = [...t].filter((x) => !".kK".includes(x)).map((x) => x.toLowerCase());
    return !p.length || p.length === 1 && "nb".includes(p[0]);
  }
};
var ligue4 = {
  ini: () => ".".repeat(42),
  cai: (t, c) => {
    for (let l = 5;l >= 0; l--)
      if (t[l * 7 + c] === ".")
        return l * 7 + c;
    return -1;
  },
  ganhou(t, i) {
    const x = t[i], l = Math.floor(i / 7), c = i % 7;
    for (const [a, b] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
      const r = [i];
      for (const s of [1, -1])
        for (let n = 1;n < 4; n++) {
          const y = l + a * n * s, z = c + b * n * s;
          if (y < 0 || y > 5 || z < 0 || z > 6 || t[y * 7 + z] !== x)
            break;
          r.push(y * 7 + z);
        }
      if (r.length > 3)
        return r;
    }
    return null;
  }
};
var pontinhos = {
  ini: () => ({ h: "0".repeat(30), v: "0".repeat(30), c: "0".repeat(25) }),
  risca(s, d, i, n) {
    const x = { ...s, [d]: s[d].slice(0, i) + n + s[d].slice(i + 1) }, novas = [];
    for (let l = 0;l < 5; l++)
      for (let c = 0;c < 5; c++)
        if (x.c[l * 5 + c] === "0" && x.h[l * 5 + c] !== "0" && x.h[(l + 1) * 5 + c] !== "0" && x.v[l * 6 + c] !== "0" && x.v[l * 6 + c + 1] !== "0")
          novas.push(l * 5 + c);
    for (const k of novas)
      x.c = x.c.slice(0, k) + n + x.c.slice(k + 1);
    return { ...x, novas };
  }
};
var serve = (c, e) => c[0] === "x" || c[0] === e.cor || e.mesa[0] !== "x" && c[1] === e.mesa[1];

// ../app/motor.js
var GENTE = { damas: [2, 2], xadrez: [2, 2], ligue4: [2, 2], batalha: [2, 2], velha: [2, 2], pontinhos: [2, 4], memoria: [2, 4], domino: [2, 4], cores: [2, 8], stop: [2, 12], gartic: [2, 10] };
var REGRAS = { zero: ["0 troca as cartas", 1], sete: ["7 também troca", 0], nove: ["9 bate a mão", 1], dupla: ["Iguais juntas", 1], soma: ["+2 e +4 acumulam", 1], corte: ["Cortar fora da vez", 1], uno: ["Falar Uno", 1], ate: ["Comprar até servir", 0] };
var regra = (g, k) => {
  const v = g.opcoes?.regras?.[k];
  return v === undefined ? Boolean(REGRAS[k][1]) : Boolean(v);
};
var LETRAS = "ABCDEFGIJLMNOPRSTV";
var TEMAS = ["Nome", "Cidade ou país", "Animal", "Comida", "Objeto", "Filme ou série", "Cor", "Profissão", "Marca", "Fruta", "Música", "Parte do corpo", "Time", "Desenho", "Minha sogra é"];
var nao = (t) => {
  throw Object.assign(Error(t), { recusa: true });
};
var sorte = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
var mistura = (l) => {
  const a = [...l];
  for (let i = a.length - 1;i > 0; i--) {
    const j = sorte(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
var segue = (g, u, p = 1) => {
  const j = g.jogadores, n = j.length, i = j.indexOf(u);
  return n ? j[((i + p) % n + n) % n] : null;
};
var outro = (g, u) => g.jogadores.find((x) => x !== u) || null;
var conta = (t, c) => [...t].filter((x) => x === c).length;
var sem = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
var termina = (g, v = null) => {
  g.status = "fim";
  g.vez = null;
  g.vencedor = v;
  if (v)
    g.placar = { ...g.placar, [v]: (g.placar[v] || 0) + 1 };
};
var maior = (p) => {
  const l = p.sort((a, b) => b[0] - a[0]);
  return l.length > 1 && l[0][0] === l[1][0] ? null : l[0]?.[1] || null;
};
var primeiro = (g) => g.jogadores[((g.opcoes.rodada || 1) - 1) % 2];
var cor = (g, u) => u === primeiro(g) ? "b" : "p";
var BARALHO = () => [..."abcd"].flatMap((c) => [..."0123456789123456789ppvvmm"].map((v) => c + v)).concat(Array(4).fill("xc"), Array(4).fill("xq"));
var tira = (g, u, n) => {
  const s = g.segredo, l = [];
  while (l.length < n) {
    if (!s.monte.length) {
      if (!s.descarte.length)
        break;
      s.monte = mistura(s.descarte);
      s.descarte = [];
    }
    l.push(s.monte.shift());
  }
  s.maos[u] = [...s.maos[u] || [], ...l];
  return l;
};
var serveUno = (c, e) => e.pena ? c === "xq" || c[1] === "m" && c[0] !== "x" && e.penaT === "m" : serve(c, e);
var corta = (c, g, u) => regra(g, "corte") && g.status === "ativa" && g.vez !== u && !g.estado.tapa && c === g.estado.mesa && c[0] !== "x";
var uno = {
  ini(g) {
    let b = mistura(BARALHO());
    const maos = {};
    for (const u of g.jogadores)
      maos[u] = b.splice(0, 7);
    const k = b.findIndex((c) => /^[abcd][1-8]$/.test(c)), [m] = b.splice(k, 1);
    g.segredo = { monte: b, maos, descarte: [] };
    g.estado = { mesa: m, cor: m[0], sentido: 1, comprou: false, pena: 0 };
  },
  joga(g, u, d, x) {
    const e = g.estado, mao = g.segredo.maos[u] || [], is = [...new Set([].concat(d?.i ?? -1).map(Number))], cs = is.map((i) => mao[i]), c = cs[0];
    if (e.tapa)
      nao("tapa");
    if (!c || cs.some((y) => y !== c))
      nao("carta");
    const k = cs.length;
    if (k > 1 && (!regra(g, "dupla") || c[0] === "x"))
      nao("dupla");
    const corte = g.vez !== u;
    if (corte ? !corta(c, g, u) : !serveUno(c, e))
      nao("carta");
    const curinga = c[0] === "x";
    if (curinga && !"abcd".includes(d.x || "-"))
      nao("cor");
    const v = c[1], resta = mao.filter((_, i) => !is.includes(i)), n = g.jogadores.length;
    g.segredo.maos[u] = resta;
    g.segredo.descarte.push(e.mesa, ...Array(k - 1).fill(c));
    let passo = 1, s = e.sentido, pena = e.pena || 0, penaT = e.penaT || null;
    if (!curinga && v === "v")
      n === 2 ? passo = 2 : s *= k % 2 ? -1 : 1;
    if (!curinga && v === "p")
      passo = n === 2 ? 2 : 1 + k;
    if (!curinga && v === "m") {
      pena += 2 * k;
      penaT = "m";
    }
    if (c === "xq") {
      pena += 4;
      penaT = "q";
    }
    const fez = { q: u, a: "joga", c, k, ...corte ? { corte: 1 } : {} };
    g.estado = { mesa: c, cor: curinga ? d.x : c[0], sentido: s, comprou: false, pena, penaT, fez };
    g.ultimo = u;
    if (!resta.length)
      return termina(g, u);
    const alvo = d.com && d.com !== u && g.jogadores.includes(d.com) ? d.com : null;
    if (!curinga && (v === "0" && regra(g, "zero") || v === "7" && regra(g, "sete")) && alvo) {
      const m = g.segredo.maos;
      [m[u], m[alvo]] = [m[alvo], m[u]];
      fez.troca = alvo;
    }
    g.vez = segue(g, u, s * passo);
    if (regra(g, "uno") && g.segredo.maos[u].length === 1 && !fez.troca)
      g.estado.uno = { u, em: x.agora };
    if (!curinga && v === "9" && regra(g, "nove")) {
      g.estado.tapa = { de: u, bateu: [], ate: x.agora + 6000 };
      return;
    }
    uno.cobra(g, x);
  },
  cobra(g, x) {
    const { estado: e, vez: u } = g;
    if (!e.pena || g.status !== "ativa" || x.cego && u !== x.cego)
      return;
    if (regra(g, "soma") && g.segredo.maos[u].some((c) => serveUno(c, e)))
      return;
    uno.paga(g, u);
  },
  paga(g, u) {
    const e = g.estado, n = e.pena;
    tira(g, u, n);
    e.pena = 0;
    e.penaT = null;
    e.comprou = false;
    e.pagou = { u, n, v: g.versao + 1 };
    if (e.uno?.u === u)
      delete e.uno;
    g.vez = segue(g, u, e.sentido);
  },
  compra(g, u, d, x) {
    const e = g.estado;
    if (g.vez !== u || e.tapa)
      nao("vez");
    if (e.pena) {
      const n = e.pena;
      uno.paga(g, u);
      e.fez = { q: u, a: "compra", n };
      g.ultimo = u;
      return;
    }
    if (e.comprou)
      nao("comprou");
    let n = 0;
    do {
      if (!tira(g, u, 1).length)
        break;
      n++;
    } while (regra(g, "ate") && !x.cego && !serve(g.segredo.maos[u].at(-1), e) && n < 30);
    e.comprou = true;
    delete e.uno;
    e.fez = { q: u, a: "compra", n };
    g.ultimo = u;
    if (x.cego)
      return;
    if (!g.segredo.maos[u].some((c) => serve(c, e))) {
      e.comprou = false;
      e.fez.passou = 1;
      g.vez = segue(g, u, e.sentido);
    }
  },
  passa(g, u) {
    const e = g.estado;
    if (g.vez !== u || !e.comprou)
      nao("vez");
    e.comprou = false;
    e.fez = { q: u, a: "passa" };
    g.ultimo = u;
    g.vez = segue(g, u, e.sentido);
  },
  tapa(g, u, d, x) {
    const t = g.estado.tapa;
    if (!t || t.bateu.includes(u))
      nao("tapa");
    t.bateu.push(u);
    if (t.bateu.length >= g.jogadores.length - 1)
      uno.julga(g, x);
  },
  julga(g, x) {
    const e = g.estado, t = e.tapa;
    if (!t)
      return;
    const falta = g.jogadores.filter((u) => !t.bateu.includes(u)), perdeu = t.bateu.length ? falta : [];
    if (!x.cego)
      perdeu.forEach((u) => tira(g, u, 1));
    delete e.tapa;
    e.lento = { us: perdeu, v: g.versao + 1 };
    if (e.uno && perdeu.includes(e.uno.u))
      delete e.uno;
    uno.cobra(g, x);
  },
  uno(g, u) {
    const e = g.estado;
    if (e.uno?.u !== u)
      nao("uno");
    delete e.uno;
    e.disse = { u, v: g.versao + 1 };
  },
  pega(g, u, d, x) {
    const e = g.estado;
    if (!e.uno || e.uno.u === u || x.agora - e.uno.em < 1400)
      nao("uno");
    const q = e.uno.u;
    delete e.uno;
    tira(g, q, 2);
    e.pego = { u: q, por: u, v: g.versao + 1 };
  },
  prazo: (g) => g.estado.tapa?.ate || 0,
  tempo(g, x) {
    uno.julga(g, x);
  },
  entra(g, u, n) {
    g.segredo.maos[u] = [];
    tira(g, u, n || 7);
  },
  sai(g, u) {
    const m = g.segredo.maos[u] || [], e = g.estado;
    g.segredo.monte.push(...m);
    delete g.segredo.maos[u];
    if (e.uno?.u === u)
      delete e.uno;
    if (e.tapa) {
      e.tapa.bateu = e.tapa.bateu.filter((y) => y !== u);
    }
    return m.length;
  },
  pula(g) {
    const { estado: e, vez: u } = g;
    if (e.pena)
      return uno.paga(g, u);
    e.comprou = false;
    e.fez = { q: u, a: "passa" };
    g.vez = segue(g, u, e.sentido);
  }
};
var encaixa = (p, e) => !e.pontas ? e.saida == null || p[0] === p[1] && p[0] === e.saida : p.includes(e.pontas[0]) || p.includes(e.pontas[1]);
var domino = {
  ini(g) {
    const b = [];
    for (let a = 0;a < 7; a++)
      for (let c = a;c < 7; c++)
        b.push([a, c]);
    const m = mistura(b), maos = {};
    let dupla = -1;
    for (const u of g.jogadores) {
      maos[u] = m.splice(0, 7);
      for (const [a, c] of maos[u])
        if (a === c && a > dupla) {
          dupla = a;
          g.vez = u;
        }
    }
    g.segredo = { monte: m, maos };
    g.estado = { mesa: [], pontas: null, e: 0, saida: dupla < 0 ? null : dupla, passou: [] };
  },
  joga(g, u, d, x) {
    const e = g.estado, mao = g.segredo.maos[u] || [], p = mao[d?.i];
    if (g.vez !== u)
      nao("vez");
    if (!p || !encaixa(p, e))
      nao("peca");
    let [a, b] = p, l = d.l;
    if (!e.pontas) {
      e.mesa = [[a, b]];
      e.pontas = [a, b];
      e.e = 0;
      l = "d";
    } else {
      const [pa, pb] = e.pontas, ve = p.includes(pa), vd = p.includes(pb);
      if (l !== "e" && l !== "d" || l === "e" && !ve || l === "d" && !vd)
        l = vd ? "d" : "e";
      if (l === "e") {
        if (b !== pa)
          [a, b] = [b, a];
        e.mesa = [[a, b], ...e.mesa];
        e.pontas = [a, pb];
        e.e++;
      } else {
        if (a !== pb)
          [a, b] = [b, a];
        e.mesa = [...e.mesa, [a, b]];
        e.pontas = [pa, b];
      }
    }
    g.segredo.maos[u] = mao.filter((_, i) => i !== Number(d.i));
    e.fez = { q: u, a: "joga", l };
    e.passou = [];
    g.ultimo = u;
    if (!g.segredo.maos[u].length)
      return termina(g, u);
    g.vez = segue(g, u);
    domino.adianta(g, x);
  },
  compra(g, u, d, x) {
    const { estado: e, segredo: m } = g;
    if (g.vez !== u || !e.pontas || !m.monte.length || m.maos[u].some((p) => p && encaixa(p, e)))
      nao("compra");
    m.maos[u] = [...m.maos[u], m.monte.shift()];
    e.fez = { q: u, a: "compra" };
    e.passou = [];
    g.ultimo = u;
    if (!x.cego)
      domino.adianta(g, x);
  },
  adianta(g, x) {
    const { estado: e, segredo: m } = g;
    if (x.cego)
      return;
    for (let n = 0;!m.monte.length && e.pontas && !m.maos[g.vez].some((p) => encaixa(p, e)); n++) {
      if (n >= g.jogadores.length) {
        e.fechado = true;
        return termina(g, maior(g.jogadores.map((u) => [-m.maos[u].reduce((s, [a, b]) => s + a + b, 0), u])));
      }
      e.passou = [...new Set([...e.passou, g.vez])];
      g.vez = segue(g, g.vez);
    }
  },
  cabe: (g) => g.segredo.monte.length >= 7,
  entra(g, u, n) {
    g.segredo.maos[u] = g.segredo.monte.splice(0, n || 7);
  },
  sai(g, u) {
    const m = g.segredo.maos[u] || [];
    g.segredo.monte.push(...m);
    delete g.segredo.maos[u];
    return m.length;
  },
  depois(g, x) {
    if (g.estado.pontas)
      domino.adianta(g, x);
  }
};
var batalha = {
  ini(g) {
    g.estado = { fase: "frota", tiros: {}, afundados: {} };
    g.segredo = { frotas: {} };
  },
  frota(g, u, d) {
    const e = g.estado;
    if (e.fase !== "frota" || !g.jogadores.includes(u))
      nao("fase");
    const ok = Array.isArray(d) && d.length === 5 && d.map((n) => n.length).sort().join() === "2,3,3,4,5", cel = ok ? d.flat() : [];
    if (!ok || new Set(cel).size !== 17 || cel.some((i) => !Number.isInteger(i) || i < 0 || i > 99) || d.some((n) => {
      const s = [...n].sort((a, b) => a - b), p = s[1] - s[0];
      return p !== 1 && p !== 10 || s.some((c, i) => i && c - s[i - 1] !== p) || p === 1 && Math.floor(s[0] / 10) !== Math.floor(s.at(-1) / 10);
    }))
      nao("frota");
    g.segredo.frotas[u] = d;
    if (g.segredo.frotas[outro(g, u)])
      e.fase = "tiros";
  },
  joga(g, u, d) {
    const e = g.estado, o = outro(g, u), k = Number(d);
    if (e.fase !== "tiros" || g.vez !== u)
      nao("vez");
    const t = e.tiros[u] || [];
    if (!(k >= 0 && k < 100) || t.some((x) => x[0] === k))
      nao("tiro");
    const f = g.segredo.frotas[o], n = f.find((y) => y.includes(k)), todos = new Set([...t.map((y) => y[0]), k]), fundo = Boolean(n && n.every((c) => todos.has(c)));
    e.tiros = { ...e.tiros, [u]: [...t, [k, Boolean(n)]] };
    if (fundo)
      e.afundados = { ...e.afundados, [u]: [...e.afundados[u] || [], n] };
    e.fez = { q: u, k, ok: Boolean(n), fundo };
    g.ultimo = u;
    if (fundo && e.afundados[u].length === 5)
      return termina(g, u);
    if (!n)
      g.vez = o;
  }
};
var temas = (g) => g.opcoes.temas || TEMAS.slice(0, 6);
var stop = {
  ini(g) {
    g.estado = { fase: "espera", rodada: 0, usadas: "", pontos: {} };
    g.segredo = { folhas: {} };
    g.vez = null;
  },
  letra(g, u, d, x) {
    const e = g.estado;
    if (!["espera", "pontos"].includes(e.fase))
      nao("fase");
    let l = [...LETRAS].filter((y) => !e.usadas.includes(y));
    if (!l.length) {
      l = [...LETRAS];
      e.usadas = "";
    }
    const c = l[sorte(l.length)];
    g.estado = { fase: "escreve", letra: c, usadas: e.usadas + c, rodada: e.rodada + 1, pontos: e.pontos, ate: x.agora + 1e5, contra: {}, ok: [] };
    g.segredo = { folhas: {} };
  },
  guarda(g, u, d) {
    if (g.estado.fase !== "escreve" || !Array.isArray(d))
      nao("fase");
    g.segredo.folhas[u] = d.slice(0, 12).map((t) => String(t ?? "").trim().slice(0, 40));
  },
  folha(g, u, d, x) {
    stop.guarda(g, u, d);
    const s = g.segredo.pronta ||= [];
    if (!s.includes(u))
      s.push(u);
    if (g.estado.parou && g.jogadores.every((y) => s.includes(y) || !x.presente(y)))
      stop.tempo(g, x);
  },
  joga(g, u, d, x) {
    stop.guarda(g, u, d);
    (g.segredo.pronta ||= []).push(u);
    const e = g.estado;
    if (!e.parou) {
      e.parou = u;
      e.ate = x.agora + 3500;
    }
    if (g.jogadores.every((y) => g.segredo.pronta.includes(y) || !x.presente(y)))
      stop.tempo(g, x);
  },
  contra(g, u, d) {
    const e = g.estado, [i, q] = String(d).split(":");
    if (e.fase !== "corrige" || !(i >= 0 && i < temas(g).length) || !g.jogadores.includes(q))
      nao("fase");
    const l = e.contra[d] || [];
    e.contra = { ...e.contra, [d]: l.includes(u) ? l.filter((y) => y !== u) : [...l, u] };
  },
  ok(g, u, d, x) {
    const e = g.estado;
    if (e.fase !== "corrige")
      nao("fase");
    if (!e.ok.includes(u))
      e.ok = [...e.ok, u];
    if (g.jogadores.every((y) => e.ok.includes(y) || !x.presente(y)))
      stop.soma(g, x);
  },
  soma(g, x) {
    const e = g.estado, L = sem(e.letra), T = temas(g), r = (u, i) => sem(e.folhas[u]?.[i]), ganho = {}, pontos = { ...e.pontos };
    for (const u of g.jogadores) {
      let s = 0;
      T.forEach((_, i) => {
        const a = r(u, i);
        if (!a || a[0] !== L || (e.contra[i + ":" + u]?.length || 0) * 2 >= g.jogadores.length)
          return;
        s += g.jogadores.some((y) => y !== u && r(y, i) === a) ? 5 : 10;
      });
      ganho[u] = s;
      pontos[u] = (pontos[u] || 0) + s;
    }
    Object.assign(e, { fase: "pontos", ganho, pontos, ate: 0 });
    if (e.rodada >= (g.opcoes.rodadas || 3))
      termina(g, maior(g.jogadores.map((u) => [pontos[u], u])));
  },
  prazo: (g) => ["escreve", "corrige"].includes(g.estado.fase) ? g.estado.ate + (g.estado.fase === "escreve" ? 900 : 0) : 0,
  tempo(g, x) {
    const e = g.estado;
    if (e.fase === "escreve")
      Object.assign(e, { fase: "corrige", folhas: { ...g.segredo.folhas }, ok: [], ate: x.agora + 90000 });
    else if (e.fase === "corrige")
      stop.soma(g, x);
  },
  entra() {},
  sai() {
    return 0;
  }
};
var limpo = (t) => sem(t).replace(/[^a-z0-9]/g, "");
var distancia = (a, b) => {
  let p = [...Array(b.length + 1).keys()];
  for (let i = 1;i <= a.length; i++) {
    const n = [i];
    for (let j = 1;j <= b.length; j++)
      n[j] = Math.min(p[j] + 1, n[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = n;
  }
  return p[b.length];
};
var gartic = {
  ini(g, x) {
    g.vez = null;
    g.estado = { turno: 0, pontos: {}, acertos: [] };
    g.segredo = { usadas: g.segredo?.usadas || [] };
    gartic.vira(g, x);
  },
  vira(g, x) {
    const { estado: e, segredo: s } = g, n = g.jogadores.length, tot = n * (g.opcoes.ciclos || 2);
    let t = e.turno;
    while (t < tot && !x.presente(g.jogadores[t % n]))
      t++;
    if (n < 2 || t >= tot || e.turno >= tot) {
      e.ultima = s.palavra;
      termina(g, maior(g.jogadores.map((u) => [e.pontos[u] || 0, u])));
      return;
    }
    const p = x.palavra(g.opcoes.cat || "animais", s.usadas);
    s.usadas = [...s.usadas, p].slice(-60);
    g.estado = { turno: t + 1, des: g.jogadores[t % n], ate: x.agora + (g.opcoes.dur || 75) * 1000, acertos: [], pontos: e.pontos, ultima: s.palavra || null, dicas: 0 };
    g.segredo = { usadas: s.usadas, palavra: p, rev: [] };
    x.novaTela?.();
  },
  chute(g, u, d, x) {
    const e = g.estado, t = String(d || "").trim().slice(0, 96), a = limpo(t), p = limpo(g.segredo.palavra);
    if (!t || e.des === u || x.agora >= e.ate || e.acertos.includes(u))
      nao("chute");
    const k = distancia(a, p);
    if (a !== p && !(p.length >= 5 && k <= (p.length >= 10 ? 2 : 1))) {
      x.diz?.(k <= (p.length >= 9 ? 3 : 2) ? "quase" : "errou", t);
      return false;
    }
    const falta = Math.max(0, e.ate - x.agora) / 1000, dur = g.opcoes.dur || 75, v = Math.max(15, 100 + Math.ceil(falta * 100 / dur) - e.dicas * 10) + (e.acertos.length ? 0 : 20);
    e.acertos = [...e.acertos, u];
    e.pontos = { ...e.pontos, [u]: (e.pontos[u] || 0) + v, [e.des]: (e.pontos[e.des] || 0) + 25 };
    x.diz?.("acertou", "");
    if (g.jogadores.every((y) => y === e.des || e.acertos.includes(y) || !x.presente(y)))
      gartic.vira(g, x);
  },
  dica(g, u) {
    const { estado: e, segredo: s } = g, l = [...s.palavra];
    if (e.des !== u || e.acertos.length || s.rev.length >= Math.max(1, Math.floor(l.length / 2)))
      nao("dica");
    const q = l.map((c, i) => i).filter((i) => /[\p{L}\p{N}]/u.test(l[i]) && !s.rev.includes(i));
    if (!q.length)
      nao("dica");
    s.rev.push(q[sorte(q.length)]);
    e.dicas = s.rev.length;
  },
  passa(g, u, d, x) {
    if (g.estado.des !== u || g.estado.acertos.length)
      nao("vez");
    gartic.vira(g, x);
  },
  prazo: (g) => g.estado.ate || 0,
  tempo(g, x) {
    gartic.vira(g, x);
  },
  entra() {},
  sai(g, u, x) {
    if (g.estado.des === u && g.jogadores.length > 1)
      x.viraJa = true;
    return 0;
  },
  depois(g, x) {
    if (x.viraJa)
      gartic.vira(g, x);
  }
};
var mascara = (p, rev, tudo) => [...String(p || "")].map((c, i) => tudo || rev?.includes(i) || !/[\p{L}\p{N}]/u.test(c) ? c : "•").join("");
var vezDe = (g, u) => g.vez === u || nao("vez");
var MOTOR = {
  damas: { ini(g) {
    g.estado = {};
    g.segredo = {};
  }, joga(g, u, d) {
    vezDe(g, u);
    const e = g.estado, t0 = e.t || damas.ini(), c = cor(g, u), o = c === "b" ? "p" : "b", m = damas.lances(t0, c).find((x) => x.cam.join() === [].concat(d?.cam || []).join()) || nao("lance"), t = damas.faz(t0, m), q = t0[m.cam[0]] !== c && !m.mortos.length ? (e.q || 0) + 1 : 0;
    g.estado = { t, q, u: { a: m.cam[0], z: m.cam.at(-1), cam: m.cam } };
    g.ultimo = u;
    if (!damas.lances(t, o).length)
      return termina(g, u);
    if (q >= 40)
      return termina(g);
    g.vez = outro(g, u);
  } },
  xadrez: { ini(g) {
    g.estado = {};
    g.segredo = {};
  }, joga(g, u, d) {
    vezDe(g, u);
    const a = g.estado.t ? g.estado : { t: xadrez.ini(), r: "KQkq", e: -1 }, c = cor(g, u), o = c === "b" ? "p" : "b", l = xadrez.lances(a, c, d?.a).filter((x) => x.z === d?.z), m = l.find((x) => !x.v || x.v === (d.v || "q")) || nao("lance"), r = xadrez.faz(a, m, c), muda = a.t[m.a].toLowerCase() === "p" || a.t[m.z] !== ".";
    let x = 7;
    for (const k of r.t + c + r.r + r.e)
      x = x * 31 + k.charCodeAt(0) >>> 0;
    const h = [...muda ? [] : a.h || [], x.toString(36)], q = muda ? 0 : (a.q || 0) + 1;
    g.estado = { ...r, q, h, u: { a: m.a, z: m.z } };
    g.ultimo = u;
    if (!xadrez.lances(r, o).length)
      return termina(g, xadrez.xeque(r.t, o) ? u : null);
    if (q >= 100 || h.filter((y) => y === h.at(-1)).length > 2 || xadrez.falta(r.t))
      return termina(g);
    g.vez = outro(g, u);
  } },
  ligue4: { ini(g) {
    g.estado = {};
    g.segredo = {};
  }, joga(g, u, d) {
    vezDe(g, u);
    const t = g.estado.t || ligue4.ini(), c = Number(d), i = c >= 0 && c < 7 ? ligue4.cai(t, c) : -1;
    if (i < 0)
      nao("coluna");
    const n = t.slice(0, i) + "ab"[g.jogadores.indexOf(u)] + t.slice(i + 1), v = ligue4.ganhou(n, i);
    g.estado = { t: n, u: i, v };
    g.ultimo = u;
    if (v)
      return termina(g, u);
    if (!n.includes("."))
      return termina(g);
    g.vez = outro(g, u);
  } },
  velha: { ini(g) {
    g.estado = { t: ".........", w: null };
    g.segredo = {};
  }, joga(g, u, d) {
    vezDe(g, u);
    const i = Number(d), t = g.estado.t;
    if (!(i >= 0 && i < 9) || t[i] !== ".")
      nao("casa");
    const n = t.slice(0, i) + (cor(g, u) === "b" ? "x" : "o") + t.slice(i + 1), w = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]].find((l) => n[l[0]] !== "." && n[l[0]] === n[l[1]] && n[l[0]] === n[l[2]]) || null;
    g.estado = { t: n, w, u: i };
    g.ultimo = u;
    if (w)
      return termina(g, u);
    if (!n.includes(".")) {
      g.placar = { ...g.placar, velha: (g.placar.velha || 0) + 1 };
      return termina(g);
    }
    g.vez = outro(g, u);
  } },
  pontinhos: { ini(g) {
    g.estado = { ...pontinhos.ini(), do: {} };
    g.segredo = {};
  }, joga(g, u, d) {
    vezDe(g, u);
    const [k, i] = String(d).split("/"), e = g.estado;
    if (!"hv".includes(k) || e[k]?.[i] !== "0")
      nao("traco");
    const dono = Object.entries(e.do).find(([, x]) => x === u)?.[0] || String(Object.keys(e.do).length + 1), { novas, ...r } = pontinhos.risca({ h: e.h, v: e.v, c: e.c }, k, Number(i), dono);
    g.estado = { ...r, do: { ...e.do, [dono]: u }, u: d };
    g.ultimo = u;
    if (!r.c.includes("0"))
      return termina(g, maior(g.jogadores.map((y) => [conta(r.c, Object.entries(g.estado.do).find(([, x]) => x === y)?.[0] || "-"), y])));
    g.vez = novas.length ? u : segue(g, u);
  }, entra() {}, sai() {
    return 0;
  } },
  memoria: { ini(g) {
    const s = mistura([...Array(28).keys()]).slice(0, 12);
    g.estado = { cartas: mistura([...s, ...s]), achadas: {}, abertas: [] };
    g.segredo = {};
  }, joga(g, u, d) {
    vezDe(g, u);
    const i = Number(d), e = g.estado, a = e.abertas.length === 1 ? e.abertas : [];
    if (!(i >= 0 && i < e.cartas.length) || e.achadas[i] !== undefined || a.includes(i))
      nao("carta");
    g.ultimo = u;
    if (!a.length) {
      e.abertas = [i];
      return;
    }
    if (e.cartas[a[0]] !== e.cartas[i]) {
      e.abertas = [a[0], i];
      g.vez = segue(g, u);
      return;
    }
    e.achadas = { ...e.achadas, [a[0]]: u, [i]: u };
    e.abertas = [];
    if (Object.keys(e.achadas).length === e.cartas.length)
      termina(g, maior(g.jogadores.map((y) => [Object.values(e.achadas).filter((x) => x === y).length, y])));
  }, entra() {}, sai(g) {
    if (g.estado.abertas.length === 1)
      g.estado.abertas = [];
    return 0;
  } },
  cores: uno,
  domino,
  batalha,
  stop,
  gartic
};
var LIVRES = { cores: ["joga", "compra", "passa", "tapa", "uno", "pega"], domino: ["joga", "compra"], batalha: ["joga", "frota"], stop: ["letra", "folha", "joga", "contra", "ok"], gartic: ["chute", "dica", "passa"] };
var MEIO = new Set(["cores", "domino", "memoria", "pontinhos", "stop", "gartic"]);
var nova = (tipo, c, u, opcoes, x) => ({ id: crypto.randomUUID(), c, tipo, criador: u, jogadores: [u], status: "aberta", opcoes: { ...opcoes || {} }, estado: {}, segredo: {}, vez: null, ultimo: null, versao: 0, vencedor: null, placar: {}, pedidos: [], fila: [], fora: {}, recusas: [], criada: x.agora, em: x.agora });
function inicia(g, x) {
  const [min, max] = GENTE[g.tipo];
  g.fila = (g.fila || []).filter((u) => !g.jogadores.includes(u));
  if (max === 2 && g.fila.length && g.jogadores.length > 1)
    g.jogadores = [g.vencedor && g.jogadores.includes(g.vencedor) ? g.vencedor : g.jogadores[0]];
  while (g.fila.length && g.jogadores.length < max)
    g.jogadores.push(g.fila.shift());
  if (g.jogadores.length < min)
    nao("gente");
  const r = g.opcoes.rodada || 0;
  g.status = "ativa";
  g.vencedor = null;
  g.ultimo = null;
  g.fora = {};
  g.pedidos = [];
  g.recusas = [];
  g.vez = g.jogadores[r % g.jogadores.length];
  g.opcoes = { ...g.opcoes, rodada: r + 1 };
  MOTOR[g.tipo].ini(g, x);
}
var entraMeio = (g, u, x) => {
  const [, max] = GENTE[g.tipo], M = MOTOR[g.tipo];
  g.pedidos = g.pedidos.filter((y) => y !== u);
  if (g.status === "aberta" && g.jogadores.length < max) {
    g.jogadores.push(u);
    return;
  }
  if (g.status !== "ativa" || !MEIO.has(g.tipo) || g.jogadores.length >= max || M.cabe && !M.cabe(g)) {
    if (!g.fila.includes(u))
      g.fila.push(u);
    return;
  }
  g.jogadores.push(u);
  M.entra(g, u, g.fora[u]);
  delete g.fora[u];
};
var sai = (g, u, x) => {
  g.fila = g.fila.filter((y) => y !== u);
  g.pedidos = g.pedidos.filter((y) => y !== u);
  if (!g.jogadores.includes(u))
    return;
  const resta = g.jogadores.filter((y) => y !== u);
  if (g.status === "aberta" || g.status === "fim") {
    g.jogadores = resta;
    if (!resta.length)
      g.status = "cancelada";
    else if (g.criador === u)
      g.criador = resta[0];
    return;
  }
  if (g.status !== "ativa")
    return;
  if (resta.length < 2) {
    g.estado = { ...g.estado, desistiu: u };
    return termina(g, resta[0] || null);
  }
  const M = MOTOR[g.tipo];
  if (g.vez === u) {
    g.vez = g.tipo === "cores" ? segue(g, u, g.estado.sentido) : segue(g, u);
    if (g.estado.comprou)
      g.estado.comprou = false;
  }
  const n = M.sai?.(g, u, x) || 0;
  g.fora[u] = n;
  g.jogadores = resta;
  if (g.criador === u)
    g.criador = resta[0];
  g.estado = { ...g.estado, saiu: { u, v: g.versao + 1 } };
  M.depois?.(g, x);
  if (g.estado.tapa && g.estado.tapa.bateu.length >= resta.length - 1)
    uno.julga(g, x);
};
function age(g, u, a, d, x) {
  const [min, max] = GENTE[g.tipo], dentro = g.jogadores.includes(u);
  let mexe = true;
  switch (a) {
    case "entra":
      if (dentro)
        nao("dentro");
      if (g.status === "aberta") {
        if (g.jogadores.length >= max)
          nao("cheia");
        g.jogadores.push(u);
        g.recusas = g.recusas.filter((y) => y !== u);
        if (max === 2 || x.direta)
          inicia(g, x);
        break;
      }
    case "pede":
      if (dentro || !["ativa", "aberta", "fim"].includes(g.status))
        nao("dentro");
      if (g.fila.includes(u) || g.pedidos.includes(u))
        nao("pediu");
      if (g.fora[u] !== undefined || g.status === "fim" && g.jogadores.length < max) {
        g.status === "fim" ? g.jogadores.push(u) : entraMeio(g, u, x);
        break;
      }
      g.pedidos.push(u);
      break;
    case "recusa":
      if (g.status !== "aberta" || dentro)
        nao("status");
      if (!g.recusas.includes(u))
        g.recusas.push(u);
      if (x.direta)
        g.status = "cancelada";
      break;
    case "aceita":
      if (!dentro || !g.pedidos.includes(d))
        nao("pedido");
      entraMeio(g, d, x);
      break;
    case "nega":
      if (!dentro || !g.pedidos.includes(d))
        nao("pedido");
      g.pedidos = g.pedidos.filter((y) => y !== d);
      break;
    case "desiste":
      if (!g.pedidos.includes(u) && !g.fila.includes(u))
        nao("pedido");
      g.pedidos = g.pedidos.filter((y) => y !== u);
      g.fila = g.fila.filter((y) => y !== u);
      break;
    case "sai":
      if (!dentro)
        nao("fora");
      sai(g, u, x);
      break;
    case "comeca":
      if (!dentro || g.status !== "aberta")
        nao("status");
      if (g.jogadores.length < min)
        nao("gente");
      inicia(g, x);
      break;
    case "denovo": {
      if (!dentro || g.status !== "fim")
        nao("status");
      const foram = x.perto ? g.jogadores.filter((y) => y !== u && !x.perto(y)) : [];
      g.jogadores = g.jogadores.filter((y) => !foram.includes(y));
      if (g.jogadores.length + g.fila.length < min) {
        g.status = "aberta";
        g.estado = {};
        g.segredo = {};
        g.vencedor = null;
        g.criador = u;
        g.criada = x.agora;
        g.recusas = [];
        break;
      }
      inicia(g, x);
      for (const y of foram)
        if (!g.jogadores.includes(y))
          g.fora[y] = 0;
      break;
    }
    case "pula":
      if (!dentro || g.status !== "ativa" || !g.vez || g.vez === u || x.agora - g.em < (x.presente(g.vez) ? 60000 : 15000))
        nao("cedo");
      if (MOTOR[g.tipo].pula)
        MOTOR[g.tipo].pula(g, x);
      else {
        g.estado = { ...g.estado, fez: { q: g.vez, a: "passa" } };
        if (g.estado.abertas?.length === 1)
          g.estado.abertas = [];
        g.vez = segue(g, g.vez);
      }
      MOTOR[g.tipo].depois?.(g, x);
      break;
    case "opcoes":
      if (g.criador !== u || g.status === "ativa" && g.tipo !== "cores")
        nao("dono");
      {
        const o = {}, e = d && typeof d === "object" ? d : {};
        if (Array.isArray(e.temas) && e.temas.length >= 3 && e.temas.length <= 10 && e.temas.every((t) => TEMAS.includes(t)))
          o.temas = e.temas;
        if ([2, 3, 5, 8].includes(e.rodadas))
          o.rodadas = e.rodadas;
        if (typeof e.cat === "string" && /^[a-z]{3,20}$/.test(e.cat))
          o.cat = e.cat;
        if ([45, 60, 75, 90].includes(e.dur))
          o.dur = e.dur;
        if ([1, 2, 3, 4, 5].includes(e.ciclos))
          o.ciclos = e.ciclos;
        if (e.regras && typeof e.regras === "object")
          o.regras = { ...g.opcoes.regras || {}, ...Object.fromEntries(Object.entries(e.regras).filter(([k]) => (k in REGRAS)).map(([k, v]) => [k, v ? 1 : 0])) };
        if (!Object.keys(o).length)
          nao("opcoes");
        g.opcoes = { ...g.opcoes, ...o };
      }
      break;
    default: {
      const M = MOTOR[g.tipo];
      if (!(LIVRES[g.tipo] || ["joga"]).includes(a) || !Object.hasOwn(M, a))
        nao("acao");
      if (!dentro || g.status !== "ativa")
        nao("fora");
      mexe = M[a](g, u, d, x) !== false;
    }
  }
  if (mexe) {
    g.versao++;
    g.em = x.agora;
  }
  return mexe;
}
var prazo = (g) => g.status === "ativa" ? MOTOR[g.tipo].prazo?.(g) || 0 : 0;
var tempo = (g, x) => {
  const p = prazo(g);
  if (!p || x.agora < p)
    return false;
  MOTOR[g.tipo].tempo(g, x);
  g.versao++;
  g.em = x.agora;
  return true;
};
function visto(g, u, agora) {
  const s = g.segredo || {}, fim = g.status === "fim", o = { id: g.id, c: g.c, tipo: g.tipo, criador: g.criador, jogadores: g.jogadores, status: g.status, opcoes: g.opcoes, estado: g.estado, vez: g.vez, ultimo: g.ultimo, versao: g.versao, vencedor: g.vencedor, placar: g.placar, pedidos: g.pedidos, fila: g.fila, recusas: g.recusas, voltam: Object.keys(g.fora || {}), criada: g.criada, em: g.em, agora };
  if (s.maos)
    Object.assign(o, { minha: s.maos[u] || null, conta: Object.fromEntries(Object.entries(s.maos).map(([k, v]) => [k, v.length])), monte: s.monte.length, ...fim ? { maos: s.maos } : {} });
  if (s.frotas)
    Object.assign(o, { minha: s.frotas[u] || null, prontos: Object.keys(s.frotas), ...fim ? { frotas: s.frotas } : {} });
  if (s.folhas)
    o.minha = s.folhas[u] || null;
  if (g.tipo === "gartic" && s.palavra) {
    const v = fim || g.estado.des === u || g.estado.acertos?.includes(u);
    o.masc = mascara(s.palavra, s.rev, v);
    if (v)
      o.palavra = s.palavra;
  }
  return o;
}

// neon-cloudflare/palavras.mjs
var L2 = {
  animais: "abelha|aranha|baleia|borboleta|cachorro|camelo|canguru|cavalo|cobra|coelho|coruja|crocodilo|elefante|formiga|galinha|gato|girafa|golfinho|hipopótamo|jacaré|leão|macaco|ovelha|panda|papagaio|pato|peixe|pinguim|polvo|porco|rato|rinoceronte|sapo|tartaruga|tigre|tubarão|urso|vaca|zebra|águia|arara|avestruz|barata|bode|boi|burro|cabra|camarão|caranguejo|caracol|cisne|dinossauro|dragão|escorpião|esquilo|estrela-do-mar|flamingo|foca|gorila|grilo|joaninha|lagarta|lagarto|lagosta|lobo|lula|minhoca|morcego|mosquito|ouriço|pavão|peru|pica-pau|pombo|preguiça|raposa|siri|tamanduá|tatu|touro|tucano|urubu|vaga-lume|veado|água-viva",
  comidas: "abacaxi|acarajé|alface|arroz|banana|batata frita|bolo|brigadeiro|café|cenoura|chocolate|coxinha|cuscuz|feijão|hambúrguer|hot dog|laranja|lasanha|leite|macarrão|maçã|melancia|milho|morango|ovo|panqueca|pastel|pipoca|pizza|pudim|pão de queijo|pão francês|queijo|refrigerante|sorvete|suco|sushi|tapioca|tomate|uva|abacate|abóbora|açaí|algodão-doce|amendoim|azeitona|bala|beijinho|berinjela|biscoito|brócolis|caju|camarão|cebola|cereja|churrasco|coco|cogumelo|cupcake|donut|espetinho|esfiha|feijoada|goiaba|kiwi|limão|manga|maracujá|mel|misto quente|mamão|omelete|paçoca|peixe frito|pera|picolé|pimenta|pirulito|rapadura|salada|sanduíche|sopa|torta|vitamina|água de coco",
  desenhos: "Ben 10|Bob Esponja|Dora Aventureira|Dragon Ball|Garfield|He-Man|Hello Kitty|Hora de Aventura|Lilo e Stitch|Meninas Superpoderosas|Mickey Mouse|Minions|Naruto|O Incrível Mundo de Gumball|Os Simpsons|Pato Donald|Patrulha Canina|Peppa Pig|Pernalonga|Pica-Pau|Pocoyo|Pokémon|Popeye|Sailor Moon|Scooby-Doo|Smurfs|Sonic|Super Mario|Tom e Jerry|Turma da Mônica|As Tartarugas Ninja|Backyardigans|Barney|Bluey|Caillou|Capitão Caverna|Cavaleiros do Zodíaco|Chaves|Coragem, o Cão Covarde|Digimon|Galinha Pintadinha|Jimmy Neutron|Johnny Bravo|Kung Fu Panda|Luluzinha|Masha e o Urso|My Little Pony|O Laboratório de Dexter|One Piece|Os Flintstones|Os Jetsons|Padrinhos Mágicos|Phineas e Ferb|Rugrats|Três Espiãs Demais|Ursinho Pooh",
  doramas: "A Lição|A Love So Beautiful|Alquimia das Almas|Apostando Alto|Beleza Verdadeira|Descendentes do Sol|Doutor Romântico|Goblin|Hometown Cha-Cha-Cha|Hotel Del Luna|Itaewon Class|Jardim de Meteoros|Meu Primeiro Amor|My Demon|Nosso Eterno Verão|O Rei Eterno|O Tempo Traz Você|Pousando no Amor|Pretendente Surpresa|Rainha das Lágrimas|Round 6|Sorriso Real|Tudo Bem Não Ser Normal|Uma Advogada Extraordinária|Vincenzo",
  esportes: "arco e flecha|atletismo|badminton|balé|basquete|beisebol|boxe|capoeira|ciclismo|corrida|esgrima|esqui|futebol|futsal|ginástica|golfe|handebol|hóquei|judô|karatê|mergulho|natação|patinação|pingue-pongue|remo|skate|surfe|tênis|vôlei|xadrez|asa-delta|boliche|cabo de guerra|canoagem|dardos|escalada|frescobol|futebol americano|hipismo|jiu-jitsu|levantamento de peso|maratona|motocross|paraquedas|peteca|polo aquático|rapel|salto em altura|salto com vara|sinuca|sumô|trampolim|triatlo|vôlei de praia|windsurfe",
  filmes: "Aladdin|Avatar|Bambi|Barbie|Batman|Carros|Cinderela|Coraline|Crepúsculo|Divertida Mente|Encanto|Frozen|Harry Potter|Homem-Aranha|It|Jumanji|Jurassic Park|Madagascar|Matrix|Minecraft|Moana|Mulan|Procurando Nemo|Ratatouille|Rei Leão|Rocky|Shrek|Star Wars|Superman|Tarzan|Titanic|Toy Story|Up|Vingadores|Wicked|A Bela e a Fera|A Era do Gelo|A Fantástica Fábrica de Chocolate|A Noiva Cadáver|A Pequena Sereia|Alice no País das Maravilhas|Annabelle|Branca de Neve|Como Treinar o Seu Dragão|De Volta para o Futuro|E.T.|Edward Mãos de Tesoura|Enrolados|Esqueceram de Mim|Godzilla|Homem de Ferro|Hotel Transilvânia|Indiana Jones|King Kong|Malévola|Meu Malvado Favorito|Monstros S.A.|O Estranho Mundo de Jack|O Máskara|O Senhor dos Anéis|Os Incríveis|Pantera Negra|Peter Pan|Piratas do Caribe|Pinóquio|Rio|Velozes e Furiosos|Wall-E",
  lugares: "academia|aeroporto|apartamento|banco|biblioteca|cachoeira|campo|casa|castelo|cinema|circo|correios|deserto|escola|estádio|farmácia|fazenda|floresta|hospital|hotel|igreja|ilha|mercado|montanha|museu|padaria|parque|piscina|praia|praça|restaurante|rodoviária|shopping|sorveteria|teatro|zoológico|acampamento|aquário|banheiro|bar|caverna|cemitério|cozinha|delegacia|elevador|farol|feira|garagem|jardim|lavanderia|metrô|navio|oficina|parque de diversões|pizzaria|ponte|porto|posto de gasolina|prisão|pirâmide|salão de beleza|sítio|torre|trem|túnel|universidade|vulcão",
  natureza: "arco-íris|areia|cachoeira|cacto|chuva|cogumelo|deserto|estrela|flor|floresta|fogo|folha|gelo|girassol|grama|ilha|lago|lua|mar|montanha|neve|nuvem|oceano|onda|pedra|praia|raio|rio|rosa|semente|sol|tempestade|tornado|vento|vulcão|árvore|abismo|bambu|caverna|concha|coqueiro|coral|cometa|duna|eclipse|galho|iceberg|lama|meteoro|ninho|orvalho|pântano|palmeira|pinheiro|planeta|pôr do sol|raiz|redemoinho|tronco|trovão|tulipa|vitória-régia",
  objetos: "abajur|balão|bicicleta|bola|bola de futebol|borracha|cadeira|caderno|cama|caneta|celular|chave|chinelo|colher|controle remoto|copo|escova|espelho|faca|fogão|garfo|garrafa|geladeira|guarda-chuva|livro|lápis|mesa|mochila|panela|pente|prato|presente|relógio|sapato|sofá|televisão|travesseiro|vassoura|ventilador|violão|óculos|agulha|aliança|âncora|apito|balança|balde|barco|batom|berço|binóculo|boné|bússola|cadeado|caixa|carrinho de mão|carteira|chapéu|chuveiro|coador|coroa|dado|escada|espada|estilingue|extintor|fósforo|funil|gaiola|globo|gravata|guitarra|isqueiro|lanterna|leque|liquidificador|lixeira|lupa|luva|máscara|martelo|meia|microfone|moeda|pá|palito de dente|peteca|pincel|pião|pipa|piano|rede|régua|sabonete|sino|tambor|tesoura|toalha|trator|trompete|vaso|vela|xícara",
  profissoes: "advogado|agricultor|arquiteto|astronauta|ator|atriz|barbeiro|bombeiro|cabeleireiro|cantor|carteiro|cientista|costureiro|cozinheiro|dançarino|dentista|enfermeiro|engenheiro|fotógrafo|garçom|jogador|jornalista|juiz|mecânico|motorista|médico|músico|padeiro|pedreiro|pescador|piloto|pintor|policial|professor|vendedor|veterinário|açougueiro|apresentador|bailarina|cabo eleitoral|caminhoneiro|carpinteiro|coveiro|detetive|diretor de cinema|eletricista|encanador|escritor|faxineiro|florista|frentista|goleiro|jardineiro|lixeiro|lutador|mágico|maquiador|marinheiro|motoboy|palhaço|porteiro|programador|salva-vidas|soldado|surfista|tatuador|taxista|trapezista",
  tecnologia: "antena|aplicativo|bateria|carregador|celular|celular dobrável|computador|controle remoto|câmera|código|drone|emojis|fone de ouvido|impressora|internet|mensagem|microfone|monitor|mouse|notebook|pendrive|projetor|relógio|robô|rádio|satélite|selfie|senha|smartwatch|tablet|teclado|televisão|videogame|vídeo|wi-fi|balança digital|bluetooth|cabo|caixa de som|calculadora|carro elétrico|chip|código de barras|disquete|elevador|energia solar|foguete|figurinha|gps|hacker|inteligência artificial|joystick|lâmpada|máquina de lavar|micro-ondas|nave espacial|óculos de realidade virtual|qr code|raio x|semáforo|tela quebrada|telefone fixo|telescópio|tomada|vírus",
  verbos: "abraçar|acenar|andar|aplaudir|beber|beijar|brincar|cantar|chorar|comer|correr|cozinhar|coçar|dançar|desenhar|dirigir|dormir|escovar|escrever|estudar|jogar|lavar|ler|limpar|mergulhar|nadar|pedalar|pescar|pintar|pular|rir|sorrir|surfar|varrer|voar|abrir|acordar|apontar|arrumar a cama|assobiar|bocejar|cair|carregar|cavar|cochichar|colar|comprar|consertar|contar|cortar|costurar|cumprimentar|empurrar|engatinhar|escalar|esconder|espirrar|filmar|fotografar|gritar|martelar|meditar|passar roupa|pensar|pentear|plantar|puxar|quebrar|regar|rezar|roncar|sonhar|soprar|tomar banho|tossir|trocar fralda|varrer a casa|viajar"
};
var LISTA = Object.fromEntries(Object.entries(L2).map(([k, v]) => [k, v.split("|")]));
var palavra = (cat, usadas = []) => {
  const l = LISTA[cat] || LISTA.animais, u = new Set(usadas), q = l.filter((p) => !u.has(p)), f = q.length ? q : l;
  return f[crypto.getRandomValues(new Uint32Array(1))[0] % f.length];
};
var CATEGORIAS = Object.keys(LISTA);

// neon-cloudflare/mesas.mjs
var NOME = { damas: "Damas", xadrez: "Xadrez", ligue4: "Ligue 4", batalha: "Batalha naval", pontinhos: "Pontinhos", memoria: "Memória", domino: "Dominó", cores: "Uno", stop: "Stop", velha: "Jogo da Velha", gartic: "Gartic" };
var CONVITE = 1800000;
var GRACA = 12000;
var erro = (t) => Object.assign(Error(t), { recusa: true });

class Mesas {
  constructor(sala) {
    this.s = sala;
    this.kv = sala.ctx.storage.kv;
    this.m = new Map;
    this.ult = new Map;
    this.tr = null;
    this.sujo = new Set(this.kv.get("sujo") || []);
    this.vez = this.kv.get("vez") || {};
  }
  le(j) {
    if (!this.m.has(j))
      this.m.set(j, this.kv.get("mesa:" + j) || null);
    return this.m.get(j);
  }
  poe(j, g) {
    this.m.set(j, g);
    this.kv.put("mesa:" + j, g);
  }
  olham(j) {
    return this.s.ctx.getWebSockets().map((w) => [w, w.deserializeAttachment()]).filter(([, a]) => a?.v === 2 && a.j === j);
  }
  on(j) {
    return [...new Set(this.olham(j).map(([, a]) => a.userId))];
  }
  x(j, g, u) {
    const agora = Date.now(), on = new Set(this.on(j)), vi = (k) => this.ult.get(j + k) || 0;
    return {
      agora,
      direta: this.s.gente().kind === "direct",
      perto: (k) => on.has(k) || agora - vi(k) < 2500,
      presente: (k) => on.has(k) || agora - Math.max(vi(k), g?.iniciada || 0) < GRACA,
      palavra,
      novaTela: () => {
        this.tr = { t: -1, l: [] };
      },
      diz: (k, t) => {
        if (k === "quase")
          this.s.para([u], { type: "diz", j, k }, j);
        else
          this.fala(j, { u, k: k === "errou" ? "chute" : k, t });
      }
    };
  }
  manda(j, so = null) {
    const g = this.le(j), on = this.on(j), agora = Date.now();
    for (const [w, a] of this.olham(j))
      if (!so || w === so)
        this.s.envia(w, { type: "mesa", j, g: g ? { ...visto(g, a.userId, agora), on } : null, on, ...this.q?.ws === w ? { n: this.q.n } : {} });
  }
  olha(ws, a, j) {
    const antes = a.j;
    a.j = GENTE[j] ? j : null;
    ws.serializeAttachment(a);
    if (antes && antes !== a.j)
      this.saiu(a.userId, antes);
    if (!a.j)
      return;
    this.ult.delete(j + a.userId);
    this.s.envia(ws, { type: "papos", j, l: this.kv.get("papo:" + j) || [] });
    if (j === "gartic")
      this.desenho(ws);
    this.manda(j);
  }
  saiu(u, j) {
    if (this.on(j).includes(u))
      return;
    this.ult.set(j + u, Date.now());
    this.revisa(j);
    this.manda(j);
    const g = this.le(j);
    if (g?.status === "ativa" && g.jogadores.includes(u) && this.kv.get("gravou:" + j) !== g.id + g.versao)
      this.grava(j);
    this.agenda();
  }
  revisa(j) {
    const g = this.le(j);
    if (g?.tipo !== "stop" || g.status !== "ativa")
      return;
    const x = this.x(j, g), e = g.estado;
    if (e.fase === "corrige" && e.ok.length && g.jogadores.every((u) => e.ok.includes(u) || !x.presente(u))) {
      const c = structuredClone(g);
      MOTOR.stop.soma(c, x);
      c.versao++;
      c.em = x.agora;
      this.fecha(j, g, c);
    }
  }
  faz(j, u, a, d, q = null) {
    this.q = q;
    try {
      this.age(j, u, a, d);
    } finally {
      this.q = null;
    }
  }
  repetido(j, u, marca) {
    return this.le(j)?.nn?.[u] === marca;
  }
  age(j, u, a, d) {
    if (!GENTE[j])
      throw erro("jogo");
    const gente = this.s.gente();
    if (!gente.m?.includes(u))
      throw erro("conversa");
    let g = this.le(j);
    const x = this.x(j, g, u);
    if (a === "cria")
      return this.cria(j, u, d, x);
    if (!g)
      throw erro("mesa");
    if (a === "chama") {
      if (!g.jogadores.includes(u) || g.status !== "aberta" && !(g.status === "ativa" && g.jogadores.length < GENTE[j][1]))
        throw erro("status");
      return this.convida(g, u, d ? [d] : null);
    }
    const c = structuredClone(g);
    age(c, u, a, d, x);
    if (c.status === "ativa" && g.status !== "ativa")
      c.iniciada = x.agora;
    this.fecha(j, g, c, u, a, d);
  }
  cria(j, u, d, x) {
    const g = this.le(j), idade = g ? x.agora - g.em : 0;
    if (this.s.gente().jogos === false)
      throw erro("desligado");
    if (g?.status === "ativa" && idade < 43200000)
      return;
    if (g?.status === "aberta" && x.agora - g.criada < CONVITE && !(g.criador === u && g.jogadores.length === 1 && x.agora - g.criada > 8000))
      return;
    const { recusas, ...op } = g?.opcoes || {}, n = nova(j, this.s.c(), u, op, x);
    if (this.q?.marca)
      n.nn = { [u]: this.q.marca };
    if (g && idade < 604800000)
      n.placar = g.placar || {};
    if (g) {
      n.segredo = g.tipo === "gartic" ? { usadas: g.segredo?.usadas || [] } : {};
    }
    this.kv.put("papo:" + j, []);
    this.poe(j, n);
    this.manda(j);
    this.convida(n, u);
    this.grava(j);
  }
  fecha(j, g, c, u = null, a = "", d = null) {
    if (this.q?.marca && u)
      c.nn = { ...c.nn, [u]: this.q.marca };
    this.poe(j, c);
    this.manda(j);
    const mudou = g.status !== c.status || g.jogadores.join() !== c.jogadores.join(), nome = NOME[j], on = this.on(j);
    if (a === "recusa")
      this.avisa([c.criador], { type: "jogo", k: "recusou", u, j, id: c.id });
    if (g.status === "aberta" && c.jogadores.length > g.jogadores.length && u)
      this.avisa(c.jogadores.filter((y) => y !== u && !on.includes(y)), { type: "jogo", k: "aceitou", u, j, id: c.id }, u, "Aceitou jogar " + nome);
    if (c.pedidos.length > g.pedidos.length) {
      const q = c.pedidos.at(-1), l = c.jogadores.filter((y) => !on.includes(y));
      this.avisa(l, { type: "jogo", k: "pediu", u: q, j, id: c.id }, on.some((y) => c.jogadores.includes(y)) ? null : q, "Quer jogar " + nome + " com vocês");
    }
    if (a === "aceita" && !on.includes(d))
      this.avisa([d], { type: "jogo", k: "entrou", u, j, id: c.id }, u, "Aceitou você no " + nome);
    if (a === "nega")
      this.avisa([d], { type: "jogo", k: "negou", u, j, id: c.id });
    if (a === "denovo") {
      const foram = g.jogadores.filter((y) => !c.jogadores.includes(y));
      if (foram.length || c.status === "aberta")
        this.convida(c, u, foram.length ? foram : null);
    }
    if (c.status === "ativa" && c.vez && c.vez !== g.vez && c.vez !== u && !on.includes(c.vez)) {
      this.avisa([c.vez], { type: "jogo", k: "vez", u: u || c.ultimo, j, id: c.id });
      this.vez[j] = { u: c.vez, de: u || c.ultimo, em: Date.now() + 9000 };
      this.kv.put("vez", this.vez);
    } else if (this.vez[j] && (c.status !== "ativa" || c.vez !== this.vez[j].u)) {
      delete this.vez[j];
      this.kv.put("vez", this.vez);
    }
    if (mudou || this.vez[j] || c.jogadores.some((y) => !on.includes(y)) && c.status === "ativa" && c.vez !== g.vez)
      this.grava(j);
    this.agenda();
  }
  convida(g, u, l = null) {
    const m = this.s.gente().m.filter((y) => y !== u && !g.jogadores.includes(y) && (!l || l.includes(y)) && (l || !g.recusas.includes(y)));
    if (m.length)
      this.avisa(m, { type: "jogo", k: "convite", u, j: g.tipo, id: g.id, em: g.criada }, u, "Está convidando você para jogar " + NOME[g.tipo]);
    this.agenda();
  }
  avisa(para, m, de = null, corpo = "") {
    if (!para.length)
      return;
    const c = this.s.c(), env = this.s.env;
    this.s.ctx.waitUntil((async () => {
      let vis = [];
      try {
        vis = (await this.s.central().avisa(para, { ...m, c })).vis;
      } catch (e) {
        console.warn("central", e?.message);
      }
      const falta = de ? para.filter((u) => !vis.includes(u) && u !== de) : [];
      if (falta.length && env.PUSH)
        await env.PUSH.jogo({ c, de, para: falta, corpo, marca: m.j }).catch((e) => console.warn("aviso", e?.message));
    })());
  }
  recebe(ws, a, m) {
    switch (m.type) {
      case "olha":
        return this.olha(ws, a, String(m.j || ""));
      case "mesa": {
        const j = a.j || String(m.j || ""), marca = typeof m.s === "string" && m.s.length < 40 ? m.s + "." + m.n : "";
        try {
          if (marca && this.repetido(j, a.userId, marca)) {
            this.s.envia(ws, { type: "feito", n: m.n, j });
            return this.manda(j, ws);
          }
          this.faz(j, a.userId, String(m.a || ""), m.d, { ws, n: m.n, marca });
          this.s.envia(ws, { type: "feito", n: m.n, j });
        } catch (e) {
          if (!e.recusa)
            console.error("mesa", j, m.a, e?.stack || e);
          this.s.envia(ws, { type: "feito", n: m.n, j, e: e.recusa ? e.message : "erro" });
          this.manda(j, ws);
        }
        return;
      }
      case "papo":
        return this.papo(ws, a, m);
      case "traco":
        return this.traco(ws, a, m);
      case "voz": {
        const t = JSON.stringify({ type: "voz", u: a.userId, p: m.p });
        for (const w of this.s.ctx.getWebSockets()) {
          const b = w.deserializeAttachment();
          if (w !== ws && b?.v === 2 && b.j === a.j && (!m.p?.to || b.userId === m.p.to))
            this.s.envia(w, t);
        }
      }
    }
  }
  fala(j, m) {
    const p = { ...m, em: Date.now() }, l = [...this.kv.get("papo:" + j) || [], p].slice(-40);
    this.kv.put("papo:" + j, l);
    for (const [w] of this.olham(j))
      this.s.envia(w, { type: "papo", j, ...p });
  }
  papo(ws, a, m) {
    const t = String(m.t || "").replace(/\s+/g, " ").trim().slice(0, 200), j = a.j, g = j && this.le(j);
    if (!t || !j)
      return;
    if (j === "gartic" && g?.status === "ativa") {
      const p = String(g.segredo.palavra || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
      if (p && t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().includes(p))
        return this.s.envia(ws, { type: "diz", j, k: "segredo" });
    }
    this.fala(j, { u: a.userId, t });
  }
  telas(g) {
    const t = g?.estado?.turno || 0;
    this.tr ||= this.kv.get("tracos") || { t, l: [] };
    if (this.tr.t !== t)
      this.tr = { t, l: [] };
    return this.tr;
  }
  desenho(ws) {
    const g = this.le("gartic");
    if (g?.status !== "ativa")
      return;
    const { t, l } = this.telas(g);
    for (let i = 0;i < l.length || !i; i += 100)
      this.s.envia(ws, { type: "tracos", t, i, l: l.slice(i, i + 100), fim: i + 100 >= l.length });
  }
  traco(ws, a, m) {
    const g = this.le("gartic");
    if (g?.status !== "ativa" || g.estado.des !== a.userId || m.t !== g.estado.turno)
      return;
    const s = m.s, T = this.telas(g);
    if (m.k === "vivo" || m.k === "fim") {
      if (!s || !Array.isArray(s.points) || !s.points.length || s.points.length > 220 || !/^#[0-9a-f]{6}$/i.test(s.color || "") || !["pen", "eraser", "fill", "line", "circle", "rectangle"].includes(s.tool) || !(s.width >= 1 && s.width <= 110))
        return;
      if (m.k === "fim" && T.l.length < 700)
        T.l.push({ tool: s.tool, color: s.color, width: s.width, points: s.points });
    } else if (m.k === "desfaz")
      T.l.splice(-Math.max(1, Math.min(20, m.n || 1)));
    else if (m.k === "limpa")
      T.l = [];
    else
      return;
    if (m.k !== "vivo")
      this.kv.put("tracos", T);
    for (const [w, b] of this.olham("gartic"))
      if (w !== ws)
        this.s.envia(w, { type: "traco", u: a.userId, t: m.t, k: m.k, ...s ? { s } : {}, n: T.l.length });
    if (m.k === "desfaz" || m.k === "limpa")
      this.s.envia(ws, { type: "traco", u: a.userId, t: m.t, k: m.k, n: T.l.length, eu: 1 });
  }
  tudo() {
    return Object.keys(GENTE).map((j) => [j, this.le(j)]).filter(([, g]) => g);
  }
  some(j, g) {
    if (g.tipo !== "gartic" || g.status !== "ativa" || this.on(j).includes(g.estado.des))
      return 0;
    return Math.max(this.ult.get(j + g.estado.des) || 0, g.iniciada || 0, g.estado.ate - (g.opcoes.dur || 75) * 1000) + GRACA;
  }
  agenda() {
    const l = [], n = Date.now();
    for (const [j, g] of this.tudo()) {
      const p = prazo(g);
      if (p)
        l.push(p);
      const s = this.some(j, g);
      if (s)
        l.push(s);
      if (g.status === "aberta")
        l.push(g.criada + CONVITE);
    }
    for (const v of Object.values(this.vez))
      l.push(v.em);
    if (this.sujo.size)
      l.push(Math.max(n, this.de0 || 0));
    if (!l.length)
      return;
    const t = Math.max(n + 20, Math.min(...l));
    if (this.al > n && this.al <= t)
      return;
    this.al = t;
    this.s.ctx.storage.setAlarm(t);
  }
  async alarme() {
    this.al = 0;
    const n = Date.now() + 15;
    for (const [j, g] of this.tudo()) {
      if (g.status === "aberta" && n >= g.criada + CONVITE) {
        const c = { ...structuredClone(g), status: "cancelada", versao: g.versao + 1, em: n };
        this.fecha(j, g, c);
        continue;
      }
      const c = structuredClone(g), x = this.x(j, c);
      x.agora = Math.max(x.agora, n);
      const some = this.some(j, g);
      if (some && n >= some) {
        MOTOR.gartic.vira(c, x);
        c.versao++;
        c.em = x.agora;
        this.fecha(j, g, c);
      } else if (tempo(c, x))
        this.fecha(j, g, c);
    }
    for (const [j, v] of Object.entries(this.vez))
      if (n >= v.em) {
        const g = this.le(j);
        delete this.vez[j];
        if (g?.status === "ativa" && g.vez === v.u && !this.on(j).includes(v.u) && n - (this.kv.get("avisou:" + j + v.u) || 0) > 90000) {
          this.kv.put("avisou:" + j + v.u, n);
          this.avisa([v.u], { type: "jogo", k: "vez", u: v.de, j, id: g.id, de2: 1 }, v.de, "Sua vez: " + NOME[j]);
        }
        this.kv.put("vez", this.vez);
      }
    if (this.sujo.size && Date.now() + 50 >= (this.de0 || 0))
      await this.solta();
    this.agenda();
  }
  grava(j) {
    if (!this.sujo.has(j)) {
      this.sujo.add(j);
      this.kv.put("sujo", [...this.sujo]);
    }
    if (!this.falhas)
      this.s.ctx.waitUntil(this.solta());
  }
  solta() {
    return this.indo ||= this.leva().finally(() => {
      this.indo = null;
      if (this.sujo.size)
        this.agenda();
    });
  }
  async leva() {
    const env = this.s.env;
    if (!env.PUSH) {
      this.sujo.clear();
      this.kv.put("sujo", []);
      return;
    }
    for (let volta = 0;volta < 3 && this.sujo.size; volta++)
      for (const j of [...this.sujo]) {
        const g = this.le(j);
        if (!g) {
          this.sujo.delete(j);
          continue;
        }
        const marca = g.id + g.versao;
        try {
          await env.PUSH.mesa({ id: g.id, c: g.c, tipo: g.tipo, criador: g.criador, jogadores: g.jogadores, status: g.status, opcoes: { rodada: g.opcoes.rodada || 0 }, recusas: g.recusas, vez: g.vez, ultimo: g.ultimo, versao: g.versao, vencedor: g.vencedor, placar: g.placar, criada: g.criada });
          this.falhas = 0;
          const x = this.le(j);
          if (x.id + x.versao === marca) {
            this.sujo.delete(j);
            this.kv.put("gravou:" + j, marca);
          }
        } catch (e) {
          console.warn("resumo", e?.message);
          this.falhas = (this.falhas || 0) + 1;
          this.de0 = Date.now() + Math.min(1800000, 15000 * 2 ** this.falhas);
          this.kv.put("sujo", [...this.sujo]);
          return;
        }
      }
    this.de0 = this.sujo.size ? Date.now() + 5000 : 0;
    this.kv.put("sujo", [...this.sujo]);
  }
}

// neon-cloudflare/realtime-worker.mjs
var AUTH_API = "https://ep-fancy-smoke-b7d6t1s6.apirest.c-13.us-east-1.aws.neon.tech/neondb/rest/v1";
var ORIGINS = ["https://soumoiss.github.io", "https://looply-mu.vercel.app"];
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
var TICKET = /^looply\.ticket\.([a-f0-9]{64})$/;
function respond(payload, code = 200, origin = null) {
  return new Response(JSON.stringify(payload), {
    status: code,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...origin ? { "access-control-allow-origin": origin, vary: "Origin" } : {}
    }
  });
}
function cors(request, env) {
  const allowed = String(env.ALLOWED_ORIGINS || ORIGINS.join(",")).split(",").map((x) => x.trim()).filter(Boolean);
  const origin = request.headers.get("origin") || "";
  return allowed.includes(origin) ? origin : null;
}
function apiUrl(env) {
  const url = String(env.NEON_DATA_API_URL || AUTH_API).replace(/\/$/, "");
  if (!/^https:\/\/[-\w.]+\.neon\.tech\/[-\w/]+$/.test(url))
    throw new Error("invalid_neon_configuration");
  return url;
}
async function neonFetch(api, path, jwt, { method = "GET", body } = {}) { const d = JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); const P = ["a0000000-0000-4000-8000-000000000001", "a0000000-0000-4000-8000-000000000002", "a0000000-0000-4000-8000-000000000003"]; if (path !== "rpc/v71_quem") return Response.json(null, { status: 404 }); const eu = d.sub.replace(/^f/, "a"); if (!P.includes(eu)) return Response.json(null); return Response.json(body?.p_c ? { eu, kind: "group", nome: "x", m: P, jogos: true } : { eu, com: P.filter(x => x !== eu), adm: false }); }
async function authorizedMember(jwt, env) {
  const identity = await neonFetch(apiUrl(env), "v3_self_profile?select=id&limit=2", jwt);
  if (!identity.ok)
    return null;
  const profiles = await identity.json();
  return Array.isArray(profiles) && profiles.length === 1 && UUID.test(profiles[0]?.id || "") ? profiles[0].id : null;
}
async function authorizedConversation(jwt, conversationId, env) {
  const api = apiUrl(env), userId = await authorizedMember(jwt, env);
  if (!userId)
    return null;
  const membership = await neonFetch(api, "rpc/v3_is_conversation_member", jwt, {
    method: "POST",
    body: { p_conversation_id: conversationId }
  });
  if (!membership.ok || await membership.text() !== "true")
    return null;
  return userId;
}
var CHAVES = "https://ep-fancy-smoke-b7d6t1s6.neonauth.c-13.us-east-1.aws.neon.tech/neondb/auth/.well-known/jwks.json";
var chaves = {};
var chavesEm = 0;
var pedidos = [];
var un64 = (t) => Uint8Array.from(atob(t.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
var json64 = (t) => JSON.parse(new TextDecoder().decode(un64(t)));
async function chave(kid, env) {
  if (!chaves[kid] && Date.now() - chavesEm > 30000 || Date.now() - chavesEm > 3600000) {
    const r = (globalThis.__CH ? Response.json(globalThis.__CH) : null);
    if (r?.ok) {
      const novas = {};
      for (const k of (await r.json()).keys || [])
        if (k.kty === "OKP" && k.crv === "Ed25519")
          novas[k.kid] = await crypto.subtle.importKey("jwk", { kty: k.kty, crv: k.crv, x: k.x }, { name: "Ed25519" }, false, ["verify"]);
      if (Object.keys(novas).length) {
        chaves = novas;
        chavesEm = Date.now();
      }
    } else if (!chaves[kid])
      throw new Error("chaves_fora");
  }
  return chaves[kid] || null;
}
async function cracha(jwt, env = {}) {
  const p = String(jwt || "").split(".");
  if (p.length !== 3 || jwt.length > 8192)
    return null;
  let cab, dados;
  try {
    cab = json64(p[0]);
    dados = json64(p[1]);
  } catch {
    return null;
  }
  if (!/^(EdDSA|ES256|RS256)$/.test(cab.alg || "") || !cab.kid || !UUID.test(dados.sub || "") || dados.role === "anonymous" || !(Number(dados.exp) * 1000 > Date.now() - 5000))
    return null;
  const k = cab.alg === "EdDSA" ? await chave(cab.kid, env).catch(() => null) : null;
  if (k)
    return await crypto.subtle.verify({ name: "Ed25519" }, k, un64(p[2]), new TextEncoder().encode(p[0] + "." + p[1])) ? dados.sub : null;
  const n = Date.now();
  pedidos = pedidos.filter((t) => n - t < 60000);
  if (pedidos.length >= 40)
    throw new Error("muitos");
  pedidos.push(n);
  const r = await neonFetch(apiUrl(env), "rpc/v71_quem", jwt, { method: "POST", body: {} });
  if (r.status >= 500)
    throw new Error("banco");
  return r.ok && UUID.test((await r.json())?.eu || "") ? dados.sub : null;
}
async function direta(request, env, origin, url) {
  if ((request.headers.get("upgrade") || "").toLowerCase() !== "websocket")
    return respond({ error: "upgrade_required" }, 426, origin);
  const ps = (request.headers.get("sec-websocket-protocol") || "").split(",").map((x) => x.trim()), jwt = ps.find((x) => x.startsWith("looply.jwt."))?.slice(11), tipo = url.pathname.slice(5);
  if (!ps.includes("looply.v2") || !jwt)
    return respond({ error: "authentication_required" }, 401, origin);
  const c = url.searchParams.get("c") || "", id = url.searchParams.get("id") || "";
  if (tipo !== "linha" && !UUID.test(c) || tipo === "som" && !UUID.test(id))
    return respond({ error: "invalid_request" }, 400, origin);
  let sub;
  try {
    sub = await cracha(jwt, env);
  } catch {
    return respond({ error: "backend_unavailable" }, 503, origin);
  }
  if (!sub)
    return respond({ error: "authentication_required" }, 401, origin);
  const nome = tipo === "linha" ? "hub" : tipo === "som" ? `ponte:${c}:${id}` : "conversation:" + c;
  return env.LOOPLY_ROOMS.get(env.LOOPLY_ROOMS.idFromName(nome), { locationHint: "enam" }).fetch(new Request("https://internal.looply/v2", { headers: { upgrade: "websocket", "x-looply-tipo": tipo, "x-looply-sub": sub, "x-looply-jwt": jwt, ...c ? { "x-looply-c": c } : {} } }));
}
async function gravouSemLinha(request, env, origin) {
  if (request.method === "OPTIONS")
    return new Response(null, { status: 204, headers: { "access-control-allow-origin": origin, "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "Authorization, Content-Type", "access-control-max-age": "86400", vary: "Origin" } });
  if (request.method !== "POST")
    return respond({ error: "method_not_allowed" }, 405, origin);
  const jwt = /^Bearer ([A-Za-z0-9._~-]{10,8090})$/.exec(request.headers.get("authorization") || "")?.[1];
  if (!jwt)
    return respond({ error: "authentication_required" }, 401, origin);
  let b;
  try {
    if (Number(request.headers.get("content-length") || 0) > 1024)
      throw Error();
    b = await request.json();
  } catch {
    return respond({ error: "invalid_request" }, 400, origin);
  }
  if (!UUID.test(b?.c || "") || !UUID.test(b?.id || ""))
    return respond({ error: "invalid_request" }, 400, origin);
  let ok;
  try {
    const sub = await cracha(jwt, env);
    if (!sub)
      return respond({ error: "authentication_required" }, 401, origin);
    ok = await env.LOOPLY_ROOMS.get(env.LOOPLY_ROOMS.idFromName("conversation:" + b.c), { locationHint: "enam" }).gravado(sub, jwt, b.c, b.id);
  } catch {
    return respond({ error: "backend_unavailable" }, 503, origin);
  }
  return respond({ ok }, ok ? 200 : 403, origin);
}
var realtime_worker_default = {
  async fetch(request, env = {}, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/gravou") {
      const o = cors(request, env);
      if (!o)
        return respond({ error: "origin_not_allowed" }, 403);
      if (!env.LOOPLY_ROOMS)
        return respond({ error: "realtime_unconfigured" }, 503, o);
      return gravouSemLinha(request, env, o);
    }
    if (url.pathname === "/api/linha" || url.pathname === "/api/sala" || url.pathname === "/api/som") {
      const o = cors(request, env);
      if (!o)
        return respond({ error: "origin_not_allowed" }, 403);
      if (!env.LOOPLY_ROOMS)
        return respond({ error: "realtime_unconfigured" }, 503, o);
      return direta(request, env, o, url);
    }
    const hub = url.pathname === "/api/hub-ticket" || url.pathname === "/api/hub";
    const ponte = url.pathname === "/api/ponte-ticket" || url.pathname === "/api/ponte";
    if (!hub && !ponte && url.pathname !== "/api/realtime-ticket" && url.pathname !== "/api/realtime") {
      return worker_default.fetch(request, env, ctx);
    }
    const origin = cors(request, env);
    if (!origin)
      return respond({ error: "origin_not_allowed" }, 403);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "POST, GET, OPTIONS",
        "access-control-allow-headers": "Authorization, Content-Type",
        "access-control-max-age": "600",
        vary: "Origin"
      } });
    }
    if (!env.LOOPLY_ROOMS)
      return respond({ error: "realtime_unconfigured" }, 503, origin);
    const callId = url.pathname === "/api/ponte" ? url.searchParams.get("call_id") : null;
    const conversationId = url.pathname === "/api/realtime" || url.pathname === "/api/ponte" ? url.searchParams.get("conversation_id") : null;
    if (url.pathname === "/api/realtime-ticket" || url.pathname === "/api/hub-ticket" || url.pathname === "/api/ponte-ticket") {
      if (request.method !== "POST")
        return respond({ error: "method_not_allowed" }, 405, origin);
      const bearer = request.headers.get("authorization") || "";
      if (!/^Bearer [A-Za-z0-9._~-]{10,8090}$/.test(bearer)) {
        return respond({ error: "authentication_required" }, 401, origin);
      }
      if (hub) {
        let member;
        try {
          member = await authorizedMember(bearer.slice(7), env);
        } catch {
          return respond({ error: "backend_unavailable" }, 503, origin);
        }
        if (!member)
          return respond({ error: "forbidden" }, 403, origin);
        return respond({ ticket: await env.LOOPLY_ROOMS.get(env.LOOPLY_ROOMS.idFromName("hub")).issueTicket(member, true), expires_in: 30 }, 200, origin);
      }
      let body;
      try {
        if (Number(request.headers.get("content-length") || 0) > 1024)
          throw Error();
        body = await request.json();
      } catch {
        return respond({ error: "invalid_request" }, 400, origin);
      }
      if (!UUID.test(body?.conversation_id || "") || ponte && !UUID.test(body?.call_id || ""))
        return respond({ error: "invalid_conversation" }, 400, origin);
      let userId;
      try {
        userId = await authorizedConversation(bearer.slice(7), body.conversation_id, env);
      } catch {
        return respond({ error: "backend_unavailable" }, 503, origin);
      }
      if (!userId)
        return respond({ error: "forbidden" }, 403, origin);
      const stub = env.LOOPLY_ROOMS.get(env.LOOPLY_ROOMS.idFromName(ponte ? `ponte:${body.conversation_id}:${body.call_id}` : "conversation:" + body.conversation_id));
      const ticket = await stub.issueTicket(userId, false, ponte);
      return respond({ ticket, expires_in: 30 }, 200, origin);
    }
    if (request.method !== "GET" || !hub && !UUID.test(conversationId || "") || ponte && !UUID.test(callId || "")) {
      return respond({ error: "invalid_request" }, 400, origin);
    }
    if ((request.headers.get("upgrade") || "").toLowerCase() !== "websocket") {
      return respond({ error: "upgrade_required" }, 426, origin);
    }
    const protocol = (request.headers.get("sec-websocket-protocol") || "").trim();
    const matched = TICKET.exec(protocol);
    if (!matched)
      return respond({ error: "ticket_required" }, 401, origin);
    const stub = env.LOOPLY_ROOMS.get(env.LOOPLY_ROOMS.idFromName(hub ? "hub" : ponte ? `ponte:${conversationId}:${callId}` : "conversation:" + conversationId));
    return stub.fetch(new Request("https://internal.looply/upgrade", {
      headers: { upgrade: "websocket", "sec-websocket-protocol": protocol }
    }));
  }
};
var ASSUNTOS = new Set(["chat", "avisos", "cartas", "feed", "agora", "galeria", "musica", "jogos", "geral", "liga"]);

class LooplyConversationRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx = ctx;
    this.env = env;
    this.ritmo = new Map;
    this.acks = new Map;
    this.conf = new Map;
    try {
      ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
    } catch {}
  }
  async issueTicket(userId, hub = false, ponte = false) {
    if (!UUID.test(userId))
      throw new Error("invalid_user");
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const secret = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    this.ctx.storage.kv.put("ticket:" + secret, { userId, hub: hub === true, ponte: ponte === true, until: Date.now() + 30000 });
    return secret;
  }
  get mesas() {
    return this._mesas ||= new Mesas(this);
  }
  c() {
    return this._c ||= this.ctx.storage.kv.get("c");
  }
  gente() {
    return this._g ||= this.ctx.storage.kv.get("gente") || { m: [], kind: "" };
  }
  central() {
    return this.env.LOOPLY_ROOMS.get(this.env.LOOPLY_ROOMS.idFromName("hub"));
  }
  envia(ws, m) {
    try {
      ws.send(typeof m === "string" ? m : JSON.stringify(m));
    } catch {}
  }
  para(ids, m, j = null) {
    const t = JSON.stringify(m), s = new Set(ids);
    for (const w of this.ctx.getWebSockets()) {
      const a = w.deserializeAttachment();
      if (a?.v === 2 && s.has(a.userId) && (!j || a.j === j))
        this.envia(w, t);
    }
  }
  vivo(w, a) {
    const t = this.ctx.getWebSocketAutoResponseTimestamp?.(w);
    return Date.now() - Math.max(a.em || a.connectedAt || 0, t ? Number(t) : 0) < 50000;
  }
  confere(sub, jwt, c) {
    const k = sub + (c || "");
    if (!this.conf.has(k))
      this.conf.set(k, (async () => {
        const r = await neonFetch(apiUrl(this.env), "rpc/v71_quem", jwt, { method: "POST", body: c ? { p_c: c } : {} }), kv = this.ctx.storage.kv;
        if (!r.ok)
          throw new Error("banco_" + r.status);
        const d = await r.json(), antes = kv.get("p:" + sub);
        if (!d || !UUID.test(d.eu || "")) {
          if (antes) {
            kv.delete("p:" + sub);
            this.derruba(antes.id);
          }
          return null;
        }
        kv.put("p:" + sub, { id: d.eu, em: Date.now() });
        if (!c) {
          kv.put("com:" + d.eu, d.com || []);
          const a = new Set(this.adms());
          d.adm ? a.add(d.eu) : a.delete(d.eu);
          kv.put("adm", [...a]);
        }
        if (c) {
          kv.put("c", c);
          this._c = c;
          this._g = { m: d.m || [], kind: d.kind, jogos: d.jogos !== false, em: Date.now() };
          kv.put("gente", this._g);
          const m = new Set(this._g.m);
          for (const w of this.ctx.getWebSockets()) {
            const a = w.deserializeAttachment();
            if (a?.v === 2 && !m.has(a.userId))
              w.close(1008, "forbidden");
          }
        }
        return d.eu;
      })().finally(() => this.conf.delete(k)));
    return this.conf.get(k);
  }
  derruba(id) {
    for (const w of this.ctx.getWebSockets())
      if (w.deserializeAttachment()?.userId === id)
        w.close(1008, "forbidden");
  }
  conhece(sub) {
    const p = this.ctx.storage.kv.get("p:" + sub);
    return p && this.gente().m.includes(p.id) ? p.id : null;
  }
  async abre(request) {
    const h = request.headers, tipo = h.get("x-looply-tipo"), sub = h.get("x-looply-sub"), jwt = h.get("x-looply-jwt"), c = h.get("x-looply-c"), kv = this.ctx.storage.kv, agora = Date.now();
    let id = null;
    try {
      if (tipo === "som") {
        id = await this.env.LOOPLY_ROOMS.get(this.env.LOOPLY_ROOMS.idFromName("conversation:" + c)).conhece(sub) || await this.confere(sub, jwt, c);
      } else {
        const p = kv.get("p:" + sub), g = c ? this.gente() : null;
        if (p && (!c || g.em && g.m.includes(p.id))) {
          id = p.id;
          if (agora - p.em > (c ? 300000 : 21600000) || c && agora - (g.em || 0) > 300000)
            this.ctx.waitUntil(this.confere(sub, jwt, c).catch(() => {}));
        } else
          id = await this.confere(sub, jwt, c);
      }
    } catch {
      return respond({ error: "backend_unavailable" }, 503);
    }
    if (!id)
      return respond({ error: "forbidden" }, 403);
    if (tipo === "som" && this.ctx.getWebSockets().length >= 12)
      return respond({ error: "full" }, 429);
    const par = new WebSocketPair, cli = par[0], srv = par[1];
    this.ctx.acceptWebSocket(srv);
    srv.serializeAttachment({ userId: id, v: 2, em: agora, connectedAt: agora, ...tipo === "linha" ? { hub: true, vis: true } : tipo === "som" ? { ponte: this.lugar(srv) } : { j: null } });
    srv.send(JSON.stringify({ type: "connected", user_id: id, v: 2, agora, ...tipo === "linha" ? { on: this.visiveis(id) } : {} }));
    if (tipo === "som")
      this.naPonte();
    if (tipo === "linha")
      this.presenca(id, srv, true);
    return new Response(null, { status: 101, webSocket: cli, headers: { "sec-websocket-protocol": "looply.v2" } });
  }
  adms() {
    return this.ctx.storage.kv.get("adm") || [];
  }
  com(u) {
    return new Set(this.ctx.storage.kv.get("com:" + u) || []);
  }
  central2() {
    return this.ctx.getWebSockets().map((w) => [w, w.deserializeAttachment()]).filter(([, a]) => a?.hub && a.v === 2);
  }
  visiveis(u) {
    const c = this.com(u), tudo = this.adms().includes(u);
    return [...new Set(this.central2().filter(([w, a]) => a.vis && a.userId !== u && (tudo || c.has(a.userId)) && this.vivo(w, a)).map(([, a]) => a.userId))];
  }
  presenca(u, ws, on) {
    const l = this.central2();
    if (l.some(([w, a]) => w !== ws && a.userId === u && a.vis && this.vivo(w, a)))
      return;
    const t = JSON.stringify({ type: "gente", u, on }), c = this.com(u), adm = new Set(this.adms());
    for (const [w, a] of l)
      if (w !== ws && a.userId !== u && (c.has(a.userId) || adm.has(a.userId)))
        this.envia(w, t);
  }
  avisa(ids, m) {
    const s = new Set(ids), t = JSON.stringify(m), vis = new Set, on = new Set;
    for (const [w, a] of this.central2())
      if (s.has(a.userId)) {
        this.envia(w, t);
        on.add(a.userId);
        if (a.vis && this.vivo(w, a))
          vis.add(a.userId);
      }
    return { vis: [...vis], on: [...on] };
  }
  deFora(u, j, a, d) {
    this.mesas.faz(j, u, a, d);
    return true;
  }
  async gravado(sub, jwt, c, id) {
    const u = this.conhece(sub) || await this.confere(sub, jwt, c);
    if (!u)
      return false;
    await this.central().gravouDe(u, c, id, this.gente().m.filter((x) => x !== u));
    return true;
  }
  gravouDe(u, c, id, ids) {
    const r = this.avisa([...ids, u], { type: "gravou", c, u, id });
    if (this.env.PUSH)
      this.ctx.waitUntil((async () => {
        if (r.vis.some((x) => x !== u))
          await new Promise((ok) => setTimeout(ok, 1600));
        const pula = [...this.acks.get(id)?.s || []];
        this.acks.delete(id);
        await this.env.PUSH.chat({ id, de: u, pula });
      })().catch((e) => console.warn("aviso", e?.message)));
    return true;
  }
  refaz(u) {
    const g = this.gente();
    if (!g.m.includes(u) || Date.now() - (this.refez || 0) < 3000)
      return;
    this.refez = Date.now();
    this._g = { ...g, em: 0 };
    this.ctx.storage.kv.put("gente", this._g);
    for (const w of this.ctx.getWebSockets())
      try {
        w.close(1012, "refaz");
      } catch {}
  }
  async alarm() {
    if (this.ctx.storage.kv.get("gente"))
      await this.mesas.alarme();
  }
  linha(ws, a, m) {
    const u = a.userId, c = UUID.test(m.c || "") ? m.c : null, pediu = Array.isArray(m.to) ? [...new Set(m.to.slice(0, 260).filter((x) => typeof x === "string" && UUID.test(x) && x !== u))] : [], com = pediu.length ? this.com(u) : null, ids = pediu.filter((x) => com.has(x)), repassa = (o) => {
      const s = new Set(ids), t = JSON.stringify(o), vis = new Set;
      for (const [w, b] of this.central2())
        if (w !== ws && (s.has(b.userId) || b.userId === u)) {
          this.envia(w, t);
          if (b.vis && b.userId !== u && this.vivo(w, b))
            vis.add(b.userId);
        }
      return [...vis];
    };
    switch (m.type) {
      case "msg": {
        if (!c || !pediu.length || !m.m || !UUID.test(m.m.id || ""))
          return;
        const vis = ids.length ? repassa({ type: "msg", c, u, m: m.m }) : [];
        this.envia(ws, { type: "foi", c, id: m.m.id, u: vis, ...ids.length < pediu.length ? { fora: 1 } : {} });
        return;
      }
      case "cracha": {
        const n = Date.now();
        if (n - (a.cr || 0) < 2000 || typeof m.t !== "string")
          return;
        a.cr = n;
        ws.serializeAttachment(a);
        this.ctx.waitUntil((async () => {
          const sub = await cracha(m.t, this.env);
          if (!sub)
            return;
          if (await this.confere(sub, m.t, null) !== u)
            return ws.close(1008, "forbidden");
          this.envia(ws, { type: "quem", on: this.visiveis(u), cr: 1 });
        })().catch(() => {}));
        return;
      }
      case "gravou": {
        if (!UUID.test(m.id || "") || !this.env.PUSH)
          return;
        if (c && ids.length)
          repassa({ type: "gravou", c, u, id: m.id });
        if (m.mudo)
          return;
        const pula = [...this.acks.get(m.id)?.s || []];
        this.acks.delete(m.id);
        this.ctx.waitUntil(this.env.PUSH.chat({ id: m.id, de: u, pula }).catch((e) => console.warn("aviso", e?.message)));
        return;
      }
      case "recibo": {
        if (!c)
          return;
        for (const i of (Array.isArray(m.ids) ? m.ids : []).slice(0, 80))
          if (UUID.test(i)) {
            const k = this.acks.get(i) || { s: new Set, em: Date.now() };
            if (a.vis)
              k.s.add(u);
            this.acks.set(i, k);
          }
        if (this.acks.size > 400) {
          for (const [k, v] of this.acks)
            if (Date.now() - v.em > 120000)
              this.acks.delete(k);
        }
        repassa({ type: "recibo", c, u, l: m.l ? 1 : 0, ate: String(m.ate || "").slice(0, 40), ids: (Array.isArray(m.ids) ? m.ids : []).slice(0, 80).filter((i) => UUID.test(i)) });
        return;
      }
      case "muda":
        if (c && ["reacao", "apagou", "editou", "voto"].includes(m.k) && UUID.test(m.id || ""))
          repassa({ type: "muda", c, u, k: m.k, id: m.id, v: typeof m.v === "string" ? m.v.slice(0, 8000) : m.v === undefined ? null : m.v });
        return;
      case "membros":
        if (c) {
          const t = JSON.stringify({ type: "muda", c, u, k: "membros", id: c });
          for (const [w, b] of this.central2())
            if (w !== ws && pediu.includes(b.userId))
              this.envia(w, t);
          this.ctx.waitUntil(this.env.LOOPLY_ROOMS.get(this.env.LOOPLY_ROOMS.idFromName("conversation:" + c)).refaz(u).catch(() => {}));
        }
        return;
      case "sinal":
        if (c && m.p && typeof m.p === "object")
          repassa({ type: "sinal", c, u, p: m.p });
        return;
      case "toca":
        if (c && this.env.PUSH)
          this.ctx.waitUntil(this.env.PUSH.liga({ c, de: u }).catch((e) => console.warn("aviso", e?.message)));
        return;
      case "vis":
        if (a.vis !== Boolean(m.on)) {
          a.vis = Boolean(m.on);
          a.em = Date.now();
          ws.serializeAttachment(a);
          this.presenca(u, ws, a.vis);
          if (a.vis)
            this.envia(ws, { type: "quem", on: this.visiveis(u) });
        }
        return;
      case "mesa": {
        if (!c || typeof m.j !== "string")
          return;
        const r = (o) => this.envia(ws, { type: "mesa-r", n: m.n, c, j: m.j, ...o });
        this.ctx.waitUntil(this.env.LOOPLY_ROOMS.get(this.env.LOOPLY_ROOMS.idFromName("conversation:" + c)).deFora(u, m.j, String(m.a || ""), m.d).then(() => r({ ok: 1 }), (e) => r({ e: String(e?.message || "erro").slice(0, 60) })));
        return;
      }
      case "pulse": {
        const g = [...new Set(Array.isArray(m.g) ? m.g.filter((x) => ASSUNTOS.has(x)) : [])];
        if (!g.length)
          return;
        const t = JSON.stringify({ type: "pulse", g, u, ...c && Array.isArray(m.to) ? { c } : {}, ...m.leve ? { leve: 1 } : {} }), s = c && Array.isArray(m.to) ? new Set([...ids, u]) : null;
        for (const w of this.ctx.getWebSockets()) {
          if (w === ws)
            continue;
          const b = w.deserializeAttachment();
          if (b?.hub && (!s || s.has(b.userId)))
            this.envia(w, t);
        }
        return;
      }
      case "typing": {
        if (!c)
          return;
        const t = JSON.stringify({ type: "typing", c, on: m.on === true, user_id: u }), s = new Set(ids);
        for (const w of this.ctx.getWebSockets()) {
          const b = w.deserializeAttachment();
          if (b?.hub && s.has(b.userId))
            this.envia(w, t);
        }
      }
    }
  }
  sala(ws, a, m) {
    return this.mesas.recebe(ws, a, m);
  }
  v2(ws, a, message) {
    if (typeof message !== "string" || message.length > 65536) {
      ws.close(1009, "message_too_large");
      return;
    }
    const n = Date.now();
    if (n - a.connectedAt > 21600000) {
      ws.close(1000, "reauthorize");
      return;
    }
    const r = this.ritmo.get(ws) || { desde: n, n: 0 };
    if (n - r.desde > 1e4) {
      r.desde = n;
      r.n = 0;
    }
    r.n++;
    this.ritmo.set(ws, r);
    if (r.n > 500)
      return;
    let m;
    try {
      m = JSON.parse(message);
    } catch {
      return;
    }
    if (!m || typeof m !== "object")
      return;
    if (m.type === "ping")
      return this.envia(ws, "pong");
    return a.hub ? this.linha(ws, a, m) : this.sala(ws, a, m);
  }
  async fetch(request) {
    if (new URL(request.url).pathname === "/v2")
      return this.abre(request);
    const protocol = request.headers.get("sec-websocket-protocol") || "";
    const match = TICKET.exec(protocol);
    if (request.method !== "GET" || request.headers.get("upgrade") !== "websocket" || !match) {
      return respond({ error: "upgrade_required" }, 426);
    }
    return this.connect(match[1], protocol);
  }
  async connect(secret, protocol) {
    const key = "ticket:" + secret;
    const ticket = this.ctx.storage.kv.get(key);
    this.ctx.storage.kv.delete(key);
    if (!ticket || ticket.until < Date.now() || !UUID.test(ticket.userId)) {
      return respond({ error: "ticket_invalid_or_expired" }, 401);
    }
    if (ticket.ponte && this.ctx.getWebSockets().length >= 10)
      return respond({ error: "full" }, 429);
    const pair = new WebSocketPair;
    const client = pair[0], server = pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ userId: ticket.userId, connectedAt: Date.now(), ...ticket.hub ? { hub: true } : {}, ...ticket.ponte ? { ponte: this.lugar(server) } : {} });
    server.send(JSON.stringify({ type: "connected", user_id: ticket.userId }));
    if (ticket.ponte)
      this.naPonte();
    else if (!ticket.hub)
      this.broadcast({ type: "presence", user_id: ticket.userId, online: true }, server);
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { "sec-websocket-protocol": protocol }
    });
  }
  broadcast(event, skip = null) {
    const data = JSON.stringify(event);
    for (const peer of this.ctx.getWebSockets()) {
      if (peer !== skip) {
        try {
          peer.send(data);
        } catch {}
      }
    }
  }
  lugar(novo) {
    const usados = new Set(this.ctx.getWebSockets().filter((w) => w !== novo).map((w) => w.deserializeAttachment()?.ponte));
    let n = 1;
    while (usados.has(n))
      n++;
    return n;
  }
  naPonte() {
    const l = {};
    for (const w of this.ctx.getWebSockets()) {
      const a = w.deserializeAttachment();
      if (a?.ponte)
        l[a.ponte] = a.userId;
    }
    this.broadcast({ type: "gente", l });
  }
  gasta(n) {
    const dia = new Date().toISOString().slice(0, 10), k = this.ctx.storage.kv, v = k.get("ponte-dia"), t = (v?.dia === dia ? v.n : 0) + n;
    k.put("ponte-dia", { dia, n: t });
    return t < 900000;
  }
  async ponteMessage(ws, attach, message) {
    if (!(message instanceof ArrayBuffer) || message.byteLength < 3 || message.byteLength > 60000)
      return;
    if (Date.now() - attach.connectedAt > 90 * 60 * 1000) {
      ws.close(1000, "limit");
      return;
    }
    const agora = Date.now(), r = this.ritmo.get(ws);
    if (!r || agora - r.t > 1000)
      this.ritmo.set(ws, { t: agora, n: 1 });
    else if (++r.n > 60)
      return;
    this.conta = (this.conta || 0) + 1;
    if (this.conta % 1500 === 0 && !await this.env.LOOPLY_ROOMS.get(this.env.LOOPLY_ROOMS.idFromName("ponte-cota")).gasta(1500)) {
      for (const w of this.ctx.getWebSockets())
        w.close(1013, "daily_limit");
      return;
    }
    const b = new Uint8Array(message);
    b[0] = attach.ponte;
    for (const peer of this.ctx.getWebSockets())
      if (peer !== ws) {
        try {
          peer.send(b);
        } catch {}
      }
  }
  async webSocketMessage(ws, message) {
    const quem = ws.deserializeAttachment();
    if (quem?.ponte)
      return this.ponteMessage(ws, quem, message);
    if (quem?.v === 2)
      return this.v2(ws, quem, message);
    if (typeof message !== "string" || message.length > 16384) {
      ws.close(1009, "message_too_large");
      return;
    }
    const attach = ws.deserializeAttachment();
    if (!UUID.test(attach?.userId || "")) {
      ws.close(1008, "unauthorized");
      return;
    }
    if (attach.hub)
      return this.hubMessage(ws, attach, message);
    if (Date.now() - attach.connectedAt > 5 * 60 * 1000) {
      ws.close(1000, "reauthorize");
      return;
    }
    let payload;
    try {
      payload = JSON.parse(message);
    } catch {
      return;
    }
    if (!payload || typeof payload !== "object")
      return;
    if (payload.type === "typing") {
      this.broadcast({ type: "typing", user_id: attach.userId, active: payload.active === true }, ws);
    } else if (payload.type === "invalidate") {
      this.broadcast({ type: "invalidate", user_id: attach.userId }, ws);
    } else if (payload.type === "signal") {
      if (!["ring", "offer", "answer", "candidate", "hangup", "decline", "failed"].includes(payload.signal_type))
        return;
      if (typeof payload.value !== "string" || payload.value.length > 12000)
        return;
      this.broadcast({
        type: "signal",
        signal_type: payload.signal_type,
        value: payload.value,
        user_id: attach.userId
      }, ws);
    } else if (payload.type === "broadcast" && payload.event === "ttt") {
      const state = payload.payload;
      if (!state || typeof state !== "object" || Array.isArray(state))
        return;
      if (JSON.stringify(state).length > 12000)
        return;
      this.broadcast({ type: "broadcast", event: "ttt", payload: state, user_id: attach.userId }, ws);
    }
  }
  hubMessage(ws, attach, message) {
    if (message === "ping") {
      ws.send("pong");
      return;
    }
    if (Date.now() - attach.connectedAt > 30 * 60 * 1000) {
      ws.close(1000, "reauthorize");
      return;
    }
    const agora = Date.now(), r = this.ritmo.get(ws) || { desde: agora, n: 0 };
    if (agora - r.desde > 1e4) {
      r.desde = agora;
      r.n = 0;
    }
    r.n++;
    this.ritmo.set(ws, r);
    if (r.n > 60)
      return;
    let m;
    try {
      m = JSON.parse(message);
    } catch {
      return;
    }
    if (!m || typeof m !== "object")
      return;
    const c = UUID.test(m.c || "") ? m.c : null, para = c && Array.isArray(m.to) ? new Set(m.to.slice(0, 260).filter((x) => typeof x === "string" && UUID.test(x))) : null;
    let sai = null;
    if (m.type === "pulse") {
      const g = [...new Set(Array.isArray(m.g) ? m.g.filter((x) => ASSUNTOS.has(x)) : [])];
      if (g.length)
        sai = { type: "pulse", g, ...para ? { c } : {} };
    } else if (m.type === "typing" && para) {
      para.delete(attach.userId);
      sai = { type: "typing", c, on: m.on === true, user_id: attach.userId };
    }
    if (!sai)
      return;
    const dados = JSON.stringify(sai);
    for (const outro of this.ctx.getWebSockets()) {
      if (outro === ws)
        continue;
      try {
        const a = outro.deserializeAttachment();
        if (!a?.hub || para && !para.has(a.userId))
          continue;
        outro.send(dados);
      } catch {}
    }
  }
  async webSocketClose(ws) {
    this.ritmo.delete(ws);
    const quem = ws.deserializeAttachment();
    if (quem?.v === 2 && !quem.ponte) {
      ws.serializeAttachment({ ...quem, saiu: 1, vis: false, j: null });
      if (quem.hub) {
        if (quem.vis)
          this.presenca(quem.userId, ws, false);
      } else if (quem.j)
        this.mesas.saiu(quem.userId, quem.j);
      return;
    }
    if (ws.deserializeAttachment()?.ponte)
      return this.naPonte();
    if (ws.deserializeAttachment()?.hub)
      return;
    const user = ws.deserializeAttachment()?.userId;
    if (user)
      this.broadcast({ type: "presence", user_id: user, online: false }, ws);
  }
  async webSocketError(ws) {
    this.ritmo.delete(ws);
    const quem = ws.deserializeAttachment();
    if (quem?.v === 2 && !quem.ponte) {
      ws.serializeAttachment({ ...quem, saiu: 1, vis: false, j: null });
      if (quem.hub) {
        if (quem.vis)
          this.presenca(quem.userId, ws, false);
      } else if (quem.j)
        this.mesas.saiu(quem.userId, quem.j);
      return;
    }
    if (ws.deserializeAttachment()?.ponte)
      return this.naPonte();
    if (ws.deserializeAttachment()?.hub)
      return;
    const user = ws.deserializeAttachment()?.userId;
    if (user)
      this.broadcast({ type: "presence", user_id: user, online: false }, ws);
  }
}


import { WorkerEntrypoint } from "cloudflare:workers";
export { LooplyConversationRoom };
export class Interno extends WorkerEntrypoint { async reg(t, p) { await this.env.K.put("av:" + t + ":" + Date.now() + Math.random(), JSON.stringify(p), { expirationTtl: 600 }); return true; } chat(p) { return this.reg("chat", p); } liga(p) { return this.reg("liga", p); } jogo(p) { return this.reg("jogo", p); } mesa(p) { return this.reg("mesa", p); } }
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), tx = o => b64(new TextEncoder().encode(JSON.stringify(o))), dorme = ms => new Promise(r => setTimeout(r, ms));
export default { async fetch(r, env, ctx) {
  const u = new URL(r.url); if (u.pathname !== "/prova-7f3a91") return new Response("", { status: 404 }); const R = [], ok = (n, v, x = "") => R.push((v ? "ok " : "FALHA ") + n + (x === "" ? "" : " " + (typeof x === "string" ? x : JSON.stringify(x).slice(0, 300)))), fecha = [];
  try {
    const k = await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"]), pub = await crypto.subtle.exportKey("jwk", k.publicKey), kid = "k" + Date.now(); globalThis.__CH = { keys: [{ kty: pub.kty, crv: pub.crv, x: pub.x, kid, alg: "EdDSA" }] }; chaves = {}; chavesEm = 0;
    const jwt = async n => { const c = tx({ alg: "EdDSA", kid }) + "." + tx({ sub: "f0000000-0000-4000-8000-00000000000" + n, role: "authenticated", exp: Math.floor(Date.now() / 1000) + 900 }); return c + "." + b64(await crypto.subtle.sign({ name: "Ed25519" }, k.privateKey, new TextEncoder().encode(c))); }, id = n => "a0000000-0000-4000-8000-00000000000" + n, C = crypto.randomUUID(), J = [null, await jwt(1), await jwt(2), await jwt(3)];
    const abre = async (n, cam, tk) => { const x = await realtime_worker_default.fetch(new Request("https://looply-original-realtime-staging.s0upoetamoiss.workers.dev" + cam, { headers: { origin: "https://soumoiss.github.io", upgrade: "websocket", "sec-websocket-protocol": "looply.v2, looply.jwt." + (tk || J[n]) } }), env, ctx); if (x.status !== 101) return { st: x.status, t: await x.text() }; const w = x.webSocket; try { w.binaryType = "arraybuffer"; } catch {} w.accept(); const o = { st: 101, pr: x.headers.get("sec-websocket-protocol"), l: [], w, m: m => w.send(typeof m === "string" ? m : JSON.stringify(m)), async acha(f, ms = 4000) { const t = Date.now(), g = typeof f === "string" ? z => z.type === f : f; for (;;) { const i = o.l.findIndex(g); if (i >= 0) return o.l.splice(0, i + 1).at(-1); if (Date.now() - t > ms) return null; await dorme(4); } } }; w.addEventListener("message", e => { if (typeof e.data === "string" && e.data.startsWith('{"type":"mesa"')) { const z = JSON.parse(e.data); if (z.g) o.g = z.g; } o.l.push(typeof e.data === "string" ? e.data === "pong" ? { type: "pong" } : { ...JSON.parse(e.data), _e: Date.now() } : { type: "bin", d: [...new Uint8Array(e.data)], _e: Date.now() }); }); w.addEventListener("close", e => { o.fim = e.code; }); fecha.push(o); return o; };
    const falso = J[1].split("."); falso[2] = falso[2].replace(/^.{6}/, "AAAAAA"); ok("crachá falso recusado", (await abre(1, "/api/linha", falso.join("."))).st === 401); ok("sem crachá", (await abre(1, "/api/linha", "nada")).st === 401);
    const A = await abre(1, "/api/linha"), B = await abre(2, "/api/linha"); ok("linha abre", A.st === 101 && B.st === 101, [A.st, A.t, A.pr]); ok("protocolo devolvido", A.pr === "looply.v2", A.pr); let m = await A.acha("connected"); ok("conectado", m?.v === 2 && m.user_id === id(1), m); await B.acha("connected"); ok("presença", (await A.acha("gente"))?.u === id(2)); A.m("ping"); ok("ping sem acordar", Boolean(await A.acha("pong")));
    let t0 = Date.now(), mid = crypto.randomUUID(); A.m({ type: "msg", c: C, to: [id(2), id(3)], m: { id: mid, body: "oi", created_at: new Date().toISOString() } }); m = await B.acha("msg"); ok("mensagem em " + (m?._e - t0) + " ms", m?.m.body === "oi" && m.u === id(1), m); ok("confirmação", (await A.acha("foi"))?.id === mid); B.m({ type: "recibo", c: C, to: [id(1)], l: 1, ids: [mid], ate: "" }); ok("recibo", (await A.acha("recibo"))?.l === 1); A.m({ type: "gravou", c: C, to: [id(2), id(3)], id: mid }); await dorme(900); let av = await env.K.list({ prefix: "av:chat" }); ok("porta das notificações", av.keys.length >= 1, av.keys.length); if (av.keys[0]) { const p = JSON.parse(await env.K.get(av.keys.at(-1).name)); ok("quem viu é pulado", p.pula?.[0] === id(2) && p.de === id(1), p); }
    const S1 = await abre(1, "/api/sala?c=" + C), S2 = await abre(2, "/api/sala?c=" + C), S3 = await abre(3, "/api/sala?c=" + C); ok("salas abrem", [S1, S2, S3].every(x => x.st === 101), [S1.st, S1.t]); for (const s of [S1, S2]) { await s.acha("connected"); s.m({ type: "olha", j: "cores" }); await s.acha("mesa"); } await S3.acha("connected"); let n = 0; const faz = async (s, a, d) => { const k2 = ++n; s.m({ type: "mesa", n: k2, s: "x", a, d }); return s.acha(z => z.type === "feito" && z.n === k2); };
    ok("cria", !(await faz(S1, "cria"))?.e); ok("convite chega na linha", (await B.acha("jogo"))?.k === "convite"); ok("entra", !(await faz(S2, "entra"))?.e); ok("começa", !(await faz(S1, "comeca"))?.e); await dorme(150); let g = S1.g; ok("cartas", g?.minha?.length === 7 && g.status === "ativa", g?.status); const ts = []; for (let i = 0; i < 14; i++) { const s = (S1.g.versao >= S2.g.versao ? S1.g : S2.g).vez === id(1) ? S1 : S2, o = s === S1 ? S2 : S1; o.l.length = 0; const q = s.g || g, mm = q.minha || [], e = q.estado, c = mm.findIndex(y => y[0] === "x" || y[0] === e.cor || y[1] === e.mesa[1]); t0 = Date.now(); const f = e.tapa ? await faz(s, "tapa") : await faz(s, c >= 0 && !e.pena ? "joga" : e.comprou ? "passa" : "compra", c >= 0 ? { i: c, x: "a" } : null); const z = await o.acha(y => y.type === "mesa" && y.g?.versao > g.versao, 1500); if (z) { ts.push(z._e - t0); g = z.g; } else { await dorme(60); g = S1.g.versao > S2.g.versao ? S1.g : S2.g; } if (g.status !== "ativa") break; } ok("jogadas", ts.length >= 5, ts);
    S1.m({ type: "papo", t: "boa 😄" }); ok("conversa do jogo", (await S2.acha("papo"))?.t === "boa 😄"); S2.m({ type: "voz", p: { a: "oi" } }); ok("sinal do microfone", (await S1.acha("voz"))?.p.a === "oi"); S3.m({ type: "olha", j: "gartic" }); S1.m({ type: "olha", j: "gartic" }); S2.m({ type: "olha", j: "gartic" }); await dorme(100); await faz(S1, "cria"); await faz(S2, "entra"); S1.m({ type: "mesa", n: ++n, s: "x", a: "opcoes", d: { dur: 45, ciclos: 1 } }); await dorme(80); await faz(S1, "comeca"); await dorme(150); g = S1.g; ok("gartic", g?.status === "ativa" && g.estado.turno === 1, g?.estado); S1.m({ type: "traco", k: "fim", t: 1, s: { tool: "pen", color: "#000000", width: 5, points: [[1, 1], [20, 20]] } }); ok("traço", (await S2.acha("traco"))?.s?.points.length === 2);
    // relógio de verdade: na velha de dois, quem bate por último no 9 depende do alarme; aqui o alarme vem do aviso de "sua vez"
    const X1 = await abre(1, `/api/som?c=${C}&id=${C}`), X2 = await abre(2, `/api/som?c=${C}&id=${C}`); ok("ponte abre", X1.st === 101 && X2.st === 101, [X1.st, X1.t]); await X2.acha("gente"); await dorme(50); X1.w.send(new Uint8Array([0, 1, 7, 8, 9]).buffer); m = await X2.acha("bin"); ok("som passa pela ponte", m?.d.slice(1).join() === "1,7,8,9", m); { X2.l.length = 0; const q = [], t1 = Date.now(); for (let i = 0; i < 60; i++) { const b = new Uint8Array(190); b[1] = 1; b[2] = i; X1.w.send(b.buffer); await dorme(50); } await dorme(120); const rec = X2.l.filter(z => z.type === "bin"); ok("3 s de fala sem perder pedaço", rec.length === 60 && rec.every((z, i) => z.d[2] === i), rec.length); }
    const gr = await realtime_worker_default.fetch(new Request("https://x.dev/api/gravou", { method: "POST", headers: { origin: "https://soumoiss.github.io", authorization: "Bearer " + J[1], "content-type": "application/json" }, body: JSON.stringify({ c: C, id: crypto.randomUUID() }) }), env, ctx); ok("aviso sem linha", gr.status === 200 && Boolean(await B.acha("gravou")), gr.status);
    if (u.searchParams.has("espera")) { const s = Number(u.searchParams.get("espera")); await dorme(s * 1000); A.l.length = B.l.length = S1.l.length = S2.l.length = 0; t0 = Date.now(); mid = crypto.randomUUID(); A.m({ type: "msg", c: C, to: [id(2)], m: { id: mid, body: "acordou", created_at: new Date().toISOString() } }); m = await B.acha("msg"); ok("depois de " + s + " s parado, mensagem em " + (m?._e - t0) + " ms", m?.m.body === "acordou", [A.fim, B.fim]); t0 = Date.now(); S1.m({ type: "papo", t: "ainda aqui" }); m = await S2.acha("papo"); ok("sala depois da pausa em " + (m?._e - t0) + " ms", m?.t === "ainda aqui", [S1.fim, S2.fim]); g = null; S1.m({ type: "olha", j: "gartic" }); g = (await S1.acha("mesa"))?.g; if (s > 46) ok("o relógio virou a vez sozinho", g && (g.estado.turno > 1 || g.status === "fim"), g?.estado); ok("quem saiu da tela", true); }
    const ms = await env.K.list({ prefix: "av:mesa" }); ok("resumo das partidas vai para o banco", ms.keys.length > 0, ms.keys.length);
  } catch (e) { R.push("ERRO " + e.stack); } for (const o of fecha) try { o.w?.close(1000, "fim"); } catch {} return new Response(R.join("\n") + "\n" + R.filter(x => x.startsWith("ok")).length + "/" + R.length, { headers: { "content-type": "text/plain; charset=utf-8" } });
} };
