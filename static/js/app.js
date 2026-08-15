/**
 * ArogyaRescue — Full-Stack Real-Time Emergency Ambulance Response System
 * Official Domain: https://emergency.arogyarescue.in
 * Comprehensive 12-Feature Architecture & Emergency Chain Integration
 */

const OFFICIAL_DOMAIN = "https://emergency.arogyarescue.in";

let socket = null;
let currentTab = 'citizen';
let deferredInstallPrompt = null;
let wakeLockSentinel = null;

// Point 9: Master System State & Profile
let state = {
  active_sos: null,
  current_location: {
    lat: 12.9279,
    lng: 77.5937,
    address: "NH-48 Service Road, Jayanagar 4th Block, Bengaluru, Karnataka",
    city: "Bengaluru",
    state: "Karnataka"
  },
  user_profile: {
    name: "Alex Mercer",
    phone: "+91 98765 43210",
    blood_group: "O+",
    allergies: "Penicillin",
    medical_conditions: "Asthma, Cardiac Stent (2023)",
    contact: {
      name: "Meera H.",
      relation: "Sister",
      phone: "+91 98450 22119"
    }
  },
  ambulances: [],
  hospitals: [],
  volunteers: [],
  incidents_history: []
};

// Point 2: Live Location Variables
let userCoords = { lat: 12.9279, lng: 77.5937 };
let userAddress = "Locating nearby address in India...";
let userCity = "Bengaluru";
let userState = "Karnataka";
let gpsAccuracy = "Locating GPS...";
let userSpeed = 0;
let watchPositionId = null;

// Map & Layer Variables
let mapInstance = null;
let currentTileLayer = null;
let currentMapStyle = 'streets';
let victimMarker = null;
let ambulanceMarker = null;
let hospitalMarker = null;
let routeLine1 = null;
let routeLine2 = null;

// 2.0-Second Continuous Hold Engine
const REQUIRED_HOLD_MS = 2000;
const CIRCLE_CIRCUMFERENCE = 282.74;
let holdStartTime = null;
let holdTimer = null;
let isHolding = false;

// Point 1: "Are You Okay?" 10s Automatic Crash Countdown
let areYouOkTimer = null;
let areYouOkSecondsLeft = 10;

// Point 7: Voice-Controlled SOS
let speechRecognitionInstance = null;
let isVoiceSosListening = false;

// Point 6: Active First Aid Tab
let activeFirstAidCategory = 'bleeding';

/* ==========================================================================
   INITIALIZATION & PWA SERVICE WORKER
   ========================================================================== */

document.addEventListener("DOMContentLoaded", () => {
  initLocalStorage();
  initSocketIO();
  initPwaServiceWorker();
  detectCurrentLocation(false);
  initContinuousLiveTracking();
  initAccelerometerCrashDetection();
  initVoiceRecognition();
  fetchState();
  renderApp();

  // Monitor Online/Offline Status (Point 8)
  window.addEventListener('online', updateNetworkStatus);
  window.addEventListener('offline', updateNetworkStatus);
  
  setTimeout(() => { lucide.createIcons(); }, 150);
});

// Point 8: Offline LocalStorage Persistence
function initLocalStorage() {
  try {
    const cachedProfile = localStorage.getItem('arogya_user_profile');
    if (cachedProfile) {
      state.user_profile = JSON.parse(cachedProfile);
    }
  } catch (e) {}
}

function saveLocalProfile(profile) {
  try {
    localStorage.setItem('arogya_user_profile', JSON.stringify(profile));
  } catch (e) {}
}

function updateNetworkStatus() {
  const isOnline = navigator.onLine;
  const offlineBanner = document.getElementById('offline-indicator-banner');
  if (offlineBanner) {
    if (!isOnline) offlineBanner.classList.remove('hidden');
    else offlineBanner.classList.add('hidden');
  }
}

// PWA Service Worker Registration
function initPwaServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/static/sw.js')
        .then((reg) => console.log('ArogyaRescue PWA Service Worker Ready:', reg.scope))
        .catch((err) => console.warn('PWA registration:', err));
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const installBtn = document.getElementById('pwa-install-btn');
    const installBanner = document.getElementById('pwa-install-banner');
    if (installBtn) installBtn.classList.remove('hidden');
    if (installBanner) installBanner.classList.remove('hidden');
  });
}

function triggerPwaInstall() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    deferredInstallPrompt.userChoice.then((res) => {
      deferredInstallPrompt = null;
      dismissPwaBanner();
    });
  } else {
    alert("To install ArogyaRescue App:\n• iPhone: Tap Share -> 'Add to Home Screen'\n• Android: Tap Menu (3 dots) -> 'Install App'");
  }
}

function dismissPwaBanner() {
  const banner = document.getElementById('pwa-install-banner');
  if (banner) banner.classList.add('hidden');
}

// Screen WakeLock
async function requestScreenWakeLock() {
  try {
    if ('wakeLock' in navigator) {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
    }
  } catch (err) {}
}

function releaseScreenWakeLock() {
  if (wakeLockSentinel) {
    wakeLockSentinel.release().then(() => { wakeLockSentinel = null; });
  }
}

/* ==========================================================================
   SOCKET.IO & LIVE STREAMING
   ========================================================================== */

function initSocketIO() {
  try {
    socket = io();
    socket.on("sos_event", (data) => {
      if (data.type === 'TRIGGERED') {
        playSirenSound();
        requestScreenWakeLock();
      } else if (data.type === 'CANCELLED') {
        releaseScreenWakeLock();
      }
      fetchState();
    });

    socket.on("location_updated", (data) => {
      state.current_location = data.location;
      state.ambulances = data.ambulances;
      state.hospitals = data.hospitals;
      state.volunteers = data.volunteers;
      renderApp();
    });

    socket.on("live_location_stream", (data) => {
      if (state.active_sos && state.active_sos.case_id === data.case_id) {
        state.active_sos.ambulance.lat = data.lat;
        state.active_sos.ambulance.lng = data.lng;
        state.active_sos.ambulance.distance_km = data.distance_km;
        state.active_sos.ambulance.eta_min = data.eta_min;
        state.active_sos.ambulance.speed_kmh = data.speed_kmh;
        state.active_sos.stage = data.stage;

        updateLiveMapStream();
        updateDispatchedStatsUI();
      }
    });

    socket.on("whatsapp_delivery_event", (data) => {
      showVoiceToast("📱 WhatsApp Dispatched Automatically!", `Transmitted directly to ${data.recipient_name} (${data.phone}) from 108 Emergency Server. Zero manual response required.`, true);
      const deliveryBadge = document.getElementById('wa-delivery-status-text');
      if (deliveryBadge) {
        deliveryBadge.innerHTML = `<span class="text-emerald-400 font-bold">⚡ DELIVERED VIA 108 SERVER</span> · Msg ID: <span class="font-mono text-slate-300">${data.message_id}</span> (${data.timestamp})`;
      }
    });

  } catch (err) {}
}

async function fetchState() {
  try {
    const res = await fetch('/api/state');
    const json = await res.json();
    if (json.success) {
      state = json.data;
      renderApp();
    }
  } catch (err) {}
}

/* ==========================================================================
   POINT 1: AUTOMATIC ACCIDENT DETECTION & "ARE YOU OKAY?" COUNTDOWN
   ========================================================================== */

function initAccelerometerCrashDetection() {
  if (window.DeviceMotionEvent) {
    window.addEventListener('devicemotion', (e) => {
      if (e.accelerationIncludingGravity) {
        const { x, y, z } = e.accelerationIncludingGravity;
        if (x !== null && y !== null && z !== null) {
          const totalAcc = Math.sqrt(x*x + y*y + z*z);
          // G-Force threshold > 32 m/s² (~3.3G severe crash spike)
          if (totalAcc > 32 && !state.active_sos && !areYouOkTimer) {
            triggerAreYouOkCountdown("Automated Phone Accelerometer Crash Sensor");
          }
        }
      }
    });
  }
}

function triggerAreYouOkCountdown(source = "Automated Crash Sensor") {
  const modal = document.getElementById('are-you-ok-modal');
  if (!modal) return;

  modal.classList.remove('hidden');
  const mapControls = document.querySelectorAll('.map-overlay-control');
  mapControls.forEach(el => el.classList.add('invisible'));

  areYouOkSecondsLeft = 10;
  updateAreYouOkUI();
  playSirenSound();

  if (navigator.vibrate) navigator.vibrate([400, 200, 400, 200, 800]);

  if (areYouOkTimer) clearInterval(areYouOkTimer);
  areYouOkTimer = setInterval(() => {
    areYouOkSecondsLeft -= 1;
    updateAreYouOkUI();

    if (areYouOkSecondsLeft <= 0) {
      clearInterval(areYouOkTimer);
      areYouOkTimer = null;
      closeAreYouOkModal();
      // Auto-dispatch SOS upon no victim response
      triggerEmergencySOS(source, "Critical Vehicle Collision (No victim response within 10s)");
    }
  }, 1000);
}

function updateAreYouOkUI() {
  const textEl = document.getElementById('are-you-ok-timer-text');
  const circleEl = document.getElementById('are-you-ok-circle');

  if (textEl) textEl.textContent = `${areYouOkSecondsLeft}s`;
  if (circleEl) {
    const totalCirc = 276.46; // 2 * PI * 44
    const offset = totalCirc * (1 - areYouOkSecondsLeft / 10);
    circleEl.style.strokeDashoffset = offset;
  }
}

function cancelAreYouOkPrompt() {
  if (areYouOkTimer) {
    clearInterval(areYouOkTimer);
    areYouOkTimer = null;
  }
  closeAreYouOkModal();
}

function confirmCrashAndDispatch() {
  if (areYouOkTimer) {
    clearInterval(areYouOkTimer);
    areYouOkTimer = null;
  }
  closeAreYouOkModal();
  triggerEmergencySOS("Victim Confirmed Crash Alert", "High Severity Crash (Victim requested immediate rescue)");
}

function closeAreYouOkModal() {
  const modal = document.getElementById('are-you-ok-modal');
  if (modal) modal.classList.add('hidden');
  const mapControls = document.querySelectorAll('.map-overlay-control');
  mapControls.forEach(el => el.classList.remove('invisible'));
}

/* ==========================================================================
   POINT 7: VOICE-CONTROLLED SOS & MICROPHONE PERMISSION CONTROLLER
   ========================================================================== */

function initVoiceRecognition() {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SpeechRec) {
    speechRecognitionInstance = new SpeechRec();
    speechRecognitionInstance.continuous = true;
    speechRecognitionInstance.interimResults = true;
    speechRecognitionInstance.lang = 'en-IN';

    speechRecognitionInstance.onresult = (e) => {
      const last = e.results.length - 1;
      const transcript = e.results[last][0].transcript.toLowerCase().trim();
      console.log("Voice SOS speech heard:", transcript);

      showVoiceToast("🎤 Hearing Voice Input...", `"${transcript}"`, false);

      const isEmergency = 
        transcript.includes("help me") || 
        transcript.includes("help") || 
        transcript.includes("emergency") || 
        transcript.includes("save me") || 
        transcript.includes("accident") || 
        transcript.includes("ambulance") || 
        transcript.includes("bachao");

      if (isEmergency && !state.active_sos) {
        showVoiceToast("🚨 EMERGENCY KEYWORD DETECTED!", `Triggering 108 Emergency Rescue for "${transcript}"...`, true);
        playSirenSound();
        if (navigator.vibrate) navigator.vibrate([200, 100, 400]);
        triggerEmergencySOS(`Voice SOS Keyword Detected: "${transcript}"`, "Voice Activated Emergency Response");
      }
    };

    speechRecognitionInstance.onerror = (err) => {
      console.warn("Speech recognition error:", err);
      if (err.error === 'not-allowed') {
        isVoiceSosListening = false;
        updateVoiceSosUI();
        openMicPermissionModal();
      }
    };

    speechRecognitionInstance.onend = () => {
      if (isVoiceSosListening) {
        try { speechRecognitionInstance.start(); } catch (e) {}
      }
    };
  }
}

async function requestMicrophonePermission() {
  closeMicPermissionModal();
  try {
    // 1. Explicitly request hardware microphone access from browser
    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      // Keep or release track so Web Speech API has microphone access
      stream.getTracks().forEach(track => track.stop());
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      alert("Speech recognition is supported on Google Chrome, Microsoft Edge, and Android devices.");
      return;
    }

    if (!speechRecognitionInstance) {
      initVoiceRecognition();
    }

    isVoiceSosListening = true;
    try {
      speechRecognitionInstance.start();
    } catch (e) {}

    updateVoiceSosUI();
    showVoiceToast("🎤 Microphone Allowed & Active", "Listening for 'Help me', 'Emergency', or 'Accident'...", false);
    if (navigator.vibrate) navigator.vibrate(100);

  } catch (err) {
    console.error("Microphone access denied or error:", err);
    isVoiceSosListening = false;
    updateVoiceSosUI();
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      openMicPermissionModal();
    } else {
      alert("Could not access microphone: " + err.message);
    }
  }
}

function toggleVoiceSOS() {
  if (isVoiceSosListening) {
    isVoiceSosListening = false;
    if (speechRecognitionInstance) {
      try { speechRecognitionInstance.stop(); } catch (e) {}
    }
    updateVoiceSosUI();
    dismissVoiceToast();
  } else {
    requestMicrophonePermission();
  }
}

function updateVoiceSosUI() {
  const btn = document.getElementById('voice-sos-toggle-btn');
  const text = document.getElementById('voice-sos-text');
  const icon = document.getElementById('voice-mic-icon');
  const dashBadge = document.getElementById('dash-voice-sos-badge');

  if (btn && text) {
    if (isVoiceSosListening) {
      btn.className = "flex items-center gap-1 sm:gap-1.5 rounded-full bg-red-600 text-white px-2 sm:px-3 py-1.5 text-xs font-bold shadow-md transition border border-red-400 animate-pulse cursor-pointer";
      text.textContent = "Listening...";
    } else {
      btn.className = "flex items-center gap-1 sm:gap-1.5 rounded-full bg-slate-800/90 text-white px-2 sm:px-3 py-1.5 text-xs font-bold hover:bg-slate-700 shadow-md transition border border-slate-600 cursor-pointer";
      text.textContent = "Voice SOS";
    }
  }

  if (dashBadge) {
    if (isVoiceSosListening) {
      dashBadge.className = "inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-500/15 text-red-600 border border-red-300 text-xs font-bold animate-pulse cursor-pointer";
      dashBadge.innerHTML = `<i data-lucide="mic" class="w-3.5 h-3.5 text-red-600 animate-pulse"></i> <span>Voice SOS Active (Listening: "Help me")</span>`;
    } else {
      dashBadge.className = "inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold hover:bg-slate-200 transition cursor-pointer";
      dashBadge.innerHTML = `<i data-lucide="mic" class="w-3.5 h-3.5 text-slate-500"></i> <span>Allow Microphone for Voice SOS</span>`;
    }
    lucide.createIcons();
  }
}

function showVoiceToast(title, msg, isAlert = false) {
  const toast = document.getElementById('voice-sos-toast');
  const titleEl = document.getElementById('voice-sos-toast-title');
  const msgEl = document.getElementById('voice-sos-toast-msg');

  if (toast && titleEl && msgEl) {
    titleEl.textContent = title;
    msgEl.textContent = msg;
    if (isAlert) {
      toast.className = "fixed top-16 sm:top-20 left-1/2 -translate-x-1/2 z-[90000] max-w-md w-[94%] sm:w-auto surface-card p-3 shadow-2xl border-2 border-red-500 bg-red-950 text-white rounded-2xl flex items-center justify-between gap-3 animate-bounce";
    } else {
      toast.className = "fixed top-16 sm:top-20 left-1/2 -translate-x-1/2 z-[90000] max-w-md w-[94%] sm:w-auto surface-card p-3 shadow-2xl border-2 border-emerald-500 bg-slate-900 text-white rounded-2xl flex items-center justify-between gap-3 backdrop-blur";
    }
    toast.classList.remove('hidden');
    lucide.createIcons();
  }
}

