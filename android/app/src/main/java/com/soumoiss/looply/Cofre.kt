package com.soumoiss.looply

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONObject
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** A entrada da pessoa, cifrada com uma chave que só existe dentro deste aparelho: quando a sessão vence, o Looply entra de novo sozinho. Sair da conta apaga. */
object Cofre {
    private const val CHAVE = "looply-entrada"
    private fun lugar(c: Context) = c.getSharedPreferences("cofre", Context.MODE_PRIVATE)
    private fun chave(): SecretKey {
        val k = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (k.getKey(CHAVE, null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply {
            init(KeyGenParameterSpec.Builder(CHAVE, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).setKeySize(256).build())
        }.generateKey()
    }

    fun guarda(c: Context, u: String, p: String) {
        val antes = le(c)
        val o = JSONObject().put("u", u.ifBlank { antes?.optString("u").orEmpty() }).put("p", p.ifBlank { antes?.optString("p").orEmpty() })
        if (o.optString("u").isBlank() || o.optString("p").isBlank() || o.toString().length > 2000) return
        runCatching {
            val x = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, chave()) }
            val b = x.doFinal(o.toString().toByteArray())
            lugar(c).edit().putString("i", Base64.encodeToString(x.iv, Base64.NO_WRAP)).putString("d", Base64.encodeToString(b, Base64.NO_WRAP)).apply()
        }
    }

    fun le(c: Context): JSONObject? = runCatching {
        val i = Base64.decode(lugar(c).getString("i", null) ?: return null, Base64.NO_WRAP)
        val d = Base64.decode(lugar(c).getString("d", null) ?: return null, Base64.NO_WRAP)
        JSONObject(String(Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, chave(), GCMParameterSpec(128, i)) }.doFinal(d)))
    }.getOrNull()

    fun apaga(c: Context) { lugar(c).edit().clear().apply() }
}
