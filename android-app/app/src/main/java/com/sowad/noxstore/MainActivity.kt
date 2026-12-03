package com.sowad.noxstore

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.core.content.ContextCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import com.sowad.noxstore.ui.screens.NoxStoreRoot
import com.sowad.noxstore.ui.theme.NoxStoreTheme
import com.sowad.noxstore.ui.viewmodel.StoreViewModel

class MainActivity : ComponentActivity() {
    private var activeViewModel: StoreViewModel? = null

    private val notificationPermissionLauncher =
        registerForActivityResult(ActivityResultContracts.RequestPermission()) { }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        requestNotificationPermissionIfNeeded()

        setContent {
            val storeViewModel: StoreViewModel = viewModel()
            activeViewModel = storeViewModel
            val darkTheme by storeViewModel.darkTheme.collectAsState()
            NoxStoreTheme(darkTheme = darkTheme) {
                NoxStoreRoot(viewModel = storeViewModel)
            }
        }
    }

    override fun onResume() {
        super.onResume()
        activeViewModel?.refreshInstalledPackages()
    }

    private fun requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }
}
