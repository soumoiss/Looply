"""Abre o aplicativo oficial no emulador: instala por cima do antigo, abre, gira a logomarca, fica sem internet, volta sozinho e mostra uma chamada."""
import base64, json, os, re, subprocess as sp, time, urllib.request, xml.etree.ElementTree as ET
os.makedirs("provas", exist_ok=True); LOG = open("provas/prova.txt", "w"); FALHAS = []
def adb(*a, **k): return sp.run(["adb", *a], capture_output=True, **k).stdout
def sh(c): return adb("shell", c).decode(errors="ignore")
def diz(*a): print(*a, flush=True); print(*a, file=LOG, flush=True)
def foto(n): open(f"provas/{n}.png", "wb").write(adb("exec-out", "screencap", "-p"))
def ok(nome, v, extra=""): diz("ok   " if v else "FALHA", nome, extra); (None if v else FALHAS.append(nome)); return v
def topo(): return re.findall(r"(?:topResumedActivity|mResumedActivity)[^\n]*", sh("dumpsys activity activities"))[:1]
def nos():
    sh("uiautomator dump /sdcard/u.xml"); x = adb("exec-out", "cat", "/sdcard/u.xml").decode(errors="ignore")
    try: return list(ET.fromstring(x[x.index("<?xml"):] if "<?xml" in x else x).iter("node"))
    except Exception: return []
def toca(*t, espera=25, exato=True):
    fim = time.time() + espera
    while time.time() < fim:
        for n in nos():
            s = [n.get("text", ""), n.get("content-desc", ""), n.get("resource-id", "")]
            if any((q == v if exato else q in v) for q in t for v in s if v):
                a, b, c, d = map(int, re.findall(r"\d+", n.get("bounds")))
                if c > a and d > b: sh(f"input tap {(a+c)//2} {(b+d)//2}"); return True
        time.sleep(1.2)
    diz("não achei", t, [n.get("text") or n.get("content-desc") for n in nos() if n.get("text") or n.get("content-desc")][:40]); return False

# a página dentro do aplicativo, pelo depurador do próprio WebView (só existe no emulador)
class Pagina:
    def __init__(s): s.ws = None; s.n = 0; s.erros = []
    def liga(s):
        import websocket
        pid = sh("pidof com.looply.app").split(); adb("forward", "tcp:9333", f"localabstract:webview_devtools_remote_{pid[0]}")
        for _ in range(6):
            try:
                l = [x for x in json.load(urllib.request.urlopen("http://127.0.0.1:9333/json", timeout=5)) if x["type"] == "page" and "/Looply/" in x["url"]]
                if l:
                    s.ws = websocket.create_connection(l[0]["webSocketDebuggerUrl"], timeout=25, suppress_origin=True)
                    for m in ("Runtime.enable", "Log.enable"): s.n += 1; s.ws.send(json.dumps({"id": s.n, "method": m}))
                    return True
            except Exception as e: erro = e
            time.sleep(1.5)
        diz("sem depurador", erro); return False
    def js(s, c):
        for _ in range(2):
            try:
                s.n += 1; s.ws.send(json.dumps({"id": s.n, "method": "Runtime.evaluate", "params": {"expression": c, "awaitPromise": True, "returnByValue": True, "userGesture": False}}))
                while True:
                    r = json.loads(s.ws.recv()); m, q = r.get("method"), r.get("params", {})
                    if m == "Runtime.exceptionThrown": s.erros.append(str(q["exceptionDetails"].get("exception", {}).get("description") or q["exceptionDetails"].get("text"))[:500])
                    elif m == "Log.entryAdded" and q["entry"]["level"] == "error": s.erros.append((q["entry"]["text"] + " " + q["entry"].get("url", ""))[:300])
                    if r.get("id") == s.n: return r["result"].get("result", {}).get("value", r["result"].get("exceptionDetails", {}).get("exception", {}).get("description"))
            except Exception as e:
                diz("religando", str(e)[:80], "em:", c[:70])
                if time.time() > LIMITE or not s.liga(): return None
    def espera(s, c, t=25):
        fim = time.time() + t
        while time.time() < fim:
            v = s.js(c)
            if v and not isinstance(v, str) or isinstance(v, str) and v and not v.startswith(("TypeError", "ReferenceError", "SyntaxError")): return v
            time.sleep(.5)
        return False

