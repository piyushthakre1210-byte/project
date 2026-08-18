# ArogyaRescue — Design Documentation

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLIENTS                                 │
│                                                                 │
│  ┌─────────────────┐        ┌──────────────────────────────┐   │
│  │   PWA / Browser │        │     Android APK (WebView)    │   │
│  │                 │        │                              │   │
│  │  app.js         │        │  MainActivity.java           │   │
│  │  Vanilla JS SPA │        │  WebAppInterface.java        │   │
│  │  Leaflet Map    │        │  (JS Bridge: vibrate, dial,  │   │
│  │  Socket.IO      │        │   WakeLock, SMS)             │   │
│  │  Web Speech API │        │                              │   │
│  │  Service Worker │        │  WebView loads same web app  │   │
│  └────────┬────────┘        └──────────────┬───────────────┘   │
└───────────┼──────────────────────────────────┼─────────────────┘
            │ HTTP + WebSocket                  │ HTTP + WebSocket
            ▼                                  ▼
┌─────────────────────────────────────────────────────────────────┐
│                      FLASK SERVER (port 5500)                   │
│                                                                 │
│   app.py                                                        │
│   ├── Flask routes (REST API)                                   │
│   ├── Flask-SocketIO (real-time events)                         │
│   ├── SYSTEM_STATE (in-memory global dict)                      │
│   ├── Background thread (live GPS tracking loop)                │
│   └── WhatsApp dispatch engine (3-tier gateway)                 │
└─────────────────────────────┬───────────────────────────────────┘
                              │ urllib.request
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      EXTERNAL SERVICES                          │
│                                                                 │
│  BigDataCloud    GeoJS    ipapi.co    ← IP geolocation          │
│  OSM Nominatim   BigDataCloud        ← Reverse geocoding        │
│  Twilio API      CallMeBot   Webhook ← WhatsApp dispatch        │
│  OSM Tiles       Esri Tiles          ← Map tiles                │
└─────────────────────────────────────────────────────────────────┘
```

---

## Component Architecture

### Backend Components (app.py)

```
app.py
│
├── SYSTEM_STATE                     Global in-memory application state
│
├── Startup
│   ├── init_startup_location()      Auto-detect host IP location on boot
│   └── generate_local_resources()   Seed ambulances, hospitals, volunteers
│
├── Helpers
│   ├── calculate_distance()         Haversine formula → km
│   ├── generate_local_resources()   Create nearby units from GPS offset
│   └── send_automated_whatsapp_message()  3-tier WhatsApp gateway
│
├── Background Threads
│   └── live_gps_tracking_loop()     Moves ambulance every 2s, emits SocketIO
│
├── REST Routes
│   ├── GET  /                       Serve index.html
│   ├── GET  /api/state              Full SYSTEM_STATE dump
│   ├── GET/POST /api/location/detect-ip    IP geolocation
│   ├── POST /api/location/update    Update GPS from client
│   ├── POST /api/sos/trigger        Core dispatch endpoint
│   ├── POST /api/sos/cancel         Cancel active SOS
│   ├── POST /api/sos/update-stage   Advance rescue stage 1→2→3→4
│   ├── POST /api/ai/severity        Symptom scoring + triage level
│   ├── POST /api/ai/assistant       NLP keyword triage + first aid steps
│   ├── POST /api/volunteers/dispatch   Alert nearby volunteers
│   ├── POST /api/profile/update     Update user medical profile
│   ├── POST /api/whatsapp/auto-send Manual WhatsApp trigger
│   ├── POST /api/whatsapp/test      Test gateway config
│   ├── GET  /api/whatsapp/history   Transmission log
│   └── GET/POST /api/whatsapp/config  Read/write gateway credentials
│
└── Socket.IO Events (Server → Client)
    ├── sos_event                    SOS triggered / cancelled / stage changed
    ├── location_updated             Location or nearby resources changed
    ├── live_location_stream         Ambulance GPS every 2s
    ├── whatsapp_delivery_event      WhatsApp send receipt
    └── volunteers_alerted           Volunteer broadcast sent