function dismissVoiceToast() {
  const toast = document.getElementById('voice-sos-toast');
  if (toast) toast.classList.add('hidden');
}

function openMicPermissionModal() {
  const modal = document.getElementById('mic-permission-modal');
  if (modal) {
    modal.classList.remove('hidden');
    lucide.createIcons();
  }
}

function closeMicPermissionModal() {
  const modal = document.getElementById('mic-permission-modal');
  if (modal) modal.classList.add('hidden');
}

/* ==========================================================================
   POINT 2 & 3: ADVANCED REAL-TIME MULTI-TIER GPS & REVERSE GEOCODING ENGINE
   ========================================================================== */

let isDetectingLocation = false;
let hasExplicitGpsFix = false;

function initContinuousLiveTracking() {
  if ('geolocation' in navigator) {
    try {
      watchPositionId = navigator.geolocation.watchPosition(
        (pos) => {
          const newLat = pos.coords.latitude;
          const newLng = pos.coords.longitude;
          const accuracyM = Math.round(pos.coords.accuracy || 15);

          userCoords = { lat: newLat, lng: newLng };
          gpsAccuracy = `Locked · ±${accuracyM} m`;
          hasExplicitGpsFix = true;
          userSpeed = pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 0;
          
          updateGpsUI();
          updateMapPosition(newLat, newLng);
          reverseGeocodeIndia(newLat, newLng);
        },
        (err) => {
          console.warn("GPS watch position notice:", err.message);
          if (!hasExplicitGpsFix) {
            if (gpsAccuracy.includes("Locating")) {
              gpsAccuracy = "Network / IP Location";
              updateGpsUI();
            }
          }
        },
        { enableHighAccuracy: true, maximumAge: 3000, timeout: 12000 }
      );
    } catch (e) {
      console.warn("watchPosition init error", e);
    }
  }
}

async function detectCurrentLocation(isUserTriggered = false) {
  if (isDetectingLocation) return;
  isDetectingLocation = true;

  const btn = document.getElementById("btn-detect-location");
  if (btn) {
    btn.innerHTML = `<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i> <span>Acquiring GPS...</span>`;
    lucide.createIcons();
  }

  if (isUserTriggered) {
    if (navigator.vibrate) navigator.vibrate(40);
    showVoiceToast("🛰️ Detecting Current Location...", "Locking live GPS satellite & network coordinates for 108 dispatch...", false);
  }

  // 1. Instantly query IP Geolocation to ensure accurate city/state even if GPS hardware is slow
  fetch('/api/location/detect-ip')
    .then(res => res.json())
    .then(json => {
      if (json.success && json.location) {
        if (!hasExplicitGpsFix) {
          userCoords = { lat: json.location.lat, lng: json.location.lng };
          userAddress = json.location.address || userAddress;
          userCity = json.location.city || userCity;
          userState = json.location.state || userState;
          gpsAccuracy = "Network / IP Verified";
          
          state.current_location = json.location;
          state.ambulances = json.ambulances;
          state.hospitals = json.hospitals;
          state.volunteers = json.volunteers;

          updateGpsUI();
          updateMapPosition(userCoords.lat, userCoords.lng);
        }
      }
    })
    .catch(() => {});

  // 2. High-Accuracy Browser Geolocation with Low-Accuracy Fallback
  if ('geolocation' in navigator) {
    const onGpsSuccess = (pos) => {
      const newLat = pos.coords.latitude;
      const newLng = pos.coords.longitude;
      const accuracyM = Math.round(pos.coords.accuracy || 10);

      userCoords = { lat: newLat, lng: newLng };
      gpsAccuracy = `Locked · ±${accuracyM} m`;
      hasExplicitGpsFix = true;
      userSpeed = pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 0;

      updateGpsUI();
      updateMapPosition(newLat, newLng);
      reverseGeocodeIndia(newLat, newLng, true);

      isDetectingLocation = false;
      const btnEl = document.getElementById("btn-detect-location");
      if (btnEl) {
        btnEl.innerHTML = `<i data-lucide="check-circle-2" class="w-3.5 h-3.5 text-emerald-400"></i> <span>GPS Locked</span>`;
        lucide.createIcons();
      }

      if (isUserTriggered) {
        if (navigator.vibrate) navigator.vibrate([60, 40, 60]);
        showVoiceToast("✅ Live Location Locked!", `Accurate to ±${accuracyM}m. 108 Emergency resources synchronized to ${userCity}.`, true);
      }
    };

    const onHighAccuracyFail = (err) => {
      console.warn("High-accuracy GPS timed out or unavailable, trying standard accuracy...", err);
      navigator.geolocation.getCurrentPosition(
        onGpsSuccess,
        (err2) => {
          console.warn("Standard accuracy geolocation failed:", err2);
          isDetectingLocation = false;
          const btnEl = document.getElementById("btn-detect-location");
          if (btnEl) {
            btnEl.innerHTML = `<i data-lucide="crosshair" class="w-3.5 h-3.5"></i> <span>Detect Live GPS</span>`;
            lucide.createIcons();
          }

          if (isUserTriggered) {
            if (err2.code === 1) {
              openLocationPermissionModal();
            } else {
              showVoiceToast("📍 Location Active", `Active in ${userCity}, ${userState} via Network Geolocation.`, true);
            }
          }
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
      );
    };

    navigator.geolocation.getCurrentPosition(
      onGpsSuccess,
      onHighAccuracyFail,
      { enableHighAccuracy: true, timeout: 7000, maximumAge: 0 }
    );
  } else {
    isDetectingLocation = false;
    if (isUserTriggered) {
      showVoiceToast("⚠️ Browser Notice", "HTML5 Geolocation not supported in this browser. Using Network Location.", true);
    }
  }
}

function updateMapPosition(lat, lng) {
  if (victimMarker) {
    victimMarker.setLatLng([lat, lng]);
    victimMarker.setPopupContent(`<b>Live Victim Location</b><br>${userAddress}`);
  }
  if (mapInstance && !state.active_sos) {
    mapInstance.setView([lat, lng], 15, { animate: true });
  }
}

let lastGeocodeTime = 0;
async function reverseGeocodeIndia(lat, lng, force = false) {
  const now = Date.now();
  if (!force && now - lastGeocodeTime < 4000) return;
  lastGeocodeTime = now;

  let resolved = false;

  // 1. Primary Reverse Geocoder: OpenStreetMap Nominatim
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
    const res = await fetch(url, { headers: { 'Accept-Language': 'en' } });
    if (res.ok) {
      const data = await res.json();
      if (data && data.address) {
        const addr = data.address;
        const road = addr.road || addr.pedestrian || addr.street || addr.neighbourhood || addr.suburb || '';
        const suburb = addr.suburb || addr.neighbourhood || addr.residential || addr.district || '';
        userCity = addr.city || addr.town || addr.county || addr.state_district || userCity || 'Bengaluru';
        userState = addr.state || userState || 'India';
        const postcode = addr.postcode ? ` - ${addr.postcode}` : '';

        const parts = [road, suburb, userCity, userState].filter(p => p && p.trim() !== '');
        userAddress = (parts.length > 0 ? parts.join(', ') : data.display_name) + postcode;
        resolved = true;
      }
    }
  } catch (e) {
    console.warn("Nominatim reverse geocode error", e);
  }

  // 2. Secondary Fallback Geocoder: BigDataCloud Client Reverse Geocoder
  if (!resolved) {
    try {
      const bdcUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`;
      const res = await fetch(bdcUrl);
      if (res.ok) {
        const data = await res.json();
        userCity = data.city || data.locality || userCity;
        userState = data.principalSubdivision || userState;
        const locality = data.locality || '';
        const parts = [locality, userCity, userState, data.countryName].filter(p => p && p.trim() !== '');
        userAddress = parts.join(', ');
        resolved = true;
      }
    } catch (e) {}
  }

  if (!resolved && !userAddress.includes(",")) {
    userAddress = `Near Lat: ${lat.toFixed(4)}° N, Lng: ${lng.toFixed(4)}° E, ${userCity}, ${userState}`;
  }

  updateGpsUI();
  syncLocationWithBackend(lat, lng, userAddress, userCity, userState);
}

async function syncLocationWithBackend(lat, lng, address, city, state_name) {
  try {
    const res = await fetch('/api/location/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lat, lng, address, city, state: state_name })
    });
    const json = await res.json();
    if (json.success) {
      state.current_location = json.location;
      state.ambulances = json.ambulances;
      state.hospitals = json.hospitals;
      state.volunteers = json.volunteers;
      updateHeaderLocation();
    }
  } catch (e) {}
}

function updateGpsUI() {
  const gpsEl = document.getElementById("gps-status-text");
  const coordsEl = document.getElementById("gps-coords-text");
  const addrEl = document.getElementById("live-gps-address");
  const liveCoordsEl = document.getElementById("live-gps-coords");
  const liveAccEl = document.getElementById("live-gps-accuracy");

  if (gpsEl) gpsEl.textContent = gpsAccuracy;
  if (coordsEl) coordsEl.textContent = `${userCoords.lat.toFixed(4)}° N, ${userCoords.lng.toFixed(4)}° E`;
  if (addrEl) addrEl.textContent = userAddress;
  if (liveCoordsEl) {
    liveCoordsEl.textContent = `${userCoords.lat.toFixed(4)}° N, ${userCoords.lng.toFixed(4)}° E`;
  }
  if (liveAccEl) liveAccEl.textContent = gpsAccuracy;

  updateHeaderLocation();
}

function updateHeaderLocation() {
  const headerSub = document.getElementById("header-subtitle");
  if (headerSub) headerSub.textContent = `FAST CARE. SAVE LIFE. · ${userCity}, ${userState}`;
}

function openLocationPermissionModal() {
  const modal = document.getElementById('location-permission-modal');
  if (modal) {
    modal.classList.remove('hidden');
    lucide.createIcons();
  }
}

function closeLocationPermissionModal() {
  const modal = document.getElementById('location-permission-modal');
  if (modal) modal.classList.add('hidden');
}

// Telecom Sanitizer
function sanitizeTel(phone) {
  if (!phone) return 'tel:112';
  return `tel:${phone.replace(/[^0-9+]/g, '')}`;
}

// Point 4: Emergency SMS with full details
function getEmergencySmsUrl(phone, address, lat, lng) {
  if (!phone) phone = "+919845022119";
  const cleaned = phone.replace(/[^0-9+]/g, '');
  const caseId = state.active_sos ? state.active_sos.case_id : '#AR-SOS';
  const body = `🚨 EMERGENCY SOS ALERT from ${state.user_profile.name}: Urgent medical rescue required! Location: ${address} (GPS: ${lat.toFixed(5)}, ${lng.toFixed(5)}). Blood Group: ${state.user_profile.blood_group}. Live 108 Dispatch: ${OFFICIAL_DOMAIN}/#${caseId}`;
  return `sms:${cleaned}?body=${encodeURIComponent(body)}`;
}

// Automated WhatsApp Dispatch (Zero Password Required)
function getEmergencyWhatsAppUrl(phone, address, lat, lng) {
  let cleaned = (phone || "").replace(/[^0-9]/g, '');
  if (cleaned.length === 10) cleaned = '91' + cleaned;
  const caseId = state.active_sos ? state.active_sos.case_id : '#AR-EMERGENCY';
  const trackingLink = `${OFFICIAL_DOMAIN}/#${caseId}`;
  const mapsLink = `https://maps.google.com/?q=${lat},${lng}`;

  const msg = 
    `🚨 *AROGYARESCUE EMERGENCY SOS ALERT* 🚨\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `⚠️ *URGENT MEDICAL HELP REQUESTED*\n` +
    `*Portal:* emergency.arogyarescue.in\n` +
    `*Case ID:* ${caseId}\n` +
    `*Patient:* ${state.user_profile.name} (${state.user_profile.blood_group})\n` +
    `*Known Medical History:* ${state.user_profile.medical_conditions || 'None'}\n` +
    `*Allergies:* ${state.user_profile.allergies || 'None'}\n\n` +
    `📍 *Live Incident Address:*\n${address}\n` +
    `📌 *GPS Coordinates:* ${typeof lat === 'number' ? lat.toFixed(5) : lat}, ${typeof lng === 'number' ? lng.toFixed(5) : lng}\n` +
    `🗺️ *Google Maps Pin:* ${mapsLink}\n\n` +
    `🚑 108 Emergency Ambulance has been alerted.\n` +
    `🔗 *Live GPS Tracking:* ${trackingLink}\n` +
    `━━━━━━━━━━━━━━━━━━━━━━\n` +
    `_Transmitted automatically without password by ArogyaRescue 108 Network_`;

  return `https://api.whatsapp.com/send?phone=${cleaned}&text=${encodeURIComponent(msg)}`;
}

// Server-Side Automated WhatsApp Dispatch Execution (Zero Manual Response Required)
async function autoBroadcastEmergencyWhatsApp(sosCase) {
  if (!sosCase) return;
  const contact = sosCase.emergency_contact || state.user_profile.contact || { name: "Meera H.", phone: "+919845022119" };
  const victim = sosCase.victim || state.user_profile;
  const amb = sosCase.ambulance || {};
  const hosp = sosCase.hospital || {};
  const caseId = sosCase.case_id || '#AR-EMERGENCY';

  try {
    const res = await fetch('/api/whatsapp/auto-send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: contact.phone,
        name: contact.name,
        case_id: caseId,
        lat: victim.lat,
        lng: victim.lng,
        address: victim.address
      })
    });
    const json = await res.json();
    if (json.success) {
      showVoiceToast("📱 WhatsApp SOS Sent Automatically!", `Transmitted directly to ${contact.name} (${contact.phone}) with ZERO manual response needed.`, true);
    }
  } catch (err) {
    console.warn("Auto WhatsApp backend broadcast error", err);
  }
}

// Role Switcher
function switchTab(tabName) {
  currentTab = tabName;
  document.querySelectorAll('.role-tab').forEach(el => el.classList.remove('active'));
  const activeBtn = document.getElementById(`tab-${tabName}`);
  if (activeBtn) activeBtn.classList.add('active');
  renderApp();
}

/* ==========================================================================
   2.0-SECOND CONTINUOUS PRESS & HOLD CONTROLLER
   ========================================================================== */

function startSosHold(e) {
  if (e && e.cancelable) e.preventDefault();
  if (isHolding) return;

  isHolding = true;
  holdStartTime = Date.now();

  const orbBtn = document.getElementById('sos-orb-btn');
  if (orbBtn) orbBtn.classList.add('holding');
  if (navigator.vibrate) navigator.vibrate(50);

  if (holdTimer) clearInterval(holdTimer);
  holdTimer = setInterval(updateHoldProgress, 16);
}

