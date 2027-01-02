package com.soumoiss.looply

import android.annotation.SuppressLint
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.webkit.CookieManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.app.NotificationCompat
import androidx.core.app.Person
import androidx.core.app.RemoteInput
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** Responder ou marcar como lida direto na notificação, sem abrir o Looply. */
class Resposta : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val conversa = i.getStringExtra("c")?.takeIf { ID.matches(it) } ?: return
        val app = c.applicationContext
        val lida = i.action == LIDA
        val texto = if (lida) "" else (RemoteInput.getResultsFromIntent(i)?.getCharSequence(CAMPO)?.toString() ?: i.getStringExtra("t")).orEmpty().trim().take(4000)
        if (!lida && texto.isEmpty()) return
        // a mesma mensagem, mandada de novo, leva o mesmo número: nunca chega duas vezes
        val id = i.getStringExtra("id")?.takeIf { ID.matches(it) } ?: UUID.randomUUID().toString()
        if (lida) LooplyMessagingService.tira(app, conversa) else mostra(app, conversa, texto, null)
        val solta = goAsync()
        Carteiro.leva(app, JSONObject().put("id", id).put("c", conversa).put("t", texto)) { foi ->
            if (!lida) { if (foi) LooplyMessagingService.tira(app, conversa) else mostra(app, conversa, texto, id) }
            runCatching { solta.finish() }
        }
    }

    /** A resposta entra na própria notificação, como "Você". Se não foi, o aviso diz e dá para tentar de novo. */
    private fun mostra(c: Context, conversa: String, texto: String, falhou: String?) {
        val m = c.getSystemService(NotificationManager::class.java)
        val numero = LooplyMessagingService.numero(conversa)
        val antes = m.activeNotifications.firstOrNull { it.id == numero }?.notification ?: return
        val era = NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(antes) ?: return
        val estilo = NotificationCompat.MessagingStyle(era.user).setConversationTitle(era.conversationTitle).setGroupConversation(era.isGroupConversation)
        val nao = "Não enviada: $texto"
        for (x in era.messages) if (x.person != null || x.text?.toString() != texto && x.text?.toString() != nao) estilo.addMessage(x)
        estilo.addMessage(if (falhou == null) texto else nao, System.currentTimeMillis(), null as Person?)
        val n = NotificationCompat.Builder(c, antes).clearActions().setStyle(estilo).setOnlyAlertOnce(true)
        if (falhou != null) n.addAction(NotificationCompat.Action.Builder(0, "Tentar de novo", pedido(c, DENOVO, conversa, PendingIntent.FLAG_IMMUTABLE) { putExtra("t", texto).putExtra("id", falhou) }).setShowsUserInterface(false).build())
        acoes(c, n, conversa)
        runCatching { m.notify(numero, n.build()) }
    }

    companion object {
        private const val RESPONDE = "com.looply.app.RESPONDE"
        private const val DENOVO = "com.looply.app.RESPONDE_DE_NOVO"
        private const val LIDA = "com.looply.app.LIDA"
        private const val CAMPO = "resposta"
        private val ID = Regex("[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}")

        /** Os botões de cada conversa na barra do celular. */
        fun acoes(c: Context, n: NotificationCompat.Builder, conversa: String) {
            // o texto digitado só entra num pedido que o Android possa completar; ele é fechado neste aplicativo
            val completa = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
            n.addAction(NotificationCompat.Action.Builder(0, "Responder", pedido(c, RESPONDE, conversa, completa))
                .addRemoteInput(RemoteInput.Builder(CAMPO).setLabel("Mensagem").build()).setAllowGeneratedReplies(true)
                .setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_REPLY).setShowsUserInterface(false).build())
            n.addAction(NotificationCompat.Action.Builder(0, "Marcar como lida", pedido(c, LIDA, conversa, PendingIntent.FLAG_IMMUTABLE))
                .setSemanticAction(NotificationCompat.Action.SEMANTIC_ACTION_MARK_AS_READ).setShowsUserInterface(false).build())
        }

        private fun pedido(c: Context, acao: String, conversa: String, tipo: Int, mais: Intent.() -> Unit = {}) =
            PendingIntent.getBroadcast(c, (acao + conversa).hashCode(), Intent(c, Resposta::class.java).setAction(acao).putExtra("c", conversa).apply(mais), PendingIntent.FLAG_UPDATE_CURRENT or tipo)
    }
}

/** Leva as respostas: uma página pequena do próprio site, sem nada na tela, usa a conta que já está no aparelho e grava a mensagem como qualquer outra. */
private object Carteiro {
    private const val PACIENCIA = 28_000L
    private val mao = Handler(Looper.getMainLooper())
    private val fila = LinkedHashMap<String, Pair<JSONObject, (Boolean) -> Unit>>()
    private var web: WebView? = null

    fun leva(c: Context, p: JSONObject, fim: (Boolean) -> Unit) {
        mao.post {
            val id = p.getString("id")
            fila[id] = p to fim
            mao.postDelayed({ acaba(id, false) }, PACIENCIA)
            if (web == null) abre(c)
        }
    }

    private fun acaba(id: String, foi: Boolean) {
        fila.remove(id)?.second?.invoke(foi)
        if (fila.isEmpty()) mao.postDelayed({ if (fila.isEmpty()) fecha() }, 2500)
    }

    private fun desiste() { for (id in fila.keys.toList()) acaba(id, false); fecha() }
    private fun fecha() { val w = web ?: return; web = null; runCatching { w.stopLoading(); w.destroy() } }

    @SuppressLint("SetJavaScriptEnabled")
    private fun abre(c: Context) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return desiste()
        val w = try { WebView(c) } catch (_: Exception) { return desiste() }
        web = w
        w.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            userAgentString = "$userAgentString Looply/${c.packageManager.getPackageInfo(c.packageName, 0).versionName} Instala/1"
        }
        CookieManager.getInstance().apply { setAcceptCookie(true); setAcceptThirdPartyCookies(w, true) }
        WebViewCompat.addWebMessageListener(w, "LooplyApp", setOf(Tela.ORIGEM)) { _, m, _, principal, volta ->
            if (principal) runCatching {
                val r = JSONObject(m.data ?: "{}")
                when (r.optString("t")) {
                    "respostas" -> volta.postMessage(JSONObject().put("t", "respostas").put("l", JSONArray(fila.values.map { it.first })).toString())
                    "respondeu" -> acaba(r.optString("id"), r.optBoolean("ok"))
                    // chegou outra enquanto esta ia: a página começa de novo
                    "acabou" -> if (fila.isEmpty()) fecha() else web?.reload()
                }
            }
        }
        w.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest) = true
            override fun onReceivedError(v: WebView, r: WebResourceRequest, e: WebResourceError) { if (r.isForMainFrame) desiste() }
            override fun onReceivedHttpError(v: WebView, r: WebResourceRequest, e: WebResourceResponse) { if (r.isForMainFrame) desiste() }
            override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean { desiste(); return true }
        }
        w.loadUrl(Tela.INICIO + "responde.html")
    }
}
