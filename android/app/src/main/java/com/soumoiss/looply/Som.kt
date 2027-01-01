package com.soumoiss.looply

import android.content.Context
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper

/** Voz em chamadas e jogos: com o microfone ligado o Android entra em "modo ligação" e joga o som no fone de ouvido do aparelho, baixinho. Aqui ele vai para o alto-falante, ou para o fone que estiver conectado. */
object Som {
    private val mao = Handler(Looper.getMainLooper())
    private var ouvinte: AudioDeviceCallback? = null
    private val donos = mutableSetOf<String>()

    fun liga(c: Context, dono: String) {
        val am = c.applicationContext.getSystemService(AudioManager::class.java)
        val novo = donos.isEmpty(); donos += dono
        runCatching { am.mode = AudioManager.MODE_IN_COMMUNICATION }
        runCatching { if (am.isMicrophoneMute) am.isMicrophoneMute = false }
        if (novo) {
            // volume de ligação muito baixo parece chamada muda
            runCatching {
                val m = am.getStreamMaxVolume(AudioManager.STREAM_VOICE_CALL)
                if (am.getStreamVolume(AudioManager.STREAM_VOICE_CALL) < m * 6 / 10) am.setStreamVolume(AudioManager.STREAM_VOICE_CALL, m * 8 / 10, 0)
            }
            ouvinte = object : AudioDeviceCallback() {
                override fun onAudioDevicesAdded(a: Array<out AudioDeviceInfo>) { escolhe(am) }
                override fun onAudioDevicesRemoved(a: Array<out AudioDeviceInfo>) { escolhe(am) }
            }.also { am.registerAudioDeviceCallback(it, mao) }
        }
        escolhe(am)
        // o navegador de dentro do aplicativo escolhe a saída de novo quando o som começa: a escolha é refeita algumas vezes
        for (t in longArrayOf(400, 1200, 2500, 5000, 9000)) mao.postDelayed({ if (donos.isNotEmpty()) { runCatching { if (am.mode != AudioManager.MODE_IN_COMMUNICATION) am.mode = AudioManager.MODE_IN_COMMUNICATION }; escolhe(am) } }, t)
    }

    fun desliga(c: Context, dono: String) {
        if (!donos.remove(dono) || donos.isNotEmpty()) return
        val am = c.applicationContext.getSystemService(AudioManager::class.java)
        mao.removeCallbacksAndMessages(null)
        ouvinte?.let { am.unregisterAudioDeviceCallback(it) }; ouvinte = null
        runCatching { if (Build.VERSION.SDK_INT >= 31) am.clearCommunicationDevice() else @Suppress("DEPRECATION") run { am.isSpeakerphoneOn = false } }
        runCatching { am.mode = AudioManager.MODE_NORMAL }
    }

    private val FONES = listOf(AudioDeviceInfo.TYPE_BLUETOOTH_SCO, 26 /* fone bluetooth novo */, AudioDeviceInfo.TYPE_WIRED_HEADSET, AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_USB_HEADSET, AudioDeviceInfo.TYPE_HEARING_AID)

    private fun escolhe(am: AudioManager) {
        runCatching {
            if (Build.VERSION.SDK_INT >= 31) {
                val l = am.availableCommunicationDevices
                val d = FONES.firstNotNullOfOrNull { t -> l.firstOrNull { it.type == t } } ?: l.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER } ?: return
                if (am.communicationDevice?.id != d.id) am.setCommunicationDevice(d)
            } else {
                val fone = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS).any { it.type in FONES }
                @Suppress("DEPRECATION") run { if (am.isSpeakerphoneOn == fone) am.isSpeakerphoneOn = !fone }
            }
        }
    }
}
