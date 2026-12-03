package com.sowad.noxstore.data.model

enum class AppCategory(val label: String) {
    GAMES("Games"),
    ENTERTAINMENT("Entertainment"),
    PRODUCTIVITY("Productivity"),
    AI_TOOLS("AI Tools"),
    EDUCATION("Education"),
    UTILITIES("Utilities"),
    PERSONALIZATION("Personalization"),
    SOCIAL("Social"),
    TOOLS("Tools");

    companion object {
        fun fromLabel(value: String): AppCategory {
            return entries.firstOrNull { it.label.equals(value, ignoreCase = true) } ?: TOOLS
        }
    }
}

data class NoxApp(
    val id: String = "",
    val name: String = "",
    val packageName: String = "",
    val developerName: String = "NOX Studio",
    val summary: String = "",
    val description: String = "",
    val category: String = "Tools",
    val iconAssetUrl: String = "",
    val screenshotUrls: List<String> = emptyList(),
    val latestVersionName: String = "1.0.0",
    val latestVersionCode: Long = 1L,
    val apkFileId: String = "",
    val apkFileName: String = "",
    val apkSizeBytes: Long = 0L,
    val apkSha256: String = "",
    val whatsNew: String = "",
    val featured: Boolean = false,
    val recommended: Boolean = false,
    val popularScore: Double = 0.0,
    val downloadCount: Long = 0L,
    val ratingAvg: Double = 0.0,
    val ratingCount: Long = 0L,
    val status: String = "published",
    val updatedAtMillis: Long = 0L
)

data class AppReview(
    val id: String = "",
    val appId: String = "",
    val authorUid: String = "",
    val authorName: String = "",
    val rating: Int = 5,
    val comment: String = "",
    val updatedAtMillis: Long = 0L
)

data class InstalledPackageState(
    val packageName: String,
    val installedVersionName: String,
    val installedVersionCode: Long
)

enum class DownloadPhase {
    IDLE,
    DOWNLOADING,
    PAUSED,
    VERIFYING,
    INSTALLING,
    COMPLETED,
    FAILED
}

data class ApkDownloadProgress(
    val appId: String,
    val appName: String,
    val bytesDownloaded: Long,
    val totalBytes: Long,
    val phase: DownloadPhase,
    val message: String? = null
) {
    val percent: Int
        get() = if (totalBytes > 0) ((bytesDownloaded * 100) / totalBytes).toInt().coerceIn(0, 100) else 0
}