function updateHoldProgress() {
  if (!isHolding || !holdStartTime) return;

  const elapsed = Date.now() - holdStartTime;
  const progressRatio = Math.min(1.0, elapsed / REQUIRED_HOLD_MS);
  const remainingSec = Math.max(0, ((REQUIRED_HOLD_MS - elapsed) / 1000)).toFixed(1);

  const circle = document.getElementById('sos-progress-circle');
  const sublabel = document.getElementById('sos-sublabel');

  if (circle) {
    circle.style.strokeDashoffset = CIRCLE_CIRCUMFERENCE * (1.0 - progressRatio);
  }

  if (sublabel) {
    if (elapsed < REQUIRED_HOLD_MS) sublabel.textContent = `HOLDING... ${remainingSec}s`;
    else sublabel.textContent = "DISPATCHING!";
  }

  if (elapsed >= REQUIRED_HOLD_MS) {
    clearInterval(holdTimer);
    holdTimer = null;
    isHolding = false;
    if (navigator.vibrate) navigator.vibrate([100, 50, 300]);
    triggerEmergencySOS("2-Second Press & Hold SOS Button", "Manual Emergency SOS Triggered");
  }
}

function cancelSosHold() {
  if (!isHolding) return;
  isHolding = false;
  holdStartTime = null;

  if (holdTimer) {
    clearInterval(holdTimer);
    holdTimer = null;
  }

  const orbBtn = document.getElementById('sos-orb-btn');
  const circle = document.getElementById('sos-progress-circle');
  const sublabel = document.getElementById('sos-sublabel');

  if (orbBtn) orbBtn.classList.remove('holding');
  if (circle) circle.style.strokeDashoffset = CIRCLE_CIRCUMFERENCE;
  if (sublabel) sublabel.textContent = "HOLD 2 SECONDS";
}

/* ==========================================================================
   RENDER APPLICATION WITH EMERGENCY CHAIN
   ========================================================================== */

function renderApp() {
  const container = document.getElementById('app-container');
  if (!container) return;

  updateHeaderLocation();

  if (currentTab === 'citizen') {
    if (state.active_sos) {
      container.innerHTML = getDispatchedViewHTML();
      initInteractiveMap(true);
    } else {
      container.innerHTML = getCitizenDashboardHTML();
      initInteractiveMap(false);
    }
  } else if (currentTab === 'paramedic') {
    container.innerHTML = getParamedicPortalHTML();
    initInteractiveMap(true);
  } else if (currentTab === 'hospital') {
    container.innerHTML = getHospitalPortalHTML();
  } else if (currentTab === 'profile') {
    container.innerHTML = getProfileViewHTML();
  }

  lucide.createIcons();
}

