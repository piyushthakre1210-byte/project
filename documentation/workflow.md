# ArogyaRescue — Workflow Documentation

## System Workflows

This document describes every major workflow in ArogyaRescue — from user journeys to internal data flows and background processes.

---

## 1. Application Startup Flow

```
Server boots (python app.py)
│
├── init_startup_location()
│   ├── Calls BigDataCloud API with machine IP
│   ├── Parses city, state, lat, lng from response
│   └── Sets SYSTEM_STATE["current_location"]
│
├── generate_local_resources(lat, lng, city, state)
│   ├── Creates 3 ambulances at fixed coordinate offsets
│   ├── Creates 3 hospitals at fixed coordinate offsets
│   ├── Creates 3 Good Samaritan volunteers
│   ├── Calculates Haversine distance + ETA for each
│   └── Sets SYSTEM_STATE["ambulances"], ["hospitals"], ["volunteers"]
│
├── Flask + SocketIO starts on 0.0.0.0:5500
└── Reloader spawns watcher process (debug mode)

Client opens http://127.0.0.1:5500
│
├── Flask serves index.html
├── Browser loads Tailwind, Socket.IO, Leaflet, Lucide from CDN
├── app.js DOMContentLoaded fires:
│   ├── initLocalStorage()        — load profile from localStorage
│   ├── initSocketIO()            — connect to server, register event handlers
│   ├── initPwaServiceWorker()    — register sw.js, capture install prompt
│   ├── detectCurrentLocation()   — IP geolocation warm-up + GPS request
│   ├── initContinuousLiveTracking() — watchPosition loop
│   ├── initAccelerometerCrashDetection() — devicemotion listener
│   ├── initVoiceRecognition()    — prepare SpeechRecognition instance
│   ├── fetchState()              — GET /api/state
│   └── renderApp()               — render Citizen Dashboard view
```

---

## 2. GPS Location Detection Flow

```
detectCurrentLocation() called
│
├── IMMEDIATE: GET /api/location/detect-ip
│   ├── Server tries BigDataCloud → GeoJS → ipapi.co (in order)
│   ├── Updates SYSTEM_STATE["current_location"]
│   ├── Regenerates nearby ambulances/hospitals/volunteers
│   └── Returns {location, ambulances, hospitals, volunteers}
│       └── JS updates state + renderApp()
│
└── PARALLEL: navigator.geolocation.getCurrentPosition()
    ├── High accuracy: enableHighAccuracy=true, timeout=7000ms
    │   └── On SUCCESS:
    │       ├── reverseGeocodeIndia(lat, lng)
    │       │   ├── Try Nominatim /reverse (rate-limited: 1 call/4s)
    │       │   └── Fallback: BigDataCloud reverse geocode
    │       └── syncLocationWithBackend()
    │           └── POST /api/location/update {lat, lng, address, city, state}
    │               ├── SYSTEM_STATE["current_location"] updated
    │               ├── generate_local_resources() called
    │               ├── If active SOS: victim coords updated too
    │               └── socketio.emit("location_updated", {...})
    │                   └── JS handler: state update + renderApp()
    │
    └── On FAIL: retry with enableHighAccuracy=false, timeout=10000ms

initContinuousLiveTracking()
└── watchPosition running in background every ~3 seconds
    └── Same flow as above on each position update
```

---

## 3. SOS Trigger Workflow (Primary Emergency Flow)

### 3a. 2-Second Press-and-Hold Trigger

```
User presses and holds SOS orb
│
├── onpointerdown → startSosHold()
│   ├── setInterval every 16ms
│   ├── SVG circle strokeDashoffset animates 282 → 0
│   └── At 2000ms elapsed:
│       ├── clearInterval
│       ├── vibrate([100, 50, 300])
│       └── triggerEmergencySOS("2-Second Press & Hold SOS Button", "Manual")
│
└── onpointerup before 2s → cancelSosHold()
    └── Resets SVG progress, no action
```

### 3b. triggerEmergencySOS() — Core Dispatch Chain

