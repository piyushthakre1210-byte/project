# ArogyaRescue — Project Documentation

## Overview

**ArogyaRescue** is India's national 108 emergency ambulance dispatch platform — a real-time medical emergency response system that lets any citizen trigger an SOS, get the nearest ambulance dispatched, receive AI first-aid guidance, and automatically notify family via WhatsApp, all without login or registration.

- **Tagline:** FAST CARE. SAVE LIFE.
- **Domain:** `emergency.arogyarescue.in`
- **Type:** Progressive Web App (PWA) + Native Android APK
- **Server port:** 5500
- **Built for:** Buildathon 2026

---

## Target Users

| User | Role |
|------|------|
| Citizens | Anyone in a medical emergency who needs 108 dispatch |
| Paramedic Crews | Ambulance drivers and EMTs receiving and progressing missions |
| Hospital Trauma Desks | Emergency rooms needing advance notice of incoming patients |
| Good Samaritan Volunteers | Nearby CPR-certified community first responders |

---

## The 12 Core Features

### Feature 1 — Automatic Crash Detection + "Are You OK?" Countdown
Phone accelerometer monitors G-force continuously via `DeviceMotionEvent`. If total acceleration exceeds 32 m/s² (~3.3G), a 10-second countdown modal appears. If no user response within 10 seconds, an emergency SOS is automatically dispatched.

### Feature 2 — Live Multi-Tier GPS Engine
- `navigator.geolocation.watchPosition` with high-accuracy mode
- Falls back to standard accuracy on timeout
- IP geolocation via `/api/location/detect-ip` as an instant warm-up
- Reverse geocoding via OpenStreetMap Nominatim (primary) and BigDataCloud (fallback)
- Rate-limited to one Nominatim call every 4 seconds

### Feature 3 — Nearest Ambulance & Hospital Finder
Backend calculates real Haversine distances from user GPS to generated nearby units. Displays closest ambulance with ETA, distance, crew details, and equipment list.

### Feature 4 — Emergency Contacts — SIM Call / SMS / WhatsApp
- Direct `tel:` links for one-tap calling
- Pre-filled SMS with GPS coordinates
- Server-side automated WhatsApp dispatch to kin with zero manual action

### Feature 5 — Direct SIM Emergency Hotline Dialing
One-tap buttons to call:
- **108** — National Ambulance
- **112** — Unified Emergency
- **100** — Police
- Stored kin contact

### Feature 6 — Interactive First Aid Guidance Hub
Five categories: Bleeding, Fracture, Burns, Unconscious, Breathing. Step-by-step protocols displayed in a modal. Text-to-speech narration via Web Speech Synthesis API (`en-IN` voice).

### Feature 7 — Voice-Controlled SOS
Continuous `webkitSpeechRecognition` listening for trigger phrases:
`"help me"`, `"help"`, `"emergency"`, `"save me"`, `"accident"`, `"ambulance"`, `"bachao"`
Auto-triggers full SOS dispatch on detection.

### Feature 8 — Offline Mode & PWA
Service Worker caches all static assets. `localStorage` persists the medical profile. Online/offline status banner. Full PWA manifest with home-screen shortcuts.

### Feature 9 — Medical Profile & Kin Contact Store
Stores: name, phone, blood group, allergies, medical conditions, emergency contact name/relation/phone. Saved to `localStorage` and synced to backend via `POST /api/profile/update`. Pre-filled into every SOS dispatch automatically.

### Feature 10 — AI Accident Severity Assessment
Form with consciousness level, bleeding severity, and breathing status. Backend scores symptoms on a 0–14 point scale and returns RED/YELLOW/GREEN triage classification with action guidance.

### Feature 11 — AI Emergency Assistant (Natural Language Triage)
Chat interface with voice input (Speech-to-Text). Sends queries to `POST /api/ai/assistant`. Backend keyword-matches against medical scenarios and returns step-by-step first-aid guidance. Text-to-speech output available.