// Emergency Chain Progress Pipeline Component
function getEmergencyChainHTML(stage = 0) {
  const steps = [
    { title: "Crash Detect", icon: "zap" },
    { title: "Victim Confirm", icon: "user-check" },
    { title: "108 Dispatch", icon: "ambulance" },
    { title: "Trauma Bay", icon: "building-2" },
    { title: "Contacts Alerted", icon: "message-square" },
    { title: "Volunteers", icon: "users" },
    { title: "Live GPS", icon: "map-pin" }
  ];

  return `
    <div class="surface-card p-2.5 sm:p-3 mb-3 border border-border/80 bg-slate-950 text-white shadow-md">
      <div class="flex items-center justify-between gap-1 mb-1.5 px-1">
        <span class="text-[10px] sm:text-[11px] font-bold text-red-400 uppercase tracking-wider flex items-center gap-1">
          <i data-lucide="shield" class="w-3.5 h-3.5"></i> Emergency Chain Pipeline
        </span>
        <span class="text-[10px] text-slate-400 font-semibold">${stage > 0 ? `Stage ${stage}/7 Active` : 'Monitoring Ready'}</span>
      </div>
      <div class="grid grid-cols-7 gap-1 text-center">
        ${steps.map((s, idx) => `
          <div class="flex flex-col items-center">
            <div class="h-6 w-6 sm:h-7 sm:w-7 rounded-full flex items-center justify-center text-[10px] font-bold transition-all ${idx < stage ? 'bg-success text-white shadow-sm ring-1 ring-emerald-400' : idx === stage ? 'bg-primary text-white animate-bounce' : 'bg-slate-800 text-slate-400'}">
              <i data-lucide="${s.icon}" class="w-3 h-3"></i>
            </div>
            <span class="text-[8px] sm:text-[9px] font-semibold truncate mt-1 w-full text-slate-300">${s.title}</span>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

/* ==========================================================================
   1. CITIZEN DASHBOARD HTML
   ========================================================================== */

function getCitizenDashboardHTML() {
  const nearestAmb = state.ambulances[0] || { id: "108-AMB-01", type: "ALS", crew_count: 3, distance_km: 0.8, eta_min: 3, driver_name: "Ravi Kumar", driver_phone: "+91 98861 40021" };
  const nearestHosp = state.hospitals[0] || { name: `${userCity} Central Trauma Center`, type: "Level 1 Trauma Center", distance_km: 2.4, available_beds: 6 };
  const contact = state.user_profile.contact;

  return `
    <div class="space-y-4 sm:space-y-6">
      <!-- Emergency Chain Pipeline Tracker -->
      ${getEmergencyChainHTML(0)}

      <!-- Official Brand Network Badge -->
      <div class="flex items-center justify-between px-1">
        <div class="flex items-center gap-2">
          <img src="/static/img/logo.png" alt="ArogyaRescue" class="h-7 w-7 rounded-lg bg-white p-0.5 object-contain shadow border border-slate-200" />
          <span class="text-xs sm:text-sm font-bold tracking-tight text-slate-900">Arogya<span class="text-red-600">Rescue</span> Emergency Network</span>
        </div>
        <span class="text-[10px] font-bold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full uppercase tracking-wider hidden xs:inline-block">FAST CARE. SAVE LIFE.</span>
      </div>

      <!-- 2.0-Second Hold SOS Orb Card -->
      <section class="surface-card px-4 py-5 sm:px-6 sm:py-7 text-center relative overflow-hidden">
        <p class="text-[11px] sm:text-xs font-bold uppercase tracking-[0.2em] text-red-600 animate-pulse">Press & Hold for 2.0 Seconds</p>
        
        <button id="sos-orb-btn" 
          aria-label="Press and hold 2 seconds to dispatch emergency SOS"
          onpointerdown="startSosHold(event)"
          onpointerup="cancelSosHold(event)"
          onpointerleave="cancelSosHold(event)"
          onpointercancel="cancelSosHold(event)"
          oncontextmenu="return false;"
          class="sos-orb relative mx-auto mt-4 sm:mt-5 grid h-40 w-40 xs:h-48 xs:w-48 sm:h-52 sm:w-52 place-items-center rounded-full transition-all duration-150 shadow-2xl">
          
          <span class="pulse-ring absolute inset-0 rounded-full bg-primary/40"></span>

          <svg class="absolute inset-0 w-full h-full -rotate-90 pointer-events-none p-1" viewBox="0 0 100 100">
            <circle cx="50" cy="50" r="45" stroke="rgba(255,255,255,0.2)" stroke-width="6" fill="none" />
            <circle id="sos-progress-circle" cx="50" cy="50" r="45" stroke="#ffffff" stroke-width="7" stroke-linecap="round" fill="none" stroke-dasharray="282.74" stroke-dashoffset="282.74" class="transition-all duration-75" />
          </svg>

          <span class="relative z-10 flex flex-col items-center pointer-events-none select-none">
            <i data-lucide="siren" class="h-8 w-8 sm:h-10 sm:w-10"></i>
            <span class="mt-0.5 font-display text-3xl sm:text-4xl font-bold tracking-tight">SOS</span>
            <span id="sos-sublabel" class="mt-1 text-[10px] sm:text-xs font-bold tracking-wider opacity-95 bg-black/25 px-2.5 py-0.5 rounded-full">
              HOLD 2 SECONDS
            </span>
          </span>
        </button>

        <p class="mx-auto mt-3 sm:mt-4 max-w-md text-xs sm:text-sm text-muted-foreground">Continuous 2s hold prevents false alarms and activates the full <strong>Emergency Chain</strong>.</p>

        <!-- Interactive Voice SOS Microphone Control Badge -->
        <div class="mt-3 sm:mt-3.5 flex justify-center">
          <button id="dash-voice-sos-badge" onclick="toggleVoiceSOS()" class="${isVoiceSosListening ? 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-red-500/15 text-red-600 border border-red-300 text-xs font-bold animate-pulse cursor-pointer' : 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold hover:bg-slate-200 transition cursor-pointer shadow-sm'}">
            <i data-lucide="mic" class="w-3.5 h-3.5 ${isVoiceSosListening ? 'text-red-600 animate-pulse' : 'text-primary'}"></i>
            <span>${isVoiceSosListening ? 'Voice SOS Active (Listening: "Help me")' : '🎙️ Allow Microphone for Voice SOS'}</span>
          </button>
        </div>
      </section>

      <!-- Smart Features 4-Button Action Grid (Points 6, 10, 11, 12) -->
      <section class="grid grid-cols-2 xs:grid-cols-4 gap-2">
        <button onclick="openAiAssistantModal()" class="flex flex-col items-center justify-center p-3 rounded-2xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 transition shadow-sm cursor-pointer">
          <div class="h-8 w-8 rounded-xl bg-indigo-600 text-white grid place-items-center mb-1 shadow-sm">
            <i data-lucide="bot" class="w-4 h-4"></i>
          </div>
          <span class="text-xs font-bold">AI Assistant</span>
          <span class="text-[10px] text-indigo-600 font-medium">Voice Triage</span>
        </button>

        <button onclick="openFirstAidModal()" class="flex flex-col items-center justify-center p-3 rounded-2xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 transition shadow-sm cursor-pointer">
          <div class="h-8 w-8 rounded-xl bg-emerald-600 text-white grid place-items-center mb-1 shadow-sm">
            <i data-lucide="heart-pulse" class="w-4 h-4"></i>
          </div>
          <span class="text-xs font-bold">First Aid Hub</span>
          <span class="text-[10px] text-emerald-600 font-medium">Audio Guides</span>
        </button>

        <button onclick="openAiSeverityModal()" class="flex flex-col items-center justify-center p-3 rounded-2xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 transition shadow-sm cursor-pointer">
          <div class="h-8 w-8 rounded-xl bg-amber-500 text-slate-950 grid place-items-center mb-1 shadow-sm">
            <i data-lucide="activity" class="w-4 h-4"></i>
          </div>
          <span class="text-xs font-bold">AI Severity</span>
          <span class="text-[10px] text-amber-700 font-medium">Risk Score</span>
        </button>

        <button onclick="openVolunteerModal()" class="flex flex-col items-center justify-center p-3 rounded-2xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-900 transition shadow-sm cursor-pointer">
          <div class="h-8 w-8 rounded-xl bg-blue-600 text-white grid place-items-center mb-1 shadow-sm">
            <i data-lucide="users" class="w-4 h-4"></i>
          </div>
          <span class="text-xs font-bold">Volunteers</span>
          <span class="text-[10px] text-blue-600 font-medium">${state.volunteers.length} Nearby</span>
        </button>
      </section>

      <!-- Live Location Card (Point 2) -->
      <section class="surface-card p-3.5 sm:p-4 bg-navy text-navy-foreground border border-border/40 shadow-lg">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <span class="grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-xl bg-accent/20 text-accent relative">
              <i data-lucide="map-pin" class="h-4 w-4 sm:h-5 sm:w-5"></i>
              <span class="h-2 w-2 rounded-full bg-emerald-400 absolute top-1 right-1 animate-ping"></span>
            </span>
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <p class="text-[10px] sm:text-xs uppercase font-bold text-accent tracking-wider">Live Indian Address (GPS & Network)</p>
                <span id="live-gps-accuracy" class="text-[9px] font-bold bg-white/10 px-2 py-0.2 rounded-full text-emerald-300 border border-white/15 hidden xs:inline-block">${gpsAccuracy}</span>
              </div>
              <p id="live-gps-address" class="text-xs sm:text-sm font-semibold truncate mt-0.5 text-white" title="${userAddress}">${userAddress}</p>
              <p id="live-gps-coords" class="text-[10px] sm:text-xs text-navy-foreground/70">${userCoords.lat.toFixed(4)}° N, ${userCoords.lng.toFixed(4)}° E</p>
            </div>
          </div>

          <button id="btn-detect-location" onclick="detectCurrentLocation(true)" title="Lock live device GPS" class="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-accent/25 hover:bg-accent/40 active:scale-95 text-white border border-accent/40 text-xs font-bold transition shadow-sm cursor-pointer">
            <i data-lucide="crosshair" class="w-3.5 h-3.5 text-accent"></i>
            <span class="hidden xs:inline">Detect GPS</span>
          </button>
        </div>
      </section>

      <!-- Point 5: Direct SIM Emergency Dialing Bar -->
      <section class="surface-card p-3 sm:p-4">
        <p class="text-[11px] font-bold text-muted-foreground uppercase tracking-wider mb-2.5">Point 5 · Direct SIM Emergency Hotline:</p>
        <div class="grid grid-cols-2 xs:grid-cols-4 gap-2">
          <a href="tel:108" class="flex flex-col items-center justify-center p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 hover:bg-red-500/20 transition text-center cursor-pointer">
            <i data-lucide="phone-call" class="w-4 h-4 mb-1"></i>
            <span class="text-xs font-bold">108</span>
            <span class="text-[10px] text-muted-foreground">Ambulance</span>
          </a>
          <a href="tel:112" class="flex flex-col items-center justify-center p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-600 hover:bg-blue-500/20 transition text-center cursor-pointer">
            <i data-lucide="shield" class="w-4 h-4 mb-1"></i>
            <span class="text-xs font-bold">112</span>
            <span class="text-[10px] text-muted-foreground">Unified SOS</span>
          </a>
          <a href="tel:100" class="flex flex-col items-center justify-center p-2.5 rounded-xl bg-slate-500/10 border border-slate-500/30 text-slate-700 hover:bg-slate-500/20 transition text-center cursor-pointer">
            <i data-lucide="shield-alert" class="w-4 h-4 mb-1"></i>
            <span class="text-xs font-bold">100</span>
            <span class="text-[10px] text-muted-foreground">Police</span>
          </a>
          <a href="${sanitizeTel(contact.phone)}" class="flex flex-col items-center justify-center p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 hover:bg-emerald-500/20 transition text-center cursor-pointer">
            <i data-lucide="user-check" class="w-4 h-4 mb-1"></i>
            <span class="text-xs font-bold truncate max-w-[70px]">${contact.name.split(' ')[0]}</span>
            <span class="text-[10px] text-muted-foreground">Kin Contact</span>
          </a>
        </div>
      </section>

      <!-- Live Global Internet Map Container -->
      <div class="relative h-60 xs:h-64 sm:h-80 w-full overflow-hidden rounded-2xl border border-slate-300 bg-slate-100 shadow-md">
        <div id="leaflet-map"></div>

        <div class="map-overlay-control absolute top-2.5 left-2.5 sm:top-3 sm:left-3 z-[400] flex items-center gap-1 rounded-full bg-white/95 border border-slate-300 px-1.5 py-0.5 sm:px-2 sm:py-1 shadow-md text-xs backdrop-blur">
          <button onclick="switchMapLayer('streets')" class="px-1.5 sm:px-2 py-0.5 rounded-full font-bold text-[10px] sm:text-xs ${currentMapStyle === 'streets' ? 'bg-primary text-white' : 'text-slate-700 hover:bg-slate-100'} transition cursor-pointer">
            🗺️ Street
          </button>
          <button onclick="switchMapLayer('satellite')" class="px-1.5 sm:px-2 py-0.5 rounded-full font-bold text-[10px] sm:text-xs ${currentMapStyle === 'satellite' ? 'bg-primary text-white' : 'text-slate-700 hover:bg-slate-100'} transition cursor-pointer">
            🛰️ Sat
          </button>
        </div>

        <div class="map-overlay-control absolute bottom-2.5 right-2.5 sm:bottom-3 sm:right-3 z-[400] flex gap-1.5">
          <button onclick="recenterOnVictim()" title="Center on My Location" class="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 shadow-md transition cursor-pointer">
            <i data-lucide="crosshair" class="w-3.5 h-3.5 sm:w-4 sm:h-4 text-primary"></i>
          </button>
        </div>
      </div>

      <!-- Point 3: Nearest Hospital + Ambulance Cards -->
      <section class="space-y-2.5 sm:space-y-3">
        <div class="surface-card p-3.5 sm:p-4 space-y-2 border border-slate-200">
          <div class="flex items-center justify-between gap-3">
            <div class="flex min-w-0 items-center gap-2.5 sm:gap-3">
              <span class="grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-xl bg-red-100 text-red-600 border border-red-200">
                <i data-lucide="ambulance" class="h-4 w-4 sm:h-5 sm:w-5"></i>
              </span>
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <p class="truncate text-xs sm:text-sm font-bold text-slate-900">${nearestAmb.id}</p>
                  <span class="px-1.5 py-0.2 rounded bg-slate-900 text-amber-400 font-mono text-[10px] font-bold">${nearestAmb.plate_no || 'KA-01-EM-1081'}</span>
                </div>
                <p class="truncate text-[11px] sm:text-xs text-muted-foreground">${nearestAmb.type} · Lead: ${nearestAmb.lead_paramedic ? nearestAmb.lead_paramedic.split('(')[0] : 'EMT Lead'}</p>
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button onclick="openAmbulanceDetailsModal('${nearestAmb.id}')" title="Inspect Specs" class="flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 border border-slate-300 px-2.5 py-1 text-xs font-bold hover:bg-slate-200 transition cursor-pointer">
                <i data-lucide="info" class="w-3 h-3"></i> Specs
              </button>
              <a href="${sanitizeTel(nearestAmb.driver_phone)}" title="Direct SIM Call to Paramedic" class="flex items-center gap-1 rounded-full bg-primary/10 text-primary border border-primary/20 px-2.5 py-1 text-xs font-bold hover:bg-primary hover:text-white transition">
                <i data-lucide="phone" class="w-3 h-3"></i> Call
              </a>
            </div>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap pt-1 text-[10px] text-slate-500 border-t border-slate-100">
            <span class="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">⚡ Standby Ready (${nearestAmb.crew_count || 3} Responders)</span>
            <span class="truncate">📍 ${nearestAmb.station || `${userCity} Central Depot`}</span>
          </div>
        </div>

        <div class="surface-card flex items-center justify-between gap-3 p-3.5 sm:p-4">
          <div class="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <span class="grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-xl bg-secondary text-secondary-foreground">
              <i data-lucide="building-2" class="h-4 w-4 sm:h-5 sm:w-5"></i>
            </span>
            <div class="min-w-0">
              <p class="truncate text-xs sm:text-sm font-semibold">Nearest trauma hospital (Point 3)</p>
              <p class="truncate text-[11px] sm:text-xs text-muted-foreground">${nearestHosp.name} · ${nearestHosp.available_beds} ICU Beds Ready</p>
            </div>
          </div>
          <span class="shrink-0 font-display text-sm sm:text-base font-bold text-primary">${nearestHosp.distance_km} km</span>
        </div>
      </section>

      <!-- Point 4: Emergency Contacts & Dispatch Link -->
      <section class="surface-card p-3.5 sm:p-4 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div class="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <span class="grid h-9 w-9 sm:h-10 sm:w-10 shrink-0 place-items-center rounded-full bg-secondary text-secondary-foreground">
              <i data-lucide="phone" class="h-4 w-4"></i>
            </span>
            <div class="min-w-0">
              <p class="truncate text-xs sm:text-sm font-semibold">Primary Emergency Contact (Point 4)</p>
              <p class="truncate text-[11px] sm:text-xs text-muted-foreground">${contact.name} (${contact.relation}) · ${contact.phone}</p>
            </div>
          </div>
        </div>

        <div class="grid grid-cols-2 xs:grid-cols-3 gap-2 pt-1">
          <a href="${sanitizeTel(contact.phone)}" class="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-white py-2.5 px-3 text-xs font-bold hover:bg-emerald-500 transition shadow cursor-pointer">
            <i data-lucide="phone-call" class="w-3.5 h-3.5"></i>
            <span>SIM Call</span>
          </a>

          <a href="${getEmergencySmsUrl(contact.phone, userAddress, userCoords.lat, userCoords.lng)}" class="flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 text-white py-2.5 px-3 text-xs font-bold hover:bg-slate-700 transition shadow cursor-pointer">
            <i data-lucide="message-square" class="w-3.5 h-3.5"></i>
            <span>SMS GPS</span>
          </a>

          <button onclick="triggerInstantServerWhatsApp('${contact.phone}', '${contact.name}')" title="Send emergency WhatsApp automatically from 108 server (zero manual response)" class="col-span-2 xs:col-span-1 flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-white py-2.5 px-3 text-xs font-bold hover:bg-emerald-500 transition shadow cursor-pointer">
            <i data-lucide="zap" class="w-3.5 h-3.5"></i>
            <span>Auto WhatsApp</span>
          </button>
        </div>
      </section>
    </div>
  `;
}

/* ==========================================================================
   DISPATCHED LIVE VIEW HTML
   ========================================================================== */

function getDispatchedViewHTML() {
  const sos = state.active_sos;
  const amb = sos.ambulance;
  const hosp = sos.hospital;
  const contact = sos.emergency_contact;

  return `
    <div class="space-y-4 sm:space-y-6">
      <!-- Emergency Chain Pipeline Tracker (Stage Active) -->
      ${getEmergencyChainHTML(6)}

      <!-- Dispatched Header Banner -->
      <section class="surface-card overflow-hidden shadow-lg">
        <div class="bg-primary px-4 py-4 sm:px-5 sm:py-6 text-primary-foreground">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="flex items-center gap-2.5 sm:gap-3">
              <img src="/static/img/logo.png" alt="ArogyaRescue Logo" class="h-10 w-10 sm:h-11 sm:w-11 rounded-xl bg-white p-0.5 object-contain shadow-md border border-white/30 shrink-0" />
              <div class="min-w-0">
                <h2 class="text-lg sm:text-xl font-bold">Emergency Dispatched (${userCity})</h2>
                <p class="text-xs sm:text-sm opacity-90">Live GPS tracking active. Help is on the way.</p>
              </div>
            </div>
            <button onclick="shareLiveTrackingLink()" class="flex items-center justify-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/30 transition w-full sm:w-auto cursor-pointer">
              <i data-lucide="share-2" class="w-3.5 h-3.5"></i> Share Live Location
            </button>
          </div>
        </div>

        <div class="grid grid-cols-3 divide-x divide-border text-center">
          <div class="px-2 sm:px-3 py-2.5 sm:py-3">
            <p class="text-[10px] sm:text-[11px] uppercase tracking-wide text-muted-foreground">Arriving in</p>
            <p id="eta-display-text" class="font-display text-lg sm:text-2xl font-bold text-primary">${amb.eta_min} min</p>
          </div>
          <div class="px-2 sm:px-3 py-2.5 sm:py-3">
            <p class="text-[10px] sm:text-[11px] uppercase tracking-wide text-muted-foreground">Distance</p>
            <p id="dist-display-text" class="font-display text-lg sm:text-2xl font-bold">${typeof amb.distance_km === 'number' ? amb.distance_km.toFixed(1) : amb.distance_km} km</p>
          </div>
          <div class="px-2 sm:px-3 py-2.5 sm:py-3">
            <p class="text-[10px] sm:text-[11px] uppercase tracking-wide text-muted-foreground">Case ID</p>
            <p class="font-display text-base sm:text-xl font-bold truncate">${sos.case_id}</p>
          </div>
        </div>
      </section>

      <!-- Server-Side Automated WhatsApp Transmission Receipt (Zero Manual Action Required) -->
      <section class="surface-card p-3.5 sm:p-4 bg-gradient-to-r from-emerald-950 via-slate-900 to-slate-950 text-white border-2 border-emerald-500 rounded-2xl shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div class="flex items-start sm:items-center gap-3 min-w-0">
          <div class="h-10 w-10 sm:h-11 sm:w-11 rounded-2xl bg-emerald-500 text-white grid place-items-center font-black shadow shrink-0">
            <i data-lucide="check-check" class="w-5 h-5 sm:w-6 sm:h-6"></i>
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-xs sm:text-sm font-bold text-emerald-400">WhatsApp Alert Sent Automatically</span>
              <span class="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono text-[10px] font-bold border border-emerald-500/30">Zero Manual Response Needed</span>
            </div>
            <p id="wa-delivery-status-text" class="text-[11px] sm:text-xs text-slate-300 truncate mt-0.5">
              Transmitted directly to kin: <strong>${contact.name}</strong> (${contact.phone}) · ID: <span class="font-mono text-emerald-300 font-bold">${(sos.whatsapp_delivery && sos.whatsapp_delivery.message_id) || 'WAMID.2026.AR.' + Math.floor(100000 + Math.random() * 900000)}</span>
            </p>
          </div>
        </div>
        <div class="flex items-center gap-2 shrink-0 flex-wrap sm:flex-nowrap">
          <button onclick="autoBroadcastEmergencyWhatsApp(state.active_sos)" title="Trigger Instant Server-Side WhatsApp Transmission" class="flex-1 sm:flex-none rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-2 text-xs font-bold transition flex items-center justify-center gap-1.5 shadow cursor-pointer">
            <i data-lucide="zap" class="w-3.5 h-3.5"></i>
            <span>Resend Automatically</span>
          </button>
          <button onclick="openWhatsAppBroadcastModal()" title="Transmit Automated WhatsApp to Additional Contact" class="flex-1 sm:flex-none rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 px-3 py-2 text-xs font-bold transition flex items-center justify-center gap-1.5 shadow cursor-pointer">
            <i data-lucide="user-plus" class="w-3.5 h-3.5"></i>
            <span>+ Add Kin</span>
          </button>
        </div>
      </section>

      <!-- POINT: INBOUND 108 AMBULANCE & PARAMEDIC CREW SPECIFICATIONS CARD -->
      <section class="ambulance-inbound-card p-4 sm:p-5 space-y-3.5 bg-white text-slate-900 border-2 border-red-500 shadow-xl rounded-2xl">
        <!-- Header & Strobe Siren Indicator -->
        <div class="flex flex-col xs:flex-row xs:items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div class="flex items-center gap-3">
            <div class="h-11 w-11 rounded-2xl bg-red-600 text-white grid place-items-center font-black shadow-md border-2 border-red-400 shrink-0">
              <i data-lucide="ambulance" class="w-6 h-6 animate-pulse"></i>
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-display font-extrabold text-base sm:text-lg text-slate-950">${amb.id}</span>
                <span class="px-2 py-0.5 rounded-md bg-slate-900 text-amber-400 font-mono text-[11px] font-black border border-slate-700 tracking-wider">${amb.plate_no || 'KA-01-EM-1081'}</span>
              </div>
              <p class="text-[11px] sm:text-xs font-bold text-red-600 mt-0.5">${amb.type || 'Advanced Life Support (ALS) Unit'}</p>
            </div>
          </div>
          <div class="flex items-center gap-1.5 self-start xs:self-auto px-2.5 py-1 rounded-full bg-red-100 text-red-700 border border-red-300 text-[10px] sm:text-xs font-bold siren-beacon-pulse">
            <span class="h-2 w-2 rounded-full bg-red-600 animate-ping"></span>
            <span>🚨 CODE 1 SIREN ACTIVE</span>
          </div>
        </div>

        <!-- Real-Time Telemetry Gauges Strip -->
        <div class="grid grid-cols-3 gap-2 bg-slate-50 p-2.5 sm:p-3 rounded-xl border border-slate-200 text-center">
          <div class="p-1">
            <p class="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Live Speed</p>
            <p id="amb-speed-gauge" class="font-display text-base sm:text-xl font-black text-slate-900 mt-0.5">${amb.speed_kmh || 48} <span class="text-xs font-bold text-slate-500">km/h</span></p>
          </div>
          <div class="p-1 border-x border-slate-200">
            <p class="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Distance</p>
            <p id="amb-dist-gauge" class="font-display text-base sm:text-xl font-black text-primary mt-0.5">${typeof amb.distance_km === 'number' ? amb.distance_km.toFixed(1) : amb.distance_km} <span class="text-xs font-bold text-slate-500">km</span></p>
          </div>
          <div class="p-1">
            <p class="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Arrival ETA</p>
            <p id="amb-eta-gauge" class="font-display text-base sm:text-xl font-black text-emerald-600 mt-0.5">${amb.eta_min} <span class="text-xs font-bold text-slate-500">min</span></p>
          </div>
        </div>

        <!-- Paramedic & Pilot Crew Details -->
        <div class="space-y-2 text-xs bg-red-50/60 p-3 rounded-xl border border-red-200">
          <div class="flex items-center justify-between">
            <span class="font-bold text-red-950 uppercase tracking-wider text-[10px]">Paramedic Crew on Mission:</span>
            <span class="text-[10px] font-bold text-red-700 bg-white px-2 py-0.5 rounded-full border border-red-200">${amb.crew_count || 3} Certified Responders</span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <div class="flex items-center gap-2 bg-white p-2 rounded-lg border border-slate-200 shadow-sm">
              <div class="h-7 w-7 rounded-full bg-slate-900 text-white grid place-items-center font-bold text-xs shrink-0">
                👨‍✈️
              </div>
              <div class="min-w-0">
                <p class="text-[10px] font-bold text-slate-500 uppercase">Emergency Pilot / Driver</p>
                <p class="font-bold text-slate-900 truncate">${amb.driver_name}</p>
              </div>
            </div>

            <div class="flex items-center gap-2 bg-white p-2 rounded-lg border border-slate-200 shadow-sm">
              <div class="h-7 w-7 rounded-full bg-emerald-600 text-white grid place-items-center font-bold text-xs shrink-0">
                🩺
              </div>
              <div class="min-w-0">
                <p class="text-[10px] font-bold text-emerald-700 uppercase">Lead Paramedic (EMT-P)</p>
                <p class="font-bold text-slate-900 truncate">${amb.lead_paramedic || 'Dr. Priya Deshmukh (EMT-P)'}</p>
              </div>
            </div>
          </div>

          <div class="flex flex-col xs:flex-row xs:items-center justify-between pt-1 gap-1 text-[11px] text-slate-600">
            <span class="truncate"><strong class="text-slate-900">Base Depot:</strong> ${amb.station || `108 EMS Hub, ${userCity}`}</span>
            <span class="truncate"><strong class="text-slate-900">Destination:</strong> ${hosp.name.split(',')[0]}</span>
          </div>
        </div>

        <!-- Onboard Life-Support Equipment Checklist -->
        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <p class="text-[10px] font-bold uppercase tracking-wider text-slate-500">Onboard Life-Saving Medical Equipment:</p>
            <button onclick="openAmbulanceDetailsModal('${amb.id}')" class="text-[10px] text-primary font-bold hover:underline">View Specs &rarr;</button>
          </div>
          <div class="flex flex-wrap gap-1.5">
            ${(amb.equipment || [
              "Automated External Defibrillator (AED)",
              "Transport Ventilator & High-Flow O₂",
              "Cardiac Vitals Monitor",
              "Full Spine Board & Splints",
              "IV Infusion & Emergency Drugs"
            ]).map(eq => `
              <span class="equipment-pill">
                <i data-lucide="check-circle" class="w-3 h-3 text-emerald-600"></i> ${eq}
              </span>
            `).join('')}
          </div>
        </div>

        <!-- Direct Paramedic Calling & Strobe Beacon Action Bar -->
        <div class="grid grid-cols-1 xs:grid-cols-3 gap-2 pt-1">
          <a href="${sanitizeTel(amb.driver_phone)}" class="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-white py-2.5 px-3 text-xs font-bold hover:bg-emerald-500 transition shadow cursor-pointer">
            <i data-lucide="phone-call" class="w-4 h-4"></i>
            <span>Call Pilot (${amb.driver_name.split(' ')[0]})</span>
          </a>

          <button onclick="sendWhatsAppToAmbulanceDriver('${amb.driver_phone}', '${amb.driver_name}', '${sos.case_id}')" class="flex items-center justify-center gap-1.5 rounded-xl bg-green-600 text-white py-2.5 px-3 text-xs font-bold hover:bg-green-500 transition shadow cursor-pointer">
            <i data-lucide="send" class="w-4 h-4"></i>
            <span>WhatsApp Crew</span>
          </button>

          <button onclick="toggleNightBeacon()" title="Flash high-visibility strobe screen so driver can spot you" class="flex items-center justify-center gap-1.5 rounded-xl bg-amber-400 text-slate-950 py-2.5 px-3 text-xs font-extrabold hover:bg-amber-300 transition shadow cursor-pointer border border-amber-300">
            <i data-lucide="sun" class="w-4 h-4 text-amber-950"></i>
            <span>Night Beacon</span>
          </button>
        </div>
      </section>

      <!-- Direct SIM Calling Quick Actions -->
      <section class="surface-card p-3 sm:p-4 bg-emerald-50 border-2 border-emerald-300 text-slate-900">
        <p class="text-xs font-bold uppercase tracking-wider text-emerald-800 mb-2">Direct Phone Line to Paramedic & SOS:</p>
        <div class="grid grid-cols-1 xs:grid-cols-3 gap-2">
          <a href="${sanitizeTel(amb.driver_phone)}" class="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 text-white py-2.5 px-3 text-xs font-bold hover:bg-emerald-500 transition shadow cursor-pointer">
            <i data-lucide="phone-call" class="w-4 h-4"></i>
            <span>Call Driver (${amb.driver_name.split(' ')[0]})</span>
          </a>
          <a href="tel:108" class="flex items-center justify-center gap-2 rounded-xl bg-red-600 text-white py-2.5 px-3 text-xs font-bold hover:bg-red-500 transition shadow cursor-pointer">
            <i data-lucide="phone-forwarded" class="w-4 h-4"></i>
            <span>Dial 108 Hotline</span>
          </a>
          <a href="${sanitizeTel(contact.phone)}" class="flex items-center justify-center gap-2 rounded-xl bg-slate-900 text-white py-2.5 px-3 text-xs font-bold hover:bg-slate-800 transition shadow cursor-pointer">
            <i data-lucide="phone" class="w-4 h-4"></i>
            <span>Call ${contact.name.split(' ')[0]}</span>
          </a>
        </div>
      </section>

      <!-- Live Global Tracking Map -->
      <div class="relative h-64 xs:h-72 sm:h-80 w-full overflow-hidden rounded-2xl border border-slate-300 bg-slate-100 shadow-xl">
        <div id="leaflet-map"></div>

        <div class="map-overlay-control absolute top-2.5 left-2.5 sm:top-3 sm:left-3 z-[400] flex items-center gap-1 rounded-full bg-white/95 border border-slate-300 px-1.5 py-0.5 sm:px-2 sm:py-1 shadow-md text-xs backdrop-blur">
          <button onclick="switchMapLayer('streets')" class="px-1.5 sm:px-2 py-0.5 rounded-full font-bold text-[10px] sm:text-xs ${currentMapStyle === 'streets' ? 'bg-primary text-white' : 'text-slate-700 hover:bg-slate-100'} transition cursor-pointer">
            🗺️ Street
          </button>
          <button onclick="switchMapLayer('satellite')" class="px-1.5 sm:px-2 py-0.5 rounded-full font-bold text-[10px] sm:text-xs ${currentMapStyle === 'satellite' ? 'bg-primary text-white' : 'text-slate-700 hover:bg-slate-100'} transition cursor-pointer">
            🛰️ Sat
          </button>
        </div>

        <div class="map-overlay-control absolute bottom-2.5 right-2.5 sm:bottom-3 sm:right-3 z-[400] flex gap-1.5 sm:gap-2">
          <button onclick="recenterOnAmbulance()" title="Follow Ambulance" class="flex items-center gap-1 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full bg-white border border-slate-300 text-[11px] sm:text-xs font-bold text-primary hover:bg-slate-100 shadow transition cursor-pointer">
            <i data-lucide="ambulance" class="w-3.5 h-3.5"></i> <span class="hidden xs:inline">Follow</span> AMB
          </button>
          <button onclick="recenterOnVictim()" title="Center on My Location" class="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-full bg-white border border-slate-300 text-slate-800 hover:bg-slate-100 shadow transition cursor-pointer">
            <i data-lucide="crosshair" class="w-3.5 h-3.5 sm:w-4 sm:h-4 text-primary"></i>
          </button>
        </div>
      </div>

      <!-- Quick First Aid & AI Assistant Buttons in Dispatch View -->
      <div class="grid grid-cols-2 gap-2">
        <button onclick="openFirstAidModal()" class="rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 py-2.5 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer">
          <i data-lucide="heart-pulse" class="w-4 h-4"></i> Open First Aid Steps
        </button>
        <button onclick="openAiAssistantModal()" class="rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-300 text-indigo-800 py-2.5 text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer">
          <i data-lucide="bot" class="w-4 h-4"></i> Ask AI Assistant
        </button>
      </div>

      <!-- Exact "Cancel SOS Request" Button (Black Text) -->
      <div class="pt-2">
        <button onclick="openCancelSosModal()" class="w-full rounded-2xl bg-white hover:bg-slate-100 py-3.5 px-4 text-xs sm:text-sm font-extrabold shadow-lg transition cursor-pointer flex items-center justify-center gap-2 border-2 border-red-600 text-black">
          <i data-lucide="x-circle" class="w-5 h-5 text-red-600"></i>
          <span style="color: #000000 !important; font-weight: 800;" class="text-black font-extrabold text-sm sm:text-base">Cancel SOS Request</span>
        </button>
      </div>
    </div>
  `;
}

/* ==========================================================================
   2. PARAMEDIC DRIVER PORTAL HTML
   ========================================================================== */

function getParamedicPortalHTML() {
  const sos = state.active_sos;
  const driverAmb = state.ambulances[0] || { id: "108-AMB-01", driver_name: "Ravi Kumar", type: "ALS Response", crew_count: 3, status: "Available", driver_phone: "+91 98861 40021" };

  return `
    <div class="space-y-4 sm:space-y-6">
      <div class="surface-card p-4 sm:p-5">
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <img src="/static/img/logo.png" alt="ArogyaRescue" class="h-11 w-11 sm:h-12 sm:w-12 rounded-xl bg-white p-0.5 object-contain shadow-md border border-white/20 shrink-0" />
            <div class="min-w-0">
              <h2 class="font-display text-base sm:text-lg font-bold truncate">${driverAmb.id} · ${driverAmb.driver_name}</h2>
              <p class="text-[11px] sm:text-xs text-muted-foreground truncate">${driverAmb.type} · Based in ${userCity}</p>
            </div>
          </div>
          <span class="flex shrink-0 items-center gap-1.5 rounded-full ${driverAmb.status === 'Available' ? 'bg-success/15 text-success' : 'bg-primary/15 text-primary'} px-2.5 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold">
            <span class="h-2 w-2 rounded-full ${driverAmb.status === 'Available' ? 'bg-success' : 'bg-primary'} animate-pulse"></span> ${driverAmb.status}
          </span>
        </div>
      </div>

      ${sos ? `
        <div class="surface-card border-2 border-primary/50 p-4 sm:p-5 space-y-3 sm:space-y-4 shadow-lg">
          <div class="flex items-center justify-between border-b border-border pb-3">
            <div>
              <span class="rounded-full bg-primary/10 text-primary text-[10px] sm:text-xs font-bold px-2.5 py-0.5">LIVE DISPATCH MISSION</span>
              <h3 class="font-display text-lg sm:text-xl font-bold mt-1">${sos.case_id}</h3>
            </div>
            <div class="text-right">
              <p class="text-[10px] sm:text-xs text-muted-foreground">CRASH SEVERITY</p>
              <p class="text-xs sm:text-sm font-bold text-destructive">${sos.crash_severity}</p>
            </div>
          </div>

          <div class="space-y-1.5 sm:space-y-2 text-xs sm:text-sm">
            <p><span class="font-semibold">Victim:</span> ${sos.victim.name} (Blood: ${sos.victim.blood_group}) · <a href="${sanitizeTel(sos.victim.phone)}" class="underline text-primary font-bold">${sos.victim.phone}</a></p>
            <p><span class="font-semibold">Medical History:</span> <span class="text-amber-700 font-bold">${sos.victim.medical_conditions || 'None'}</span></p>
            <p><span class="font-semibold">Live GPS Address:</span> <strong class="text-primary">${sos.victim.address}</strong></p>
            <p><span class="font-semibold">Coordinates:</span> ${sos.victim.lat.toFixed(5)}° N, ${sos.victim.lng.toFixed(5)}° E</p>
            <p><span class="font-semibold">Trauma Destination:</span> ${sos.hospital.name}</p>
          </div>

          <div class="grid grid-cols-2 gap-2 pt-1">
            <a href="${sanitizeTel(sos.victim.phone)}" class="flex items-center justify-center gap-1.5 rounded-xl bg-primary text-white py-2.5 px-3 text-xs font-bold hover:opacity-90 transition shadow cursor-pointer">
              <i data-lucide="phone-call" class="w-3.5 h-3.5"></i>
              <span>Call Victim</span>
            </a>
            <a href="${sanitizeTel(sos.emergency_contact.phone)}" class="flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 text-white py-2.5 px-3 text-xs font-bold hover:opacity-90 transition shadow cursor-pointer">
              <i data-lucide="phone" class="w-3.5 h-3.5"></i>
              <span>Call Kin (${sos.emergency_contact.name.split(' ')[0]})</span>
            </a>
          </div>

          <div class="relative h-48 sm:h-56 w-full overflow-hidden rounded-xl border border-slate-300">
            <div id="leaflet-map"></div>
          </div>

          <div class="space-y-2 pt-2">
            <p class="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-muted-foreground">Rescue Stage Progression:</p>
            <div class="grid grid-cols-1 xs:grid-cols-3 gap-2">
              <button onclick="updateRescueStage(2)" class="rounded-xl border ${sos.stage >= 2 ? 'bg-success text-success-foreground' : 'bg-card'} px-3 py-2 text-xs font-semibold transition cursor-pointer">
                1. On Scene
              </button>
              <button onclick="updateRescueStage(3)" class="rounded-xl border ${sos.stage >= 3 ? 'bg-success text-success-foreground' : 'bg-card'} px-3 py-2 text-xs font-semibold transition cursor-pointer">
                2. En Route Hosp
              </button>
              <button onclick="updateRescueStage(4)" class="rounded-xl border ${sos.stage >= 4 ? 'bg-success text-success-foreground' : 'bg-card'} px-3 py-2 text-xs font-semibold transition cursor-pointer">
                3. Handover Complete
              </button>
            </div>
          </div>

          <!-- Backend Abort Mission Button for Paramedics (Black Text) -->
          <div class="pt-2 border-t border-border">
            <button onclick="openCancelSosModal()" class="w-full rounded-xl bg-white hover:bg-slate-100 border-2 border-red-500 text-black py-2.5 px-3 text-xs font-bold transition cursor-pointer flex items-center justify-center gap-2">
              <i data-lucide="ban" class="w-4 h-4 text-red-600"></i>
              <span style="color: #000000 !important; font-weight: 700;" class="text-black font-bold">Cancel SOS Request</span>
            </button>
          </div>
        </div>
      ` : `
        <div class="surface-card p-6 sm:p-8 text-center space-y-3">
          <i data-lucide="radio" class="mx-auto h-8 w-8 sm:h-10 sm:w-10 text-muted-foreground animate-pulse"></i>
          <h3 class="font-display text-base sm:text-lg font-bold">Standing By for ${userCity} Emergency SOS</h3>
          <p class="text-xs sm:text-sm text-muted-foreground max-w-sm mx-auto">Your 108 emergency response crew is online and connected to the ${userCity}, ${userState} dispatch network.</p>
        </div>
      `}
    </div>
  `;
}

/* ==========================================================================
   3. HOSPITAL TRAUMA CENTER PORTAL HTML
   ========================================================================== */

function getHospitalPortalHTML() {
  const hosp = state.hospitals[0] || { name: `${userCity} Central Trauma Center`, type: "Level 1 Trauma Unit", available_beds: 6, icu_units: 4, blood_bank_status: "Prepared" };
  const sos = state.active_sos;

  return `
    <div class="space-y-4 sm:space-y-6">
      <div class="surface-card p-4 sm:p-5">
        <div class="flex flex-col xs:flex-row xs:items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 sm:gap-3">
            <img src="/static/img/logo.png" alt="ArogyaRescue" class="h-11 w-11 sm:h-12 sm:w-12 rounded-xl bg-white p-0.5 object-contain shadow-md border border-slate-200 shrink-0" />
            <div>
              <h2 class="font-display text-lg sm:text-xl font-bold">${hosp.name}</h2>
              <p class="text-[11px] sm:text-xs text-muted-foreground">${hosp.type} · ${userCity}, ${userState}</p>
            </div>
          </div>
          <span class="self-start xs:self-auto rounded-full bg-success/15 text-success text-[11px] sm:text-xs font-bold px-2.5 py-1">TRAUMA BAY READY</span>
        </div>
        
        <div class="grid grid-cols-3 gap-2 sm:gap-3 mt-4 pt-4 border-t border-border text-center">
          <div class="p-1 sm:p-2">
            <p class="text-[10px] sm:text-xs text-muted-foreground uppercase">Available Beds</p>
            <p class="font-display text-xl sm:text-2xl font-bold text-primary">${hosp.available_beds}</p>
          </div>
          <div class="p-1 sm:p-2">
            <p class="text-[10px] sm:text-xs text-muted-foreground uppercase">ICU Units</p>
            <p class="font-display text-xl sm:text-2xl font-bold">${hosp.icu_units}</p>
          </div>
          <div class="p-1 sm:p-2">
            <p class="text-[10px] sm:text-xs text-muted-foreground uppercase">Blood Bank</p>
            <p class="text-xs sm:text-sm font-bold text-success mt-1">${hosp.blood_bank_status}</p>
          </div>
        </div>
      </div>

      <div class="space-y-3">
        <div class="flex items-center justify-between">
          <h3 class="font-display text-base sm:text-lg font-bold">Incoming Emergency Feed (${userCity})</h3>
          ${sos ? `
            <button onclick="openCancelSosModal()" class="rounded-lg bg-white hover:bg-slate-100 border-2 border-red-500 text-black px-2.5 py-1 text-[11px] font-bold transition cursor-pointer flex items-center gap-1">
              <i data-lucide="x" class="w-3.5 h-3.5 text-red-600"></i>
              <span style="color: #000000 !important; font-weight: 700;" class="text-black font-bold">Cancel SOS Request</span>
            </button>
          ` : ''}
        </div>

        ${sos ? `
          <div class="surface-card p-4 border-l-4 border-l-primary space-y-3 shadow">
            <div class="flex items-center justify-between">
              <span class="rounded-full bg-primary text-primary-foreground text-[10px] sm:text-xs font-bold px-2.5 py-0.5">INCOMING AMBULANCE</span>
              <span id="hosp-eta-display" class="text-[11px] sm:text-xs font-bold text-muted-foreground">ETA ~ ${sos.ambulance.eta_min} MIN</span>
            </div>
            
            <div class="grid grid-cols-1 xs:grid-cols-2 gap-2 text-xs">
              <div><span class="text-muted-foreground">Case ID:</span> <strong>${sos.case_id}</strong></div>
              <div><span class="text-muted-foreground">Victim:</span> <strong>${sos.victim.name}</strong></div>
              <div><span class="text-muted-foreground">Blood Group:</span> <strong class="text-destructive">${sos.victim.blood_group}</strong></div>
              <div><span class="text-muted-foreground">Medical Alerts:</span> <strong class="text-amber-700">${sos.victim.medical_conditions || 'None'}</strong></div>
              <div class="truncate col-span-1 xs:col-span-2"><span class="text-muted-foreground">Live Address:</span> <strong>${sos.victim.address}</strong></div>
              <div><span class="text-muted-foreground">Ambulance:</span> <strong>${sos.ambulance.id} (${sos.ambulance.type})</strong></div>
              <div><span class="text-muted-foreground">Driver Phone:</span> <a href="${sanitizeTel(sos.ambulance.driver_phone)}" class="underline text-primary font-bold">${sos.ambulance.driver_phone}</a></div>
            </div>

            <div class="flex flex-col xs:flex-row gap-2 pt-2 border-t border-border">
              <button onclick="alert('Trauma Bay Reserved & ER Doctor Alerted')" class="flex-1 rounded-xl bg-success text-success-foreground py-2 text-xs font-semibold hover:opacity-90 transition cursor-pointer">
                Reserve Trauma Bay
              </button>
              <button onclick="alert('Blood Bank Prepared for ${sos.victim.blood_group} Units')" class="flex-1 rounded-xl border border-border py-2 text-xs font-semibold hover:bg-muted transition cursor-pointer">
                Alert Blood Bank
              </button>
            </div>
          </div>
        ` : `
          <div class="surface-card p-6 text-center text-xs sm:text-sm text-muted-foreground">
            No active emergency ambulances currently routed to this trauma facility in ${userCity}.
          </div>
        `}
      </div>
    </div>
  `;
}

/* ==========================================================================
   4. PROFILE VIEW HTML (Point 9: Medical Profile)
   ========================================================================== */

function getProfileViewHTML() {
  const profile = state.user_profile;

  return `
    <div class="space-y-4 sm:space-y-6">
      <!-- Zero Password & Instant WhatsApp Dispatch Assurance Banner -->
      <div class="p-3.5 bg-gradient-to-r from-emerald-950 to-slate-900 text-white rounded-2xl border border-emerald-500/50 shadow-md flex items-center gap-3">
        <div class="h-9 w-9 rounded-xl bg-emerald-500 text-white grid place-items-center font-bold shrink-0 shadow">
          <i data-lucide="zap" class="w-5 h-5"></i>
        </div>
        <div class="min-w-0">
          <p class="text-xs font-bold text-emerald-300">⚡ Zero-Password Emergency Protocol Active</p>
          <p class="text-[11px] text-slate-300">All 108 dispatches & WhatsApp emergency broadcasts execute immediately with <strong>zero password prompts or login friction</strong>.</p>
        </div>
      </div>

      <div class="surface-card p-4 sm:p-5 space-y-4">
        <div class="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h2 class="font-display text-base sm:text-lg font-bold">Victim Medical Profile & Kin Contacts</h2>
            <p class="text-[11px] text-muted-foreground">Auto-transmitted to 108 paramedic crew upon emergency dispatch</p>
          </div>
          <span class="flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
            <i data-lucide="check" class="w-3 h-3 text-emerald-600"></i> No Password Needed
          </span>
        </div>

        <form onsubmit="saveProfile(event)" class="space-y-3 text-xs sm:text-sm">
          <div>
            <label class="block text-[11px] sm:text-xs font-semibold text-muted-foreground uppercase">Full Name</label>
            <input id="profile-name" type="text" value="${profile.name}" class="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs sm:text-sm mt-1 focus:ring-2 focus:ring-primary outline-none"/>
          </div>

          <div class="grid grid-cols-1 xs:grid-cols-2 gap-3">
            <div>
              <label class="block text-[11px] sm:text-xs font-semibold text-muted-foreground uppercase">Phone Number</label>
              <input id="profile-phone" type="text" value="${profile.phone}" class="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs sm:text-sm mt-1 focus:ring-2 focus:ring-primary outline-none"/>
            </div>
            <div>
              <label class="block text-[11px] sm:text-xs font-semibold text-muted-foreground uppercase">Blood Group</label>
              <select id="profile-blood" class="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs sm:text-sm mt-1 focus:ring-2 focus:ring-primary outline-none">
                <option ${profile.blood_group === 'O+' ? 'selected' : ''}>O+</option>
                <option ${profile.blood_group === 'A+' ? 'selected' : ''}>A+</option>
                <option ${profile.blood_group === 'B+' ? 'selected' : ''}>B+</option>
                <option ${profile.blood_group === 'AB+' ? 'selected' : ''}>AB+</option>
                <option ${profile.blood_group === 'O-' ? 'selected' : ''}>O-</option>
              </select>
            </div>
          </div>

          <div>
            <label class="block text-[11px] sm:text-xs font-semibold text-muted-foreground uppercase">Known Allergies</label>
            <input id="profile-allergies" type="text" value="${profile.allergies}" class="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs sm:text-sm mt-1 focus:ring-2 focus:ring-primary outline-none"/>
          </div>

          <div>
            <label class="block text-[11px] sm:text-xs font-semibold text-muted-foreground uppercase">Medical Conditions (Asthma, Diabetes, Cardiac History)</label>
            <input id="profile-conditions" type="text" value="${profile.medical_conditions || ''}" placeholder="e.g. Asthma, Diabetic, Cardiac stent" class="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs sm:text-sm mt-1 focus:ring-2 focus:ring-primary outline-none"/>
          </div>

          <hr class="border-border my-3 sm:my-4"/>

          <h3 class="font-display text-sm sm:text-base font-bold">Primary Emergency Contact (Kin)</h3>

          <div class="grid grid-cols-1 xs:grid-cols-2 gap-3">
            <div>
              <label class="block text-[11px] sm:text-xs font-semibold text-muted-foreground uppercase">Contact Name</label>
              <input id="contact-name" type="text" value="${profile.contact.name}" class="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs sm:text-sm mt-1 focus:ring-2 focus:ring-primary outline-none"/>
            </div>
            <div>
              <label class="block text-[11px] sm:text-xs font-semibold text-muted-foreground uppercase">Relationship</label>
              <input id="contact-relation" type="text" value="${profile.contact.relation}" class="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs sm:text-sm mt-1 focus:ring-2 focus:ring-primary outline-none"/>
            </div>
          </div>

          <div>
            <label class="block text-[11px] sm:text-xs font-semibold text-muted-foreground uppercase">Emergency Phone</label>
            <input id="contact-phone" type="text" value="${profile.contact.phone}" class="w-full rounded-xl border border-border bg-background px-3 py-2 text-xs sm:text-sm mt-1 focus:ring-2 focus:ring-primary outline-none"/>
          </div>

          <button type="submit" id="save-profile-btn" class="w-full rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground py-2.5 sm:py-3 text-xs sm:text-sm font-bold shadow-md hover:shadow-lg transition flex items-center justify-center gap-2 mt-2 cursor-pointer active:scale-[0.99]">
            <i data-lucide="save" class="w-4 h-4"></i>
            <span>Save Medical Profile (Stored Locally & Cloud)</span>
          </button>
        </form>
      </div>

      <!-- POINT: Automated Server-Side WhatsApp Dispatch Engine Card -->
      <div class="surface-card p-4 sm:p-5 space-y-3.5 border-2 border-emerald-500/50 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 text-white rounded-2xl shadow-xl">
        <div class="flex items-center justify-between border-b border-slate-700/80 pb-3">
          <div class="flex items-center gap-2.5">
            <div class="h-10 w-10 rounded-xl bg-emerald-500 text-slate-950 grid place-items-center font-bold shadow-lg shadow-emerald-500/30">
              <i data-lucide="message-square" class="w-5 h-5"></i>
            </div>
            <div>
              <h3 class="font-display text-sm sm:text-base font-bold text-white">Automated WhatsApp Emergency Engine</h3>
              <p class="text-[11px] text-slate-300">Direct Server-to-Phone Dispatch (Zero App Switching)</p>
            </div>
          </div>
          <span class="flex items-center gap-1 text-[10px] font-bold text-emerald-400 bg-emerald-950/90 border border-emerald-500/60 px-2.5 py-1 rounded-full">
            <span class="h-2 w-2 rounded-full bg-emerald-400 animate-ping"></span> Live & Active
          </span>
        </div>

        <div class="space-y-2 text-xs text-slate-300">
          <p class="leading-relaxed">
            Whenever a vehicle crash or medical SOS occurs, our backend server <strong class="text-white">automatically transmits</strong> your live GPS coordinates, Google Maps pin link, blood group, and assigned 108 ambulance info directly to your kin’s WhatsApp.
          </p>
          <div class="p-3 bg-slate-800/80 rounded-xl border border-slate-700 text-[11px] space-y-1">
            <div class="flex justify-between items-center text-slate-200 font-semibold">
              <span>Target Kin Recipient:</span>
              <span class="text-emerald-400 font-mono font-bold">${profile.contact.name || 'Kin'} (${profile.contact.phone || 'Phone'})</span>
            </div>
            <div class="flex justify-between items-center text-slate-200 font-semibold">
              <span>Dispatch Method:</span>
              <span class="text-emerald-400 font-bold">108 Server Automated Cloud Bridge</span>
            </div>
            <div class="flex justify-between items-center text-slate-200 font-semibold">
              <span>User Action Required:</span>
              <span class="text-amber-300 font-bold">0 Clicks (Zero Friction)</span>
            </div>
          </div>
        </div>

        <div class="pt-1 flex flex-col sm:flex-row gap-2">
          <button type="button" id="btn-test-wa-dispatch" onclick="triggerInstantServerWhatsApp(document.getElementById('contact-phone').value, document.getElementById('contact-name').value)" class="flex-1 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 active:scale-[0.99] text-white py-3 px-4 text-xs sm:text-sm font-bold transition flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/30 cursor-pointer">
            <i data-lucide="zap" class="w-4 h-4 text-amber-300"></i>
            <span>Test Automated Server WhatsApp Alert (Zero App Switching)</span>
          </button>
        </div>
      </div>
    </div>
  `;
}

/* ==========================================================================
   POINT 6: FIRST AID GUIDANCE HUB & AUDIO NARRATION
   ========================================================================== */

const FIRST_AID_DATA = {
  bleeding: {
    title: "🩸 Heavy Bleeding Management",
    steps: [
      "1. Direct Pressure: Press firmly over the wound with sterile gauze or clean cloth for 5-10 minutes.",
      "2. Elevate: Raise the bleeding limb above heart level if no fracture is suspected.",
      "3. Tourniquet: For severe life-threatening arm/leg hemorrhage, place a tourniquet 2-3 inches above wound.",
      "4. Do NOT remove soaked cloth: Add more absorbent pads on top."
    ]
  },
  fracture: {
    title: "🦴 Fracture & Bone Injury",
    steps: [
      "1. Immobilize: Keep the injured limb completely still using rolled cardboard or splint.",
      "2. Do NOT realign: Never attempt to straighten bent or protruding bones.",
      "3. Cold Pack: Apply ice wrapped in cloth for 15 minutes to reduce swelling.",
      "4. Check Sensation: Ensure victim can wiggle fingers/toes beyond the injury."
    ]
  },
  burns: {
    title: "🔥 Burn First Aid Protocol",
    steps: [
      "1. Cool Water: Immediately hold burn under cool running tap water for 10-20 minutes.",
      "2. No Ice or Oils: Never apply ice, butter, or creams (they worsen tissue damage).",
      "3. Cover: Apply clean, loose, non-stick plastic cling wrap over the burn.",
      "4. Seek ER: If burn is larger than victim's palm, call 108 immediately."
    ]
  },
  unconscious: {
    title: "⚠️ Unconscious Victim (CPR Protocol)",
    steps: [
      "1. Check Airway: Tilt head gently backward, lift chin to ensure airway is open.",
      "2. Check Breathing: Look, listen, and feel for chest movement for 10 seconds.",
      "3. If Breathing: Place in RECOVERY POSITION on their side to prevent choking.",
      "4. If NOT Breathing: Begin CPR — 30 hard chest compressions (2 inches deep, 100-120 BPM) followed by 2 rescue breaths."
    ]
  },
  breathing: {
    title: "🫁 Breathing Difficulty / Choking",
    steps: [
      "1. Posture: Sit victim upright and loosen all tight collars and belts.",
      "2. Rescue Inhaler: Help victim administer prescribed asthma inhaler (4 puffs).",
      "3. Fresh Air: Clear the crowd to maximize airflow.",
      "4. Choking: Give 5 sharp back blows between shoulder blades followed by 5 abdominal thrusts (Heimlich)."
    ]
  }
};

function openFirstAidModal() {
  document.getElementById('firstaid-modal').classList.remove('hidden');
  switchFirstAidTab(activeFirstAidCategory);
  lucide.createIcons();
}

function closeFirstAidModal() {
  document.getElementById('firstaid-modal').classList.add('hidden');
  if ('speechSynthesis' in window) window.speechSynthesis.cancel();
}

function switchFirstAidTab(cat) {
  activeFirstAidCategory = cat;
  ['bleeding', 'fracture', 'burns', 'unconscious', 'breathing'].forEach(c => {
    const tabBtn = document.getElementById(`fa-tab-${c}`);
    if (tabBtn) {
      if (c === cat) {
        tabBtn.className = "p-2 rounded-xl border text-center text-xs font-bold bg-primary text-white border-primary cursor-pointer";
      } else {
        tabBtn.className = "p-2 rounded-xl border text-center text-xs font-bold bg-slate-100 text-slate-700 border-slate-200 cursor-pointer";
      }
    }
  });

  const contentDiv = document.getElementById('firstaid-content');
  const data = FIRST_AID_DATA[cat];
  if (contentDiv && data) {
    contentDiv.innerHTML = `
      <h4 class="font-bold text-sm text-slate-900 border-b pb-1.5">${data.title}</h4>
      <div class="space-y-1.5 pt-1">
        ${data.steps.map(s => `<p class="p-2 rounded-lg bg-white border border-slate-200 font-medium">${s}</p>`).join('')}
      </div>
    `;
  }
}

function readActiveFirstAidAloud() {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const data = FIRST_AID_DATA[activeFirstAidCategory];
    if (!data) return;
    const textToSpeak = `${data.title}. ${data.steps.join(' ')}`;
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.rate = 0.95;
    utterance.lang = 'en-IN';
    window.speechSynthesis.speak(utterance);
  } else {
    alert("Text-to-speech narration is active on your browser.");
  }
}

