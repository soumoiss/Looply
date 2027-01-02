package com.soumoiss.looply

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.Person
import androidx.core.content.ContextCompat
import androidx.core.content.LocusIdCompat
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/** Avisos do Looply: aparecem na hora, sem depender da página, de imagem baixada nem de outro pedido à internet. */
class LooplyMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        if (token.length in 25..4096) getSharedPreferences(Tela.APARELHO, MODE_PRIVATE).edit().putString("last_fcm_token", token).apply()
    }

    override fun onMessageReceived(message: RemoteMessage) {
        val data = message.data
        // com o Looply aberto, a própria tela mostra o aviso ou a chamada
        if (Tela.visivel) { Tela.atual?.get()?.novidade(); return }
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val kind = data["kind"] ?: "activity"
        fun id(k: String): String? = data[k]?.takeIf { UUID.matches(it) }
        val conversa = id("conversationId")
        val alvo = id("resourceId")
        val m = getSystemService(NotificationManager::class.java)
        if (kind == "call" && conversa != null) return chamada(data, conversa, m)
        val rota = when (kind) {
            "message", "voice", "chat", "call" -> conversa?.let { "#/c/$it" } ?: "#/chat"
            "letter", "carta" -> (id("letterId") ?: alvo)?.let { "#/carta/$it" } ?: "#/cartas"
            "music", "dedication", "dedicatoria" -> (id("dedicationId") ?: alvo)?.let { "#/dedicatoria/$it" } ?: "#/musica"
            "story", "mention" -> (id("storyId") ?: alvo)?.let { "#/agora/$it" } ?: "#/agora"
            "post", "reel", "like", "comment" -> alvo?.let { "#/p/$it" } ?: "#/atividade"
            "gallery" -> "#/galeria"
            "follow" -> (id("actorId") ?: alvo)?.let { "#/pessoa/$it" } ?: "#/atividade"
            "game" -> conversa?.let { "#/c/$it" } ?: "#/chat"
            else -> "#/atividade"
        }
        val chat = kind in setOf("message", "voice", "chat")
        // cada assunto tem o próprio canal: a pessoa pode mudar o som de cada um nos ajustes do celular
        val (canal, nomeCanal, alto) = when (kind) {
            "message", "voice", "chat" -> Triple("looply_messages_v2", "Conversas", true)
            "letter", "carta" -> Triple("looply_letters_v1", "Cartas", true)
            "story", "mention" -> Triple("looply_whynow_v1", "Why Now", true)
            "music", "dedication", "dedicatoria" -> Triple("looply_music_v1", "Músicas", true)
            "game" -> Triple("looply_games_v1", "Jogos", true)
            else -> Triple("looply_activity", "Atividade", false)
        }
        if (Build.VERSION.SDK_INT >= 26) m.createNotificationChannel(
            NotificationChannel(canal, nomeCanal, if (alto) NotificationManager.IMPORTANCE_HIGH else NotificationManager.IMPORTANCE_DEFAULT))
        val numero = if (chat && conversa != null) numero(conversa) else (message.messageId ?: (System.currentTimeMillis().toString() + rota)).hashCode()
        val titulo = data["title"]?.trim()?.take(120)?.ifBlank { null } ?: "Looply"
        // em grupo o título vem "pessoa · grupo"
        val grupo = if (chat) titulo.substringAfter(" · ", "").ifBlank { null } else null
        val quem = if (grupo != null) titulo.substringBefore(" · ") else titulo
        val texto = data["body"]?.trim()?.take(250)?.ifBlank { null } ?: "Novidade"
        val ator = id("actorId")
        val n = NotificationCompat.Builder(this, canal).setSmallIcon(R.drawable.aviso).setColor(getColor(R.color.tinta))
            .setContentTitle(titulo).setContentText(texto).setContentIntent(abrir(rota)).setAutoCancel(true).setShowWhen(true)
            .setPriority(if (alto) NotificationCompat.PRIORITY_HIGH else NotificationCompat.PRIORITY_DEFAULT)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
        if (ator == null && !chat) m.notify(numero, n.setStyle(NotificationCompat.BigTextStyle().bigText(texto)).build())
        else {
            // como nas redes sociais: a foto de quem fez aparece na frente, com o nome e o que a pessoa fez
            val foto = Rostos.de(this, ator, quem)
            val pessoa = Person.Builder().setKey(ator ?: quem).setName(quem).setIcon(IconCompat.createWithBitmap(foto)).build()
            // duas mensagens quase juntas: a barra do Android demora um instante para saber da primeira, então a conversa recente fica guardada aqui
            val antes: Notification? = if (chat) m.activeNotifications.firstOrNull { it.id == numero }?.notification else null
            val estilo = (if (chat) recentes[numero]?.takeIf { System.currentTimeMillis() - it.first < 5000 }?.second else null)
                ?: antes?.let { NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(it) } ?: NotificationCompat.MessagingStyle(Person.Builder().setName("Você").build())
            if (chat) recentes[numero] = System.currentTimeMillis() to estilo
            if (grupo != null) estilo.setConversationTitle(grupo).setGroupConversation(true)
            val atalho = if (chat && conversa != null) "c_$conversa" else "p_${ator ?: quem.hashCode()}"
            runCatching {
                ShortcutManagerCompat.pushDynamicShortcut(this, ShortcutInfoCompat.Builder(this, atalho).setShortLabel((grupo ?: quem).take(40)).setLongLived(true)
                    .setIcon(IconCompat.createWithBitmap(foto)).setPerson(pessoa).setLocusId(LocusIdCompat(atalho))
                    .setIntent(Intent(this, Tela::class.java).setAction(Intent.ACTION_VIEW).putExtra(Tela.ROTA, if (chat) rota else ator?.let { "#/pessoa/$it" } ?: rota)).build())
                n.setShortcutId(atalho).setLocusId(LocusIdCompat(atalho))
            }
            n.setLargeIcon(foto).setStyle(estilo.addMessage(texto, System.currentTimeMillis(), pessoa)).addPerson(pessoa)
            if (chat) n.setCategory(NotificationCompat.CATEGORY_MESSAGE) else n.setCategory(NotificationCompat.CATEGORY_SOCIAL)
            if (chat && conversa != null) Resposta.acoes(this, n, conversa)
            m.notify(numero, n.build())
        }
    }

    private fun abrir(rota: String, acao: String = Intent.ACTION_VIEW): PendingIntent = PendingIntent.getActivity(this, (rota + acao).hashCode(),
        Intent(this, Tela::class.java).apply { action = acao; putExtra(Tela.ROTA, rota); addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP) },
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

    private fun chamada(data: Map<String, String>, conversa: String, m: NotificationManager) {
        val nome = (data["callerName"] ?: "Contato").trim().take(64).ifBlank { "Contato" }
        val video = data["callMode"] == "video"
        // só uma chamada que tocou aqui pode ser atendida ou recusada pela notificação
        getSharedPreferences(Tela.APARELHO, MODE_PRIVATE).edit().putString("pending_incoming_call", conversa).putLong("pending_incoming_call_at", System.currentTimeMillis()).apply()
        val canal = "looply_calls_v3"
        if (Build.VERSION.SDK_INT >= 26) m.createNotificationChannel(NotificationChannel(canal, "Chamadas", NotificationManager.IMPORTANCE_HIGH).apply {
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 900, 700, 900, 700)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setSound(Settings.System.DEFAULT_RINGTONE_URI, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build())
        })
        val foto = Rostos.de(this, data["actorId"], nome)
        val tela = PendingIntent.getActivity(this, (conversa + "full").hashCode(), Intent(this, IncomingCallActivity::class.java).apply {
            putExtra("conversationId", conversa); putExtra("callerName", nome); putExtra("video", video); putExtra("actorId", data["actorId"])
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val pessoa = Person.Builder().setName(nome).setImportant(true).setIcon(IconCompat.createWithBitmap(foto)).build()
        val aviso = NotificationCompat.Builder(this, canal).setSmallIcon(R.drawable.aviso).setColor(getColor(R.color.tinta))
            .setContentTitle(nome).setContentText(if (video) "Chamada de vídeo" else "Chamada de voz").setContentIntent(tela)
            .setCategory(NotificationCompat.CATEGORY_CALL).setPriority(NotificationCompat.PRIORITY_MAX).setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true).setTimeoutAfter(TOCA).setFullScreenIntent(tela, true).setLargeIcon(foto)
            .setStyle(NotificationCompat.CallStyle.forIncomingCall(pessoa, abrir("#/c/$conversa/recusa", "com.looply.app.CALL_DECLINE"), abrir("#/c/$conversa/atende", "com.looply.app.CALL_ACCEPT"))).build()
        // toca sem parar até atender, recusar ou acabar o tempo
        aviso.flags = aviso.flags or Notification.FLAG_INSISTENT
        m.notify(conversa.hashCode(), aviso)
    }

    companion object {
        private val UUID = Regex("[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}")
        const val TOCA = 45_000L
        fun numero(conversa: String) = ("chat$conversa").hashCode()
        private val recentes = java.util.concurrent.ConcurrentHashMap<Int, Pair<Long, NotificationCompat.MessagingStyle>>()
        /** Conversa lida ou respondida: a próxima notificação dela começa do zero. */
        fun tira(c: android.content.Context, conversa: String) { val n = numero(conversa); recentes.remove(n); c.getSystemService(NotificationManager::class.java).cancel(n) }
    }
}