```
triggerEmergencySOS(source, severity)
│
├── POST /api/sos/trigger
│   {lat, lng, address, city, state, source, severity, profile}
│
│   Flask: trigger_sos()
│   ├── generate_local_resources(lat, lng, city, state)
│   │   └── Fresh ambulances/hospitals/volunteers at user's exact location
│   ├── Select ambulances[0] → best_ambulance
│   ├── Select hospitals[0]  → best_hospital
│   ├── Build sos_case:
│   │   ├── case_id: "#AR-XXXX" (random 4-digit)
│   │   ├── victim: {name, phone, blood_group, allergies, lat, lng, address}
│   │   ├── ambulance: {id, plate, crew, equipment, lat, lng, distance, eta, speed}
│   │   ├── hospital: {name, address, lat, lng, distance, eta}
│   │   ├── volunteers_notified: 3 nearby volunteers
│   │   ├── timeline: [{stage:1, status:"Ambulance Dispatched", time:...}]
│   │   └── whatsapp_sent: true/false
│   │
│   ├── send_automated_whatsapp_message(kin_phone, message, kin_name, case_id)
│   │   ├── Gateway 1: Twilio Business API (if credentials configured)
│   │   ├── Gateway 2: CallMeBot Free API (if API key configured)
│   │   ├── Gateway 3: Custom Webhook URL (if URL configured)
│   │   └── Gateway 4: Simulated (always works, fake WAMID)
│   │       └── socketio.emit("whatsapp_delivery_event", receipt)
│   │
│   ├── SYSTEM_STATE["active_sos"] = sos_case
│   ├── threading.Thread(target=live_gps_tracking_loop).start()
│   └── socketio.emit("sos_event", {type:"TRIGGERED", case:sos_case})
│
├── JS receives response:
│   ├── playSirenSound()
│   ├── requestScreenWakeLock()
│   ├── fetchState() → GET /api/state
│   └── renderApp() → getDispatchedViewHTML()
│       ├── Ambulance telemetry gauges
│       ├── Paramedic crew roster
│       ├── Equipment checklist
│       └── initInteractiveMap(true) → Leaflet with 3 pins + 2 route polylines
│
└── Socket.IO events arrive:
    ├── "sos_event" {TRIGGERED} → playSirenSound() + fetchState()
    ├── "whatsapp_delivery_event" → update #wa-delivery-status-text
    └── "live_location_stream" every 2s → updateLiveMapStream() + updateDispatchedStatsUI()
```

---

## 4. Live Ambulance Tracking Flow

```
Background thread: live_gps_tracking_loop()
│
Every 2 seconds while active_sos exists:
│
├── STAGE 1 (Ambulance En Route to Victim)
│   ├── Move ambulance 8% of remaining distance toward victim lat/lng
│   ├── Recalculate distance_km and eta_min
│   ├── Speed: 45–65 km/h (random)
│   ├── socketio.emit("live_location_stream", {lat, lng, distance, eta, speed, stage:1})
│   └── If distance < 0.05 km:
│       ├── Stage → 2 (ON_SCENE)
│       ├── Speed → 0
│       └── socketio.emit("sos_event", {type:"STAGE_UPDATED", stage:2})
│
├── STAGE 2 (On Scene — waiting for paramedic action)
│   └── Thread pauses, awaits POST /api/sos/update-stage {stage:3}
│
├── STAGE 3 (En Route to Hospital)
│   ├── Move ambulance 8% of remaining distance toward hospital lat/lng
│   ├── Speed: 55–80 km/h (random)
│   ├── socketio.emit("live_location_stream", {lat, lng, distance, eta, speed, stage:3})
│   └── If distance < 0.05 km:
│       ├── Stage → 4 (COMPLETED)
│       └── socketio.emit("sos_event", {type:"STAGE_UPDATED", stage:4})
│
└── STAGE 4 (Complete)
    ├── SYSTEM_STATE["active_sos"] = None
    ├── Append to incidents_history
    └── Thread exits

JS "live_location_stream" handler:
├── state.active_sos.ambulance.lat/lng/distance/eta/speed updated
├── updateLiveMapStream()
│   ├── ambulanceMarker.setLatLng(new coords)
│   └── routeLine1.setLatLngs([ambulance, victim])
└── updateDispatchedStatsUI()
    ├── Update speed gauge DOM element
    ├── Update distance counter DOM element
    └── Update ETA counter DOM element
```

---

## 5. SOS Cancellation Workflow

```
User taps "Cancel SOS" button
│
├── Cancel confirmation modal shown
└── User confirms → cancelEmergencySOS()
    │
    ├── POST /api/sos/cancel
    │   ├── SYSTEM_STATE["active_sos"] = None
    │   ├── Ambulance status → "Available"
    │   └── socketio.emit("sos_event", {type:"CANCELLED"})
    │
    ├── JS: releaseScreenWakeLock()
    ├── Stop siren audio
    ├── fetchState()
    └── renderApp() → back to Citizen Dashboard

    [If Android] window.AndroidBridge.onSosCancelled()
    └── MainActivity.releaseWakeLock()
```

---