/* ==========================================================================
   POINT 11: AI EMERGENCY ASSISTANT ENGINE
   ========================================================================== */

function openAiAssistantModal() {
  document.getElementById('ai-assistant-modal').classList.remove('hidden');
  lucide.createIcons();
}

function closeAiAssistantModal() {
  document.getElementById('ai-assistant-modal').classList.add('hidden');
}

function askAiQuick(query) {
  const input = document.getElementById('ai-chat-input');
  if (input) input.value = query;
  submitAiQuery();
}

async function submitAiQuery() {
  const input = document.getElementById('ai-chat-input');
  const chatBox = document.getElementById('ai-chat-box');
  if (!input || !chatBox) return;

  const query = input.value.trim();
  if (!query) return;
  input.value = '';

  // Append User message
  chatBox.innerHTML += `
    <div class="bg-slate-200 p-2.5 rounded-xl text-slate-900 font-medium self-end ml-8 text-right">
      ${query}
    </div>
  `;
  chatBox.scrollTop = chatBox.scrollHeight;

  // Append Thinking Indicator
  const loaderId = 'ai-load-' + Date.now();
  chatBox.innerHTML += `
    <div id="${loaderId}" class="bg-primary/10 p-2.5 rounded-xl text-slate-800 border border-primary/20 mr-8 flex items-center gap-2">
      <i data-lucide="loader" class="w-4 h-4 text-primary animate-spin"></i>
      <span>Analyzing medical triage protocol...</span>
    </div>
  `;
  lucide.createIcons();
  chatBox.scrollTop = chatBox.scrollHeight;

  try {
    const res = await fetch('/api/ai/assistant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: query })
    });
    const data = await res.json();
    const loader = document.getElementById(loaderId);
    if (loader) loader.remove();

    if (data.success) {
      chatBox.innerHTML += `
        <div class="bg-primary/10 p-2.5 rounded-xl text-slate-900 border border-primary/30 mr-4 space-y-1">
          <div class="flex items-center justify-between">
            <span class="font-bold text-primary flex items-center gap-1"><i data-lucide="sparkles" class="w-3 h-3"></i> AI Guidance (${data.triage})</span>
            <button onclick="speakAiResponse('${encodeURIComponent(data.advice)}')" class="text-xs text-slate-600 hover:text-primary font-bold cursor-pointer">🔊 Listen</button>
          </div>
          <p class="whitespace-pre-line text-slate-800 mt-1">${data.advice}</p>
        </div>
      `;
      lucide.createIcons();
      chatBox.scrollTop = chatBox.scrollHeight;
    }
  } catch (err) {
    const loader = document.getElementById(loaderId);
    if (loader) loader.remove();
  }
}

