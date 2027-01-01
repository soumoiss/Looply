// Abertura: a logomarca gira e fecha o anel, a palavra é desenhada à caneta, gotas de vidro escorrem, juntam-se sobre a marca e abrem o aplicativo.
// Ao fundo passam as fotos da galera, no tom do tema; as gotas entortam as fotos como vidro de verdade.
import { fotos } from "./galera.js";
const VS = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";
const FS = `precision highp float;uniform vec2 R;uniform float T,A,dpr;uniform sampler2D W;uniform vec3 B,I,J;uniform vec4 D[7];uniform vec2 S,C;uniform vec4 M;uniform vec2 K;uniform sampler2D G;uniform vec2 Q;
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float sd(vec2 p){float d=1e5;for(int i=0;i<7;i++){vec2 q=p-D[i].xy;q.y*=1.-D[i].w*.35;d=smin(d,length(q)-D[i].z,R.x*.075);}return d;}
vec3 bg(vec2 p){vec2 u=p/R;float g=.5+.5*sin(u.x*3.+u.y*2.+T*.7);vec3 c=mix(B,mix(B,J,.16),g*smoothstep(1.1,.0,distance(u,vec2(.5,.45))));
 if(Q.y>.002){vec2 q=p-R*.5;q=vec2(.9928*q.x-.1197*q.y,.1197*q.x+.9928*q.y)/Q.x;float n=mod(floor(q.x*4.+.5),2.)*2.-1.;vec4 f=texture2D(G,vec2(q.x+.125,-q.y+n*T*.03));float l=dot(f.rgb,vec3(.3,.59,.11));vec3 m=mix(B*.42,mix(B,vec3(1.),.58),l);c=mix(c,m,f.a*Q.y*(.42+.38*smoothstep(.1,.62,distance(u,vec2(.5)))));}
 return c;}
float arc(vec2 q,float r,float w){return (q.x>0.&&q.y>0.?abs(length(q)-r):min(length(q-vec2(0.,r)),length(q-vec2(r,0.))))-w;}
float mark(vec2 p){vec2 v=(p-M.xy)/M.z;float l=length(v);if(l>1.2)return 0.;float e=1.2*dpr/M.z,c=cos(M.w),s=sin(M.w);vec2 q=vec2(c*v.x-s*v.y,s*v.x+c*v.y);
 float f=fract(atan(q.x,q.y)/6.28318),h=K.x*6.28318;vec2 n=vec2(sin(h),cos(h))*.92;float d=f<K.x?abs(l-.92)-.08:min(length(q-n),length(q-vec2(0.,.92)))-.08;float a=K.x>0.?smoothstep(e,-e,d):0.;
 float g=smoothstep(e,-e,arc(q,.48*K.y,.05));g=max(g,.45*smoothstep(e,-e,arc(vec2(q.x,-q.y),.48*K.y,.05)));return max(a,g*K.y);}
vec3 ink(vec2 p,vec3 c){vec2 u=(p-C)/(vec2(1.,-.36)*S.x)+.5;float a=0.;if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.)a=texture2D(W,u).a;return mix(c,I,max(a,mark(p)));}
vec3 scene(vec2 p){return ink(p,bg(p));}
void main(){vec2 p=gl_FragCoord.xy;float d=sd(p),e=1.5*dpr;vec3 c=scene(p);float inside=smoothstep(e,-e,d);
 vec3 sh=c*(1.-.16*exp(-max(d-0.,0.)/(16.*dpr)));c=mix(sh,c,inside);float al=1.;
 if(d<e){float h=2.*dpr;vec2 n=vec2(sd(p+vec2(h,0.))-sd(p-vec2(h,0.)),sd(p+vec2(0.,h))-sd(p-vec2(0.,h)));n=n/max(length(n),1e-4);
  float w=R.x*.085,t=clamp(-d/w,0.,1.),z=sqrt(max(0.,1.-(1.-t)*(1.-t))),b=1.-z;vec2 o=-n*b*b*w*1.9;
  vec3 r;r.r=scene(p+o*1.10).r;r.g=scene(p+o).g;r.b=scene(p+o*.90).b;
  float l=dot(n,normalize(vec2(-.55,.83))),rim=pow(1.-t,3.);r+=rim*(pow(max(l,0.),2.)*.95+pow(max(-l,0.),3.)*.45);r+=.05*(1.-t);
  float ring=smoothstep(3.2*dpr,0.,abs(d+1.4*dpr))*(.35+.65*abs(l));r=mix(r,vec3(1.),ring*.75);
  al=1.-A*smoothstep(0.,.55,t);c=mix(c,r,inside);al=mix(1.,al,inside);}
 gl_FragColor=vec4(c*al,al);}`;
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), seg = (t, a, b) => cl((t - a) / (b - a)), io = x => x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2, out = x => 1 - (1 - x) ** 3, back = x => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;
const rgb = h => { const c = getComputedStyle(document.documentElement).getPropertyValue(h).trim(); return [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255); };

