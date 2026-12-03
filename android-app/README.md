# NOX STORE — Android Build & Release Guide (`com.sowad.noxstore`)

**Tagline:** *Discover. Download. Experience.*

## Configuration
- **Package / Application ID:** `com.sowad.noxstore`
- **Compile / Target SDK:** 36 (`minSdk = 26`)
- **Language / UI:** Kotlin 2.1, Jetpack Compose, Material 3
- **JDK:** Java 17
- **Version:** `1.0.0` (`versionCode = 1`)

## Required Firebase & Backend Setup
1. **Firebase Config (`google-services.json`):**
   - Download `google-services.json` for `com.sowad.noxstore` from your Firebase project console.
   - Place it locally at `android-app/app/google-services.json` (or store its Base64 string in GitHub Secret `GOOGLE_SERVICES_JSON`).
2. **Backend Store URL (`NOX_STORE_BASE_URL`):**
   - Set `NOX_STORE_BASE_URL` to your deployed NOX STORE Express/Cloud Run URL so the Android app streams APKs from `/api/download/:fileId`.

## Building Locally (Android Studio or CLI)
```bash
cd android-app
export NOX_STORE_BASE_URL="https://your-nox-store-url"
gradle testDebugUnitTest lintDebug
gradle assembleDebug

# Signed Release APK & AAB
export NOX_KEYSTORE_PATH="/path/to/nox-release.jks"
export NOX_KEYSTORE_PASSWORD="your-store-password"
export NOX_KEY_ALIAS="nox-release"
export NOX_KEY_PASSWORD="your-key-password"
gradle assembleRelease bundleRelease
```

Outputs:
- `app/build/outputs/apk/debug/app-debug.apk`
- `app/build/outputs/apk/release/app-release.apk`
- `app/build/outputs/bundle/release/app-release.aab`

## GitHub Actions Release Signing Secrets
Add these secrets under **Repository Settings → Secrets and variables → Actions**:
- `GOOGLE_SERVICES_JSON`: Base64-encoded `google-services.json` (`base64 -w 0 google-services.json`)
- `NOX_KEYSTORE_BASE64`: Base64-encoded release `.jks` keystore (`base64 -w 0 nox-release.jks`)
- `NOX_KEYSTORE_PASSWORD`: Release keystore password
- `NOX_KEY_ALIAS`: Key alias inside the keystore
- `NOX_KEY_PASSWORD`: Key password
- `NOX_STORE_BASE_URL`: Hosted NOX STORE server URL

## Device Installation Instructions
1. Download `app-debug.apk` or `app-release.apk` from the GitHub Actions workflow artifacts.
2. Transfer or download onto an Android 8.0+ (API 26+) device.
3. Approve **Install unknown apps** when prompted by Android, then confirm installation in the system package installer.