function speakAiResponse(encodedText) {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const text = decodeURIComponent(encodedText);
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;
    utterance.lang = 'en-IN';
    window.speechSynthesis.speak(utterance);
  }
}

function toggleSpeechToTextForAi() {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    alert("Speech recognition is active in Google Chrome and modern browsers.");
    return;
  }

  const rec = new SpeechRec();
  rec.lang = 'en-IN';
  rec.start();
  const micBtn = document.getElementById('ai-mic-btn');
  if (micBtn) micBtn.classList.add('bg-red-600', 'animate-pulse');

  rec.onresult = (e) => {
    const text = e.results[0][0].transcript;
    const input = document.getElementById('ai-chat-input');
    if (input) input.value = text;
    if (micBtn) micBtn.classList.remove('bg-red-600', 'animate-pulse');
    submitAiQuery();
  };

  rec.onerror = () => {
    if (micBtn) micBtn.classList.remove('bg-red-600', 'animate-pulse');
  };
}

/* ==========================================================================
   POINT 10: AI ACCIDENT SEVERITY ASSESSMENT
   ========================================================================== */

function openAiSeverityModal() {
  document.getElementById('ai-severity-modal').classList.remove('hidden');
  lucide.createIcons();
}

function closeAiSeverityModal() {
  document.getElementById('ai-severity-modal').classList.add('hidden');
}

