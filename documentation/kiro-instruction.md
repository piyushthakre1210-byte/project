# ArogyaRescue — Kiro Instructions

## Project Identity

This is **ArogyaRescue**, an India 108 emergency ambulance dispatch platform. It is a Flask + SocketIO backend with a vanilla JS PWA frontend and a native Android WebView wrapper. The app runs on port **5500**.

Python executable: `C:\Users\LAPPYFY\AppData\Local\Python\pythoncore-3.14-64\python.exe`

---

## How to Run the App

```powershell
& "C:\Users\LAPPYFY\AppData\Local\Python\pythoncore-3.14-64\python.exe" app.py
```

Access at: http://127.0.0.1:5500

All dependencies (flask, flask-cors, flask-socketio) are already installed.

---

## Project Structure Rules

- All backend logic lives in **`app.py`** — one file, no separate modules
- All frontend logic lives in **`static/js/app.js`** — one file, vanilla JS only
- HTML is in **`templates/index.html`** — shell only, views are DOM-injected by app.js
- Styles in **`static/css/styles.css`** — uses oklch CSS custom properties
- Documentation files live in **`documentation/`**
- Do NOT introduce new Python packages without checking if stdlib can do it first
- Do NOT introduce JavaScript frameworks (React, Vue, etc.) — this is intentional vanilla JS
- Do NOT add a database — state lives in `SYSTEM_STATE` dict in app.py by design

---

## Backend Conventions

### SYSTEM_STATE
The single source of truth. Always modify state through this dict. Never introduce module-level variables for app state.

```python
SYSTEM_STATE = {
    "active_sos": None,
    "current_location": {...},
    "user_profile": {...},
    "ambulances": [],
    "hospitals": [],
    "volunteers": [],
    "incidents_history": [],
    "whatsapp_transmissions": []
}
```

### API Routes
- All routes return `jsonify({...})` with at minimum `{"success": True/False}`
- Use `request.get_json()` for POST body parsing
- Emit a Socket.IO event after every state mutation
- Route naming pattern: `/api/<resource>/<action>` (e.g. `/api/sos/trigger`)

### Socket.IO Events (Server → Client)
| Event | When to emit |
|-------|-------------|
| `sos_event` | Any SOS state change (trigger, cancel, stage update) |
| `location_updated` | After location or nearby resources change |
| `live_location_stream` | Every 2s from background GPS tracking thread |
| `whatsapp_delivery_event` | After every WhatsApp send attempt |
| `volunteers_alerted` | After volunteer dispatch |

### Background Threads
- Use `threading.Thread(daemon=True)` for background work
- Only one GPS tracking thread should be alive per active SOS
- Always check `SYSTEM_STATE["active_sos"]` at the top of thread loops before continuing

### Distance Calculation
Always use the existing `calculate_distance(lat1, lon1, lat2, lon2)` helper — it returns km rounded to 2 decimal places using the Haversine formula.

### External HTTP Calls
Use `urllib.request` (stdlib). Do not add the `requests` library.

---

## Frontend Conventions

### State Management
All UI state lives in the top-level `state` object in app.js. Always call `fetchState()` after a backend mutation, then `renderApp()` to re-render.

```javascript
let state = { active_sos, current_location, user_profile, ambulances, hospitals, volunteers }
```

### Rendering Pattern
Views are built as HTML template literal strings and injected into `#app-container`. After every injection, always call `lucide.createIcons()` to render icon placeholders.

```javascript
document.getElementById('app-container').innerHTML = getViewHTML()
lucide.createIcons()
```

### Adding a New Feature
1. Add the backend route in `app.py`
2. Add the frontend handler function in `app.js`
3. Add the UI HTML as a generator function `get<Feature>HTML()`
4. Wire up via `renderApp()` or a modal trigger
5. If real-time updates needed, add a Socket.IO event emit on the server and handler on the client

### Socket.IO Client Handlers
Register all handlers inside `initSocketIO()`. Pattern:

```javascript
socket.on('event_name', (data) => {
    // update state fields
    // call renderApp() or targeted DOM update
})
```

### GPS Sync
After any GPS update, always call `syncLocationWithBackend()` which posts to `/api/location/update`. Do not post location directly — use this function.

### LocalStorage
User profile is persisted in localStorage under key `arogyarescue_profile`. Always read via `initLocalStorage()` on boot and write via `saveProfileToLocalStorage()`.

---

## Android Conventions

- The Android app is a WebView shell — do not add native UI screens unless absolutely necessary
- All new features should be implemented in the web app first
- If native hardware access is needed, add a new `@JavascriptInterface` method to `WebAppInterface.java`
- JS calls the bridge as `window.AndroidBridge.methodName()`
- Always check `window.AndroidBridge` exists before calling: `if (window.AndroidBridge) { ... }`
- Server URL for emulator: `http://10.0.2.2:5500` (defined in `strings.xml`)
- Server URL for LAN testing: `http://10.36.91.244:5500`

---

## Design System

- Primary color: red (`#dc2626`) — emergency theme
- Background: dark slate (`#0f172a`)
- Font display: Space Grotesk
- Font body: DM Sans
- All colors defined as oklch CSS custom properties in `styles.css`
- Use Tailwind utility classes for layout; use custom CSS classes for animated/interactive components
- Icons: Lucide — always use `<i data-lucide="icon-name"></i>` and call `lucide.createIcons()` after DOM injection

---

## Do Not Touch

- `static/sw.js` — Service Worker cache logic; only modify if changing cache strategy
- `android/gradle/wrapper/` — Gradle wrapper binaries
- `android/app/proguard-rules.pro` — ProGuard rules for release builds
- `android/gradle.properties` — JVM heap settings

---

## Testing the App

There is no test suite. Manual testing flow:

1. Start server: `& "C:\Users\LAPPYFY\AppData\Local\Python\pythoncore-3.14-64\python.exe" app.py`
2. Open http://127.0.0.1:5500 in browser
3. Allow location permission
4. Test SOS: press and hold the red orb for 2 seconds
5. Test crash detection: use "Simulate Crash" button in header
6. Test voice SOS: tap mic icon, say "help me"
7. Test AI assistant: tap AI chat icon, type a medical query
8. Test paramedic portal: switch to "Paramedic Crew" tab after active SOS
9. Check Socket.IO: all real-time updates (map, gauges, WhatsApp banner) should update without page refresh

---

## Common Tasks

### Add a new API endpoint
```python
@app.route('/api/resource/action', methods=['POST'])
def action_name():
    data = request.get_json() or {}
    # do work
    socketio.emit('event_name', {...})
    return jsonify({"success": True, "result": ...})
```

### Add a new modal
1. Add `<div id="modal-name" class="modal-overlay hidden">...</div>` to `index.html`
2. Add open function: `document.getElementById('modal-name').classList.remove('hidden')`
3. Add close function: `document.getElementById('modal-name').classList.add('hidden')`

### Add a new first aid category
In `app.js`, extend the `firstAidData` object with a new key containing `title`, `steps[]`, and `icon`.

### Configure WhatsApp
POST to `/api/whatsapp/config` with:
```json
{
  "gateway": "twilio",
  "twilio_sid": "ACxxxx",
  "twilio_token": "xxxx",
  "twilio_from": "whatsapp:+14155238886"
}
```