## 6. Crash Detection Workflow

```
User is in a vehicle or carrying phone
│
initAccelerometerCrashDetection()
└── window.addEventListener("devicemotion", handler)
    │
    Every motion event:
    ├── totalAcc = √(x² + y² + z²)
    └── If totalAcc > 32 m/s² AND no active SOS AND not already in countdown:
        │
        └── showAreYouOkModal()
            ├── Display 10-second countdown modal
            ├── areYouOkTimer = setInterval (decrements every 1s)
            │
            ├── User taps "I'M OK" → clearInterval, hide modal → no action
            │
            └── Timer reaches 0:
                ├── clearInterval
                ├── Hide modal
                └── triggerEmergencySOS("Auto Crash Detection", "CRITICAL")
                    └── [same flow as Section 3b]
```

---

## 7. Voice SOS Workflow

```
User taps microphone button in header
│
├── If not supported → show mic permission modal
│
└── startVoiceSosListening()
    ├── isVoiceSosListening = true
    ├── Button UI updates (pulsing red)
    └── speechRecognitionInstance.start()
        │
        On "result" event:
        ├── transcript = result[0][0].transcript.toLowerCase()
        ├── triggerPhrases = ["help me","help","emergency","save me","accident","ambulance","bachao"]
        └── If any phrase matches:
            ├── speechRecognitionInstance.stop()
            ├── isVoiceSosListening = false
            └── triggerEmergencySOS("Voice-Activated SOS", "AUTO-DETECTED")
                └── [same flow as Section 3b]
        │
        No match → continue listening

User taps mic button again → stopVoiceSosListening()
└── speechRecognitionInstance.stop(), reset UI
```

---

## 8. AI Triage Assistant Workflow

```
User opens AI Assistant modal
│
├── Types query OR taps mic → speech-to-text fills input
│
└── User submits → POST /api/ai/assistant {query}
    │
    Flask: ai_assistant()
    ├── Lowercase query
    ├── Keyword matching against scenarios:
    │   ├── Bleeding: "bleed","cut","wound","blood","hemorrhage"
    │   ├── Burns: "burn","fire","scald","hot"
    │   ├── Fracture: "fracture","break","bone","broken"
    │   ├── Unconscious: "unconscious","faint","collapse","unresponsive","breathing"
    │   └── Breathing: "breath","choke","airway","cpr","chest"
    ├── Score each category, pick highest match
    └── Return {triage_level, response, steps: [...], category}
    │
    JS: displays response in chat bubble
    └── If speech synthesis available → read response aloud (en-IN voice)
```

---

## 9. WhatsApp Dispatch Workflow

```
SOS triggered → send_automated_whatsapp_message(phone, message, name, case_id)
│
├── Build message body:
│   "🚨 EMERGENCY ALERT — [name] has triggered SOS via ArogyaRescue
│    Case: #AR-XXXX | Blood: A+ | Location: [address]
│    📍 Maps: maps.google.com/?q=lat,lng
│    Ambulance ETA: X min | Ambulance: KA-01-EM-1234"
│
├── Gateway 1: Twilio (if TWILIO_ACCOUNT_SID set)
│   ├── urllib.request POST to api.twilio.com/Messages.json
│   ├── Basic auth: (SID, token)
│   └── On success → receipt with real WAMID
│
├── Gateway 2: CallMeBot (elif CALLMEBOT_API_KEY set)
│   ├── urllib.request GET to api.callmebot.com/whatsapp.php
│   └── On success → receipt
│
├── Gateway 3: Custom Webhook (elif WHATSAPP_WEBHOOK_URL set)
│   ├── urllib.request POST to webhook URL
│   └── On success → receipt
│
└── Gateway 4: Simulated (always)
    └── Generate fake WAMID "AR-WAMID-XXXXXXXX"
        └── receipt = {status, gateway, message_id, phone, timestamp}

All paths → socketio.emit("whatsapp_delivery_event", receipt)
└── JS: showVoiceToast("WhatsApp Dispatched!") + update status banner
```

---

## 10. Paramedic Rescue Stage Progression

