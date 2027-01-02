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
        l = nos()
        # o celular virtual às vezes reclama de um aplicativo dele mesmo: fecha o aviso e segue
        if any("isn't responding" in (n.get("text") or "") for n in l) and not any("Wait" == q for q in t):
            for n in l:
                if n.get("text") == "Wait": a, b, c, d = map(int, re.findall(r"\d+", n.get("bounds"))); sh(f"input tap {(a+c)//2} {(b+d)//2}"); time.sleep(2)
            continue
        for n in l:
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

P = "com.looply.app"; LIMITE = time.time() + 1200
sh("settings put global hide_error_dialogs 1"); fim = time.time() + 90
while time.time() < fim:
    c = re.findall(r"^\s*([\d.]+)", sh("cat /proc/loadavg"))
    if c and float(c[0]) < 6: break
    time.sleep(5)
sh("locksettings set-disabled true; input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard"); sh("svc wifi enable; svc data enable"); time.sleep(5)
r = sp.run(["adb", "install", "-r", "Looply.apk"], capture_output=True, text=True); ok("instala", "Success" in r.stdout, (r.stdout + r.stderr)[-200:])
sh(f"pm grant {P} android.permission.POST_NOTIFICATIONS"); sh("logcat -c"); sh(f"monkey -p {P} -c android.intent.category.LAUNCHER 1"); time.sleep(14); foto("1-aberto")
diz(sp.run(["adb", "root"], capture_output=True, text=True).stdout.strip()); time.sleep(3); sp.run(["adb", "wait-for-device"]); time.sleep(3); diz("usuário", sh("id -u").strip())
U, ROSTO = "11111111-1111-4111-8111-1111111111", "22222222-2222-4222-8222-22222222220"
def manda(i, k, t, c, x=""): return sh(f"am broadcast -a com.google.android.c2dm.intent.RECEIVE -n {P}/com.google.firebase.iid.FirebaseInstanceIdReceiver --es google.message_id prova{i}-{int(time.time()*1000)} --es kind {k} --es title '{t}' --es body '{c}' --es conversationId {U}{i:02d} --es resourceId {U}{i:02d} {x}")
def barra(): return sh("dumpsys notification --noredact")
def espera(f, t=35):
    fim = time.time() + t
    while time.time() < fim:
        v = f()
        if v: return v
        time.sleep(1)
    return None
def textos(): return [n.get("text") or n.get("content-desc") for n in nos() if n.get("text") or n.get("content-desc")]
def minhas(): # só as notificações do Looply que estão na barra agora
    b = barra(); i = b.find("Notification List:"); j = b.find("mArchive", i); return "\n".join(x for x in re.split(r"(?=NotificationRecord\()", b[i:j if j > 0 else None]) if f"pkg={P}" in x)
for nome, mata, depois in (("fechado", True, False), ("em segundo plano", False, False), ("morto antes de responder", False, True)):
    sh("cmd notification cancel_all 2>/dev/null"); sh("input keyevent KEYCODE_HOME"); time.sleep(2)
    if mata: sh(f"kill -9 $(pidof {P})"); time.sleep(1.5); diz("processo", sh(f"pidof {P}").strip() or "nenhum")
    else: sh(f"monkey -p {P} -c android.intent.category.LAUNCHER 1"); time.sleep(8); sh("input keyevent KEYCODE_HOME"); time.sleep(3); diz("processo", sh(f"pidof {P}").strip())
    k = 50 if mata else 55 if depois else 60; manda(k, "message", "Sofia Mar", "bora pra praia?", f"--es actorId {ROSTO}0"); manda(k, "message", "Sofia Mar", "saio 8h", f"--es actorId {ROSTO}0")
    ok(f"{nome}: a notificação traz Responder e Marcar como lida", espera(lambda: "Responder" in minhas() and "Marcar como lida" in minhas() and "saio 8h" in minhas(), 20)); ok(f"{nome}: as duas mensagens aparecem", espera(lambda: "bora pra praia?" in minhas(), 5))
    if depois: sh(f"kill -9 $(pidof {P})"); time.sleep(2); diz("processo antes de responder", sh(f"pidof {P}").strip() or "nenhum")
    sh("cmd statusbar expand-notifications"); time.sleep(3); foto(f"2-barra-{k}"); diz(textos()[:40])
    ok(f"{nome}: toca em Responder", toca("Responder", "RESPONDER", "Reply", espera=12)); time.sleep(2.5); foto(f"3-campo-{k}"); sh("input text 'ja%svou'"); time.sleep(1.5); foto(f"4-escrito-{k}")
    if not toca("Send", "Enviar", "com.android.systemui:id/remote_input_send", espera=6): sh("input keyevent 66")
    t0 = time.time(); ok(f"{nome}: a resposta entra na notificação", espera(lambda: "ja vou" in minhas(), 12)); time.sleep(1); foto(f"5-mandando-{k}")
    v = espera(lambda: "Não enviada" in minhas(), 40); ok(f"{nome}: sem conta no aparelho, avisa que não foi e oferece de novo", bool(v) and "Tentar de novo" in minhas(), f"{time.time()-t0:.1f}s"); sh("cmd statusbar expand-notifications"); time.sleep(2); foto(f"6-nao-foi-{k}"); diz(textos()[:40])
    diz("página", [l for l in sh("logcat -d -v brief chromium:V *:S").splitlines() if "responde" in l.lower()][-4:])
    ok(f"{nome}: tentar de novo", toca("Tentar de novo", "TENTAR DE NOVO", espera=10)); time.sleep(1.5); foto(f"7-de-novo-{k}"); v = espera(lambda: "Não enviada" in minhas(), 40); ok(f"{nome}: avisa de novo, sem repetir o texto", bool(v) and minhas().count("ja vou") <= 3, minhas().count("ja vou"))
    sh("cmd statusbar expand-notifications"); time.sleep(2); ok(f"{nome}: marcar como lida tira da barra", toca("Marcar como lida", "MARCAR COMO LIDA", "Mark as read", espera=10) and espera(lambda: "bora pra praia?" not in minhas(), 10) is not None); time.sleep(1); foto(f"8-lida-{k}"); sh("cmd statusbar collapse")
# quem não é conversa continua igual, e o aplicativo abre tocando no aviso
manda(70, "follow", "Rafa Nunes", "Começou a seguir você", f"--es actorId {ROSTO}1"); time.sleep(4); m = minhas(); ok("outros avisos sem Responder", "Rafa Nunes" in m and "Responder" not in m)
manda(71, "message", "Theo Lins", "abre aí", f"--es actorId {ROSTO}2"); time.sleep(3); sh("cmd statusbar expand-notifications"); time.sleep(2.5); ok("tocar no aviso abre o Looply", toca("abre aí", espera=10, exato=False)); time.sleep(6); ok("na frente", any(P in t for t in topo()), topo()); foto("9-abriu")
log = sh("logcat -d -v brief AndroidRuntime:E *:S"); ok("nenhuma queda", "FATAL EXCEPTION" not in log or P not in log, log[-1500:])
anr = sh("logcat -d -v brief ActivityManager:E *:S"); ok("nada travou", f"ANR in {P}" not in anr, anr[-600:]); diz("falhas:", FALHAS); raise SystemExit(1 if FALHAS else 0)