export async function splash(el, pronto) {
  const app = document.getElementById("app"), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fim = () => { el.remove(); app.style.transform = ""; app.style.transition = ""; };
  try { await Promise.race([document.fonts.load('700 200px "Cabin Sketch"'), new Promise(r => setTimeout(r, 1500))]); } catch {}
  const cv = el.querySelector("canvas"), gl = !calm && cv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) { el.classList.add("simples"); await Promise.all([pronto, new Promise(r => setTimeout(r, 1500))]); await el.animate([{ opacity: 1 }, { opacity: 0 }], 260).finished; return fim(); }
  const dpr = Math.min(devicePixelRatio || 1, 2), W = cv.width = Math.round(innerWidth * dpr), H = cv.height = Math.round(innerHeight * dpr);
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; };
  const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = n => gl.getUniformLocation(pr, n), u = { T: U("T"), A: U("A"), D: U("D[0]"), M: U("M"), K: U("K"), Q: U("Q") }, larg = Math.min(W * .9, 620 * dpr, H * .82), uni = larg / .9, raio = larg * .235, my = H / 2 + larg * .215;
  gl.uniform2f(U("R"), W, H); gl.uniform1f(U("dpr"), dpr); gl.uniform2f(U("S"), larg, larg); gl.uniform2f(U("C"), W / 2, H / 2 - larg * .225); gl.uniform3fv(U("B"), rgb("--ac")); gl.uniform3fv(U("J"), rgb("--ac2")); const claro = getComputedStyle(document.documentElement).getPropertyValue("--on").trim() === "#ffffff"; gl.uniform3fv(U("I"), claro ? [1, 1, 1] : [.04, .04, .05]);
  // palavra: contorno desenhado letra a letra e, depois, o hachurado
  const tw = 1200, th = 432, tela = Object.assign(document.createElement("canvas"), { width: tw, height: th }), g = tela.getContext("2d"), hach = Object.assign(document.createElement("canvas"), { width: tw, height: th }), k = hach.getContext("2d");
  const F = '700 372px "Cabin Sketch"', L = [..."Looply"]; for (const q of [g, k]) { q.font = F; q.textBaseline = "alphabetic"; q.lineJoin = q.lineCap = "round"; } const larguras = L.map(c => g.measureText(c).width), total = larguras.reduce((a, b) => a + b), xs = larguras.map((_, i) => (tw - total) / 2 + larguras.slice(0, i).reduce((a, b) => a + b, 0)), base = 292;
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
  // parede de fotos: 4 colunas que passam em sentidos alternados
  let parede = 0; const muro = Math.min(W * .345, 200 * dpr) * 4, mural = lista => Promise.all(lista.slice(0, 12).map(s => { const i = new Image(); i.src = s; return i.decode().then(() => i, () => null); })).then(l => {
    l = l.filter(Boolean); if (!l.length) return; const c = Object.assign(document.createElement("canvas"), { width: 1024, height: 1024 }), x = c.getContext("2d"); for (let n = 0; n < 12; n++) { const i = l[n % l.length], e = Math.max(244 / i.width, 329 / i.height), a = (n % 4) * 256 + 6, b = Math.floor(n / 4) * 1024 / 3 + 6; x.save(); x.beginPath(); x.roundRect ? x.roundRect(a, b, 244, 329, 34) : x.rect(a, b, 244, 329); x.clip(); x.drawImage(i, a + 122 - i.width * e / 2, b + 164 - i.height * e / 2, i.width * e, i.height * e); x.restore(); }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, a, b); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.uniform1i(U("G"), 1); gl.activeTexture(gl.TEXTURE0); parede = 1;
  }).catch(e => console.warn(e));
  // primeira vez neste aparelho: as fotos ainda estão chegando e entram assim que houver seis
  let falta = !fotos().length, veio = 0; const chegou = e => { if (!falta || !el.isConnected) return; const l = fotos(); if (l.length >= 6 || e.detail?.fim) { falta = false; if (l.length) mural(l); } }; if (falta) addEventListener("looply:galera", chegou); else mural(fotos());
  let mostra = 0, pronta = false; const palavra = t => { if (pronta) return; g.clearRect(0, 0, tw, th); k.globalCompositeOperation = "source-over"; k.clearRect(0, 0, tw, th); g.strokeStyle = g.fillStyle = k.fillStyle = k.strokeStyle = "#fff";
    const h = seg(t, .72, 1.75); L.forEach((c, i) => { const q = io(seg(t, .1 + i * .1, .95 + i * .13)); if (!q) return; g.save(); g.lineWidth = 5; g.globalAlpha = 1 - .85 * h; g.setLineDash([1650 * q, 4000]); g.strokeText(c, xs[i], base); g.restore(); });
    if (h) { L.forEach((c, i) => k.fillText(c, xs[i], base)); if (h < 1) { k.globalCompositeOperation = "destination-in"; k.lineWidth = 74; k.beginPath(); const n = 34, m = h * n; for (let i = 0; i <= m; i++) { const x = (tw - total) / 2 - 40 + (total + 80) * i / n; k.lineTo(x + 40, i % 2 ? 20 : th - 20); } k.stroke(); } g.drawImage(hach, 0, 0); if (h === 1) pronta = true; }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tela); };
  const gotas = [[.2, 1.18, .1, 1.1, .3, .52], [.78, 1.25, .13, 1.22, .66, .47], [.45, 1.3, .085, 1.36, .47, .55], [1.2, .62, .1, 1.3, .7, .5], [-.2, .4, .12, 1.42, .33, .49], [.62, -.2, .09, 1.5, .55, .46]];
  const quadro = (t, x) => { palavra(t); const arr = new Float32Array(28), junta = io(seg(t, 1.95, 2.45)); gotas.forEach(([x0, y0, r, a, x1, y1], i) => { const q = out(seg(t, a, a + .95)), px = x0 + (x1 - x0) * q + Math.sin(t * 2.1 + i * 2) * .012, py = y0 + (y1 - y0) * q + Math.cos(t * 1.8 + i) * .012; arr.set([(px + (.5 - px) * junta) * W, (py + (my / H - py) * junta) * H, r * uni * (seg(t, a, a + .2)) * (1 - .35 * junta), (1 - q) * .9], i * 4); });
    const cresce = seg(t, 2.05, 2.55); arr.set([W / 2, my, uni * (-.12 + .42 * back(cresce) + (x ? (x ** 3) * Math.hypot(W, H) / uni * 1.05 : 0)), 0], 24); gl.uniform4fv(u.D, arr); gl.uniform1f(u.T, t); mostra = parede ? Math.min(1, mostra + .022) : 0; gl.uniform2f(u.Q, muro, io(mostra)); gl.uniform4f(u.M, W / 2, my, raio * (.82 + .18 * back(seg(t, 0, .7))), Math.PI * 2 * (t / 3 - 1.5 * (1 - out(seg(t, 0, 1.7))))); gl.uniform2f(u.K, io(seg(t, .02, 1)), out(seg(t, .55, 1.25))); gl.uniform1f(u.A, cl(x * 1.7)); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  if (window.__splash) { window.__splash = quadro; return new Promise(() => {}); }
  el.classList.add("on"); let livre = false, salto = 0; Promise.resolve(pronto).finally(() => { livre = true; }); el.addEventListener("pointerdown", () => { salto = 1; });
  await new Promise(done => { let t = 0, ant = performance.now(), x = 0; const passo = n => { const dt = Math.min(.05, (n - ant) / 1000); ant = n; t += dt * (salto ? 3.2 : 1); if (parede && !veio) veio = t; if (x || t > 2.62 && livre && !(falta && t < 4.6 && !document.getElementById("auth")) && (veio < 1.4 || t > veio + 1.3)) { if (!x) { el.style.pointerEvents = "none"; app.style.transform = "scale(.93)"; requestAnimationFrame(() => { app.style.transition = "transform .75s cubic-bezier(.2,.9,.25,1)"; app.style.transform = "none"; }); } x += dt / .62; } quadro(t, Math.min(1, x)); if (x < 1) requestAnimationFrame(passo); else done(); }; requestAnimationFrame(passo); });
  removeEventListener("looply:galera", chegou); gl.getExtension("WEBGL_lose_context")?.loseContext(); fim();
}
