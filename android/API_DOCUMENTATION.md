# ArogyaRescue 108 Emergency Dispatch — Complete API Reference

**Base URLs:**
- **Local Dev (Android Emulator):** `http://10.0.2.2:5500`
- **Local Dev (Physical Device via Wi-Fi):** `http://<YOUR_LAPTOP_IP>:5500` (e.g. `http://10.36.91.244:5500`)
- **Production Cloud:** `https://emergency.arogyarescue.in`

---

## 1. System State & Core

### `GET /api/state`
Returns the master real-time system state, including active emergency SOS cases, current live GPS location, user profile, nearby 108 ambulance fleet, trauma centers, and volunteers.

**Request:**
```http
GET /api/state HTTP/1.1
Host: 10.0.2.2:5500
Accept: application/json
```

**Response (200 OK):**
```json
{
  "success": true,
  "data": {
    "active_sos": null,
    "current_location": {
      "lat": 22.7196,
      "lng": 75.8577,
      "address": "Indore, Madhya Pradesh, India",
      "city": "Indore",
      "state": "Madhya Pradesh"
    },
    "user_profile": {
      "name": "Alex Mercer",
      "phone": "+91 98765 43210",
      "blood_group": "O+",
      "allergies": "Penicillin",
      "medical_conditions": "Asthma, Cardiac Stent (2023)",
      "contact": {
        "name": "Meera H.",
        "relation": "Sister",
        "phone": "+91 98450 22119"
      }
    },
    "ambulances": [
      {
        "id": "108-AMB-01",
        "plate_no": "MP-01-EM-1081",
        "driver_name": "Ravi Kumar",
        "driver_phone": "+91 98861 40021",
        "lead_paramedic": "Dr. Priya Deshmukh (EMT-Paramedic)",
        "type": "Advanced Life Support (ALS) Type-D",
        "status": "Available",
        "distance_km": 0.8,
        "eta_min": 3,
        "lat": 22.7276,
        "lng": 75.8637,
        "speed_kmh": 0
      }
    ],
    "hospitals": [
      {
        "id": "HOSP-01",
        "name": "Indore Central Trauma & Emergency Center",
        "type": "Level 1 Trauma Center",
        "distance_km": 2.4,
        "available_beds": 8,
        "icu_units": 4,
        "blood_bank_status": "Prepared (O+ / All groups ready)",
        "lat": 22.7376,
        "lng": 75.8727
      }
    ],
    "volunteers": [
      {
        "id": "VOL-01",
        "name": "Dr. Ramesh H.",
        "role": "Physician & Certified CPR Responder",
        "phone": "+91 98451 99011",
        "distance_m": 350,
        "eta": "2 min",
        "status": "Available nearby"
      }
    ]
  }
}
```

---

## 2. Location Engine

### `POST /api/location/update`
Synchronizes the victim/device GPS position with the backend 108 dispatch network. Dynamically recalculates nearest ambulances, hospitals, and certified volunteers.

**Request:**
```http
POST /api/location/update HTTP/1.1
Content-Type: application/json

{
  "lat": 22.7196,
  "lng": 75.8577,
  "address": "MG Road, Indore, Madhya Pradesh, 452001",
  "city": "Indore",
  "state": "Madhya Pradesh"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "location": {
    "lat": 22.7196,
    "lng": 75.8577,
    "address": "MG Road, Indore, Madhya Pradesh, 452001",
    "city": "Indore",
    "state": "Madhya Pradesh"
  },
  "ambulances": [...],
  "hospitals": [...],
  "volunteers": [...]
}
```

### `GET /api/location/detect-ip`
Auto-detects device location based on client/host IP address when GPS hardware is acquiring fix.

**Response (200 OK):**
```json
{
  "success": true,
  "location": {
    "lat": 22.7196,
    "lng": 75.8577,
    "address": "Indore, Madhya Pradesh, India",
    "city": "Indore",
    "state": "Madhya Pradesh"
  }
}
```

---

## 3. Emergency SOS & Dispatch Pipeline

### `POST /api/sos/trigger`
Triggers an emergency SOS dispatch. Automatically assigns the nearest 108 ambulance, alerts the receiving trauma hospital, alerts nearby volunteers, and sends an **automatic server-side WhatsApp broadcast** to kin with live GPS tracking links.

