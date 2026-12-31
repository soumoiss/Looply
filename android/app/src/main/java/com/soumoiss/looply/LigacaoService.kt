package com.soumoiss.looply

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

/** Mantém o microfone e a câmera da chamada quando a pessoa troca de aplicativo ou apaga a tela. */
class LigacaoService : Service() {
    override fun onBind(i: Intent?): IBinder? = null

    override fun onStartCommand(i: Intent?, flags: Int, id: Int): Int {
        val canal = "looply_call_on"
        if (Build.VERSION.SDK_INT >= 26) getSystemService(NotificationManager::class.java).createNotificationChannel(NotificationChannel(canal, "Chamada em andamento", NotificationManager.IMPORTANCE_LOW))
        val voltar = PendingIntent.getActivity(this, 71, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP), PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val n = NotificationCompat.Builder(this, canal).setSmallIcon(R.drawable.aviso).setColor(getColor(R.color.tinta)).setContentTitle(i?.getStringExtra("nome")?.ifBlank { null } ?: "Looply")
            .setContentIntent(voltar).setOngoing(true).setUsesChronometer(true).setCategory(NotificationCompat.CATEGORY_CALL).build()
        var tipo = 0
        if (Build.VERSION.SDK_INT >= 30) {
            if (tem(Manifest.permission.RECORD_AUDIO)) tipo = tipo or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            if (i?.getBooleanExtra("video", false) == true && tem(Manifest.permission.CAMERA)) tipo = tipo or ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA
        }
        try { ServiceCompat.startForeground(this, 71, n, tipo) } catch (_: Exception) { stopSelf() }
        return START_NOT_STICKY
    }

    override fun onTaskRemoved(i: Intent?) { stopSelf(); super.onTaskRemoved(i) }
    private fun tem(p: String) = checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED
}
