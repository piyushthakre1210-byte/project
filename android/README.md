# 📱 ArogyaRescue Android App & APK Build Guide

Official Android Application Configuration for **ArogyaRescue 108 Emergency Dispatch Network**.

---

## 📁 Project Structure

```
android/
├── API_DOCUMENTATION.md                  # Complete REST & WebSocket API Specification
├── README.md                             # This setup and build guide
├── build.gradle                          # Root project build configuration
├── settings.gradle                       # Android module settings
├── gradle.properties                     # JVM & AndroidX settings
└── app/
    ├── build.gradle                      # App-level build config (SDK 34, AndroidX, OkHttp, Socket.IO)
    ├── proguard-rules.pro                # Code obfuscation & release optimization rules
    └── src/
        └── main/
            ├── AndroidManifest.xml       # Full permissions (GPS, Mic, SMS, Call, WakeLock, Boot)
            ├── java/in/arogyarescue/emergency/
            │   ├── MainActivity.java     # Fullscreen WebView with Native GPS & Voice Bridge
            │   ├── ArogyaRescueApiClient.java # Native Java REST SDK for Android
            │   ├── WebAppInterface.java  # JavaScript <-> Native Android Interface
            │   └── EmergencyBootReceiver.java # Boot watchdog receiver
            └── res/
                ├── values/
                │   ├── strings.xml       # Server URL & App configuration
                │   ├── colors.xml        # Theme colors
                │   └── styles.xml        # Window themes
                ├── layout/
                │   └── activity_main.xml # Main UI layout
                └── xml/
                    └── network_security_config.xml # Cleartext HTTP allowance for local dev
```

---

## 🚀 Quick Start: Building the APK

### Option A: Using Android Studio (Recommended)

1. Open **Android Studio**.
2. Click **Open Project** and select the `android/` directory (`c:\Users\LAPPYFY\OneDrive\Desktop\buildathon\android`).
3. Allow Gradle to sync dependencies.
4. **Configure Server URL** in `app/src/main/res/values/strings.xml`:
   - **For Android Studio Emulator:** `http://10.0.2.2:5500`
   - **For Physical Android Device on same Wi-Fi:** `http://10.36.91.244:5500` (Your PC's IP)
   - **For Production Cloud:** `https://emergency.arogyarescue.in`
5. Click **Build** → **Build Bundle(s) / APK(s)** → **Build APK(s)**.
6. The generated APK will be available in:
   `android/app/build/outputs/apk/debug/app-debug.apk`

---

### Option B: Building via Command Line (Gradle)

If you have Android SDK and Gradle installed:

```bash
# Navigate to android folder
cd android

# Build Debug APK
./gradlew assembleDebug

# Output APK path:
# app/build/outputs/apk/debug/app-debug.apk
```

To install directly to a connected Android device:
```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

---

## ⚡ Native Android Features Included

1. **High-Precision GPS Hardware Bridge:**
   - Automatically prompts and handles runtime `ACCESS_FINE_LOCATION` and `ACCESS_COARSE_LOCATION`.
   - Bridges hardware GPS directly to Leaflet Map and 108 Dispatch backend.

2. **Hands-free Voice SOS Microphone Input:**
   - WebRTC permission bridge for continuous voice keyword detection ("Help me", "Emergency").

3. **1-Tap Emergency SIM Calling:**
   - Directly dials **108** (Ambulance), **112** (Unified SOS), or **100** (Police).

4. **Emergency SMS Dispatch:**
   - Sends auto-filled SMS with exact GPS coordinates and live tracking link.

5. **Screen WakeLock & Crash Protection:**
   - Keeps the screen active and bright during active emergency rescue dispatches.

6. **Network Security Configuration:**
   - Configured with `network_security_config.xml` to allow testing over local Wi-Fi / IP (`http://10.0.2.2:5500` / `http://10.36.91.244:5500`) without HTTPS certificate errors.

---

## 📖 API Documentation

For the complete REST & WebSocket API specification (endpoints, request/response formats, curl examples), see:
👉 [API_DOCUMENTATION.md](API_DOCUMENTATION.md)
