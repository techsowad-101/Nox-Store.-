package com.sowad.noxstore

import android.app.Application
import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions

class NoxStoreApplication : Application() {
    var isFirebaseConfigured: Boolean = false
        private set

    override fun onCreate() {
        super.onCreate()
        isFirebaseConfigured = ensureFirebaseInitialized(this)
    }

    companion object {
        fun ensureFirebaseInitialized(context: Context): Boolean {
            val appContext = context.applicationContext ?: context
            if (FirebaseApp.getApps(appContext).isNotEmpty()) {
                return true
            }

            val initializedFromResources = try {
                FirebaseApp.initializeApp(appContext) != null
            } catch (_: Exception) {
                false
            }
            if (initializedFromResources) {
                return true
            }

            if (
                BuildConfig.FIREBASE_PROJECT_ID.isNotBlank() &&
                BuildConfig.FIREBASE_APP_ID.isNotBlank() &&
                BuildConfig.FIREBASE_API_KEY.isNotBlank()
            ) {
                return try {
                    val builder = FirebaseOptions.Builder()
                        .setProjectId(BuildConfig.FIREBASE_PROJECT_ID)
                        .setApplicationId(BuildConfig.FIREBASE_APP_ID)
                        .setApiKey(BuildConfig.FIREBASE_API_KEY)
                    if (BuildConfig.FIREBASE_STORAGE_BUCKET.isNotBlank()) {
                        builder.setStorageBucket(BuildConfig.FIREBASE_STORAGE_BUCKET)
                    }
                    if (BuildConfig.FIREBASE_MESSAGING_SENDER_ID.isNotBlank()) {
                        builder.setGcmSenderId(BuildConfig.FIREBASE_MESSAGING_SENDER_ID)
                    }
                    FirebaseApp.initializeApp(appContext, builder.build()) != null
                } catch (_: Exception) {
                    FirebaseApp.getApps(appContext).isNotEmpty()
                }
            }

            return false
        }
    }
}
