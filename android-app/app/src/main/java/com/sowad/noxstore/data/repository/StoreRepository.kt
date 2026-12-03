package com.sowad.noxstore.data.repository

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreSettings
import com.google.firebase.firestore.PersistentCacheSettings
import com.google.firebase.storage.FirebaseStorage
import com.sowad.noxstore.BuildConfig
import com.sowad.noxstore.NoxStoreApplication
import com.sowad.noxstore.data.model.AppReview
import com.sowad.noxstore.data.model.NoxApp
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.tasks.await
import java.util.UUID

class StoreRepository(context: Context) {
    val isFirebaseReady: Boolean = NoxStoreApplication.ensureFirebaseInitialized(context)

    private val firestore: FirebaseFirestore? by lazy {
        if (!isFirebaseReady) return@lazy null
        val app = FirebaseApp.getInstance()
        val dbId = BuildConfig.FIRESTORE_DATABASE_ID
        val instance = if (dbId.isNotBlank() && dbId != "(default)") {
            FirebaseFirestore.getInstance(app, dbId)
        } else {
            FirebaseFirestore.getInstance(app)
        }
        try {
            instance.firestoreSettings = FirebaseFirestoreSettings.Builder()
                .setLocalCacheSettings(PersistentCacheSettings.newBuilder().build())
                .build()
        } catch (_: IllegalStateException) {
            // Settings already applied for this Firestore instance
        }
        instance
    }

    private val auth: FirebaseAuth? by lazy {
        if (!isFirebaseReady) null else FirebaseAuth.getInstance()
    }

    private val storage: FirebaseStorage? by lazy {
        if (!isFirebaseReady) null else FirebaseStorage.getInstance()
    }

