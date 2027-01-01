package com.soumoiss.looply

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.app.NotificationManager
import android.content.ClipData
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.drawable.Animatable
import android.graphics.drawable.GradientDrawable
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.PowerManager
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.provider.OpenableColumns
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.ServiceWorkerClient
import android.webkit.ServiceWorkerController
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.core.content.FileProvider
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.google.firebase.messaging.FirebaseMessaging
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.lang.ref.WeakReference
import java.util.UUID
import kotlin.concurrent.thread

/** Looply: o site em tela cheia, com câmera, galeria, microfone, arquivos, notificações e chamadas do aparelho. */
open class Tela : Activity() {
    /** Verdadeiro na janela de compartilhar, que aparece por cima de outro aplicativo. */
    protected open val janela get() = false
    private val comeco get() = if (janela) "$INICIO?janela=1" else INICIO
    private lateinit var raiz: FrameLayout
    private lateinit var web: WebView
    private var cheia: View? = null
    private var arquivos: ValueCallback<Array<Uri>>? = null
    private var tipoCamera: String? = null
    private var fotoUri: Uri? = null
    private var fotoArquivo: File? = null
    private var pedidoWeb: PermissionRequest? = null
    private var pedidoLocal: Pair<String, GeolocationPermissions.Callback>? = null
    private var baixando: File? = null
    private var baixandoSaida: FileOutputStream? = null
    private var recebidos: JSONObject? = null
    private val chegaram = ArrayList<Triple<File, String, String>>()
    private lateinit var espera: LinearLayout
    private lateinit var tentar: TextView
    private var semRede = false
    private var emLigacao = false
    private var esperaRede: ConnectivityManager.NetworkCallback? = null
    private var topo = 0
    private var base = 0

    override fun onCreate(salvo: Bundle?) {
        super.onCreate(salvo)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        if (Build.VERSION.SDK_INT >= 29) window.isNavigationBarContrastEnforced = false
        raiz = FrameLayout(this)
        raiz.setBackgroundColor(if (janela) Color.argb(92, 0, 0, 0) else getColor(R.color.tinta))
        setContentView(raiz)
        montarEspera()
        ViewCompat.setOnApplyWindowInsetsListener(raiz) { _, i ->
            val barras = i.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val teclado = i.getInsets(WindowInsetsCompat.Type.ime()).bottom
            val d = resources.displayMetrics.density
            topo = Math.round(barras.top / d)
            base = if (teclado > 0) 0 else Math.round(barras.bottom / d)
            raiz.setPadding(barras.left, 0, barras.right, teclado)
            margens()
            WindowInsetsCompat.CONSUMED
        }
        if (Build.VERSION.SDK_INT >= 33) {
            onBackInvokedDispatcher.registerOnBackInvokedCallback(0) { voltar() }
        }
        // no emulador, a prova automática conversa com a página
        if (Build.FINGERPRINT.contains("sdk") || Build.HARDWARE.contains("ranchu")) WebView.setWebContentsDebuggingEnabled(true)
        criar()
        // arquivos recebidos não passam pelo service worker, mas ele também sabe entregá-los
        ServiceWorkerController.getInstance().setServiceWorkerClient(object : ServiceWorkerClient() {
            override fun shouldInterceptRequest(r: WebResourceRequest) = recebido(r.url)
        })
        if (janela) web.loadUrl(comeco) else if (salvo == null || web.restoreState(salvo) == null) web.loadUrl(destino(intent) ?: INICIO)
        if (salvo == null || janela) chegou(intent)
        if (!janela) atual = WeakReference(this)
    }

    override fun onNewIntent(i: Intent) {
        super.onNewIntent(i)
        setIntent(i)
        destino(i)?.let { web.loadUrl(it) }
        chegou(i)
    }

