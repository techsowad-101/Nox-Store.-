package com.sowad.noxstore.installer

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.content.pm.PackageInfoCompat
import com.sowad.noxstore.BuildConfig
import com.sowad.noxstore.data.model.ApkDownloadProgress
import com.sowad.noxstore.data.model.DownloadPhase
import com.sowad.noxstore.data.model.InstalledPackageState
import com.sowad.noxstore.data.model.NoxApp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap

class PackageUpdateDetector(private val context: Context) {
    fun getInstalledState(packageName: String): InstalledPackageState? {
        return try {
            val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.packageManager.getPackageInfo(
                    packageName,
                    PackageManager.PackageInfoFlags.of(0)
                )
            } else {
                @Suppress("DEPRECATION")
                context.packageManager.getPackageInfo(packageName, 0)
            }
            InstalledPackageState(
                packageName = packageName,
                installedVersionName = info.versionName ?: "1.0",
                installedVersionCode = PackageInfoCompat.getLongVersionCode(info)
            )
        } catch (_: PackageManager.NameNotFoundException) {
            null
        }
    }
}

class ApkDownloadManager(private val context: Context) {
    companion object {
        private const val CHANNEL_ID = "nox_apk_downloads"
    }

    private val notificationManager =
        context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

    private val _downloads = MutableStateFlow<Map<String, ApkDownloadProgress>>(emptyMap())
    val downloads: StateFlow<Map<String, ApkDownloadProgress>> = _downloads.asStateFlow()

    private val activeJobs = ConcurrentHashMap<String, Job>()

    init {
        createNotificationChannel()
    }

    private fun createNotificationChannel() {
        val channel = NotificationChannel(
            CHANNEL_ID,
            "APK Downloads",
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = "Download progress and verification status for NOX STORE packages"
        }
        notificationManager.createNotificationChannel(channel)
    }

    fun canRequestPackageInstalls(): Boolean {
        return context.packageManager.canRequestPackageInstalls()
    }