P = "com.looply.app"; LIMITE = time.time() + 780
# o emulador acabou de ligar: espera ele sossegar e não deixa avisos de outros aplicativos cobrirem a tela
sh("settings put global hide_error_dialogs 1"); fim = time.time() + 90
while time.time() < fim:
    c = re.findall(r"^\s*([\d.]+)", sh("cat /proc/loadavg"))
    if c and float(c[0]) < 6: break
    time.sleep(5)
diz("carga do emulador", sh("cat /proc/loadavg").strip())
# instala o aplicativo antigo e o novo por cima, como no celular de quem já usa
antigo = [f for f in os.listdir("antes")] if os.path.isdir("antes") else []
if antigo: diz("antigo", sp.run(["adb", "install", f"antes/{antigo[0]}"], capture_output=True, text=True).stdout[-80:])
r = sp.run(["adb", "install", "-r", "Looply.apk"], capture_output=True, text=True); ok("atualiza por cima do aplicativo antigo", "Success" in r.stdout, (r.stdout + r.stderr)[-200:])
sh("logcat -c"); sh("svc wifi enable; svc data enable"); time.sleep(4)
sh(f"am start -n {P}/com.soumoiss.looply.MainActivity"); time.sleep(1.2); foto("1-abrindo"); time.sleep(2.2); foto("2-abertura")
pg = Pagina(); time.sleep(6); ok("página ligada", pg.liga())
ok("tela de entrada", pg.espera("!!document.querySelector('#auth form')", 40)); time.sleep(3); foto("3-entrada")
gira = "(async()=>{const e=document.querySelector('#auth .marca'),a=getComputedStyle(e).transform;await new Promise(r=>setTimeout(r,400));return getComputedStyle(e).transform!==a})()"
ok("logomarca girando", pg.js(gira) is True)
sh("settings put global animator_duration_scale 0; settings put global transition_animation_scale 0; settings put global window_animation_scale 0"); time.sleep(1.5)
ok("gira mesmo com as animações do aparelho desligadas", pg.js(gira) is True, pg.js("matchMedia('(prefers-reduced-motion: reduce)').matches"))
sh("settings put global animator_duration_scale 1; settings put global transition_animation_scale 1; settings put global window_animation_scale 1")
ok("margens da tela", (pg.js("parseInt(getComputedStyle(document.documentElement).getPropertyValue('--st'))") or 0) > 10)
ok("servidor responde", pg.js("fetch('https://ep-fancy-smoke-b7d6t1s6.apirest.c-13.us-east-1.aws.neon.tech/neondb/rest/v1/rpc/v60_username_available',{method:'POST',headers:{'content-type':'application/json'},body:'{\"p_username\":\"looply\"}'}).then(r=>r.status)"))
# senha errada mostra o aviso e não entra
pg.js("window.__t=[];new MutationObserver(l=>l.forEach(m=>m.addedNodes.forEach(n=>n.classList?.contains('toast')&&__t.push(n.textContent)))).observe(document.querySelector('#over'),{childList:true})")
pg.js("(()=>{const f=document.querySelector('#auth form');f.u.value='ninguem.existe';f.p.value='senha-errada-1';f.requestSubmit()})()"); ok("recusa senha errada", "não conferem" in str(pg.espera("__t.join(' | ')", 40)), pg.js("__t.join(' | ')")); foto("4-senha-errada")
diz("pedidos", pg.js("performance.getEntriesByType('resource').filter(x=>/neon/.test(x.name)).map(x=>x.name.split('/').slice(4).join('/')+' '+Math.round(x.duration)+'ms '+x.responseStatus).join(', ')"), pg.erros[-4:])
# sem internet: a marca continua girando e o aplicativo volta sozinho
sh(f"am force-stop {P}"); sh("svc wifi disable; svc data disable"); time.sleep(4); sh(f"am start -n {P}/com.soumoiss.looply.MainActivity"); time.sleep(6); foto("5-sem-internet")
# o botão aparece na página (se ela estava guardada no aparelho) ou na tela de abertura do próprio aplicativo
pg = Pagina(); na_pagina = pg.liga() and pg.espera("!!document.querySelector('[data-a=de-novo]')", 20); na_abertura = not na_pagina and any("Tentar de novo" in (n.get("text") or "") for n in nos()); foto("5b-sem-internet")
ok("sem internet mostra o botão", na_pagina or na_abertura, "página" if na_pagina else "abertura"); sh("svc wifi enable; svc data enable"); time.sleep(12); pg = Pagina(); ok("volta sozinho com a internet", pg.liga() and pg.espera("!!document.querySelector('#auth form')", 40)); foto("6-voltou")
# conteúdo compartilhado por outro aplicativo não derruba nada antes de entrar
sh(f"am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT 'https://youtu.be/dQw4w9WgXcQ' -n {P}/com.soumoiss.looply.MainActivity"); time.sleep(4); ok("compartilhar abre o Looply", any(P in t for t in topo()))
# tela de chamada recebida
diz(sp.run(["adb", "root"], capture_output=True, text=True).stdout.strip()); time.sleep(3); sp.run(["adb", "wait-for-device"])
for _ in range(15):
    if sh("id -u").strip() == "0": break
    time.sleep(1)
