package com.sowad.noxstore.installer

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow

data class InstallOutcome(
    val packageName: String,
    val success: Boolean,
    val message: String
)

object InstallStatusBus {
    private val _outcomes = MutableSharedFlow<InstallOutcome>(extraBufferCapacity = 8)
    val outcomes: SharedFlow<InstallOutcome> = _outcomes.asSharedFlow()

    fun emit(outcome: InstallOutcome) {
        _outcomes.tryEmit(outcome)
    }
}

class InstallResultReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        val packageName = intent.getStringExtra(PackageInstaller.EXTRA_PACKAGE_NAME) ?: ""

        when (status) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                val confirmIntent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
                } else {
                    @Suppress("DEPRECATION")
                    intent.getParcelableExtra(Intent.EXTRA_INTENT)
                }
                confirmIntent?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                if (confirmIntent != null) {
                    context.startActivity(confirmIntent)
                }
            }
            PackageInstaller.STATUS_SUCCESS -> {
                InstallStatusBus.emit(
                    InstallOutcome(packageName, true, "Installed successfully.")
                )
            }
            PackageInstaller.STATUS_FAILURE_ABORTED -> {
                InstallStatusBus.emit(
                    InstallOutcome(packageName, false, "Installation cancelled by user.")
                )
            }
            else -> {
                val rawMessage = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)
                InstallStatusBus.emit(
                    InstallOutcome(packageName, false, rawMessage ?: "Installation failed (code $status).")
                )
            }
        }
    }
}
