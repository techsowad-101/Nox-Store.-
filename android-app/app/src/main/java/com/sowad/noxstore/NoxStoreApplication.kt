package com.sowad.noxstore

import android.app.Application
import com.google.firebase.FirebaseApp

class NoxStoreApplication : Application() {
    var isFirebaseConfigured: Boolean = false
        private set

    override fun onCreate() {
        super.onCreate()
        val initialized = FirebaseApp.getApps(this).isNotEmpty() || FirebaseApp.initializeApp(this) != null
        isFirebaseConfigured = initialized
    }
}