    private fun resolveAssetUrl(raw: String): String {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return ""
        if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) return trimmed
        val base = BuildConfig.STORE_BASE_URL.trimEnd('/')
        return if (base.isNotEmpty() && trimmed.startsWith("/")) "$base$trimmed" else trimmed
    }

    fun currentUser(): FirebaseUser? = auth?.currentUser

    suspend fun signInWithEmail(email: String, password: String): FirebaseUser? {
        val firebaseAuth = auth ?: error("Firebase is not configured.")
        val result = firebaseAuth.signInWithEmailAndPassword(email.trim(), password).await()
        return result.user
    }

    fun signOut() {
        auth?.signOut()
    }

    suspend fun resolveApkStorageDownloadUrl(storagePath: String): String? {
        val firebaseStorage = storage ?: return null
        return firebaseStorage.reference.child(storagePath).downloadUrl.await().toString()
    }

    fun observePublishedApps(): Flow<List<NoxApp>> {
        val db = firestore ?: return flowOf(emptyList())
        return callbackFlow {
            val listener = db.collection("apps")
                .whereEqualTo("status", "published")
                .addSnapshotListener { snapshot, error ->
                    if (error != null) {
                        close(error)
                        return@addSnapshotListener
                    }
                    val items = snapshot?.documents?.mapNotNull { doc ->
                        val data = doc.data ?: return@mapNotNull null
                        NoxApp(
                            id = doc.id,
                            name = data["name"] as? String ?: "",
                            packageName = data["packageName"] as? String ?: "",
                            developerName = data["developerName"] as? String ?: "NOX Studio",
                            summary = data["summary"] as? String ?: "",
                            description = data["description"] as? String ?: "",
                            category = data["category"] as? String ?: "Tools",
                            iconAssetUrl = resolveAssetUrl(data["iconAssetUrl"] as? String ?: ""),
                            screenshotUrls = (data["screenshotUrls"] as? List<*>)
                                ?.filterIsInstance<String>()
                                ?.map(::resolveAssetUrl)
                                ?: emptyList(),
                            latestVersionName = data["latestVersionName"] as? String ?: "1.0.0",
                            latestVersionCode = (data["latestVersionCode"] as? Number)?.toLong() ?: 1L,
                            apkFileId = data["apkFileId"] as? String ?: "",
                            apkFileName = data["apkFileName"] as? String ?: "",
                            apkSizeBytes = (data["apkSizeBytes"] as? Number)?.toLong() ?: 0L,
                            apkSha256 = data["apkSha256"] as? String ?: "",
                            whatsNew = data["whatsNew"] as? String ?: "",
                            featured = data["featured"] as? Boolean ?: false,
                            recommended = data["recommended"] as? Boolean ?: false,
                            popularScore = (data["popularScore"] as? Number)?.toDouble() ?: 0.0,
                            downloadCount = (data["downloadCount"] as? Number)?.toLong() ?: 0L,
                            ratingAvg = (data["ratingAvg"] as? Number)?.toDouble() ?: 0.0,
                            ratingCount = (data["ratingCount"] as? Number)?.toLong() ?: 0L,
                            status = data["status"] as? String ?: "published",
                            updatedAtMillis = (data["updatedAt"] as? Timestamp)?.toDate()?.time ?: 0L
                        )
                    }.orEmpty().sortedByDescending { it.updatedAtMillis }
                    trySend(items)
                }
            awaitClose { listener.remove() }
        }
    }

    fun observeReviews(appId: String): Flow<List<AppReview>> {
        val db = firestore ?: return flowOf(emptyList())
        return callbackFlow {
            val listener = db.collection("apps")
                .document(appId)
                .collection("reviews")
                .whereEqualTo("visible", true)
                .addSnapshotListener { snapshot, error ->
                    if (error != null) {
                        trySend(emptyList())
                        return@addSnapshotListener
                    }
                    val list = snapshot?.documents?.mapNotNull { doc ->
                        val data = doc.data ?: return@mapNotNull null
                        AppReview(
                            id = doc.id,
                            appId = data["appId"] as? String ?: appId,
                            authorUid = data["authorUid"] as? String ?: "",
                            authorName = data["authorName"] as? String ?: "NOX Member",
                            rating = (data["rating"] as? Number)?.toInt() ?: 5,
                            comment = data["comment"] as? String ?: "",
                            updatedAtMillis = (data["updatedAt"] as? Timestamp)?.toDate()?.time ?: 0L
                        )
                    }.orEmpty().sortedByDescending { it.updatedAtMillis }
                    trySend(list)
                }
            awaitClose { listener.remove() }
        }
    }

    suspend fun recordVerifiedDownload(app: NoxApp) {
        val db = firestore ?: return
        val user = auth?.currentUser ?: return
        val dlId = "dl_${UUID.randomUUID().toString().replace("-", "").take(16)}"
        val batch = db.batch()
        val dlRef = db.collection("downloads").document(dlId)
        batch.set(
            dlRef,
            mapOf(
                "id" to dlId,
                "userId" to user.uid,
                "appId" to app.id,
                "packageName" to app.packageName,
                "versionCode" to app.latestVersionCode,
                "sha256Verified" to true,
                "createdAt" to FieldValue.serverTimestamp()
            )
        )
        val appRef = db.collection("apps").document(app.id)
        batch.update(
            appRef,
            mapOf(
                "downloadCount" to FieldValue.increment(1),
                "popularScore" to FieldValue.increment(1),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        )
        batch.commit().await()
    }

    suspend fun submitReview(appId: String, rating: Int, comment: String) {
        val db = firestore ?: error("Firebase is not configured.")
        val user = auth?.currentUser ?: error("Sign in required to submit a review.")
        val reviewId = "rev_${user.uid}"
        val reviewRef = db.collection("apps").document(appId)
            .collection("reviews").document(reviewId)
        reviewRef.set(
            mapOf(
                "id" to reviewId,
                "appId" to appId,
                "authorUid" to user.uid,
                "authorName" to (user.displayName ?: user.email ?: "NOX Member"),
                "rating" to rating.coerceIn(1, 5),
                "comment" to comment.trim().take(1000),
                "visible" to true,
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()
    }
}
