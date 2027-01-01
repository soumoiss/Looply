plugins {
    id("com.android.application") version "9.4.1"
    id("com.google.gms.google-services") version "4.5.0"
}

android {
    namespace = "com.soumoiss.looply"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.looply.app"
        minSdk = 24
        targetSdk = 36
        versionCode = 400 + (System.getenv("GITHUB_RUN_NUMBER") ?: "0").toInt()
        versionName = "4.1.${System.getenv("GITHUB_RUN_NUMBER") ?: "0"}"
    }
    // A assinatura é a mesma das versões anteriores: os dados ficam nos segredos do GitHub, nunca no projeto.
    val chave = System.getenv("LOOPLY_ANDROID_KEYSTORE_FILE")
    if (!chave.isNullOrBlank()) signingConfigs.create("looply") {
        storeFile = file(chave)
        storePassword = System.getenv("LOOPLY_ANDROID_KEYSTORE_PASSWORD")
        keyAlias = System.getenv("LOOPLY_ANDROID_KEY_ALIAS")
        keyPassword = System.getenv("LOOPLY_ANDROID_KEY_PASSWORD")
    }
    buildTypes { getByName("release") { if (!chave.isNullOrBlank()) signingConfig = signingConfigs.getByName("looply") } }
    lint { checkReleaseBuilds = false }
}

dependencies {
    implementation("androidx.webkit:webkit:1.15.0")
    implementation("androidx.core:core-ktx:1.16.0")
    implementation(platform("com.google.firebase:firebase-bom:35.1.0"))
    implementation("com.google.firebase:firebase-messaging")
}