    fun openInstallPermissionSettings() {
        val intent = Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:${context.packageName}")
        ).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
    }

    suspend fun downloadVerifyAndInstall(
        app: NoxApp,
        resume: Boolean = false,
        resolveFallbackUrl: suspend () -> String? = { null },
        onVerified: suspend () -> Unit
    ) = coroutineScope {
        if (!canRequestPackageInstalls()) {
            emitProgress(
                app,
                0L,
                app.apkSizeBytes,
                DownloadPhase.FAILED,
                "Grant 'Install unknown apps' permission in Settings to install packages."
            )
            openInstallPermissionSettings()
            return@coroutineScope
        }

        activeJobs[app.id]?.cancel()
        val job = coroutineContext[Job]
        if (job != null) {
            activeJobs[app.id] = job
        }

        val apkDir = File(context.cacheDir, "nox_apks").apply { mkdirs() }
        val targetFile = File(apkDir, "${app.id}_${app.latestVersionCode}.apk")
        if (!resume && targetFile.exists()) {
            targetFile.delete()
        }

        withContext(Dispatchers.IO) {
            try {
                val baseUrl = BuildConfig.STORE_BASE_URL.trimEnd('/')
                val resolvedUrl = if (baseUrl.isNotEmpty()) {
                    "$baseUrl/api/download/${app.apkFileId}"
                } else {
                    resolveFallbackUrl() ?: error("Store backend URL is not configured.")
                }

                val url = URL(resolvedUrl)
                val existingBytes = if (resume && targetFile.exists()) targetFile.length() else 0L

                val conn = (url.openConnection() as HttpURLConnection).apply {
                    connectTimeout = 15_000
                    readTimeout = 30_000
                    if (existingBytes > 0) {
                        setRequestProperty("Range", "bytes=$existingBytes-")
                    }
                }

                val code = conn.responseCode
                val isPartial = code == HttpURLConnection.HTTP_PARTIAL
                if (code != HttpURLConnection.HTTP_OK && !isPartial) {
                    error("Server responded with HTTP $code")
                }

                val contentLength = conn.contentLengthLong
                val totalBytes = when {
                    isPartial && contentLength > 0 -> existingBytes + contentLength
                    contentLength > 0 -> contentLength
                    else -> app.apkSizeBytes
                }

                var downloaded = if (isPartial) existingBytes else 0L
                emitProgress(app, downloaded, totalBytes, DownloadPhase.DOWNLOADING)

                conn.inputStream.use { input ->
                    FileOutputStream(targetFile, isPartial).use { output ->
                        val buffer = ByteArray(16 * 1024)
                        var read: Int
                        while (input.read(buffer).also { read = it } != -1) {
                            if (!isActive) throw CancellationException()
                            output.write(buffer, 0, read)
                            downloaded += read
                            emitProgress(app, downloaded, totalBytes, DownloadPhase.DOWNLOADING)
                        }
                    }
                }

                emitProgress(app, downloaded, totalBytes, DownloadPhase.VERIFYING)
                val actualSha256 = computeSha256(targetFile)
                if (!actualSha256.equals(app.apkSha256, ignoreCase = true)) {
                    targetFile.delete()
                    emitProgress(
                        app,
                        downloaded,
                        totalBytes,
                        DownloadPhase.FAILED,
                        "SHA-256 verification failed"
                    )
                    return@withContext
                }

                onVerified()
                emitProgress(app, totalBytes, totalBytes, DownloadPhase.INSTALLING)
                PackageInstallerHelper(context).installApk(targetFile, app.packageName)
                emitProgress(app, totalBytes, totalBytes, DownloadPhase.COMPLETED)
            } catch (_: CancellationException) {
                val current = _downloads.value[app.id]
                if (current?.phase != DownloadPhase.PAUSED) {
                    targetFile.delete()
                    removeProgress(app.id)
                }
            } catch (ex: Exception) {
                emitProgress(
                    app,
                    targetFile.length(),
                    app.apkSizeBytes,
                    DownloadPhase.FAILED,
                    ex.localizedMessage ?: "Download failed"
                )
            } finally {
                activeJobs.remove(app.id)
            }
        }
    }

    fun pauseDownload(appId: String) {
        val current = _downloads.value[appId] ?: return
        _downloads.update { it + (appId to current.copy(phase = DownloadPhase.PAUSED)) }
        activeJobs[appId]?.cancel()
    }

    fun cancelDownload(appId: String) {
        removeProgress(appId)
        activeJobs[appId]?.cancel()
    }

    private fun computeSha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        FileInputStream(file).use { fis ->
            val buf = ByteArray(16 * 1024)
            var len: Int
            while (fis.read(buf).also { len = it } != -1) {
                digest.update(buf, 0, len)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    private fun emitProgress(
        app: NoxApp,
        downloaded: Long,
        total: Long,
        phase: DownloadPhase,
        message: String? = null
    ) {
        val state = ApkDownloadProgress(app.id, app.name, downloaded, total, phase, message)
        _downloads.update { it + (app.id to state) }

        val notif = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle(app.name)
            .setContentText(
                when (phase) {
                    DownloadPhase.DOWNLOADING -> "Downloading ${state.percent}%"
                    DownloadPhase.PAUSED -> "Paused at ${state.percent}%"
                    DownloadPhase.VERIFYING -> "Verifying SHA-256..."
                    DownloadPhase.INSTALLING -> "Opening Android Package Installer..."
                    DownloadPhase.COMPLETED -> "Install prompt dispatched"
                    DownloadPhase.FAILED -> message ?: "Download failed"
                    DownloadPhase.IDLE -> ""
                }
            )
            .setProgress(100, state.percent, phase == DownloadPhase.VERIFYING)
            .setOngoing(phase == DownloadPhase.DOWNLOADING || phase == DownloadPhase.VERIFYING)
            .build()

        notificationManager.notify(app.id.hashCode(), notif)
    }

    private fun removeProgress(appId: String) {
        _downloads.update { it - appId }
        notificationManager.cancel(appId.hashCode())
    }
}

class PackageInstallerHelper(private val context: Context) {
    fun installApk(apkFile: File, expectedPackageName: String) {
        val installer = context.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        params.setAppPackageName(expectedPackageName)
        val sessionId = installer.createSession(params)
        val session = installer.openSession(sessionId)

        session.use { activeSession ->
            activeSession.openWrite("base.apk", 0, apkFile.length()).use { out ->
                FileInputStream(apkFile).use { input ->
                    input.copyTo(out)
                }
                activeSession.fsync(out)
            }

            val intent = Intent(context, InstallResultReceiver::class.java).apply {
                setPackage(context.packageName)
            }
            val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
            } else {
                PendingIntent.FLAG_UPDATE_CURRENT
            }
            val pendingIntent = PendingIntent.getBroadcast(
                context,
                sessionId,
                intent,
                flags
            )
            activeSession.commit(pendingIntent.intentSender)
        }
    }
}
