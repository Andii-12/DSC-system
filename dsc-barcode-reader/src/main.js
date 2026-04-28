import "./style.css";
import Quagga from "@ericblade/quagga2";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";

const els = {
  video: document.getElementById("video"),
  quaggaHost: document.getElementById("quaggaHost"),
  btnStart: document.getElementById("btnStart"),
  btnStop: document.getElementById("btnStop"),
  btnFlip: document.getElementById("btnFlip"),
  btnSettings: document.getElementById("btnSettings"),
  settingsDialog: document.getElementById("settingsDialog"),
  backendBase: document.getElementById("backendBase"),
  btnSaveSettings: document.getElementById("btnSaveSettings"),
  statusPill: document.getElementById("statusPill"),
  statusText: document.getElementById("statusText"),
  lastCode: document.getElementById("lastCode"),
  passengerCard: document.getElementById("passengerCard"),
  pName: document.getElementById("pName"),
  pFlight: document.getElementById("pFlight"),
  pDate: document.getElementById("pDate"),
  pDest: document.getElementById("pDest"),
  pStatus: document.getElementById("pStatus"),
  hintSecure: document.getElementById("hintSecure"),
};

const STORAGE_KEY = "dscBarcodeReader.backendBase";
const CAMERA_INDEX_KEY = "dscBarcodeReader.cameraIndex";
const USE_FRONT_KEY = "dscBarcodeReader.useFrontCamera";

function getCameraIndex() {
  const n = Number(localStorage.getItem(CAMERA_INDEX_KEY) || "0");
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

function setCameraIndex(n) {
  localStorage.setItem(CAMERA_INDEX_KEY, String(n));
}

function getUseFrontCamera() {
  return localStorage.getItem(USE_FRONT_KEY) === "1";
}

function setUseFrontCamera(v) {
  localStorage.setItem(USE_FRONT_KEY, v ? "1" : "0");
}

function normalizeBackendBaseInput(input) {
  const v = String(input ?? "").trim().replace(/\/+$/, "");
  if (!v) return "";

  // If user pastes just an IP/hostname (no scheme), assume backend runs on :3000.
  // Examples:
  // - 192.168.1.125  -> http://192.168.1.125:3000
  // - 192.168.1.125:3000 -> http://192.168.1.125:3000
  // - myhost -> http://myhost:3000
  const hasScheme = /^[a-z]+:\/\//i.test(v);
  if (!hasScheme) {
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v) || /^[a-z0-9.-]+$/i.test(v)) {
      if (v.includes(":")) return `http://${v}`;
      return `http://${v}:3000`;
    }
  }

  // If they set backend to the same origin as this reader (vite), prefer proxy (blank).
  try {
    const u = new URL(v);
    if (u.origin === location.origin) return "";
  } catch {
    // ignore
  }

  return v;
}

function getBackendBase() {
  const raw = (localStorage.getItem(STORAGE_KEY) ?? "").trim();
  return raw.replace(/\/+$/, "");
}
function setBackendBase(v) {
  const cleaned = normalizeBackendBaseInput(v);
  localStorage.setItem(STORAGE_KEY, cleaned);
  return cleaned;
}

function apiUrl(path) {
  const base = getBackendBase();
  if (!base) return path; // same-origin
  return `${base}${path.startsWith("/") ? "" : "/"}${path}`;
}

function setPill(kind, text) {
  els.statusPill.className = `pill pill--${kind}`;
  els.statusPill.textContent = text;
}

function setStatus(kind, pillText, bodyText) {
  setPill(kind, pillText);
  els.statusText.textContent = bodyText;
}

function showPassenger(p) {
  if (!p) {
    els.passengerCard.hidden = true;
    return;
  }
  const fullName = `${p.lastName ?? ""} ${p.firstName ?? ""}`.trim() || "—";
  els.pName.textContent = fullName;
  els.pFlight.textContent = p.flightNumber ?? "—";
  els.pDate.textContent = p.date ?? "—";
  els.pDest.textContent = p.destination ?? "—";

  const status =
    p.boarded ? "Суусан зорчигч" : "Суугаагүй зорчигч";
  els.pStatus.textContent = status;

  els.passengerCard.hidden = false;
}

function extract6DigitCode(text) {
  const raw = String(text ?? "").trim();
  if (/^\d{6}$/.test(raw)) return raw;
  const m = raw.match(/(\d{6})/);
  return m ? m[1] : null;
}

function canUseCamera() {
  const isLocalhost =
    location.hostname === "localhost" ||
    location.hostname === "127.0.0.1" ||
    location.hostname === "[::1]";
  return location.protocol === "https:" || isLocalhost;
}

async function beepOk() {
  try {
    if (navigator.vibrate) navigator.vibrate(50);
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = 880;
    g.gain.value = 0.035;
    o.connect(g);
    g.connect(ctx.destination);
    o.start();
    setTimeout(() => {
      o.stop();
      ctx.close().catch(() => {});
    }, 85);
  } catch {
    // ignore
  }
}