### Feature 12 — Crowdsourced Volunteer Dispatch
Displays 3 nearby Good Samaritan volunteers (name, role, distance, ETA, phone). "Broadcast Alert" calls `POST /api/volunteers/dispatch`, marks them as "Accepted & En Route", and emits a `volunteers_alerted` Socket.IO event.

---

## Additional Capabilities

- **2-Second Press-and-Hold SOS Orb** — prevents accidental triggers; SVG progress ring fills over 2 seconds with haptic feedback
- **Crash Simulator** — 3 demo scenarios (Vehicle Collision 4.8G, Rollover, Motorcycle Fall) for testing the crash detection flow
- **Live Leaflet Map** — OpenStreetMap + Esri satellite tiles with animated victim/ambulance/hospital pins and live route polylines
- **Dispatched Live View** — ambulance telemetry gauges (speed, distance, ETA), paramedic crew roster, equipment checklist
- **Night Rescue Beacon** — full-screen strobing red/white overlay reading "AMBULANCE STOP HERE"
- **Paramedic Crew Portal** — mission details, victim medical info, rescue stage progression buttons
- **Hospital Trauma Desk Portal** — incoming patient info, reserve trauma bay, alert blood bank
- **Automated WhatsApp Engine** — 3-tier: Twilio Business API → CallMeBot → Custom Webhook
- **Screen WakeLock** — keeps screen on during active SOS (`navigator.wakeLock` + Android `PowerManager`)
- **Share Live Tracking Link** — Web Share API or clipboard copy of case URL
- **PWA Install Prompt** — captures `beforeinstallprompt`, shows install banner

---

## Tech Stack

### Backend
| Component | Technology |
|-----------|-----------|
| Runtime | Python 3.14 |
| Web Framework | Flask 3.0.3 |
| Real-time | Flask-SocketIO 5.6.1 (async_mode: `threading`) |
| CORS | Flask-CORS 6.0.5 |
| HTTP Client | `urllib.request` (stdlib) |
| Threading | Python `threading.Thread` |
| State | In-memory `SYSTEM_STATE` dict (no database) |

### Frontend
| Component | Technology |
|-----------|-----------|
| Rendering | Flask `render_template` + client-side DOM injection |
| CSS Framework | Tailwind CSS v3 (CDN, JIT) |
| Custom Styles | `static/css/styles.css` (oklch design tokens) |
| Map | Leaflet.js 1.9.4 |
| Real-time | Socket.IO 4.7.5 (client) |
| Icons | Lucide Icons (CDN) |
| Fonts | Google Fonts: Space Grotesk + DM Sans |
| Speech | Web Speech API (Recognition + Synthesis) |
| PWA | Service Worker + Web App Manifest |
| Storage | `localStorage` |

### Android App
| Component | Technology |
|-----------|-----------|
| Language | Java |
| Min SDK | 24 (Android 7.0) |
| Target SDK | 34 (Android 14) |
| Build | Gradle 8.2.2 + AGP |
| WebView | `android.webkit.WebView` (fullscreen, JS-enabled) |
| HTTP Client | OkHttp 4.12.0 |
| JSON | Gson 2.10.1 |
| Real-time | Socket.IO Client 2.1.0 |
| UI | ConstraintLayout + Material Components 1.11.0 |

---

## Project Structure