```
Paramedic opens "Paramedic Crew" tab
└── Sees active mission: victim info, GPS, medical profile, stage buttons

Stage 1 → Stage 2 (Paramedic taps "Arrived on Scene")
└── POST /api/sos/update-stage {stage: 2}
    ├── timeline.append({stage:2, status:"Paramedic On Scene", time:...})
    ├── ambulance.status = "On Scene"
    └── socketio.emit("sos_event", {type:"STAGE_UPDATED"})

Stage 2 → Stage 3 (Paramedic taps "En Route to Hospital")
└── POST /api/sos/update-stage {stage: 3}
    ├── timeline.append({stage:3, status:"En Route to Hospital", time:...})
    ├── ambulance.status = "En Route Hospital"
    ├── live_gps_tracking_loop() resumes (now moves toward hospital)
    └── socketio.emit("sos_event", {type:"STAGE_UPDATED"})

Stage 3 → Stage 4 (Auto — ambulance arrives at hospital)
└── live_gps_tracking_loop() detects dist < 0.05km
    ├── SYSTEM_STATE["active_sos"] = None
    ├── Case appended to incidents_history
    └── socketio.emit("sos_event", {type:"STAGE_UPDATED", stage:4})
        └── All clients: renderApp() → back to dashboard
```

---

## 11. PWA Install & Offline Workflow

```
App first loaded in browser
│
├── sw.js registered → Service Worker installs
│   └── Pre-caches: /, styles.css, app.js, manifest.json, icons, CDN assets
│
├── "beforeinstallprompt" event captured → deferredInstallPrompt saved
│   └── Install button + bottom banner shown
│
└── User taps install → deferredInstallPrompt.prompt()
    ├── Browser shows native install dialog
    ├── User confirms → app added to home screen
    └── "appinstalled" event → hide install banners

Offline scenario:
├── Fetch event in sw.js:
│   ├── /api/* and /socket.io/* → always network (bypass cache)
│   └── All other assets → network first, cache fallback
├── App loads from cache if offline
├── JS detects window.navigator.onLine === false
│   └── Show offline status banner
└── On reconnect → banner dismissed, Socket.IO reconnects automatically
```

---

## 12. Android Native Bridge Workflow

```
Android APK launches
│
├── MainActivity.onCreate()
│   ├── checkAndRequestPermissions() → [LOCATION, RECORD_AUDIO, CALL_PHONE, SEND_SMS]
│   ├── Configure WebView (JS, DOM storage, geolocation, media autoplay)
│   ├── addJavascriptInterface(WebAppInterface, "AndroidBridge")
│   └── webView.loadUrl(server_url)  → opens http://10.0.2.2:5500

JS in WebView calls window.AndroidBridge.*:
│
├── AndroidBridge.vibrate(200)       → Vibrator.vibrate(200ms)
├── AndroidBridge.onSosTriggered()   → PowerManager.SCREEN_BRIGHT_WAKE_LOCK (10 min)
├── AndroidBridge.onSosCancelled()   → wakeLock.release()
├── AndroidBridge.dialEmergencyNumber("108") → ACTION_DIAL intent
├── AndroidBridge.sendEmergencySms(phone, msg) → ACTION_VIEW SMS intent
└── AndroidBridge.isNativeAndroidApp() → returns true

WebViewClient intercepts URL schemes:
├── tel: → ACTION_DIAL
├── sms: → ACTION_VIEW
└── whatsapp: / api.whatsapp.com → ACTION_VIEW (opens native WhatsApp)
```

---

## State Machine: Active SOS Stages

```
        ┌─────────────────────────────────────────────────────┐
        │                  NO ACTIVE SOS                      │
        └────────────────────┬────────────────────────────────┘
                             │ SOS Triggered
                             ▼
        ┌─────────────────────────────────────────────────────┐
        │  STAGE 1: AMBULANCE DISPATCHED                      │
        │  Ambulance moves toward victim every 2s             │
        │  Speed: 45–65 km/h                                  │
        └────────────────────┬────────────────────────────────┘
                             │ dist < 0.05km (auto)
                             ▼
        ┌─────────────────────────────────────────────────────┐
        │  STAGE 2: ON SCENE                                  │
        │  Awaits paramedic action                            │
        │  Speed: 0 km/h                                      │
        └────────────────────┬────────────────────────────────┘
                             │ POST /api/sos/update-stage {stage:3}
                             ▼
        ┌─────────────────────────────────────────────────────┐
        │  STAGE 3: EN ROUTE TO HOSPITAL                      │
        │  Ambulance moves toward hospital every 2s           │
        │  Speed: 55–80 km/h                                  │
        └────────────────────┬────────────────────────────────┘
                             │ dist < 0.05km (auto)
                             ▼
        ┌─────────────────────────────────────────────────────┐
        │  STAGE 4: COMPLETED                                 │
        │  active_sos = None                                  │
        │  Case → incidents_history                           │
        └─────────────────────────────────────────────────────┘

At any stage: POST /api/sos/cancel → immediately back to NO ACTIVE SOS
```
