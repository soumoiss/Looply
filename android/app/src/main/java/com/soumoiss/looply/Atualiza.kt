package com.soumoiss.looply

import android.app.Activity
import android.content.Intent
import android.os.Build
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.thread

/** Atualiza o Looply por dentro: baixa o APK oficial e abre o instalador do Android, que só aceita a mesma assinatura. */
object Atualiza {
    private const val APK = "https://github.com/soumoiss/Looply/releases/latest/download/Looply.apk"
    private const val MAXIMO = 80L * 1024 * 1024
    private val indo = AtomicBoolean(false)

    fun comeca(a: Activity, diz: (JSONObject) -> Unit) {
        if (!indo.compareAndSet(false, true)) return
        thread(name = "atualiza") {
            try {
                val f = File(File(a.cacheDir, "novo").apply { mkdirs() }, "Looply.apk")
                baixa(f) { diz(JSONObject().put("p", it)) }
                if (!serve(a, f)) throw IOException("aplicativo inesperado")
                val u = FileProvider.getUriForFile(a, "${a.packageName}.fileprovider", f)
                a.runOnUiThread {
                    try {
                        a.startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(u, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
                        diz(JSONObject().put("ok", true))
                    } catch (_: Exception) { diz(JSONObject().put("erro", true)) }
                }
            } catch (_: Exception) { diz(JSONObject().put("erro", true)) } finally { indo.set(false) }
        }
    }

    private fun baixa(f: File, anda: (Int) -> Unit) {
        val c = (URL(APK).openConnection() as HttpURLConnection).apply { connectTimeout = 15000; readTimeout = 30000 }
        try {
            if (c.responseCode != 200 || c.url.protocol != "https") throw IOException("resposta ${c.responseCode}")
            val total = c.contentLength.toLong(); var li = 0L; var antes = -1
            c.inputStream.use { e ->
                f.outputStream().use { s ->
                    val b = ByteArray(64 * 1024)
                    while (true) {
                        val n = e.read(b); if (n < 0) break
                        s.write(b, 0, n); li += n
                        if (li > MAXIMO) throw IOException("grande demais")
                        val p = if (total > 0) (li * 100 / total).toInt().coerceAtMost(100) else 50
                        if (p != antes) { antes = p; anda(p) }
                    }
                }
            }
            if (total > 0 && li != total) throw IOException("incompleto")
        } finally { c.disconnect() }
    }

    /** O arquivo precisa ser mesmo o Looply, e mais novo do que este. */
    @Suppress("DEPRECATION")
    private fun serve(a: Activity, f: File): Boolean {
        val n = a.packageManager.getPackageArchiveInfo(f.path, 0) ?: return false
        val m = a.packageManager.getPackageInfo(a.packageName, 0)
        fun v(p: android.content.pm.PackageInfo) = if (Build.VERSION.SDK_INT >= 28) p.longVersionCode else p.versionCode.toLong()
        return n.packageName == a.packageName && v(n) > v(m)
    }
}
