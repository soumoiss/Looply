package com.soumoiss.looply

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager

/** Ícone da tela inicial: cada um é uma entrada do aplicativo no Android, e só a escolhida fica ligada. */
object Icones {
    val lista = listOf("original", "original-noite", "tinta", "grafite", "branco")
    private fun guarda(c: Context) = c.getSharedPreferences("looply_icone", Context.MODE_PRIVATE)
    private fun peca(c: Context, n: String) = ComponentName(c, if (n == lista[0]) "com.soumoiss.looply.MainActivity" else "com.soumoiss.looply.Icone_" + n.replace('-', '_'))
    fun escolhe(c: Context, n: String) = guarda(c).edit().putString("n", n).commit()

    /** Liga a escolhida antes de desligar as outras, para o aplicativo nunca ficar sem ícone. */
    fun aplica(c: Context) {
        val novo = guarda(c).getString("n", null)?.takeIf { it in lista } ?: lista[0]
        val pm = c.packageManager
        fun ligada(n: String) = pm.getComponentEnabledSetting(peca(c, n)).let { it == PackageManager.COMPONENT_ENABLED_STATE_ENABLED || it == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && n == lista[0] }
        if (!ligada(novo)) pm.setComponentEnabledSetting(peca(c, novo), PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP)
        for (n in lista) if (n != novo && ligada(n)) pm.setComponentEnabledSetting(peca(c, n), PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP)
    }
}

/** Versão nova instalada: confere se existe um ícone ligado, mesmo que o escolhido antes tenha saído da lista. */
class Atualizou : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) { runCatching { Icones.aplica(c) } }
}