**Request:**
```http
POST /api/sos/trigger HTTP/1.1
Content-Type: application/json

{
  "lat": 22.7196,
  "lng": 75.8577,
  "address": "MG Road, Indore, Madhya Pradesh",
  "source": "1-Tap Android App SOS Button",
  "severity": "High (Vehicle Crash / Critical Medical Emergency)"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "108 Emergency Ambulance Dispatched Successfully",
  "case": {
    "case_id": "#AR-SOS-4821",
    "status": "DISPATCHED",
    "stage": 1,
    "crash_severity": "High (Vehicle Crash / Critical Medical Emergency)",
    "timestamp": "10:15:30 PM",
    "victim": {
      "name": "Alex Mercer",
      "phone": "+91 98765 43210",
      "blood_group": "O+",
      "lat": 22.7196,
      "lng": 75.8577,
      "address": "MG Road, Indore, Madhya Pradesh"
    },
    "ambulance": {
      "id": "108-AMB-01",
      "plate_no": "MP-01-EM-1081",
      "driver_name": "Ravi Kumar",
      "driver_phone": "+91 98861 40021",
      "eta_min": 3,
      "distance_km": 0.8
    },
    "hospital": {
      "id": "HOSP-01",
      "name": "Indore Central Trauma & Emergency Center"
    },
    "emergency_contact": {
      "name": "Meera H.",
      "phone": "+91 98450 22119"
    }
  },
  "whatsapp_delivery": {
    "message_id": "WAMID.2026.AR.584920",
    "recipient_name": "Meera H.",
    "phone": "+91 98450 22119",
    "status": "DELIVERED",
    "gateway": "108 National Automated WhatsApp Emergency Gateway"
  }
}
```

### `POST /api/sos/cancel`
Cancels the active emergency SOS request.

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Emergency SOS mission cancelled"
}
```

### `POST /api/sos/update-stage`
Updates the paramedic rescue mission progress stage.

**Request:**
```http
POST /api/sos/update-stage HTTP/1.1
Content-Type: application/json

{
  "stage": 2
}
```
*Stages:*
- `1`: Dispatched (En route to victim)
- `2`: On Scene (Stabilizing patient)
- `3`: Transporting (En route to trauma center)
- `4`: Completed (Handover to emergency department complete)

---

## 4. Automated Server-Side WhatsApp Transmission

### `POST /api/whatsapp/auto-send`
Transmits emergency alert directly from the 108 Emergency Server to WhatsApp with zero manual intervention required from victim.

**Request:**
```http
POST /api/whatsapp/auto-send HTTP/1.1
Content-Type: application/json

{
  "phone": "+919845022119",
  "name": "Meera H.",
  "case_id": "#AR-SOS-4821",
  "lat": 22.7196,
  "lng": 75.8577,
  "address": "MG Road, Indore, Madhya Pradesh"
}
```

---

## 5. AI Medical Assistant & Crash Severity Check

### `POST /api/ai/triage`
AI First-Aid Emergency Assistant for real-time triage guidance.

**Request:**
```http
POST /api/ai/triage HTTP/1.1
Content-Type: application/json

{
  "query": "Patient is bleeding heavily from arm cut after bike accident"
}
```

**Response (200 OK):**
```json
{
  "success": true,
  "triage": "HEMORRHAGE / CRITICAL BLEEDING",
  "emergency_number": "108",
  "advice": "1. Apply firm direct pressure with clean cloth.\n2. Elevate arm above heart.\n3. Do NOT remove soaked cloth; add more pads on top."
}
```

### `POST /api/ai/severity-check`
Calculates injury and crash impact risk index (G-Force, vehicle type, speed).

**Request:**
```http
POST /api/ai/severity-check HTTP/1.1
Content-Type: application/json

{
  "speed_kmh": 65,
  "g_force": 4.2,
  "vehicle_type": "Motorcycle",
  "impact_type": "Head-on collision"
}
```

---

## 6. Crowdsourced Volunteer Dispatch & Profile

### `POST /api/volunteers/dispatch`
Broadcasts emergency notification to Good Samaritan volunteers within 500 meters.

### `POST /api/profile/update`
Updates user profile and primary emergency contact.

---

## 7. Real-Time Socket.IO WebSocket Protocol

Connect to `ws://10.0.2.2:5500/socket.io/?EIO=4&transport=websocket`

**Broadcast Events:**
- `sos_event`: `{ "type": "TRIGGERED" | "CANCELLED" | "STAGE_UPDATED", "case": {...} }`
- `location_updated`: Broadcast when victim coordinates change.
- `live_location_stream`: Continuous live telemetry of moving 108 ambulance (`lat`, `lng`, `speed_kmh`, `eta_min`, `distance_km`).
- `whatsapp_delivery_event`: Real-time delivery receipt of WhatsApp transmission.
- `volunteers_alerted`: Array of alerted nearby CPR first responders.
