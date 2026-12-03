import groovy.json.JsonSlurper
import java.io.File

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
} else {
    logger.info("NOX STORE: app/google-services.json not found. Using firebase-applet-config.json / BuildConfig Firebase initialization.")
}

val appletConfigFile = rootProject.file("../firebase-applet-config.json")
@Suppress("UNCHECKED_CAST")
val appletConfig: Map<String, Any?> = if (appletConfigFile.exists()) {
    try {
        JsonSlurper().parse(appletConfigFile) as? Map<String, Any?> ?: emptyMap()
    } catch (_: Exception) {
        emptyMap()
    }
} else {
    emptyMap()
}

fun resolveFirebaseSetting(envKey: String, jsonKey: String, fallback: String = ""): String {
    val envVal = System.getenv(envKey)?.trim()
    if (!envVal.isNullOrEmpty()) return envVal
    val jsonVal = appletConfig[jsonKey]?.toString()?.trim()
    return if (!jsonVal.isNullOrEmpty() && jsonVal != "remixed-project-id") jsonVal else fallback
}

fun escapeBuildConfigString(value: String): String {
    return value.replace("\\", "\\\\").replace("\"", "\\\"")
}

android {
    namespace = "com.sowad.noxstore"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.sowad.noxstore"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        val gsFile = file("google-services.json")
        @Suppress("UNCHECKED_CAST")
        val gsProjectId: String = if (gsFile.exists()) {
            try {
                val parsed = JsonSlurper().parse(gsFile) as? Map<String, Any?>
                val projInfo = parsed?.get("project_info") as? Map<String, Any?>
                projInfo?.get("project_id")?.toString()?.trim().orEmpty()
            } catch (_: Exception) {
                ""
            }
        } else {
            ""
        }

        val storeBaseUrl = System.getenv("NOX_STORE_BASE_URL")?.trim() ?: ""
        val fbProjectId = resolveFirebaseSetting("NOX_FIREBASE_PROJECT_ID", "projectId")
        val fbAppId = resolveFirebaseSetting("NOX_FIREBASE_APP_ID", "appId")
        val fbApiKey = resolveFirebaseSetting("NOX_FIREBASE_API_KEY", "apiKey")
        val fbStorageBucket = resolveFirebaseSetting("NOX_FIREBASE_STORAGE_BUCKET", "storageBucket")
        val fbSenderId = resolveFirebaseSetting("NOX_FIREBASE_MESSAGING_SENDER_ID", "messagingSenderId")
        val fbDatabaseId = if (gsProjectId.isNotEmpty() && gsProjectId != fbProjectId) {
            System.getenv("NOX_FIRESTORE_DATABASE_ID")?.trim()?.takeIf { it.isNotEmpty() } ?: "(default)"
        } else {
            resolveFirebaseSetting(
                "NOX_FIRESTORE_DATABASE_ID",
                "firestoreDatabaseId",
                "ai-studio-85c5474c-2ec5-4f3c-84ec-53fae900b56c"
            )
        }

        buildConfigField("String", "STORE_BASE_URL", "\"${escapeBuildConfigString(storeBaseUrl)}\"")
        buildConfigField("String", "FIRESTORE_DATABASE_ID", "\"${escapeBuildConfigString(fbDatabaseId)}\"")
        buildConfigField("String", "FIREBASE_PROJECT_ID", "\"${escapeBuildConfigString(fbProjectId)}\"")
        buildConfigField("String", "FIREBASE_APP_ID", "\"${escapeBuildConfigString(fbAppId)}\"")
        buildConfigField("String", "FIREBASE_API_KEY", "\"${escapeBuildConfigString(fbApiKey)}\"")
        buildConfigField("String", "FIREBASE_STORAGE_BUCKET", "\"${escapeBuildConfigString(fbStorageBucket)}\"")
        buildConfigField("String", "FIREBASE_MESSAGING_SENDER_ID", "\"${escapeBuildConfigString(fbSenderId)}\"")
    }

    signingConfigs {
        create("release") {
            val ksPath = System.getenv("NOX_KEYSTORE_PATH")
            if (!ksPath.isNullOrBlank() && File(ksPath).exists()) {
                storeFile = File(ksPath)
                storePassword = System.getenv("NOX_KEYSTORE_PASSWORD") ?: ""
                keyAlias = System.getenv("NOX_KEY_ALIAS") ?: ""
                keyPassword = System.getenv("NOX_KEY_PASSWORD") ?: ""
            }
        }
    }

    buildTypes {
        debug {
            isDebuggable = true
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            val ksPath = System.getenv("NOX_KEYSTORE_PATH")
            if (!ksPath.isNullOrBlank() && File(ksPath).exists()) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }

    bundle {
        abi {
            enableSplit = true
        }
        density {
            enableSplit = true
        }
        language {
            enableSplit = true
        }
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.navigation.compose)

    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.ui)
    implementation(libs.androidx.ui.graphics)
    implementation(libs.androidx.ui.tooling.preview)
    implementation(libs.androidx.material3)
    implementation(libs.androidx.material.icons.extended)

    implementation(platform(libs.firebase.bom))
    implementation(libs.firebase.auth.ktx)
    implementation(libs.firebase.firestore.ktx)
    implementation(libs.firebase.storage.ktx)
    implementation(libs.kotlinx.coroutines.play.services)

    implementation(libs.coil.compose)

    testImplementation(libs.junit)
    debugImplementation(libs.androidx.ui.tooling)
}