```

### Frontend Components (app.js + index.html)

```
index.html
├── <head>          CDN imports (Tailwind, Socket.IO, Leaflet, Lucide, Fonts)
├── <header>        Role switcher tabs + branding + Voice SOS / Install buttons
├── #app-container  Empty div — all views injected here by renderApp()
├── Modals (12+)    All hidden by default, toggled by JS
└── <audio>         Siren sound element

app.js
│
├── Global State
│   ├── state {}                     Mirror of SYSTEM_STATE from server
│   ├── socket                       Socket.IO client instance
│   ├── currentTab                   Active role tab: citizen/paramedic/hospital/profile
│   ├── userCoords / userAddress     Current GPS position
│   ├── mapInstance + markers        Leaflet map and pin references
│   ├── isVoiceSosListening          Voice SOS active flag
│   ├── areYouOkTimer                Crash detection countdown handle
│   └── wakeLockSentinel             Screen WakeLock reference
│
├── Initialization
│   ├── initLocalStorage()           Load profile from localStorage
│   ├── initSocketIO()               Connect + register all event handlers
│   ├── initPwaServiceWorker()       Register sw.js, capture install prompt
│   ├── detectCurrentLocation()      IP warmup + GPS request
│   ├── initContinuousLiveTracking() watchPosition loop
│   ├── initAccelerometerCrashDetection()  devicemotion listener
│   ├── initVoiceRecognition()       Prepare SpeechRecognition instance
│   ├── fetchState()                 GET /api/state
│   └── renderApp()                  First render
│
├── Rendering Engine
│   ├── renderApp()                  Master render — picks view based on state
│   ├── getCitizenDashboardHTML()    Default view: SOS orb, map, nearby units
│   ├── getDispatchedViewHTML()      Active SOS: gauges, crew, map, timeline
│   ├── getParamedicPortalHTML()     Paramedic mission view
│   ├── getHospitalPortalHTML()      Hospital trauma desk view
│   └── getProfileViewHTML()         Medical profile + contact form
│
├── SOS Engine
│   ├── startSosHold()               2s hold timer + SVG progress
│   ├── cancelSosHold()              Reset progress on release
│   ├── triggerEmergencySOS()        POST /api/sos/trigger + post-dispatch UI
│   └── cancelEmergencySOS()         POST /api/sos/cancel + cleanup
│
├── GPS Engine
│   ├── detectCurrentLocation()      IP geolocation + browser GPS
│   ├── initContinuousLiveTracking() watchPosition
│   ├── reverseGeocodeIndia()        Nominatim → BigDataCloud fallback
│   └── syncLocationWithBackend()    POST /api/location/update
│
├── Map Engine
│   ├── initInteractiveMap()         Create Leaflet map, place markers, draw routes
│   ├── updateLiveMapStream()        Move ambulance marker + update route polyline
│   └── updateDispatchedStatsUI()    Update speed/distance/ETA DOM elements
│
├── Feature Handlers
│   ├── showCrashDetectionModal()    "Are You OK?" countdown
│   ├── startVoiceSosListening()     Voice SOS activation
│   ├── showFirstAidModal()          First aid category + TTS narration
│   ├── showAiAssistantModal()       NLP triage chat
│   ├── showSeverityModal()          AI severity assessment form
│   ├── showVolunteersModal()        Nearby volunteer dispatch
│   ├── toggleNightBeacon()          Strobe overlay
│   └── broadcastToVolunteers()      POST /api/volunteers/dispatch
│
└── Utilities
    ├── fetchState()                 GET /api/state → update state object
    ├── playSirenSound()             Play <audio> siren element
    ├── requestScreenWakeLock()      navigator.wakeLock.request('screen')
    ├── releaseScreenWakeLock()      wakeLockSentinel.release()
    ├── showVoiceToast()             Temporary toast notification
    └── saveProfileToLocalStorage()  Persist profile to localStorage
