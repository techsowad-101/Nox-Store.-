package com.sowad.noxstore.ui.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.sowad.noxstore.data.model.ApkDownloadProgress
import com.sowad.noxstore.data.model.AppReview
import com.sowad.noxstore.data.model.InstalledPackageState
import com.sowad.noxstore.data.model.NoxApp
import com.sowad.noxstore.data.repository.StoreRepository
import com.sowad.noxstore.installer.ApkDownloadManager
import com.sowad.noxstore.installer.InstallOutcome
import com.sowad.noxstore.installer.InstallStatusBus
import com.sowad.noxstore.installer.PackageUpdateDetector
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

data class StoreUiState(
    val isFirebaseReady: Boolean = true,
    val isLoading: Boolean = true,
    val apps: List<NoxApp> = emptyList(),
    val installedPackages: Map<String, InstalledPackageState> = emptyMap(),
    val updatesAvailable: List<NoxApp> = emptyList(),
    val searchQuery: String = "",
    val selectedCategory: String = "All",
    val errorMessage: String? = null,
    val signedInEmail: String? = null,
    val installStatusMessage: String? = null
)

private data class SessionMeta(
    val signedInEmail: String?,
    val installStatusMessage: String?,
    val refreshTick: Int
)

class StoreViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = StoreRepository(application)
    private val updateDetector = PackageUpdateDetector(application)
    private val downloadManager = ApkDownloadManager(application)

    private val _searchQuery = MutableStateFlow("")
    private val _selectedCategory = MutableStateFlow("All")
    private val _apps = MutableStateFlow<List<NoxApp>>(emptyList())
    private val _error = MutableStateFlow<String?>(null)
    private val _loading = MutableStateFlow(true)
    private val _darkTheme = MutableStateFlow(true)
    private val _signedInEmail = MutableStateFlow(repository.currentUser()?.email)
    private val _installStatusMessage = MutableStateFlow<String?>(null)
    private val _refreshTrigger = MutableStateFlow(0)

    val darkTheme: StateFlow<Boolean> = _darkTheme.asStateFlow()
    val downloads: StateFlow<Map<String, ApkDownloadProgress>> = downloadManager.downloads

    private val sessionMeta = combine(
        _signedInEmail,
        _installStatusMessage,
        _refreshTrigger
    ) { email, statusMsg, tick ->
        SessionMeta(email, statusMsg, tick)
    }

    private val catalogMeta = combine(
        _apps,
        _searchQuery,
        _selectedCategory,
        _loading,
        _error
    ) { apps, query, cat, loading, error ->
        Triple(apps, Pair(query, cat), Pair(loading, error))
    }

    val uiState: StateFlow<StoreUiState> = combine(catalogMeta, sessionMeta) { catalog, session ->
        val apps = catalog.first
        val (query, cat) = catalog.second
        val (loading, error) = catalog.third

        val installedMap = apps.associate { app ->
            app.packageName to updateDetector.getInstalledState(app.packageName)
        }.mapNotNull { (pkg, state) -> state?.let { pkg to it } }.toMap()

        val updates = apps.filter { app ->
            val inst = installedMap[app.packageName]
            inst != null && app.latestVersionCode > inst.installedVersionCode
        }

        val filtered = apps.filter { app ->
            val catOk = cat == "All" || app.category.equals(cat, ignoreCase = true)
            val qOk = query.isBlank() ||
                app.name.contains(query, ignoreCase = true) ||
                app.summary.contains(query, ignoreCase = true) ||
                app.packageName.contains(query, ignoreCase = true)
            catOk && qOk
        }

        StoreUiState(
            isFirebaseReady = repository.isFirebaseReady,
            isLoading = loading,
            apps = filtered,
            installedPackages = installedMap,
            updatesAvailable = updates,
            searchQuery = query,
            selectedCategory = cat,
            errorMessage = error,
            signedInEmail = session.signedInEmail,
            installStatusMessage = session.installStatusMessage
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), StoreUiState())

    init {
        if (!repository.isFirebaseReady) {
            _loading.value = false
            _error.value = "Firebase configuration (google-services.json) is required to load live apps."
        } else {
            viewModelScope.launch {
                try {
                    repository.observePublishedApps().collect { list ->
                        _apps.value = list
                        _loading.value = false
                        _error.value = null
                    }
                } catch (ex: Exception) {
                    _loading.value = false
                    _error.value = ex.localizedMessage ?: "Failed to load catalog."
                }
            }
        }

        viewModelScope.launch {
            InstallStatusBus.outcomes.collect { outcome: InstallOutcome ->
                _installStatusMessage.value = outcome.message
                if (outcome.success) {
                    _refreshTrigger.value += 1
                }
            }
        }
    }

    fun observeReviews(appId: String): Flow<List<AppReview>> = repository.observeReviews(appId)

    fun setSearchQuery(query: String) {
        _searchQuery.value = query
    }

    fun setCategory(category: String) {
        _selectedCategory.value = category
    }

    fun toggleTheme() {
        _darkTheme.value = !_darkTheme.value
    }

    fun refreshInstalledPackages() {
        _refreshTrigger.value += 1
    }

    fun signIn(email: String, password: String, onError: (String) -> Unit) {
        viewModelScope.launch {
            try {
                val user = repository.signInWithEmail(email, password)
                _signedInEmail.value = user?.email
            } catch (ex: Exception) {
                onError(ex.localizedMessage ?: "Sign-in failed.")
            }
        }
    }

    fun signOut() {
        repository.signOut()
        _signedInEmail.value = null
    }

    fun submitReview(appId: String, rating: Int, comment: String, onDone: (String?) -> Unit) {
        viewModelScope.launch {
            try {
                repository.submitReview(appId, rating, comment)
                onDone(null)
            } catch (ex: Exception) {
                onDone(ex.localizedMessage ?: "Failed to publish review.")
            }
        }
    }

    fun startInstallOrUpdate(app: NoxApp, resume: Boolean = false) {
        viewModelScope.launch {
            downloadManager.downloadVerifyAndInstall(
                app = app,
                resume = resume,
                resolveFallbackUrl = {
                    repository.resolveApkStorageDownloadUrl("apks/${app.apkFileId}.apk")
                },
                onVerified = {
                    repository.recordVerifiedDownload(app)
                }
            )
        }
    }

    fun pauseDownload(appId: String) = downloadManager.pauseDownload(appId)
    fun cancelDownload(appId: String) = downloadManager.cancelDownload(appId)
}