```
buildathon/
│
├── app.py                          # Flask backend — all routes, SocketIO, AI engine, WhatsApp dispatch
│
├── templates/
│   └── index.html                  # Single HTML shell — all views injected by app.js
│
├── static/
│   ├── css/
│   │   └── styles.css              # Design system: oklch tokens, SOS orb, animations, modals, map
│   ├── js/
│   │   └── app.js                  # Entire frontend (~1600 lines): state, GPS, SocketIO, all feature handlers
│   ├── manifest.json               # PWA manifest: icons, shortcuts, display mode, theme color
│   ├── sw.js                       # Service Worker: cache-first static, network-first API
│   ├── favicon.png
│   ├── icons/
│   │   ├── icon-192.png            # PWA icon
│   │   └── icon-512.png            # PWA icon
│   └── img/
│       ├── logo.png
│       ├── logo.jpg
│       ├── logo-transparent.png
│       └── logo-emblem.png
│
├── android/
│   ├── README.md                   # Android build guide
│   ├── API_DOCUMENTATION.md        # REST + WebSocket API reference with curl examples
│   ├── build.gradle                # Root Gradle config
│   ├── settings.gradle
│   ├── gradle.properties           # JVM heap 2GB, AndroidX flags
│   ├── gradlew / gradlew.bat
│   ├── gradle/wrapper/
│   └── app/
│       ├── build.gradle            # App-level: dependencies
│       ├── proguard-rules.pro
│       └── src/main/
│           ├── AndroidManifest.xml # Permissions, deep links, boot receiver
│           ├── java/in/arogyarescue/emergency/
│           │   ├── MainActivity.java           # WebView host + permissions + WakeLock
│           │   ├── WebAppInterface.java         # JS bridge: vibrate, dial, SMS, WakeLock
│           │   ├── ArogyaRescueApiClient.java   # Native OkHttp REST SDK (standalone)
│           │   └── EmergencyBootReceiver.java   # Boot watchdog placeholder
│           └── res/
│               ├── layout/activity_main.xml
│               ├── values/strings.xml           # App name + server URLs
│               ├── values/colors.xml
│               ├── values/styles.xml
│               ├── drawable/progress_drawable.xml
│               └── xml/network_security_config.xml  # Cleartext HTTP allow-list for dev
│
└── project.md / workflow.md / design.md / kiro-instruction.md
```

---

## External APIs Used

| API | Purpose |
|-----|---------|
| OpenStreetMap Nominatim | GPS reverse geocoding (primary) |
| BigDataCloud | IP geolocation + reverse geocoding (fallback) |
| GeoJS | IP geolocation (2nd fallback) |
| ipapi.co | IP geolocation (3rd fallback) |
| Twilio Messages API | WhatsApp Business dispatch |
| CallMeBot WhatsApp API | Free WhatsApp dispatch |
| OpenStreetMap tile server | Street map tiles |
| Esri ArcGIS World Imagery | Satellite map tiles |
| Google Fonts | Space Grotesk + DM Sans |
| Mixkit CDN | Siren alert sound MP3 |

---

## Running the Project

### Prerequisites
- Python 3.14 at `C:\Users\LAPPYFY\AppData\Local\Python\pythoncore-3.14-64\python.exe`
- Dependencies: `flask`, `flask-cors`, `flask-socketio` (all pre-installed)

### Start the server
```powershell
& "C:\Users\LAPPYFY\AppData\Local\Python\pythoncore-3.14-64\python.exe" app.py
```

### Access
- Local: http://127.0.0.1:5500
- LAN: http://10.36.91.244:5500

### Android (Development)
```bash
# In android/ directory
./gradlew assembleDebug
# APK at: android/app/build/outputs/apk/debug/app-debug.apk
```

---

## Key Design Decisions

- **No database** — all state lives in Python `SYSTEM_STATE` dict. Server restart clears all data. This is intentional for a buildathon/demo context.
- **No authentication** — zero-login by design. Core principle: anyone in distress can trigger SOS instantly.
- **WebView-first Android** — the Android APK is a thin native wrapper. Its sole job is bridging hardware (GPS, WakeLock, `tel:`, vibration, microphone) to the web app.
- **Simulated emergency data** — ambulances, hospitals, and volunteers are generated at offset coordinates from the user's real GPS. Distances are mathematically real (Haversine); the units themselves are fictional.
- **WhatsApp gateway** — fully functional with Twilio or CallMeBot credentials. Without credentials, simulates delivery with a fake WAMID receipt while keeping all UI flows intact.