```

---

## Data Models

### SOS Case Object
```json
{
  "case_id": "#AR-1234",
  "timestamp": "2026-08-15T13:23:55",
  "stage": 1,
  "source": "2-Second Press & Hold SOS Button",
  "severity": "Manual Emergency SOS Triggered",
  "victim": {
    "name": "Rahul Sharma",
    "phone": "+91XXXXXXXXXX",
    "blood_group": "A+",
    "allergies": "Penicillin",
    "medical_conditions": "Hypertension",
    "lat": 23.25,
    "lng": 77.41,
    "address": "MG Road, Bhopal, Madhya Pradesh"
  },
  "ambulance": {
    "id": "AMB-001",
    "plate": "MP-04-EM-1081",
    "type": "ALS Ambulance",
    "lat": 23.262,
    "lng": 77.425,
    "distance_km": 1.87,
    "eta_min": 4,
    "speed_kmh": 52,
    "status": "En Route",
    "crew": [
      { "name": "Dr. Amit Kumar", "role": "Emergency Physician" },
      { "name": "Priya Sharma", "role": "Senior Paramedic" },
      { "name": "Ravi Singh", "role": "Ambulance Driver" }
    ],
    "equipment": ["Defibrillator", "Oxygen Cylinder", "Spinal Board", "IV Kit"]
  },
  "hospital": {
    "name": "AIIMS Bhopal Trauma Centre",
    "address": "Saket Nagar, Bhopal",
    "lat": 23.235,
    "lng": 77.398,
    "distance_km": 3.2,
    "eta_min": 8,
    "trauma_level": "Level 1"
  },
  "volunteers_notified": [...],
  "whatsapp_sent": true,
  "whatsapp_delivery": { "status": "delivered", "message_id": "AR-WAMID-A1B2C3D4" },
  "timeline": [
    { "stage": 1, "status": "Ambulance Dispatched", "time": "13:23:55" }
  ]
}
```

### Ambulance Object
```json
{
  "id": "AMB-001",
  "plate": "MP-04-EM-1081",
  "type": "ALS Ambulance",
  "status": "Available",
  "lat": 23.262,
  "lng": 77.425,
  "distance_km": 1.87,
  "eta_min": 4,
  "crew": [...],
  "equipment": [...]
}
```

### User Profile Object
```json
{
  "name": "Rahul Sharma",
  "phone": "+91XXXXXXXXXX",
  "blood_group": "A+",
  "allergies": "Penicillin",
  "medical_conditions": "Hypertension",
  "contact": {
    "name": "Sunita Sharma",
    "relation": "Wife",
    "phone": "+91XXXXXXXXXX"
  }
}
```

### WhatsApp Transmission Receipt
```json
{
  "case_id": "#AR-1234",
  "phone": "+91XXXXXXXXXX",
  "recipient_name": "Sunita Sharma",
  "gateway": "callmebot",
  "status": "delivered",
  "message_id": "AR-WAMID-A1B2C3D4",
  "timestamp": "2026-08-15T13:23:56",
  "message_preview": "🚨 EMERGENCY ALERT — Rahul Sharma has triggered SOS..."
}
```

---

## API Reference

### REST Endpoints

#### `GET /api/state`
Returns the complete `SYSTEM_STATE`.
```json
{
  "active_sos": null,
  "current_location": { "lat": 23.25, "lng": 77.41, "city": "Bhopal", "state": "MP", "address": "..." },
  "user_profile": { ... },
  "ambulances": [...],
  "hospitals": [...],
  "volunteers": [...],
  "incidents_history": [...],
  "whatsapp_transmissions": [...]
}
```

#### `GET/POST /api/location/detect-ip`
Detects location from server IP. No request body needed.
```json
// Response
{ "success": true, "location": {...}, "ambulances": [...], "hospitals": [...], "volunteers": [...] }
```

#### `POST /api/location/update`
```json
// Request
{ "lat": 23.25, "lng": 77.41, "address": "MG Road", "city": "Bhopal", "state": "MP" }
// Response
{ "success": true, "location": {...}, "ambulances": [...] }
```

#### `POST /api/sos/trigger`
```json
// Request
{ "lat": 23.25, "lng": 77.41, "address": "...", "source": "Manual", "severity": "CRITICAL" }
// Response
{ "success": true, "message": "SOS Triggered", "case": { ...sos_case... }, "whatsapp_delivery": {...} }
```

#### `POST /api/sos/cancel`
No request body.
```json
// Response
{ "success": true, "message": "SOS Cancelled" }
```

#### `POST /api/sos/update-stage`
```json
// Request
{ "stage": 3 }
// Response
{ "success": true, "stage": 3, "case": { ...sos_case... } }
```

#### `POST /api/ai/severity`
```json
// Request
{ "consciousness": "alert", "bleeding": "severe", "breathing": "labored", "impact": "high" }
// Response
{ "triage_level": "RED", "score": 11, "action": "Immediate intervention required", "guidance": "..." }
```

#### `POST /api/ai/assistant`
```json
// Request
{ "query": "person is bleeding heavily from arm" }
// Response
{ "triage_level": "RED", "category": "bleeding", "response": "Step-by-step guidance...", "steps": [...] }
```

#### `POST /api/volunteers/dispatch`
No request body.
```json
// Response
{ "success": true, "volunteers": [...], "count": 3 }
```

#### `POST /api/profile/update`
```json
// Request
{ "name": "Rahul", "blood_group": "A+", "allergies": "None", ... }
// Response
{ "success": true, "profile": {...} }
```

#### `POST /api/whatsapp/config`
```json
// Request
{ "gateway": "twilio", "twilio_sid": "ACxxxx", "twilio_token": "xxxx", "twilio_from": "whatsapp:+14155238886" }
// Response
{ "success": true }
```

### Socket.IO Events

#### `sos_event` (server → client)
```json
{ "type": "TRIGGERED" | "CANCELLED" | "STAGE_UPDATED", "case": { ...sos_case... } }
```

#### `live_location_stream` (server → client, every 2s)
```json
{ "case_id": "#AR-1234", "ambulance_id": "AMB-001", "lat": 23.258, "lng": 77.422, "distance_km": 1.2, "eta_min": 3, "speed_kmh": 58, "stage": 1 }
```

#### `location_updated` (server → client)
```json
{ "location": {...}, "ambulances": [...], "hospitals": [...], "volunteers": [...] }
```

#### `whatsapp_delivery_event` (server → client)
```json
{ "status": "delivered", "gateway": "callmebot", "message_id": "AR-WAMID-XXXXXXXX", "phone": "+91...", "timestamp": "..." }
```

#### `volunteers_alerted` (server → client)
```json
{ "volunteers": [...], "count": 3 }
```

---

## UI Design System

### Color Palette
```css
--color-emergency:    oklch(0.55 0.22 25)    /* Red #dc2626 — primary emergency */
--color-safe:         oklch(0.65 0.18 145)   /* Emerald green — safe/ok state */
--color-warning:      oklch(0.75 0.18 70)    /* Amber — warning/moderate */
--color-surface:      oklch(0.13 0.02 255)   /* Dark slate #0f172a — background */
--color-surface-2:    oklch(0.18 0.02 255)   /* Lighter slate — card surface */
--color-text:         oklch(0.95 0.01 255)   /* Near white — primary text */
--color-text-muted:   oklch(0.65 0.02 255)   /* Muted — secondary text */
```

### Typography
| Use | Font | Weight |
|-----|------|--------|
| Display / headings | Space Grotesk | 600–700 |
| Body / UI | DM Sans | 400–500 |
| Monospace (case IDs) | System mono | 500 |

### Key UI Components

#### SOS Orb
- 160×160px circular button, radial gradient red
- SVG progress ring (r=76, stroke 8px) fills over 2s hold
- `.holding` state: scale 0.96, intense red shadow
- `.pulse-ring` pseudo-element: infinite scale+fade animation

#### Role Switcher Tabs
- 4 tabs: Citizen SOS / Paramedic Crew / Hospital Desk / Profile
- Active tab: bottom border `--color-emergency`, text white
- Inactive: muted text, no border

#### Surface Cards
- White/slate background, 1px border, 8px radius
- Subtle `translateY(-2px)` hover transform
- `.ambulance-inbound-card`: red border + alternating red/blue glow animation

#### Modals
- Fixed fullscreen overlay with `backdrop-filter: blur(8px)`
- Centered card max-width 480px
- Always has explicit close button

#### Night Rescue Beacon
- Fixed fullscreen overlay, z-index max
- `steps(1)` animation alternates white ↔ red at 0.6s interval
- Large "AMBULANCE STOP HERE" text

### Triage Color Codes
| Level | Color | Score |
|-------|-------|-------|
| RED — Critical | `#dc2626` | 10–14 |
| YELLOW — Moderate | `#f59e0b` | 5–9 |
| GREEN — Low | `#10b981` | 0–4 |