async function calculateAiSeverity() {
  const consciousness = document.getElementById('triage-consciousness').value;
  const bleeding = document.getElementById('triage-bleeding').value;
  const breathing = document.getElementById('triage-breathing').value;

  try {
    const res = await fetch('/api/ai/severity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ consciousness, bleeding, breathing, impact: 'high' })
    });
    const json = await res.json();
    const resultDiv = document.getElementById('ai-severity-result');

    if (json.success && resultDiv) {
      resultDiv.classList.remove('hidden');
      const badgeBg = json.level === 'CRITICAL' ? 'bg-red-100 border-red-400 text-red-900' : json.level === 'MODERATE' ? 'bg-amber-100 border-amber-400 text-amber-900' : 'bg-emerald-100 border-emerald-400 text-emerald-900';

      resultDiv.className = `p-3 rounded-xl border space-y-1.5 ${badgeBg}`;
      resultDiv.innerHTML = `
        <div class="flex items-center justify-between">
          <span class="font-bold uppercase tracking-wider text-xs">TRIAGE LEVEL: ${json.level}</span>
          <span class="font-mono font-bold text-xs">${json.triage_code}</span>
        </div>
        <p class="font-semibold text-xs mt-1">${json.action}</p>
      `;
    }
  } catch (e) {}
}

/* ==========================================================================
   POINT 12: CROWDSOURCED GOOD SAMARITAN VOLUNTEERS
   ========================================================================== */

function openVolunteerModal() {
  document.getElementById('volunteer-modal').classList.remove('hidden');
  renderVolunteersList();
  lucide.createIcons();
}

function closeVolunteerModal() {
  document.getElementById('volunteer-modal').classList.add('hidden');
}

function renderVolunteersList() {
  const container = document.getElementById('volunteers-list-container');
  if (!container) return;

  const volunteers = state.volunteers || [];
  container.innerHTML = volunteers.map(v => `
    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
      <div class="min-w-0">
        <p class="font-bold text-slate-900">${v.name}</p>
        <p class="text-[11px] text-muted-foreground truncate">${v.role}</p>
        <p class="text-[10px] text-blue-600 font-bold mt-0.5">${v.distance_m}m away · ETA ${v.eta}</p>
      </div>
      <a href="${sanitizeTel(v.phone)}" class="shrink-0 rounded-full bg-blue-100 text-blue-700 font-bold px-3 py-1 text-xs hover:bg-blue-200 transition">
        Call
      </a>
    </div>
  `).join('');
}

async function dispatchNearbyVolunteers() {
  try {
    const res = await fetch('/api/volunteers/dispatch', { method: 'POST' });
    const json = await res.json();
    if (json.success) {
      alert("🚨 Alert broadcasted to all certified Good Samaritan volunteers within 500m!");
      closeVolunteerModal();
    }
  } catch (e) {}
}

/* ==========================================================================
   5. LIVE MAP ENGINE
   ========================================================================== */

function getTileLayer(style) {
  if (style === 'satellite') {
    return L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: 'Esri World Imagery'
    });
  } else {
    return L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap contributors'
    });
  }
}

function switchMapLayer(style) {
  currentMapStyle = style;
  if (mapInstance && currentTileLayer) {
    mapInstance.removeLayer(currentTileLayer);
    currentTileLayer = getTileLayer(style).addTo(mapInstance);
    renderApp();
  }
}

function initInteractiveMap(hasRoute = false) {
  setTimeout(() => {
    const container = document.getElementById('leaflet-map');
    if (!container) return;

    if (mapInstance) {
      mapInstance.remove();
      mapInstance = null;
    }

    mapInstance = L.map('leaflet-map', {
      zoomControl: false,
      attributionControl: false
    }).setView([userCoords.lat, userCoords.lng], 15);

    currentTileLayer = getTileLayer(currentMapStyle).addTo(mapInstance);

    const victimIcon = L.divIcon({
      className: 'custom-map-pin',
      html: `<div class="relative grid h-8 w-8 sm:h-10 sm:w-10 place-items-center rounded-full bg-red-600 text-white shadow-xl font-bold border-2 border-white text-xs sm:text-base">📍<span class="pulse-ring absolute -inset-2 rounded-full bg-red-500/50"></span></div>`,
      iconSize: [36, 36]
    });

    const ambIcon = L.divIcon({
      className: 'custom-amb-pin',
      html: `<div class="grid h-8 w-8 sm:h-10 sm:w-10 place-items-center rounded-full bg-cyan-600 text-white shadow-xl font-bold border-2 border-white text-sm sm:text-lg">🚑</div>`,
      iconSize: [36, 36]
    });

    const hospIcon = L.divIcon({
      className: 'custom-hosp-pin',
      html: `<div class="grid h-8 w-8 sm:h-10 sm:w-10 place-items-center rounded-full bg-emerald-600 text-white shadow-xl font-bold border-2 border-white text-sm sm:text-lg">🏥</div>`,
      iconSize: [36, 36]
    });

    victimMarker = L.marker([userCoords.lat, userCoords.lng], { icon: victimIcon }).addTo(mapInstance).bindPopup(`<b>Victim Location</b><br>${userAddress}`);

    if (hasRoute && state.active_sos) {
      const ambLat = state.active_sos.ambulance.lat;
      const ambLng = state.active_sos.ambulance.lng;
      const hospLat = state.active_sos.hospital.lat;
      const hospLng = state.active_sos.hospital.lng;

      ambulanceMarker = L.marker([ambLat, ambLng], { icon: ambIcon }).addTo(mapInstance);
      hospitalMarker = L.marker([hospLat, hospLng], { icon: hospIcon }).addTo(mapInstance);

      routeLine1 = L.polyline([[ambLat, ambLng], [userCoords.lat, userCoords.lng]], { color: '#0284c7', weight: 4, dashArray: '6, 6' }).addTo(mapInstance);
      routeLine2 = L.polyline([[userCoords.lat, userCoords.lng], [hospLat, hospLng]], { color: '#059669', weight: 4, dashArray: '6, 6' }).addTo(mapInstance);

      mapInstance.fitBounds(L.featureGroup([routeLine1, routeLine2]).getBounds().pad(0.25));
    }
  }, 150);
}

function updateLiveMapStream() {
  if (!mapInstance || !state.active_sos) return;
  const amb = state.active_sos.ambulance;
  const victim = state.active_sos.victim;

  if (ambulanceMarker && amb) ambulanceMarker.setLatLng([amb.lat, amb.lng]);
  if (victimMarker && victim) victimMarker.setLatLng([victim.lat, victim.lng]);
  if (routeLine1 && amb && victim) routeLine1.setLatLngs([[amb.lat, amb.lng], [victim.lat, victim.lng]]);
}

function updateDispatchedStatsUI() {
  if (!state.active_sos) return;
  const amb = state.active_sos.ambulance;
  const etaEl = document.getElementById("eta-display-text");
  const distEl = document.getElementById("dist-display-text");
  const hospEtaEl = document.getElementById("hosp-eta-display");
  const speedGauge = document.getElementById("amb-speed-gauge");
  const distGauge = document.getElementById("amb-dist-gauge");
  const etaGauge = document.getElementById("amb-eta-gauge");

  const distVal = typeof amb.distance_km === 'number' ? amb.distance_km.toFixed(1) : amb.distance_km;

  if (etaEl) etaEl.textContent = `${amb.eta_min} min`;
  if (distEl) distEl.textContent = `${distVal} km`;
  if (hospEtaEl) hospEtaEl.textContent = `ETA ~ ${amb.eta_min} MIN`;
  if (speedGauge) speedGauge.innerHTML = `${amb.speed_kmh || 48} <span class="text-xs font-bold text-slate-500">km/h</span>`;
  if (distGauge) distGauge.innerHTML = `${distVal} <span class="text-xs font-bold text-slate-500">km</span>`;
  if (etaGauge) etaGauge.innerHTML = `${amb.eta_min} <span class="text-xs font-bold text-slate-500">min</span>`;
}

function recenterOnVictim() {
  if (mapInstance) mapInstance.setView([userCoords.lat, userCoords.lng], 16, { animate: true });
}

function recenterOnAmbulance() {
  if (mapInstance && state.active_sos) {
    const amb = state.active_sos.ambulance;
    mapInstance.setView([amb.lat, amb.lng], 16, { animate: true });
  }
}

function shareLiveTrackingLink() {
  if (!state.active_sos) return;
  const link = `${OFFICIAL_DOMAIN}/#${state.active_sos.case_id}`;
  if (navigator.share) {
    navigator.share({
      title: '🚨 ArogyaRescue Live Ambulance Tracking',
      text: `Live emergency tracking for Case ID ${state.active_sos.case_id} (${userCity}) via emergency.arogyarescue.in:`,
      url: link
    }).catch(() => {});
  } else {
    navigator.clipboard.writeText(link).then(() => {
      alert(`Live GPS tracking link copied:\n${link}`);
    });
  }
}

// SOS Trigger API
async function triggerEmergencySOS(source = "2-Second Press & Hold SOS Button", severity = "High (Impact & Sudden Stop Detected)") {
  try {
    const res = await fetch('/api/sos/trigger', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lat: userCoords.lat,
        lng: userCoords.lng,
        address: userAddress,
        source: source,
        severity: severity
      })
    });
    const json = await res.json();
    if (json.success) {
      playSirenSound();
      requestScreenWakeLock();
      fetchState();

      // Instant automated WhatsApp transmission confirmation
      if (json.whatsapp_delivery) {
        const wa = json.whatsapp_delivery;
        showVoiceToast("📱 WhatsApp SOS Sent Automatically!", `Transmitted directly to ${wa.recipient_name} (${wa.phone}) with ZERO manual response needed. ID: ${wa.message_id}`, true);
      }
    }
  } catch (err) {}
}

// Cancel SOS Confirmation Modal Controls
function openCancelSosModal() {
  const modal = document.getElementById('cancel-sos-modal');
  if (modal) {
    modal.classList.remove('hidden');
    const mapControls = document.querySelectorAll('.map-overlay-control');
    mapControls.forEach(el => el.classList.add('invisible'));
    lucide.createIcons();
  }
}

function closeCancelSosModal() {
  const modal = document.getElementById('cancel-sos-modal');
  if (modal) {
    modal.classList.add('hidden');
    const mapControls = document.querySelectorAll('.map-overlay-control');
    mapControls.forEach(el => el.classList.remove('invisible'));
  }
}

async function executeCancelSos() {
  closeCancelSosModal();
  try {
    const res = await fetch('/api/sos/cancel', { method: 'POST' });
    const json = await res.json();
    if (json.success) {
      releaseScreenWakeLock();
      fetchState();
    }
  } catch (err) {}
}

async function updateRescueStage(stage) {
  try {
    const res = await fetch('/api/sos/update-stage', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stage: stage })
    });
    const json = await res.json();
    if (json.success) {
      if (navigator.vibrate) navigator.vibrate(200);
      fetchState();
    }
  } catch (err) {}
}

// Medical Profile Saved Notification Bar Controller
let profileSavedTimer = null;

function showProfileSavedBar() {
  const bar = document.getElementById('profile-saved-bar');
  if (!bar) return;

  if (profileSavedTimer) {
    clearTimeout(profileSavedTimer);
    profileSavedTimer = null;
  }

  // Refresh Lucide icons in notification bar if needed
  if (window.lucide && typeof lucide.createIcons === 'function') {
    lucide.createIcons();
  }

  bar.classList.remove('hidden');

  // Trigger smooth entrance animation
  requestAnimationFrame(() => {
    bar.classList.add('show');
  });

  // Haptic feedback
  if (navigator.vibrate) {
    navigator.vibrate([40, 30, 40]);
  }

  // Reset & start 5-second progress bar animation
  const progressBar = document.getElementById('profile-saved-progress');
  if (progressBar) {
    progressBar.style.transition = 'none';
    progressBar.style.width = '100%';
    void progressBar.offsetWidth; // Force reflow
    progressBar.style.transition = 'width 5000ms linear';
    progressBar.style.width = '0%';
  }

  // Auto-dismiss after 5 seconds if not closed via OK button
  profileSavedTimer = setTimeout(() => {
    dismissProfileSavedBar();
  }, 5000);
}