let currentDeviceId = null;
let videoDeviceIds = [];
let reader = null; // ZXing fallback
let stopFn = null; // stops whichever engine is active
let processing = false;
let lastSeen = { code: null, at: 0 };
let engine = "quagga";
let quaggaOnDetected = null;

async function listVideoDevices() {
  try {
    const devices = await BrowserMultiFormatReader.listVideoInputDevices();
    videoDeviceIds = devices.map((d) => d.deviceId);
    return devices;
  } catch {
    videoDeviceIds = [];
    return [];
  }
}

async function refreshVideoDevices() {
  return listVideoDevices();
}

/** Browsers often hide device labels until after a successful getUserMedia. */
async function ensureCameraDevices() {
  let devices = await refreshVideoDevices();
  const labelsMissing = devices.length > 0 && devices.every((d) => !d.label);
  if (devices.length === 0 || labelsMissing) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 640 }, height: { ideal: 480 } },
      });
      s.getTracks().forEach((t) => t.stop());
    } catch {
      // permission denied — Quagga may still surface a clearer error
    }
    devices = await refreshVideoDevices();
  }
  return devices;
}

/**
 * Never mix `deviceId` and `facingMode` in one constraint — mobile Chrome/Safari
 * often ignores one side and you end up on the wrong camera (slow / no read).
 */
function buildVideoConstraints(devices) {
  const size = {
    width: { ideal: 1280, min: 640 },
    height: { ideal: 720, min: 480 },
  };

  if (devices.length >= 2) {
    const idx = getCameraIndex() % devices.length;
    const id = devices[idx].deviceId;
    currentDeviceId = id;
    return {
      audio: false,
      video: {
        deviceId: { exact: id },
        ...size,
      },
    };
  }

  if (devices.length === 1) {
    currentDeviceId = devices[0].deviceId;
    if (getUseFrontCamera()) {
      currentDeviceId = null;
      return {
        audio: false,
        video: {
          facingMode: "user",
          ...size,
        },
      };
    }
    return {
      audio: false,
      video: {
        deviceId: { exact: devices[0].deviceId },
        ...size,
      },
    };
  }

  currentDeviceId = null;
  return {
    audio: false,
    video: {
      facingMode: getUseFrontCamera() ? "user" : { ideal: "environment" },
      ...size,
    },
  };
}

function setScannerUiMode(mode) {
  if (mode === "quagga") {
    els.quaggaHost?.classList.add("scanner__host--active");
    els.video?.classList.add("scanner__video--hidden");
    if (els.quaggaHost) els.quaggaHost.innerHTML = "";
  } else {
    els.quaggaHost?.classList.remove("scanner__host--active");
    els.video?.classList.remove("scanner__video--hidden");
    if (els.quaggaHost) els.quaggaHost.innerHTML = "";
  }
}

async function startScanning() {
  if (!canUseCamera()) {
    setStatus(
      "err",
      "Blocked",
      "Camera requires HTTPS or localhost. Open the site on HTTPS (recommended) or on localhost."
    );
    return;
  }

  els.btnStart.disabled = true;
  els.btnStop.disabled = false;
  els.btnFlip.disabled = false;
  setStatus(
    "scanning",
    "Scanning",
    "Hold the barcode steady in the frame. Tap “Flip camera” if it’s blurry or not reading."
  );
  showPassenger(null);

  stopFn?.();
  stopFn = null;
  quaggaOnDetected = null;

  setScannerUiMode("quagga");

  const devices = await ensureCameraDevices();
  const constraints = buildVideoConstraints(devices);

  const isMobile = /android|iphone|ipad|ipod/i.test(navigator.userAgent);

  const quaggaConfig = {
    frequency: 45,
    inputStream: {
      type: "LiveStream",
      target: els.quaggaHost,
      constraints,
      area: {
        top: "18%",
        right: "6%",
        left: "6%",
        bottom: "22%",
      },
    },
    locate: true,
    numOfWorkers: isMobile ? 1 : Math.min(2, navigator.hardwareConcurrency || 2),
    decoder: {
      readers: ["code_128_reader"],
    },
  };

  const onDetected = async (data) => {
    const raw = data?.codeResult?.code ?? "";
    const code = extract6DigitCode(raw);
    if (!code) return;

    const now = Date.now();
    if (lastSeen.code === code && now - lastSeen.at < 1600) return;
    lastSeen = { code, at: now };

    if (processing) return;
    processing = true;
    try {
      await onCodeScanned(code);
    } finally {
      processing = false;
    }
  };
  quaggaOnDetected = onDetected;

  try {
    engine = "quagga";
    await new Promise((resolve, reject) => {
      Quagga.init(quaggaConfig, (err) => {
        if (err) return reject(err);
        resolve();
      });
    });
    Quagga.offDetected(onDetected);
    Quagga.onDetected(onDetected);
    Quagga.start();

    stopFn = () => {
      try {
        if (quaggaOnDetected) Quagga.offDetected(quaggaOnDetected);
        Quagga.stop();
      } catch {
        // ignore
      }
      quaggaOnDetected = null;
    };

    return;
  } catch {
    engine = "zxing";
  }

  setScannerUiMode("zxing");

  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [
    BarcodeFormat.CODE_128,
    BarcodeFormat.QR_CODE,
    BarcodeFormat.CODE_39,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.ITF,
  ]);
  hints.set(DecodeHintType.TRY_HARDER, true);

  reader = new BrowserMultiFormatReader(hints, {
    delayBetweenScanAttempts: 80,
    delayBetweenScanSuccess: 280,
  });

  stopFn = () => {
    try {
      reader?.reset();
    } catch {
      // ignore
    }
    reader = null;
  };

  try {
    const onResult = async (result) => {
      if (!result) return;

      const raw = result.getText?.() ?? "";
      const code = extract6DigitCode(raw);
      if (!code) return;

      const now = Date.now();
      if (lastSeen.code === code && now - lastSeen.at < 1600) return;
      lastSeen = { code, at: now };

      if (processing) return;
      processing = true;
      try {
        await onCodeScanned(code);
      } finally {
        processing = false;
      }
    };

    await reader.decodeFromConstraints(constraints, els.video, (result) => {
      void onResult(result);
    });
  } catch {
    setStatus("err", "Error", "Could not start camera. Check permissions and try again.");
    els.btnStart.disabled = false;
    els.btnStop.disabled = true;
    els.btnFlip.disabled = true;
    stopFn?.();
    stopFn = null;
    setScannerUiMode("zxing");
  }
}