---

## Android App Design

### Screen Layout (activity_main.xml)
```
ConstraintLayout (fullscreen, edge-to-edge)
└── SwipeRefreshLayout
    └── WebView (match_parent)
        └── Loads Flask web app URL
```

### Native Bridge Interface (window.AndroidBridge)
| Method | Parameters | Native Action |
|--------|-----------|---------------|
| `vibrate(ms)` | long | `Vibrator.vibrate()` |
| `vibratePattern(pattern)` | long[] | `Vibrator.vibrate(VibrationEffect)` |
| `dialEmergencyNumber(number)` | String | `ACTION_DIAL` intent |
| `sendEmergencySms(phone, msg)` | String, String | `ACTION_VIEW` SMS intent |
| `onSosTriggered(caseId)` | String | Acquire `SCREEN_BRIGHT_WAKE_LOCK` |
| `onSosCancelled()` | — | Release WakeLock |
| `showToast(message)` | String | `Toast.makeText()` |
| `isNativeAndroidApp()` | — | Returns `true` |

### Deep Links
The app handles URLs matching `https://emergency.arogyarescue.in/*` via intent filter. Case-specific links open directly in the app.

### Server URL Configuration (strings.xml)
```xml
<!-- Emulator -->
<string name="server_url">http://10.0.2.2:5500</string>

<!-- LAN / physical device -->
<!-- <string name="server_url">http://10.36.91.244:5500</string> -->

<!-- Production -->
<!-- <string name="server_url">https://emergency.arogyarescue.in</string> -->
```

