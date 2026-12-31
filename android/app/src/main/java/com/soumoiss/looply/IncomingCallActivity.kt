package com.soumoiss.looply

import android.animation.ObjectAnimator
import android.animation.PropertyValuesHolder
import android.app.Activity
import android.app.NotificationManager
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.res.ResourcesCompat
import androidx.core.graphics.drawable.RoundedBitmapDrawableFactory
import androidx.core.view.WindowCompat

/** Chamada recebida com o celular bloqueado: foto, nome e dois botões. */
class IncomingCallActivity : Activity() {
    override fun onCreate(salvo: Bundle?) {
        super.onCreate(salvo)
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true) } else {
            @Suppress("DEPRECATION")
            window.addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
        }
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val conversa = intent.getStringExtra("conversationId").orEmpty()
        if (!UUID.matches(conversa)) return finish()
        val nome = intent.getStringExtra("callerName")?.trim()?.take(64)?.ifBlank { null } ?: "Contato"
        val video = intent.getBooleanExtra("video", false)
        val d = resources.displayMetrics.density
        fun dp(v: Int) = (v * d).toInt()
        fun bola(cor: Int) = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(cor) }
        val raiz = FrameLayout(this).apply { background = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(getColor(R.color.tinta), getColor(R.color.tinta2))) }
        val meio = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL }
        val palco = FrameLayout(this)
        // ondas que saem da foto enquanto toca
        for (n in 0..2) {
            val onda = View(this).apply { background = bola(Color.argb(46, 255, 255, 255)) }
            palco.addView(onda, FrameLayout.LayoutParams(dp(148), dp(148), Gravity.CENTER))
            ObjectAnimator.ofPropertyValuesHolder(onda, PropertyValuesHolder.ofFloat(View.SCALE_X, 1f, 1.9f), PropertyValuesHolder.ofFloat(View.SCALE_Y, 1f, 1.9f), PropertyValuesHolder.ofFloat(View.ALPHA, 1f, 0f))
                .apply { duration = 2700; startDelay = n * 900L; repeatCount = ObjectAnimator.INFINITE; start() }
        }
        val foto = ChatAvatarCache.load(this, intent.getStringExtra("actorId"))
        palco.addView(if (foto != null) ImageView(this).apply { setImageDrawable(RoundedBitmapDrawableFactory.create(resources, foto).apply { isCircular = true }) }
            else TextView(this).apply { text = nome.take(1).uppercase(); textSize = 56f; gravity = Gravity.CENTER; setTextColor(getColor(R.color.tinta)); background = bola(Color.WHITE) },
            FrameLayout.LayoutParams(dp(148), dp(148), Gravity.CENTER))
        meio.addView(palco, LinearLayout.LayoutParams(-1, dp(290)))
        meio.addView(TextView(this).apply { text = nome; textSize = 34f; gravity = Gravity.CENTER; setTextColor(Color.WHITE); typeface = ResourcesCompat.getFont(context, R.font.cabin); setPadding(dp(24), 0, dp(24), 0) })
        meio.addView(ImageView(this).apply { setImageResource(if (video) R.drawable.video else R.drawable.tel); setColorFilter(Color.argb(210, 255, 255, 255)); contentDescription = if (video) "Chamada de vídeo" else "Chamada de voz" },
            LinearLayout.LayoutParams(dp(26), dp(26)).apply { topMargin = dp(12) })
        raiz.addView(meio, FrameLayout.LayoutParams(-1, -2, Gravity.CENTER_HORIZONTAL).apply { topMargin = dp(96) })
        val botoes = LinearLayout(this).apply { gravity = Gravity.CENTER }
        fun botao(icone: Int, cor: String, diz: String, giro: Float, acao: String) = ImageView(this).apply {
            setImageResource(icone); setColorFilter(Color.WHITE); rotation = giro; background = bola(Color.parseColor(cor)); contentDescription = diz
            setPadding(dp(24), dp(24), dp(24), dp(24)); elevation = 8 * d; setOnClickListener { responde(conversa, acao) }
        }
        botoes.addView(botao(R.drawable.tel, "#FF3B30", "Recusar", 135f, "recusa"), LinearLayout.LayoutParams(dp(80), dp(80)).apply { marginEnd = dp(96) })
        botoes.addView(botao(if (video) R.drawable.video else R.drawable.tel, "#34C759", "Atender", 0f, "atende"), LinearLayout.LayoutParams(dp(80), dp(80)))
        raiz.addView(botoes, FrameLayout.LayoutParams(-1, dp(120), Gravity.BOTTOM).apply { bottomMargin = dp(84) })
        setContentView(raiz)
        // para de tocar junto com a notificação
        raiz.postDelayed({ if (!isFinishing) finish() }, 31_000L)
    }

    private fun responde(conversa: String, acao: String) {
        getSystemService(NotificationManager::class.java).cancel(conversa.hashCode())
        startActivity(Intent(this, MainActivity::class.java).apply {
            action = "com.looply.app.CALL_" + if (acao == "atende") "ACCEPT" else "DECLINE"
            putExtra(MainActivity.ROTA, "#/c/$conversa/$acao")
            addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        })
        finish()
    }

    private companion object { val UUID = Regex("[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}") }
}