diz("usuário", sh("id -u").strip(), sh(f"am start -W -n {P}/com.soumoiss.looply.IncomingCallActivity --es conversationId 11111111-1111-4111-8111-111111111111 --es callerName 'Sofia Mar' --ez video true 2>&1")[-400:]); time.sleep(2); foto("7-chamada"); diz(topo())
ok("tela de chamada", any("IncomingCallActivity" in t for t in topo())); diz("textos", [n.get("text") or n.get("content-desc") for n in nos() if n.get("text") or n.get("content-desc")])
# os dois botões ficam na parte de baixo; se o Android não listar os botões (a tela está sempre em movimento), toca no lugar deles
if not toca("Recusar", espera=6):
    w, h = map(int, re.findall(r"(\d+)x(\d+)", sh("wm size"))[-1]); dpi = int(re.findall(r"(\d+)", sh("wm density"))[-1]) / 160; sh(f"input tap {int(w/2-88*dpi)} {int(h-144*dpi)}")
time.sleep(3); foto("8-depois"); ok("recusar fecha", not any("IncomingCallActivity" in t for t in topo()), topo())
# notificações com o aplicativo fechado: cada assunto chega pelo mesmo caminho do Google e aparece na barra do celular
sh(f"pm grant {P} android.permission.POST_NOTIFICATIONS"); sh("input keyevent KEYCODE_HOME"); time.sleep(2); sh(f"am kill {P}"); U = "11111111-1111-4111-8111-1111111111"
AVISOS = [("message", "Sofia Mar · Sábado", "bora pra praia?", "looply_messages_v2"), ("letter", "Davi Rocha", "Enviou uma carta para você", "looply_letters_v1"), ("story", "Nina Alves", "Publicou um Why Now", "looply_whynow_v1"), ("dedication", "Theo Lins", "Dedicou uma música para você", "looply_music_v1"), ("game", "Gabi Reis", "Chamou você para jogar", "looply_games_v1"), ("follow", "Rafa Nunes", "Começou a seguir você", "looply_activity"), ("like", "Bia Campos", "Curtiu sua publicação", "looply_activity")]
def manda(i, k, t, c, x=""): return sh(f"am broadcast -a com.google.android.c2dm.intent.RECEIVE -n {P}/com.google.firebase.iid.FirebaseInstanceIdReceiver --es google.message_id prova{i}-{int(time.time())} --es kind {k} --es title '{t}' --es body '{c}' --es conversationId {U}{i:02d} --es resourceId {U}{i:02d} {x}")
for i, (k, t, c, canal) in enumerate(AVISOS): manda(i, k, t, c); time.sleep(1.5)
time.sleep(4); barra = sh("dumpsys notification --noredact")
for k, t, c, canal in AVISOS: ok("notificação de " + k, t in barra and canal in barra)
sh("cmd statusbar expand-notifications"); time.sleep(3); foto("9-avisos"); sh("cmd statusbar collapse"); time.sleep(1)
manda(40, "call", "Chamada de vídeo", "Sofia Mar está ligando", "--es callerName 'Sofia Mar · Sábado' --es callMode video"); time.sleep(4); foto("10-chamada-aviso"); ok("chamada com o aplicativo fechado", "looply_calls_v2" in sh("dumpsys notification --noredact"))
log = sh("logcat -d -v brief AndroidRuntime:E *:S"); ok("nenhuma queda", "FATAL EXCEPTION" not in log or P not in log, log[-900:])
diz("erros da página", pg.erros[:10]); diz("falhas:", FALHAS); raise SystemExit(1 if FALHAS else 0)
