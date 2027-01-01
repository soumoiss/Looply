package com.soumoiss.looply

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Shader
import androidx.core.content.res.ResourcesCompat
import java.io.File

/** Fotos de perfil guardadas no aparelho pela própria página: aparecem nas notificações e nas chamadas na hora, sem internet. */
object Rostos {
    private val uuid = Regex("[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}")
    private fun arquivo(c: Context, id: String) = File(File(c.filesDir, "rostos"), id.lowercase())

    fun guarda(c: Context, id: String, dados: ByteArray) {
        if (!uuid.matches(id)) return
        val f = arquivo(c, id)
        if (dados.isEmpty()) { f.delete(); return }
        if (dados.size > 400_000) return
        f.parentFile?.mkdirs()
        val t = File(f.parentFile, f.name + ".novo")
        t.writeBytes(dados); t.renameTo(f)
    }

    fun apaga(c: Context) { File(c.filesDir, "rostos").deleteRecursively() }

    /** Foto redonda; quem não tem foto aparece com a inicial do nome. */
    fun de(c: Context, id: String?, nome: String, lado: Int = 256): Bitmap {
        val foto = id?.takeIf { uuid.matches(it) }?.let { arquivo(c, it) }?.takeIf { it.isFile }?.let { runCatching { BitmapFactory.decodeFile(it.absolutePath) }.getOrNull() }
        val b = Bitmap.createBitmap(lado, lado, Bitmap.Config.ARGB_8888)
        val t = Canvas(b)
        val p = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
        val r = lado / 2f
        if (foto != null) {
            val k = lado.toFloat() / minOf(foto.width, foto.height)
            p.shader = BitmapShader(foto, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).apply { setLocalMatrix(Matrix().apply { setScale(k, k); postTranslate((lado - foto.width * k) / 2, (lado - foto.height * k) / 2) }) }
            t.drawCircle(r, r, r, p)
        } else {
            val cores = intArrayOf(0xFF5E5CE6.toInt(), 0xFFFF375F.toInt(), 0xFF0A84FF.toInt(), 0xFF30B0C7.toInt(), 0xFFFF9500.toInt(), 0xFF34C759.toInt(), 0xFFAF52DE.toInt())
            p.color = cores[((id ?: nome).sumOf { it.code }) % cores.size]
            t.drawCircle(r, r, r, p)
            p.color = Color.WHITE; p.textAlign = Paint.Align.CENTER; p.textSize = lado * .5f; p.typeface = ResourcesCompat.getFont(c, R.font.cabin)
            t.drawText(nome.trim().take(1).uppercase().ifBlank { "L" }, r, r - (p.ascent() + p.descent()) / 2, p)
        }
        return b
    }
}