    /** Um endereço do próprio Looply aberto de fora ou a tela pedida por uma notificação. */
    private fun destino(i: Intent?): String? {
        if (i == null) return null
        val rota = i.getStringExtra(ROTA)
        if (rota == null) return i.takeIf { it.action == Intent.ACTION_VIEW }?.dataString?.takeIf { it.startsWith(INICIO) }
        i.removeExtra(ROTA)
        if (!ROTAS.matches(rota)) return null
        if (rota.endsWith("/atende") || rota.endsWith("/recusa")) {
            // só atende ou recusa uma chamada que tocou de verdade neste aparelho
            val c = rota.removePrefix("#/c/").substringBefore("/")
            val p = getSharedPreferences(APARELHO, MODE_PRIVATE)
            if (p.getString("pending_incoming_call", null) != c || System.currentTimeMillis() - p.getLong("pending_incoming_call_at", 0) !in 0..LooplyMessagingService.TOCA + 15_000L) return null
            p.edit().remove("pending_incoming_call").remove("pending_incoming_call_at").apply()
            getSystemService(NotificationManager::class.java).cancel(c.hashCode())
        }
        return INICIO + rota
    }

    // ---------- a logomarca gira enquanto o Looply abre ----------
    private fun montarEspera() {
        val d = resources.displayMetrics.density
        val logo = ImageView(this).apply { setImageResource(R.drawable.marca_giratoria); contentDescription = "Looply" }
        tentar = TextView(this).apply {
            text = "Tentar de novo"; textSize = 16f; setTextColor(getColor(R.color.tinta)); gravity = Gravity.CENTER; visibility = View.INVISIBLE
            background = GradientDrawable().apply { setColor(Color.WHITE); cornerRadius = 99 * d }
            setPadding((28 * d).toInt(), (14 * d).toInt(), (28 * d).toInt(), (14 * d).toInt()); setOnClickListener { deNovo() }
        }
        val lado = ((if (janela) 96 else 228) * d).toInt()
        espera = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER
            if (janela) { setPadding(0, (34 * d).toInt(), 0, (54 * d).toInt()); background = GradientDrawable().apply { setColor(getColor(R.color.tinta)); cornerRadii = floatArrayOf(34 * d, 34 * d, 34 * d, 34 * d, 0f, 0f, 0f, 0f) } }
            addView(logo, LinearLayout.LayoutParams(lado, lado)); addView(tentar, LinearLayout.LayoutParams(-2, -2))
        }
        raiz.addView(espera, if (janela) FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM) else FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        (logo.drawable as? Animatable)?.start()
    }

    // ---------- conteúdo compartilhado por outros aplicativos ----------
    @Suppress("DEPRECATION")
    private fun chegou(i: Intent?) {
        val varios = i?.action == Intent.ACTION_SEND_MULTIPLE
        if (i == null || (i.action != Intent.ACTION_SEND && !varios)) return
        val uris = LinkedHashSet<Uri>()
        if (varios) i.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)?.let { uris += it } else i.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)?.let { uris += it }
        i.clipData?.let { c -> for (n in 0 until c.itemCount) c.getItemAt(n).uri?.let { uris += it } }
        val texto = listOfNotNull(i.getStringExtra(Intent.EXTRA_SUBJECT), i.getStringExtra(Intent.EXTRA_TEXT)).distinct().filter { it.isNotBlank() }
            .let { l -> if (l.size == 2 && l[1].contains(l[0])) l[1] else l.joinToString("\n") }
        val tipo = i.type.orEmpty()
        if (!janela) i.action = Intent.ACTION_MAIN // girar a tela ou voltar não repete o recebimento
        thread {
            val pasta = File(cacheDir, "recebido").apply { deleteRecursively(); mkdirs() }
            val lista = JSONArray()
            val novos = ArrayList<Triple<File, String, String>>()
            // só conteúdo de outros aplicativos, nunca arquivos internos do Looply
            for (u in uris.filter { it.scheme == "content" && it.authority != "$packageName.fileprovider" }.take(10)) try {
                var nome = "arquivo"
                contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c -> if (c.moveToFirst()) c.getString(0)?.let { nome = it } }
                val t = contentResolver.getType(u) ?: tipo
                val f = File(pasta, "${novos.size}")
                contentResolver.openInputStream(u)?.use { e -> FileOutputStream(f).use { e.copyTo(it) } }
                if (f.length() > 0) { lista.put(JSONObject().put("n", novos.size).put("nome", nome).put("tipo", t)); novos += Triple(f, nome, t) }
            } catch (_: Exception) {}
            runOnUiThread {
                if (lista.length() == 0 && texto.isBlank()) return@runOnUiThread
                chegaram.clear(); chegaram += novos
                recebidos = JSONObject().put("t", "recebidos").put("texto", texto).put("arquivos", lista)
                web.evaluateJavascript("dispatchEvent(new Event('looply:recebido'))", null)
            }
        }
    }

    private fun recebido(u: Uri): WebResourceResponse? {
        val s = u.toString()
        if (!s.startsWith(INICIO + "__recebido/")) return null
        val x = u.lastPathSegment?.toIntOrNull()?.let { chegaram.getOrNull(it) }
        val c = mapOf("Cache-Control" to "no-store")
        return if (x == null || !x.first.exists()) WebResourceResponse("text/plain", "utf-8", 404, "Nada aqui", c, "".byteInputStream())
        else WebResourceResponse(x.third.ifBlank { "application/octet-stream" }, null, 200, "OK", c + ("Content-Length" to x.first.length().toString()), FileInputStream(x.first))
    }

    @Suppress("SetJavaScriptEnabled")
    private fun criar() {
        web = WebView(this)
        web.setBackgroundColor(Color.TRANSPARENT)
        web.overScrollMode = View.OVER_SCROLL_NEVER
        web.isVerticalScrollBarEnabled = false
        raiz.addView(web, 0, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            textZoom = 100
            setSupportZoom(false)
            userAgentString = "$userAgentString Looply/${packageManager.getPackageInfo(packageName, 0).versionName} Instala/1"
        }
        // Só o próprio site fala com o aplicativo; vídeos incorporados não têm acesso.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(web, "LooplyApp", setOf(ORIGEM)) { _, m, _, principal, volta ->
                if (principal) try { recado(JSONObject(m.data ?: "{}"), volta) } catch (e: Exception) { aviso("Não foi possível concluir") }
            }
        }
        // a entrada na conta fica no endereço do servidor do Looply: sem isto o Android joga fora e pede a senha de novo
        CookieManager.getInstance().apply { setAcceptCookie(true); setAcceptThirdPartyCookies(web, true) }
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean {
                if (!r.isForMainFrame || r.url.toString().startsWith(INICIO)) return false
                fora(r.url)
                return true
            }
            override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest) = recebido(r.url)
            override fun onPageCommitVisible(v: WebView, u: String) {
                if (!janela) { Som.desliga(this@Tela, "ligacao"); Som.desliga(this@Tela, "voz") }
                margens()
                if (!semRede) { v.visibility = View.VISIBLE; espera.visibility = View.GONE }
            }
            override fun onPageFinished(v: WebView, u: String) {
                margens(); aparelho()
                if (!semRede) { v.visibility = View.VISIBLE; espera.visibility = View.GONE }
            }
            override fun onReceivedError(v: WebView, r: WebResourceRequest, e: WebResourceError) {
                if (r.isForMainFrame) semConexao()
            }
            override fun onReceivedHttpError(v: WebView, r: WebResourceRequest, e: WebResourceResponse) {
                if (r.isForMainFrame && e.statusCode >= 400) semConexao()
            }
            override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean {
                raiz.removeView(v); v.destroy(); criar(); web.loadUrl(comeco)
                return true
            }
        }
        web.webChromeClient = Janela()
    }

    private inner class Janela : WebChromeClient() {
        // Foto e Vídeo do Why Now pedem "capture": abre o aplicativo de câmera do aparelho.
        override fun onShowFileChooser(v: WebView, c: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
            arquivos?.onReceiveValue(null)
            arquivos = c
            val aceita = p.acceptTypes.flatMap { it.split(",") }.map { it.trim().substringBefore(";").lowercase() }
            if (p.isCaptureEnabled && p.mode == FileChooserParams.MODE_OPEN) {
                val tipo = if (aceita.any { it.startsWith("video/") } && aceita.none { it.startsWith("image/") }) "video" else "image"
                if (tem(Manifest.permission.CAMERA)) camera(tipo) else {
                    tipoCamera = tipo
                    requestPermissions(arrayOf(Manifest.permission.CAMERA), PEDE_CAMERA)
                }
                return true
            }
            val tipos = aceita.filter { it.contains("/") }.distinct().toTypedArray()
            val varios = p.mode == FileChooserParams.MODE_OPEN_MULTIPLE
            val escolher = Intent(Intent.ACTION_GET_CONTENT).apply {
                addCategory(Intent.CATEGORY_OPENABLE)
                type = if (tipos.size == 1) tipos[0] else "*/*"
                if (tipos.size > 1) putExtra(Intent.EXTRA_MIME_TYPES, tipos)
                putExtra(Intent.EXTRA_ALLOW_MULTIPLE, varios)
            }
            val fotos = tipos.isNotEmpty() && tipos.all { it.startsWith("image/") || it.startsWith("video/") }
            val opcoes = mutableListOf<Intent>()
            if (fotos && Build.VERSION.SDK_INT >= 33) opcoes += Intent(MediaStore.ACTION_PICK_IMAGES).apply {
                if (tipos.size == 1) type = tipos[0]
                if (varios) putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, 20)
            }
            opcoes += escolher
            for (i in opcoes) try { startActivityForResult(i, VOLTA_ARQUIVO); return true } catch (_: Exception) {}
            entregar(null)
            aviso("Nenhum aplicativo para escolher arquivos")
            return true
        }

        override fun onPermissionRequest(r: PermissionRequest) = runOnUiThread {
            val falta = r.resources.mapNotNull {
                when (it) {
                    PermissionRequest.RESOURCE_VIDEO_CAPTURE -> Manifest.permission.CAMERA
                    PermissionRequest.RESOURCE_AUDIO_CAPTURE -> Manifest.permission.RECORD_AUDIO
                    else -> null
                }
            }
            if (r.origin.toString().trimEnd('/') != ORIGEM || falta.size != r.resources.size) r.deny()
            else if (falta.all { tem(it) }) r.grant(r.resources)
            else { pedidoWeb?.deny(); pedidoWeb = r; requestPermissions(falta.toTypedArray(), PEDE_WEB) }
        }

        override fun onGeolocationPermissionsShowPrompt(o: String, c: GeolocationPermissions.Callback) {
            if (o.trimEnd('/') != ORIGEM) return c.invoke(o, false, false)
            if (tem(Manifest.permission.ACCESS_FINE_LOCATION) || tem(Manifest.permission.ACCESS_COARSE_LOCATION)) return c.invoke(o, true, false)
            pedidoLocal = o to c
            requestPermissions(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION), PEDE_LOCAL)
        }

        override fun onShowCustomView(v: View, c: CustomViewCallback) {
            onHideCustomView(); cheia = v; v.setBackgroundColor(Color.BLACK); raiz.addView(v)
        }
        override fun onHideCustomView() { cheia?.let { raiz.removeView(it) }; cheia = null }
    }

    // ---------- câmera do aparelho, em resolução cheia ----------
    private fun camera(tipo: String) {
        val video = tipo == "video"
        try {
            val pasta = File(cacheDir, "why-now-camera").apply { mkdirs() }
            pasta.listFiles()?.filter { it.lastModified() < System.currentTimeMillis() - 86_400_000 }?.forEach { it.delete() }
            val f = File.createTempFile("why_now_", if (video) ".mp4" else ".jpg", pasta)
            val u = FileProvider.getUriForFile(this, "$packageName.fileprovider", f)
            val i = Intent(if (video) MediaStore.ACTION_VIDEO_CAPTURE else MediaStore.ACTION_IMAGE_CAPTURE).apply {
                putExtra(MediaStore.EXTRA_OUTPUT, u)
                if (video) putExtra(MediaStore.EXTRA_DURATION_LIMIT, 90)
                clipData = ClipData.newUri(contentResolver, "Why Now", u)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
            }
            fotoArquivo = f
            fotoUri = u
            startActivityForResult(i, VOLTA_ARQUIVO)
        } catch (e: Exception) {
            fotoArquivo?.delete(); fotoArquivo = null; fotoUri = null
            entregar(null)
            aviso("Não foi possível abrir a câmera")
        }
    }

    private fun entregar(u: Array<Uri>?) { arquivos?.onReceiveValue(u); arquivos = null }

    @Deprecated("Usado para funcionar em todas as versões do Android")
    override fun onActivityResult(pedido: Int, resultado: Int, dados: Intent?) {
        super.onActivityResult(pedido, resultado, dados)
        if (pedido != VOLTA_ARQUIVO) return
        val u = fotoUri
        val f = fotoArquivo
        fotoUri = null
        fotoArquivo = null
        if (u != null && f != null) {
            if (resultado == RESULT_OK && f.length() > 0) return entregar(arrayOf(u))
            f.delete()
        }
        if (resultado != RESULT_OK || dados == null) return entregar(null)
        val l = linkedSetOf<Uri>()
        dados.data?.let { l += it }
        dados.clipData?.let { c -> for (n in 0 until c.itemCount) c.getItemAt(n).uri?.let { l += it } }
        entregar(l.toTypedArray().takeIf { it.isNotEmpty() })
    }

    override fun onRequestPermissionsResult(pedido: Int, nomes: Array<out String>, r: IntArray) {
        super.onRequestPermissionsResult(pedido, nomes, r)
        val sim = r.isNotEmpty() && r.all { it == PackageManager.PERMISSION_GRANTED }
        when (pedido) {
            PEDE_CAMERA -> { val t = tipoCamera; tipoCamera = null; if (sim && t != null) camera(t) else { entregar(null); bloqueada(nomes) } }
            PEDE_WEB -> { val p = pedidoWeb; pedidoWeb = null; if (sim) p?.grant(p.resources) else { p?.deny(); bloqueada(nomes) } }
            PEDE_LOCAL -> { val p = pedidoLocal; pedidoLocal = null; p?.second?.invoke(p.first, r.any { it == PackageManager.PERMISSION_GRANTED }, false) }
        }
    }

    private fun bloqueada(nomes: Array<out String>) {
        if (nomes.isEmpty() || nomes.any { shouldShowRequestPermissionRationale(it) }) return
        AlertDialog.Builder(this).setTitle(if (nomes.contains(Manifest.permission.CAMERA)) "Câmera bloqueada" else "Microfone bloqueado")
            .setNegativeButton("Agora não", null)
            .setPositiveButton("Liberar") { _, _ -> startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) }.show()
    }

    /** O login vale até a pessoa sair da conta: a cada uso, o prazo volta para mais de um ano. */
    private fun guardarEntrada(): Boolean {
        val c = CookieManager.getInstance()
        var achou = false
        for (p in c.getCookie(CONTAS).orEmpty().split("; ")) if (p.substringBefore("=").endsWith("session_token") && p.substringAfter("=", "").length > 8) {
            achou = true
            c.setCookie(CONTAS, "$p; Path=/; Max-Age=34560000; Secure; HttpOnly; SameSite=None")
        }
        c.flush()
        return achou
    }
    private fun esquecerEntrada() {
        CookieManager.getInstance().removeAllCookies { CookieManager.getInstance().flush() }
        Rostos.apaga(this)
        Cofre.apaga(this)
        runCatching { ShortcutManagerCompat.removeAllDynamicShortcuts(this) }
        getSystemService(NotificationManager::class.java).cancelAll()
    }

    // ---------- permissões que fazem a ligação tocar com o Looply fechado ----------
    private fun estado() = JSONObject().put("t", "estado").put("avisos", androidx.core.app.NotificationManagerCompat.from(this).areNotificationsEnabled())
        .put("tela", Build.VERSION.SDK_INT < 34 || getSystemService(NotificationManager::class.java).canUseFullScreenIntent())
        .put("bateria", getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName)).toString()

    @Suppress("BatteryLife")
    private fun liberar(o: String) {
        val u = Uri.parse("package:$packageName")
        val l = when (o) {
            "tela" -> listOf(Intent("android.settings.MANAGE_APP_USE_FULL_SCREEN_INTENT", u), Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName))
            "bateria" -> listOf(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, u), Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            else -> { if (Build.VERSION.SDK_INT >= 33 && !tem(Manifest.permission.POST_NOTIFICATIONS) && !getPreferences(MODE_PRIVATE).getBoolean("negou", false)) { getPreferences(MODE_PRIVATE).edit().putBoolean("negou", true).apply(); requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), PEDE_AVISOS); return }; listOf(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)) }
        }
        for (i in l) try { startActivity(i); return } catch (_: Exception) {}
    }

    // ---------- recados do site: salvar, compartilhar e cor da barra ----------
    private fun recado(m: JSONObject, volta: JavaScriptReplyProxy) {
        when (m.optString("t")) {
            "recebidos" -> { volta.postMessage((recebidos ?: JSONObject().put("t", "recebidos").put("arquivos", JSONArray())).toString()); recebidos = null }
            // entrou na conta: só agora o Android pergunta sobre as notificações
            "entrou" -> { if (!janela && Build.VERSION.SDK_INT >= 33 && !tem(Manifest.permission.POST_NOTIFICATIONS)) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), PEDE_AVISOS); aparelho()
                // só quando o prazo no aparelho foi mesmo esticado o servidor estica o dele
                volta.postMessage(JSONObject().put("t", "entrada").put("longa", guardarEntrada()).toString()) }
            "saiu" -> esquecerEntrada()
            "guarda" -> Cofre.guarda(this, m.optString("u"), m.optString("p"))
            "entra" -> volta.postMessage(JSONObject().put("t", "entra").put("u", Cofre.le(this)?.optString("u").orEmpty()).put("p", Cofre.le(this)?.optString("p").orEmpty()).toString())
            "estado" -> volta.postMessage(estado())
            "libera" -> liberar(m.optString("o"))
            // baixa o aplicativo novo aqui dentro e entrega ao instalador do Android
            "atualiza" -> if (!janela) Atualiza.comeca(this) { r -> runOnUiThread { runCatching { volta.postMessage(r.put("t", "atualiza").toString()) } } }
            // foto de perfil de alguém, para as notificações e as chamadas
            "rosto" -> Rostos.guarda(this, m.optString("u"), if (m.optString("d").isBlank()) ByteArray(0) else Base64.decode(m.optString("d"), Base64.DEFAULT))
            // a janela de compartilhar terminou; com rota, continua dentro do Looply
            "fecha" -> if (janela) { m.optString("rota").takeIf { it.isNotBlank() }?.let { startActivity(Intent(this, Tela::class.java).setAction(Intent.ACTION_VIEW).putExtra(ROTA, it).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)) }; finish(); semAnimacao() }
            // ajustes de notificação do próprio Android
            "avisos" -> if (Build.VERSION.SDK_INT >= 33 && !tem(Manifest.permission.POST_NOTIFICATIONS) && shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), PEDE_AVISOS) else runCatching { startActivity(Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, packageName)) }
            // conversa aberta: a notificação dela sai da barra
            "lido" -> getSystemService(NotificationManager::class.java).cancel(LooplyMessagingService.numero(m.optString("c")))
            // microfone ligado em um jogo
            "voz" -> { if (m.optBoolean("on")) Som.liga(this, "voz") else Som.desliga(this, "voz") }
            "som" -> volta.postMessage(Som.estado(this).toString())
            "ligacao" -> ligacao(m.optBoolean("on"), m.optString("nome"), m.optBoolean("video"))
            // ícone da tela inicial: o Looply se fecha e o Android troca o ícone na hora
            "icone" -> if (m.optString("n") in Icones.lista) {
                Icones.escolhe(this, m.optString("n"))
                volta.postMessage(JSONObject().put("t", "icone").put("n", m.optString("n")).toString())
                if (m.optBoolean("ja")) raiz.postDelayed({ moveTaskToBack(true); raiz.postDelayed({ runCatching { Icones.aplica(applicationContext) }; finishAndRemoveTask() }, 350) }, 250)
            }
            "barra" -> WindowCompat.getInsetsController(window, raiz).apply {
                isAppearanceLightStatusBars = !m.optBoolean("escura"); isAppearanceLightNavigationBars = !m.optBoolean("escura")
            }
            "compartilhar" -> startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"; putExtra(Intent.EXTRA_TEXT, listOf(m.optString("texto"), m.optString("url")).filter { it.isNotBlank() }.joinToString("\n"))
            }, null))
            "inicio" -> { baixandoSaida?.close(); baixando = File.createTempFile("salvar", null, cacheDir); baixandoSaida = FileOutputStream(baixando) }
            "parte" -> baixandoSaida?.write(Base64.decode(m.getString("d"), Base64.DEFAULT))
            "fim" -> { baixandoSaida?.close(); baixandoSaida = null; baixando?.let { guardar(it, m.getString("nome"), m.optString("tipo")) }; baixando = null }
        }
    }

    private fun guardar(f: File, nome: String, tipo: String) {
        val limpo = nome.replace(Regex("[^\\w. -]"), "_").takeLast(80)
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                val (onde, pasta) = when {
                    tipo.startsWith("image/") -> MediaStore.Images.Media.EXTERNAL_CONTENT_URI to Environment.DIRECTORY_PICTURES
                    tipo.startsWith("video/") -> MediaStore.Video.Media.EXTERNAL_CONTENT_URI to Environment.DIRECTORY_MOVIES
                    else -> MediaStore.Downloads.EXTERNAL_CONTENT_URI to Environment.DIRECTORY_DOWNLOADS
                }
                val u = contentResolver.insert(onde, ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, limpo)
                    if (tipo.isNotBlank()) put(MediaStore.MediaColumns.MIME_TYPE, tipo)
                    put(MediaStore.MediaColumns.RELATIVE_PATH, "$pasta/Looply")
                }) ?: throw IllegalStateException()
                contentResolver.openOutputStream(u)!!.use { s -> f.inputStream().use { it.copyTo(s) } }
            } else {
                val d = File(getExternalFilesDir(null), "Looply").apply { mkdirs() }
                f.copyTo(File(d, limpo), true)
            }
        } finally { f.delete() }
    }

    private fun margens() = web.evaluateJavascript(
        "(function(s){s.setProperty('--st','${topo}px');s.setProperty('--sb','${base}px')})(document.documentElement.style)", null)

    private fun fora(u: Uri) { try { startActivity(Intent(Intent.ACTION_VIEW, u)) } catch (_: Exception) { aviso("Nenhum aplicativo abre este link") } }
    private fun tem(p: String) = checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED
    private fun aviso(t: String) = Toast.makeText(this, t, Toast.LENGTH_LONG).show()

    // ---------- notificações ----------
    /** O endereço deste aparelho para as notificações vai para a página, que o registra na conta de quem entrou. */
    private fun aparelho() {
        if (!web.url.orEmpty().startsWith(INICIO)) return
        FirebaseMessaging.getInstance().token.addOnCompleteListener { t ->
            if (isFinishing || isDestroyed) return@addOnCompleteListener
            val p = getSharedPreferences(APARELHO, MODE_PRIVATE)
            val token = (if (t.isSuccessful) t.result else null)?.takeIf { it.length in 25..4096 } ?: p.getString("last_fcm_token", null)?.takeIf { it.length in 25..4096 } ?: return@addOnCompleteListener
            val id = p.getString("device_id", null) ?: UUID.randomUUID().toString()
            p.edit().putString("last_fcm_token", token).putString("device_id", id).apply()
            val d = JSONObject().put("deviceId", id).put("token", token)
            web.evaluateJavascript("window.__looplyNativeFcmToken=$d;dispatchEvent(new CustomEvent('looply:android-fcm-token',{detail:window.__looplyNativeFcmToken}))", null)
        }
    }

    /** Chegou um aviso com o aplicativo aberto: a própria tela mostra, sem repetir na barra do Android. */
    fun novidade() = runOnUiThread { if (!isFinishing) web.evaluateJavascript("dispatchEvent(new Event('looply:push'))", null) }

    // ---------- chamada em andamento: tela acesa e som mesmo com o aplicativo em segundo plano ----------
    private fun ligacao(on: Boolean, nome: String, video: Boolean) {
        emLigacao = on
        if (on) Som.liga(this, "ligacao") else Som.desliga(this, "ligacao")
        if (on) window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) else window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val i = Intent(this, LigacaoService::class.java).putExtra("nome", nome.take(64)).putExtra("video", video)
        try { if (on && tem(Manifest.permission.RECORD_AUDIO)) androidx.core.content.ContextCompat.startForegroundService(this, i) else if (!on) stopService(i) } catch (_: Exception) {}
    }

    // sem internet, a tela espera e continua sozinha quando a conexão volta
    private fun semConexao() {
        if (semRede || isFinishing) return
        semRede = true
        web.visibility = View.INVISIBLE
        espera.visibility = View.VISIBLE
        tentar.visibility = View.VISIBLE
        val rede = getSystemService(ConnectivityManager::class.java)
        esperaRede = object : ConnectivityManager.NetworkCallback() {
            override fun onCapabilitiesChanged(n: Network, c: NetworkCapabilities) {
                if (c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)) runOnUiThread { deNovo() }
            }
        }
        espera.postDelayed({ if (semRede) esperaRede?.let { try { rede.registerDefaultNetworkCallback(it) } catch (_: Exception) {} } }, 1500)
    }
    private fun deNovo() {
        if (!semRede) return
        semRede = false
        tentar.visibility = View.INVISIBLE
        esperaRede?.let { try { getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(it) } catch (_: Exception) {} }
        esperaRede = null
        web.loadUrl(comeco)
    }

    private fun voltar() {
        if (cheia != null) web.webChromeClient?.onHideCustomView()
        else if (web.canGoBack()) web.goBack()
        else if (janela) { finish(); semAnimacao() }
        else moveTaskToBack(true)
    }
    @Deprecated("Usado antes do Android 13")
    override fun onBackPressed() = voltar()

    override fun onSaveInstanceState(s: Bundle) { super.onSaveInstanceState(s); web.saveState(s) }
    @Suppress("DEPRECATION")
    private fun semAnimacao() = overridePendingTransition(0, 0)

    override fun onResume() {
        super.onResume(); web.onResume()
        if (!janela) { visivel = true; atual = WeakReference(this) }
        aparelho(); web.evaluateJavascript("dispatchEvent(new Event('looply:voltou'))", null)
    }
    override fun onPause() { if (!janela) visivel = false; guardarEntrada(); if (!emLigacao) web.onPause(); super.onPause() }
    override fun onStop() { super.onStop(); if (!janela && !isChangingConfigurations) runCatching { Icones.aplica(applicationContext) } }
    /** Em chamada, os botões de volume mexem na voz da outra pessoa. */
    override fun onKeyDown(k: Int, e: android.view.KeyEvent): Boolean {
        if (Som.ligado && (k == android.view.KeyEvent.KEYCODE_VOLUME_UP || k == android.view.KeyEvent.KEYCODE_VOLUME_DOWN)) { Som.volume(this, k == android.view.KeyEvent.KEYCODE_VOLUME_UP); return true }
        return super.onKeyDown(k, e)
    }
    override fun onDestroy() { if (!janela) { Som.desliga(this, "ligacao"); Som.desliga(this, "voz") }; esperaRede?.let { try { getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(it) } catch (_: Exception) {} }; if (emLigacao) stopService(Intent(this, LigacaoService::class.java)); entregar(null); raiz.removeAllViews(); web.destroy(); super.onDestroy() }

    companion object {
        const val ORIGEM = "https://soumoiss.github.io"
        const val INICIO = "$ORIGEM/Looply/"
        const val ROTA = "looply_route"
        /** Onde fica a entrada na conta. */
        const val CONTAS = "https://ep-fancy-smoke-b7d6t1s6.neonauth.c-13.us-east-1.aws.neon.tech/neondb/auth/"
        const val APARELHO = "looply_android_device"
        private const val ID = "[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}"
        private val ROTAS = Regex("""#/(?:c/$ID(?:/(?:atende|recusa))?|carta/$ID|dedicatoria/$ID|agora(?:/$ID)?|p/$ID|pessoa/$ID|u/$ID|chat|cartas|musica|galeria|atividade)""")
        @Volatile var visivel = false
        var atual: WeakReference<Tela>? = null
        const val VOLTA_ARQUIVO = 1
        const val PEDE_CAMERA = 2
        const val PEDE_WEB = 3
        const val PEDE_LOCAL = 4
        const val PEDE_AVISOS = 5
    }
}