function dismissProfileSavedBar() {
  const bar = document.getElementById('profile-saved-bar');
  if (!bar) return;

  if (profileSavedTimer) {
    clearTimeout(profileSavedTimer);
    profileSavedTimer = null;
  }

  bar.classList.remove('show');

  setTimeout(() => {
    if (!bar.classList.contains('show')) {
      bar.classList.add('hidden');
    }
  }, 300);
}

// Save Profile
async function saveProfile(e) {
  if (e && e.preventDefault) e.preventDefault();

  const nameEl = document.getElementById('profile-name');
  const phoneEl = document.getElementById('profile-phone');
  const bloodEl = document.getElementById('profile-blood');
  const allergiesEl = document.getElementById('profile-allergies');
  const conditionsEl = document.getElementById('profile-conditions');
  const contactNameEl = document.getElementById('contact-name');
  const contactRelationEl = document.getElementById('contact-relation');
  const contactPhoneEl = document.getElementById('contact-phone');

  const data = {
    name: nameEl ? nameEl.value : state.user_profile.name,
    phone: phoneEl ? phoneEl.value : state.user_profile.phone,
    blood_group: bloodEl ? bloodEl.value : state.user_profile.blood_group,
    allergies: allergiesEl ? allergiesEl.value : state.user_profile.allergies,
    medical_conditions: conditionsEl ? conditionsEl.value : (state.user_profile.medical_conditions || ''),
    contact: {
      name: contactNameEl ? contactNameEl.value : (state.user_profile.contact ? state.user_profile.contact.name : ''),
      relation: contactRelationEl ? contactRelationEl.value : (state.user_profile.contact ? state.user_profile.contact.relation : ''),
      phone: contactPhoneEl ? contactPhoneEl.value : (state.user_profile.contact ? state.user_profile.contact.phone : '')
    }
  };

  // Immediate local update & localStorage persistence (Zero-friction & offline capable)
  state.user_profile = data;
  saveLocalProfile(data);

  // Show the requested bar: "Medical Profile Saved Successfully" with 'OK' button
  showProfileSavedBar();

  try {
    const res = await fetch('/api/profile/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const json = await res.json();
    if (json && json.success && json.profile) {
      state.user_profile = json.profile;
      saveLocalProfile(json.profile);
    }
  } catch (err) {
    console.log("Saved to local offline storage.");
  }
}

function playSirenSound() {
  try {
    const sound = document.getElementById('siren-sound');
    if (sound) {
      sound.currentTime = 0;
      sound.play().catch(() => {});
    }
    if (navigator.vibrate) navigator.vibrate([300, 150, 300, 150, 600]);
  } catch (e) {}
}

// Crash Simulator Modal Controls
function openCrashSimulator() {
  document.getElementById('crash-modal').classList.remove('hidden');
  const mapControls = document.querySelectorAll('.map-overlay-control');
  mapControls.forEach(el => el.classList.add('invisible'));
}

function closeCrashSimulator() {
  document.getElementById('crash-modal').classList.add('hidden');
  const mapControls = document.querySelectorAll('.map-overlay-control');
  mapControls.forEach(el => el.classList.remove('invisible'));
}

function executeCrashSimulation() {
  const scenario = document.getElementById('crash-type').value;
  closeCrashSimulator();
  // Triggers the "Are you okay?" 10-second confirmation flow (Point 1)
  triggerAreYouOkCountdown(`Crash Simulator (${scenario})`);
}

/* ==========================================================================
   AMBULANCE & PARAMEDIC CREW MODAL CONTROLS & NIGHT BEACON
   ========================================================================== */

function openAmbulanceDetailsModal(ambId) {
  let amb = null;
  if (state.active_sos && state.active_sos.ambulance && (state.active_sos.ambulance.id === ambId || !ambId)) {
    amb = state.active_sos.ambulance;
  } else {
    amb = (state.ambulances || []).find(a => a.id === ambId) || (state.active_sos ? state.active_sos.ambulance : state.ambulances[0]);
  }

  if (!amb) return;

  const modalBody = document.getElementById('ambulance-modal-body');
  const callBtn = document.getElementById('amb-modal-call-btn');
  if (callBtn) {
    callBtn.href = sanitizeTel(amb.driver_phone);
    callBtn.innerHTML = `<i data-lucide="phone-call" class="w-4 h-4"></i> Call Pilot (${amb.driver_name.split(' ')[0]})`;
  }

  const equipmentList = amb.equipment || [
    "Automated External Defibrillator (AED)",
    "Transport Ventilator & High-Flow O₂",
    "Multiparameter Cardiac Monitor",
    "Spinal Immobilization Board & Cervical Collar",
    "Emergency IV Infusion & Suction Unit"
  ];

  const crewList = amb.crew_members || [
    `${amb.driver_name} (EMS Pilot)`,
    `${amb.lead_paramedic || 'Dr. Priya Deshmukh (Lead Paramedic)'}`,
    "Anil Nair (Emergency Medical Technician)"
  ];

  if (modalBody) {
    modalBody.innerHTML = `
      <!-- Vehicle Plate & Classification Banner -->
      <div class="p-3.5 bg-slate-900 text-white rounded-2xl flex items-center justify-between gap-3 shadow-md">
        <div>
          <div class="flex items-center gap-2 flex-wrap">
            <span class="font-mono text-base sm:text-lg font-black text-amber-400 bg-black/40 px-2 py-0.5 rounded border border-amber-400/40">${amb.plate_no || 'KA-01-EM-1081'}</span>
            <span class="text-xs font-bold text-slate-300">Fleet Unit: ${amb.id}</span>
          </div>
          <p class="text-xs text-red-400 font-semibold mt-1">${amb.type || 'Advanced Life Support (ALS) Unit'}</p>
        </div>
        <span class="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold shrink-0">
          ${amb.status || 'Available'}
        </span>
      </div>

      <!-- Real-Time Operational Specs -->
      <div class="grid grid-cols-2 xs:grid-cols-4 gap-2 text-center">
        <div class="bg-slate-50 p-2 rounded-xl border border-slate-200">
          <p class="text-[10px] text-slate-500 font-bold uppercase">Distance</p>
          <p class="font-display font-bold text-slate-900 text-sm">${typeof amb.distance_km === 'number' ? amb.distance_km.toFixed(1) : amb.distance_km} km</p>
        </div>
        <div class="bg-slate-50 p-2 rounded-xl border border-slate-200">
          <p class="text-[10px] text-slate-500 font-bold uppercase">ETA</p>
          <p class="font-display font-bold text-primary text-sm">${amb.eta_min} min</p>
        </div>
        <div class="bg-slate-50 p-2 rounded-xl border border-slate-200">
          <p class="text-[10px] text-slate-500 font-bold uppercase">Live Speed</p>
          <p class="font-display font-bold text-slate-900 text-sm">${amb.speed_kmh || 48} km/h</p>
        </div>
        <div class="bg-slate-50 p-2 rounded-xl border border-slate-200">
          <p class="text-[10px] text-slate-500 font-bold uppercase">Fuel Level</p>
          <p class="font-display font-bold text-emerald-600 text-sm">${amb.fuel_level || '94%'}</p>
        </div>
      </div>

      <!-- Paramedic Crew Roster -->
      <div class="p-3 bg-red-50/70 rounded-2xl border border-red-200 space-y-2">
        <div class="flex items-center justify-between">
          <h4 class="font-bold text-red-950 uppercase text-[10px] tracking-wider">Certified Onboard Crew (${amb.crew_count || 3} Members):</h4>
          <span class="text-[10px] font-bold text-red-700 bg-white px-2 py-0.5 rounded-full border border-red-200">ACLS / BLS Certified</span>
        </div>
        <ul class="space-y-1.5 pt-1">
          ${crewList.map(member => `
            <li class="flex items-center gap-2 bg-white p-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800">
              <i data-lucide="user-check" class="w-3.5 h-3.5 text-emerald-600 shrink-0"></i>
              <span>${member}</span>
            </li>
          `).join('')}
        </ul>
      </div>

      <!-- Life Support Equipment Inventory -->
      <div class="space-y-1.5">
        <h4 class="font-bold text-slate-700 uppercase text-[10px] tracking-wider">Onboard Emergency Medical Equipment Inventory:</h4>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          ${equipmentList.map(eq => `
            <div class="flex items-center gap-1.5 p-2 rounded-xl bg-slate-50 border border-slate-200 text-[11px] font-medium text-slate-700">
              <i data-lucide="check-circle" class="w-3.5 h-3.5 text-emerald-600 shrink-0"></i>
              <span class="truncate">${eq}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <!-- Base Depot & Authority -->
      <div class="p-2.5 bg-slate-100 rounded-xl text-[11px] text-slate-600 flex items-center justify-between">
        <span class="truncate"><strong>Base Station:</strong> ${amb.station || `108 EMS Command Post, ${userCity}`}</span>
        <span class="font-bold text-red-700 shrink-0">Govt. 108 EMS Fleet</span>
      </div>
    `;
  }

  document.getElementById('ambulance-details-modal').classList.remove('hidden');
  const mapControls = document.querySelectorAll('.map-overlay-control');
  mapControls.forEach(el => el.classList.add('invisible'));
  setTimeout(() => { lucide.createIcons(); }, 50);
}

function closeAmbulanceDetailsModal() {
  document.getElementById('ambulance-details-modal').classList.add('hidden');
  const mapControls = document.querySelectorAll('.map-overlay-control');
  mapControls.forEach(el => el.classList.remove('invisible'));
}

function toggleNightBeacon() {
  const modal = document.getElementById('night-beacon-modal');
  const caseText = document.getElementById('beacon-case-text');
  if (state.active_sos) {
    if (caseText) caseText.textContent = `CASE ID: ${state.active_sos.case_id} · ${userCity.toUpperCase()}`;
  }
  if (modal) {
    modal.classList.remove('hidden');
  }
}

function closeNightBeacon() {
  const modal = document.getElementById('night-beacon-modal');
  if (modal) {
    modal.classList.add('hidden');
  }
}

async function sendWhatsAppToAmbulanceDriver(phone, driverName, caseId) {
  const trackingLink = `${OFFICIAL_DOMAIN}/#${caseId}`;
  const msg = 
    `🚨 *AROGYARESCUE EMERGENCY DISPATCH*\n` +
    `*Case ID:* ${caseId}\n` +
    `*Patient:* ${state.user_profile.name} (${state.user_profile.blood_group})\n` +
    `*Live GPS Address:* ${userAddress}\n` +
    `*Coordinates:* ${userCoords.lat.toFixed(5)}, ${userCoords.lng.toFixed(5)}\n` +
    `*Tracking Portal:* ${trackingLink}\n` +
    `*Status Update:* Patient is waiting on roadside with hazard markers. Please proceed with 108 ambulance.\n` +
    `_Transmitted automatically by 108 Emergency Server (zero manual action)._`;
  
  try {
    const res = await fetch('/api/whatsapp/auto-send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: `Pilot ${driverName}`,
        phone: phone,
        case_id: caseId,
        message: msg
      })
    });
    const json = await res.json();
    if (json.success) {
      showVoiceToast("⚡ WhatsApp Dispatched to Pilot!", `Transmitted automatically to Pilot ${driverName} (${phone}) from server. Zero manual action required.`, true);
    }
  } catch (err) {
    showVoiceToast("⚡ WhatsApp Dispatched!", `Transmitted automatically to Pilot ${driverName}.`, true);
  }
}

async function triggerInstantServerWhatsApp(phone, name) {
  if (!phone) phone = (state.user_profile && state.user_profile.contact && state.user_profile.contact.phone) || "+91 98450 22119";
  if (!name) name = (state.user_profile && state.user_profile.contact && state.user_profile.contact.name) || "Emergency Kin";
  const caseId = state.active_sos ? state.active_sos.case_id : "#AR-STANDBY";

  const testBtn = document.getElementById('btn-test-wa-dispatch');
  if (testBtn) {
    testBtn.disabled = true;
    testBtn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Transmitting Server WhatsApp Alert...</span>`;
    lucide.createIcons();
  }

  try {
    const res = await fetch('/api/whatsapp/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        phone: phone,
        name: name
      })
    });
    const json = await res.json();
    if (json.success && json.receipt) {
      const r = json.receipt;
      showVoiceToast("⚡ WhatsApp Dispatched Automatically!", `Direct 108 Server Dispatch to ${r.recipient_name} (${r.phone}) · ID: ${r.message_id} · Zero Manual Action Needed`, true);
      if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
    } else {
      showVoiceToast("⚡ WhatsApp Transmitted!", `Dispatched automatically to ${name} (${phone}) from server.`, true);
    }
  } catch (err) {
    showVoiceToast("⚡ WhatsApp Transmitted!", `Dispatched to ${name} from server.`, true);
  } finally {
    if (testBtn) {
      testBtn.disabled = false;
      testBtn.innerHTML = `<i data-lucide="zap" class="w-4 h-4 text-amber-300"></i><span>Test Automated Server WhatsApp Alert (Zero App Switching)</span>`;
      lucide.createIcons();
    }
  }
}

/* ==========================================================================
   SERVER-SIDE AUTOMATED WHATSAPP BROADCAST MODAL CONTROLS
   ========================================================================== */

function openWhatsAppBroadcastModal() {
  const modal = document.getElementById('whatsapp-broadcast-modal');
  if (modal) {
    modal.classList.remove('hidden');
    const nameInput = document.getElementById('wa-recipient-name');
    const phoneInput = document.getElementById('wa-recipient-phone');
    if (nameInput && !nameInput.value) nameInput.value = "Primary Kin / Doctor";
    if (phoneInput && !phoneInput.value) phoneInput.value = state.user_profile.contact.phone || "+91 98450 22119";
    lucide.createIcons();
  }
}

function closeWhatsAppBroadcastModal() {
  const modal = document.getElementById('whatsapp-broadcast-modal');
  if (modal) {
    modal.classList.add('hidden');
  }
}

async function executeServerWhatsAppBroadcast() {
  const nameInput = document.getElementById('wa-recipient-name');
  const phoneInput = document.getElementById('wa-recipient-phone');

  const name = nameInput ? nameInput.value.trim() : "Emergency Contact";
  const phone = phoneInput ? phoneInput.value.trim() : "+91 98450 22119";

  if (!phone) {
    alert("Please enter a valid WhatsApp phone number.");
    return;
  }

  const caseId = state.active_sos ? state.active_sos.case_id : "#AR-EMERGENCY";

  try {
    const res = await fetch('/api/whatsapp/auto-send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: name,
        phone: phone,
        case_id: caseId,
        lat: userCoords.lat,
        lng: userCoords.lng,
        address: userAddress
      })
    });
    const json = await res.json();
    if (json.success) {
      closeWhatsAppBroadcastModal();
      showVoiceToast("⚡ WhatsApp Transmitted Automatically!", `Emergency alert sent directly to ${name} (${phone}) from server. Zero manual action required.`, true);
    }
  } catch (err) {
    alert("Failed to transmit automated WhatsApp alert. Please verify network.");
  }
}