function stopScanning() {
  stopFn?.();
  stopFn = null;
  quaggaOnDetected = null;
  if (els.quaggaHost) els.quaggaHost.innerHTML = "";
  els.quaggaHost?.classList.remove("scanner__host--active");
  els.video?.classList.remove("scanner__video--hidden");
  els.btnStart.disabled = false;
  els.btnStop.disabled = true;
  els.btnFlip.disabled = true;
  setStatus("idle", "Idle", "Stopped. Press “Start scanning” to resume.");
}

async function onCodeScanned(code) {
  els.lastCode.textContent = code;
  setStatus("scanning", "Syncing", "Looking up passenger…");
  showPassenger(null);

  let passengerRes;
  try {
    passengerRes = await fetch(apiUrl(`/api/passengers/by-code?code=${encodeURIComponent(code)}`), {
      headers: { Accept: "application/json" },
    });
  } catch {
    setStatus("err", "Network", "Could not reach backend. Check Backend base URL / proxy settings.");
    return;
  }

  if (!passengerRes.ok) {
    const msg = await safeError(passengerRes);
    setStatus(
      "warn",
      "Not found",
      msg || `Lookup failed (${passengerRes.status}). Check backend URL / proxy.`
    );
    return;
  }

  const passengerJson = await passengerRes.json().catch(() => null);
  const passenger = passengerJson?.passenger ?? null;
  if (!passenger?.date || !passenger?.flightNumber) {
    setStatus("err", "Error", "Passenger record is missing date/flightNumber.");
    return;
  }

  showPassenger(passenger);

  setStatus("scanning", "Updating", "Marking passenger as boarded…");
  let updateRes;
  try {
    updateRes = await fetch(apiUrl("/api/boarding/scan"), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        date: passenger.date,
        flightNumber: passenger.flightNumber,
        code,
      }),
    });
  } catch {
    setStatus("err", "Network", "Could not reach backend to update boarding status.");
    return;
  }

  if (!updateRes.ok) {
    const msg = await safeError(updateRes);
    setStatus("err", "Failed", msg || "Failed to update boarding status.");
    return;
  }

  const updateJson = await updateRes.json().catch(() => null);
  const updated = updateJson?.passenger ?? passenger;
  showPassenger(updated);
  await beepOk();
  setStatus("ok", "Done", "Updated successfully: passenger is now “Суусан зорчигч”.");
}

async function safeError(res) {
  try {
    const j = await res.json();
    const msg = j?.error ?? j?.message;
    if (typeof msg === "string" && msg.trim()) return msg.trim();
  } catch {
    // ignore
  }
  return `${res.status} ${res.statusText}`.trim();
}

function openSettings() {
  els.backendBase.value = getBackendBase();
  els.settingsDialog.showModal();
}

function init() {
  els.hintSecure.hidden = canUseCamera();

  els.btnStart.addEventListener("click", () => startScanning());
  els.btnStop.addEventListener("click", () => stopScanning());

  els.btnFlip.addEventListener("click", async () => {
    const devices = await refreshVideoDevices();
    if (devices.length >= 2) {
      setCameraIndex((getCameraIndex() + 1) % devices.length);
    } else {
      setUseFrontCamera(!getUseFrontCamera());
    }
    stopFn?.();
    stopFn = null;
    els.btnStart.disabled = true;
    els.btnStop.disabled = false;
    els.btnFlip.disabled = false;
    await startScanning();
  });

  els.btnSettings.addEventListener("click", () => openSettings());

  els.settingsDialog.addEventListener("close", () => {
    // nothing
  });

  els.btnSaveSettings.addEventListener("click", () => {
    const saved = setBackendBase(els.backendBase.value);
    els.backendBase.value = saved;
  });

  setStatus("idle", "Idle", "Press “Start scanning”.");
}

init();

