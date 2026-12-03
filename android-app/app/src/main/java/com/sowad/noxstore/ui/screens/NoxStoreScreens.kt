package com.sowad.noxstore.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Apps
import androidx.compose.material.icons.filled.Explore
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.SportsEsports
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.SystemUpdate
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import coil.compose.AsyncImage
import com.sowad.noxstore.data.model.ApkDownloadProgress
import com.sowad.noxstore.data.model.AppCategory
import com.sowad.noxstore.data.model.DownloadPhase
import com.sowad.noxstore.data.model.InstalledPackageState
import com.sowad.noxstore.data.model.NoxApp
import com.sowad.noxstore.ui.viewmodel.StoreViewModel

enum class BottomNavTab(val route: String, val label: String) {
    HOME("home", "Home"),
    GAMES("games", "Games"),
    APPS("apps", "Apps"),
    UPDATES("updates", "Updates"),
    PROFILE("profile", "Profile")
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun NoxStoreRoot(viewModel: StoreViewModel) {
    val state by viewModel.uiState.collectAsState()
    val downloads by viewModel.downloads.collectAsState()
    val darkTheme by viewModel.darkTheme.collectAsState()

    val navController = rememberNavController()
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route ?: BottomNavTab.HOME.route
    val isDetailRoute = currentRoute.startsWith("details/")

    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = {
                    if (isDetailRoute) {
                        IconButton(onClick = { navController.popBackStack() }) {
                            Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                        }
                    }
                },
                title = {
                    Column {
                        Text("NOX STORE", fontWeight = FontWeight.Bold)
                        Text(
                            "Discover. Download. Experience.",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            )
        },
        bottomBar = {
            if (!isDetailRoute) {
                NavigationBar {
                    BottomNavTab.entries.forEach { tab ->
                        val icon = when (tab) {
                            BottomNavTab.HOME -> Icons.Default.Explore
                            BottomNavTab.GAMES -> Icons.Default.SportsEsports
                            BottomNavTab.APPS -> Icons.Default.Apps
                            BottomNavTab.UPDATES -> Icons.Default.SystemUpdate
                            BottomNavTab.PROFILE -> Icons.Default.Person
                        }
                        NavigationBarItem(
                            selected = currentRoute == tab.route,
                            onClick = {
                                navController.navigate(tab.route) {
                                    popUpTo(BottomNavTab.HOME.route) { saveState = true }
                                    launchSingleTop = true
                                    restoreState = true
                                }
                            },
                            icon = {
                                if (tab == BottomNavTab.UPDATES && state.updatesAvailable.isNotEmpty()) {
                                    BadgedBox(badge = { Badge { Text("${state.updatesAvailable.size}") } }) {
                                        Icon(icon, contentDescription = tab.label)
                                    }
                                } else {
                                    Icon(icon, contentDescription = tab.label)
                                }
                            },
                            label = { Text(tab.label) }
                        )
                    }
                }
            }
        }
    ) { padding ->
        NavHost(
            navController = navController,
            startDestination = BottomNavTab.HOME.route,
            modifier = Modifier.padding(padding)
        ) {
            composable(BottomNavTab.HOME.route) {
                CatalogFeedScreen(
                    apps = state.apps,
                    installedPackages = state.installedPackages,
                    downloads = downloads,
                    searchQuery = state.searchQuery,
                    selectedCategory = state.selectedCategory,
                    isLoading = state.isLoading,
                    errorMessage = state.errorMessage,
                    showCategories = true,
                    showSections = state.searchQuery.isBlank() && state.selectedCategory == "All",
                    onSearchChange = viewModel::setSearchQuery,
                    onCategorySelect = viewModel::setCategory,
                    onOpenApp = { app -> navController.navigate("details/${app.id}") },
                    onAction = { app -> viewModel.startInstallOrUpdate(app) }
                )
            }

            composable(BottomNavTab.GAMES.route) {
                val games = state.apps.filter { it.category.equals("Games", true) }
                CatalogFeedScreen(
                    apps = games,
                    installedPackages = state.installedPackages,
                    downloads = downloads,
                    searchQuery = state.searchQuery,
                    selectedCategory = "Games",
                    isLoading = state.isLoading,
                    errorMessage = state.errorMessage,
                    showCategories = false,
                    showSections = false,
                    onSearchChange = viewModel::setSearchQuery,
                    onCategorySelect = viewModel::setCategory,
                    onOpenApp = { app -> navController.navigate("details/${app.id}") },
                    onAction = { app -> viewModel.startInstallOrUpdate(app) }
                )
            }

            composable(BottomNavTab.APPS.route) {
                val nonGames = state.apps.filter { !it.category.equals("Games", true) }
                CatalogFeedScreen(
                    apps = nonGames,
                    installedPackages = state.installedPackages,
                    downloads = downloads,
                    searchQuery = state.searchQuery,
                    selectedCategory = state.selectedCategory,
                    isLoading = state.isLoading,
                    errorMessage = state.errorMessage,
                    showCategories = true,
                    showSections = false,
                    onSearchChange = viewModel::setSearchQuery,
                    onCategorySelect = viewModel::setCategory,
                    onOpenApp = { app -> navController.navigate("details/${app.id}") },
                    onAction = { app -> viewModel.startInstallOrUpdate(app) }
                )
            }

            composable(BottomNavTab.UPDATES.route) {
                UpdatesScreen(
                    updates = state.updatesAvailable,
                    installedPackages = state.installedPackages,
                    downloads = downloads,
                    onOpenApp = { app -> navController.navigate("details/${app.id}") },
                    onUpdate = { app -> viewModel.startInstallOrUpdate(app) }
                )
            }

            composable(BottomNavTab.PROFILE.route) {
                ProfileScreen(
                    darkTheme = darkTheme,
                    signedInEmail = state.signedInEmail,
                    installedCount = state.installedPackages.size,
                    updatesCount = state.updatesAvailable.size,
                    isFirebaseReady = state.isFirebaseReady,
                    onToggleTheme = viewModel::toggleTheme,
                    onSignIn = viewModel::signIn,
                    onSignOut = viewModel::signOut
                )
            }

            composable(
                route = "details/{appId}",
                arguments = listOf(navArgument("appId") { type = NavType.StringType })
            ) { entry ->
                val appId = entry.arguments?.getString("appId") ?: ""
                val targetApp = state.apps.firstOrNull { it.id == appId }
                if (targetApp != null) {
                    AppDetailScreen(
                        app = targetApp,
                        installed = state.installedPackages[targetApp.packageName],
                        progress = downloads[targetApp.id],
                        installStatusMessage = state.installStatusMessage,
                        signedInEmail = state.signedInEmail,
                        viewModel = viewModel,
                        onAction = { resume -> viewModel.startInstallOrUpdate(targetApp, resume) },
                        onPause = { viewModel.pauseDownload(targetApp.id) },
                        onCancel = { viewModel.cancelDownload(targetApp.id) }
                    )
                } else {
                    Column(
                        modifier = Modifier.fillMaxSize().padding(24.dp),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text("Application not found.")
                    }
                }
            }
        }
    }
}

@Composable
private fun CatalogFeedScreen(
    apps: List<NoxApp>,
    installedPackages: Map<String, InstalledPackageState>,
    downloads: Map<String, ApkDownloadProgress>,
    searchQuery: String,
    selectedCategory: String,
    isLoading: Boolean,
    errorMessage: String?,
    showCategories: Boolean,
    showSections: Boolean,
    onSearchChange: (String) -> Unit,
    onCategorySelect: (String) -> Unit,
    onOpenApp: (NoxApp) -> Unit,
    onAction: (NoxApp) -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            OutlinedTextField(
                value = searchQuery,
                onValueChange = onSearchChange,
                placeholder = { Text("Search apps, games, or packages") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
        }

        if (showCategories) {
            item {
                LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    item {
                        FilterChip(
                            selected = selectedCategory == "All",
                            onClick = { onCategorySelect("All") },
                            label = { Text("All") }
                        )
                    }
                    items(AppCategory.entries) { category ->
                        FilterChip(
                            selected = selectedCategory == category.label,
                            onClick = { onCategorySelect(category.label) },
                            label = { Text(category.label) }
                        )
                    }
                }
            }
        }

        when {
            isLoading -> {
                item {
                    Column(
                        modifier = Modifier.fillMaxWidth().padding(32.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        CircularProgressIndicator()
                    }
                }
            }
            errorMessage != null -> {
                item {
                    Text(errorMessage, color = MaterialTheme.colorScheme.error)
                }
            }
            apps.isEmpty() -> {
                item {
                    Text(
                        "No applications published in this view yet.",
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
            showSections -> {
                val featured = apps.filter { it.featured }
                val recommended = apps.filter { it.recommended }
                val popular = apps.sortedByDescending { it.downloadCount }.take(5)

                if (featured.isNotEmpty()) {
                    item {
                        Text("Featured", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    }
                    items(featured, key = { "feat_${it.id}" }) { app ->
                        AppListItemCard(
                            app = app,
                            installed = installedPackages[app.packageName],
                            progress = downloads[app.id],
                            onClick = { onOpenApp(app) },
                            onAction = { onAction(app) }
                        )
                    }
                }

                if (recommended.isNotEmpty()) {
                    item {
                        Text("Recommended", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    }
                    items(recommended, key = { "rec_${it.id}" }) { app ->
                        AppListItemCard(
                            app = app,
                            installed = installedPackages[app.packageName],
                            progress = downloads[app.id],
                            onClick = { onOpenApp(app) },
                            onAction = { onAction(app) }
                        )
                    }
                }

                item {
                    Text("Popular & New Releases", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                }
                items(popular, key = { "pop_${it.id}" }) { app ->
                    AppListItemCard(
                        app = app,
                        installed = installedPackages[app.packageName],
                        progress = downloads[app.id],
                        onClick = { onOpenApp(app) },
                        onAction = { onAction(app) }
                    )
                }
            }
            else -> {
                items(apps, key = { it.id }) { app ->
                    AppListItemCard(
                        app = app,
                        installed = installedPackages[app.packageName],
                        progress = downloads[app.id],
                        onClick = { onOpenApp(app) },
                        onAction = { onAction(app) }
                    )
                }
            }
        }
    }
}

@Composable
private fun AppListItemCard(
    app: NoxApp,
    installed: InstalledPackageState?,
    progress: ApkDownloadProgress?,
    onClick: () -> Unit,
    onAction: () -> Unit
) {
    val hasUpdate = installed != null && app.latestVersionCode > installed.installedVersionCode

    Card(
        modifier = Modifier.fillMaxWidth().clickable(onClick = onClick),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
    ) {
        Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            AsyncImage(
                model = app.iconAssetUrl,
                contentDescription = app.name,
                contentScale = ContentScale.Crop,
                modifier = Modifier.size(56.dp).clip(RoundedCornerShape(14.dp))
            )
            Spacer(modifier = Modifier.width(14.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(app.name, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(
                    "${app.developerName} · ${app.category}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    "v${app.latestVersionName} · ${formatSize(app.apkSizeBytes)}",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Spacer(modifier = Modifier.width(8.dp))
            Button(onClick = onAction) {
                Text(
                    when {
                        progress?.phase == DownloadPhase.DOWNLOADING -> "${progress.percent}%"
                        progress?.phase == DownloadPhase.VERIFYING -> "Verifying"
                        hasUpdate -> "Update"
                        installed != null -> "Reinstall"
                        else -> "Install"
                    }
                )
            }
        }
    }
}

@Composable
private fun AppDetailScreen(
    app: NoxApp,
    installed: InstalledPackageState?,
    progress: ApkDownloadProgress?,
    installStatusMessage: String?,
    signedInEmail: String?,
    viewModel: StoreViewModel,
    onAction: (Boolean) -> Unit,
    onPause: () -> Unit,
    onCancel: () -> Unit
) {
    val hasUpdate = installed != null && app.latestVersionCode > installed.installedVersionCode
    val reviews by viewModel.observeReviews(app.id).collectAsState(initial = emptyList())
    var ratingInput by remember { mutableIntStateOf(5) }
    var commentInput by remember { mutableStateOf("") }
    var reviewFeedback by remember { mutableStateOf<String?>(null) }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                AsyncImage(
                    model = app.iconAssetUrl,
                    contentDescription = app.name,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.size(72.dp).clip(RoundedCornerShape(16.dp))
                )
                Spacer(modifier = Modifier.width(16.dp))
                Column {
                    Text(app.name, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                    Text(app.developerName, color = MaterialTheme.colorScheme.primary)
                    Text(
                        "v${app.latestVersionName} (${app.latestVersionCode}) · ${formatSize(app.apkSizeBytes)} · ${app.downloadCount} downloads",
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
        }

        item {
            if (progress != null && (progress.phase == DownloadPhase.DOWNLOADING || progress.phase == DownloadPhase.PAUSED || progress.phase == DownloadPhase.VERIFYING)) {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    LinearProgressIndicator(
                        progress = { progress.percent / 100f },
                        modifier = Modifier.fillMaxWidth()
                    )
                    Text(progress.message ?: "${progress.phase.name} (${progress.percent}%)", style = MaterialTheme.typography.bodySmall)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        if (progress.phase == DownloadPhase.DOWNLOADING) {
                            Button(onClick = onPause) { Text("Pause") }
                        } else if (progress.phase == DownloadPhase.PAUSED) {
                            Button(onClick = { onAction(true) }) { Text("Resume") }
                        }
                        OutlinedButton(onClick = onCancel) { Text("Cancel") }
                    }
                }
            } else {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Button(
                        onClick = { onAction(false) },
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            when {
                                progress?.phase == DownloadPhase.FAILED -> "Retry Download"
                                hasUpdate -> "Update to v${app.latestVersionName}"
                                else -> "Install APK"
                            }
                        )
                    }
                    val statusMsg = progress?.message ?: installStatusMessage
                    if (!statusMsg.isNullOrBlank()) {
                        Text(statusMsg, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
                    }
                }
            }
        }

        if (app.screenshotUrls.isNotEmpty()) {
            item {
                Text("Screenshots", fontWeight = FontWeight.SemiBold)
                Spacer(modifier = Modifier.height(8.dp))
                LazyRow(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(app.screenshotUrls) { url ->
                        AsyncImage(
                            model = url,
                            contentDescription = "${app.name} screenshot",
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.height(180.dp).width(110.dp).clip(RoundedCornerShape(14.dp))
                        )
                    }
                }
            }
        }

        item {
            Text("About this app", fontWeight = FontWeight.SemiBold)
            Spacer(modifier = Modifier.height(4.dp))
            Text(app.description, style = MaterialTheme.typography.bodyMedium)
        }

        item {
            Text("What's new", fontWeight = FontWeight.SemiBold)
            Spacer(modifier = Modifier.height(4.dp))
            Text(app.whatsNew.ifBlank { "Initial release" }, style = MaterialTheme.typography.bodyMedium)
        }

        if (app.apkSha256.isNotBlank()) {
            item {
                Text("Package SHA-256", fontWeight = FontWeight.SemiBold)
                Spacer(modifier = Modifier.height(4.dp))
                Text(app.apkSha256, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }

        item {
            Text("Ratings & Reviews (${reviews.size})", fontWeight = FontWeight.SemiBold)
            if (signedInEmail != null) {
                Spacer(modifier = Modifier.height(8.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    (1..5).forEach { star ->
                        IconButton(onClick = { ratingInput = star }) {
                            Icon(
                                Icons.Default.Star,
                                contentDescription = "Rate $star",
                                tint = if (star <= ratingInput) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                }
                OutlinedTextField(
                    value = commentInput,
                    onValueChange = { commentInput = it },
                    placeholder = { Text("Write a review...") },
                    modifier = Modifier.fillMaxWidth()
                )
                Spacer(modifier = Modifier.height(8.dp))
                Button(onClick = {
                    if (commentInput.trim().length >= 2) {
                        viewModel.submitReview(app.id, ratingInput, commentInput) { err ->
                            reviewFeedback = err ?: "Review submitted."
                            if (err == null) commentInput = ""
                        }
                    }
                }) {
                    Text("Submit Review")
                }
                reviewFeedback?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall)
                }
            }
        }

        items(reviews, key = { it.id }) { rev ->
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Text("${rev.authorName} · ${rev.rating}/5", fontWeight = FontWeight.SemiBold)
                    Text(rev.comment, style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

@Composable
private fun UpdatesScreen(
    updates: List<NoxApp>,
    installedPackages: Map<String, InstalledPackageState>,
    downloads: Map<String, ApkDownloadProgress>,
    onOpenApp: (NoxApp) -> Unit,
    onUpdate: (NoxApp) -> Unit
) {
    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text("Available Updates (${updates.size})", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        }
        if (updates.isEmpty()) {
            item {
                Text("All installed NOX STORE apps are up to date.")
            }
        } else {
            items(updates, key = { it.id }) { app ->
                AppListItemCard(
                    app = app,
                    installed = installedPackages[app.packageName],
                    progress = downloads[app.id],
                    onClick = { onOpenApp(app) },
                    onAction = { onUpdate(app) }
                )
            }
        }
    }
}

@Composable
private fun ProfileScreen(
    darkTheme: Boolean,
    signedInEmail: String?,
    installedCount: Int,
    updatesCount: Int,
    isFirebaseReady: Boolean,
    onToggleTheme: () -> Unit,
    onSignIn: (String, String, (String) -> Unit) -> Unit,
    onSignOut: () -> Unit
) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var authError by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text("Profile & Settings", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Dark Theme")
            Switch(checked = darkTheme, onCheckedChange = { onToggleTheme() })
        }
        Text("Installed apps tracked: $installedCount")
        Text("Pending updates: $updatesCount")

        if (!isFirebaseReady) {
            Text(
                "Firebase is not configured in this build yet. Add google-services.json before signing in.",
                color = MaterialTheme.colorScheme.error,
                style = MaterialTheme.typography.bodySmall
            )
        } else if (signedInEmail != null) {
            Text("Signed in as $signedInEmail", style = MaterialTheme.typography.bodyMedium)
            OutlinedButton(onClick = onSignOut) { Text("Sign Out") }
        } else {
            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                label = { Text("Email") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Password") },
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                modifier = Modifier.fillMaxWidth()
            )
            authError?.let {
                Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
            }
            Button(
                onClick = {
                    authError = null
                    onSignIn(email, password) { err -> authError = err }
                },
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Sign In")
            }
        }
    }
}

private fun formatSize(bytes: Long): String {
    if (bytes <= 0L) return "0 B"
    val mb = bytes / (1024.0 * 1024.0)
    return if (mb >= 1.0) "%.1f MB".format(mb) else "${bytes / 1024} KB"
}