---

## PWA Design

### Manifest Configuration
```json
{
  "name": "ArogyaRescue — National 108 Emergency Response",
  "short_name": "ArogyaRescue",
  "display": "standalone",
  "orientation": "portrait",
  "theme_color": "#dc2626",
  "background_color": "#0f172a",
  "categories": ["medical", "health", "utilities", "safety"],
  "shortcuts": [
    { "name": "Trigger 108 Emergency SOS", "url": "/#sos" },
    { "name": "Paramedic Crew Portal",      "url": "/#paramedic" }
  ]
}
```

### Service Worker Strategy
| Request Type | Strategy |
|-------------|----------|
| `/api/*` | Network only (never cache) |
| `/socket.io/*` | Network only (never cache) |
| Static assets (CSS, JS, icons) | Network first → cache fallback |
| Navigation requests | Network first → cached `/` fallback |

### Cached Assets (v2)
`/`, `styles.css`, `app.js`, `manifest.json`, `icon-192.png`, `icon-512.png`, Google Fonts, Leaflet CSS+JS, Tailwind CDN, Socket.IO CDN, Lucide CDN.

---

## Security Considerations

- No authentication by design — emergency access must be instant
- No user data stored on server beyond session (in-memory only)
- WhatsApp credentials should be set via environment variables, not hardcoded
- Android `network_security_config.xml` allows cleartext only for development IPs — production must use HTTPS
- CORS is open (`*`) for development — restrict to specific origins in production
- `SECRET_KEY` in app.py should be changed to a secure random value for production
