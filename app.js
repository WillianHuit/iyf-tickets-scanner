// 1) Cambia esta URL por tu Web App de Apps Script terminada en /exec
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbyzJULUkf4NT8thIBfGxkUwWTzDbxaaqrg54gO_kPOaUW3bkT438iKsyCLk0k1x-ISY/exec";

const scannerElementId = "scanner";
const resultPanel = document.getElementById("resultPanel");
const resultTitle = document.getElementById("resultTitle");
const resultMessage = document.getElementById("resultMessage");
const statusDot = document.getElementById("statusDot");
const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const okSound = document.getElementById("okSound");
const errorSound = document.getElementById("errorSound");

let html5QrCode = null;
let isProcessing = false;
let isRunning = false;
let lastCode = "";
let lastScanAt = 0;

const SCAN_COOLDOWN_MS = 2000;

function setScreen(type, title, message) {
  resultPanel.className = `result-panel ${type}`;
  statusDot.className = `status-dot ${type}`;
  resultTitle.innerHTML = title;
  resultMessage.innerHTML = message;
}

function playSound(type) {
  const sound = type === "ok" ? okSound : errorSound;
  sound.currentTime = 0;
  sound.play().catch(() => {});
}

function normalizeCode(rawText) {
  const text = String(rawText || "").trim();

  // Si el QR trae una URL completa con ?code=PM-..., intenta extraer el código.
  try {
    const url = new URL(text);
    return url.searchParams.get("code") || text;
  } catch (_) {
    return text;
  }
}

async function validateCode(code) {
  const url = `${APPS_SCRIPT_URL}?api=validar&code=${encodeURIComponent(code)}`;

  const response = await fetch(url, {
    method: "GET",
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return response.json();
}

async function onScanSuccess(decodedText) {
  const now = Date.now();
  const code = normalizeCode(decodedText);

  if (!code || isProcessing) return;

  // Evita doble lectura inmediata del mismo QR.
  if (code === lastCode && now - lastScanAt < SCAN_COOLDOWN_MS) return;

  isProcessing = true;
  lastCode = code;
  lastScanAt = now;

  setScreen("idle", "Validando...", `Código: <b>${code}</b>`);

  try {
    const data = await validateCode(code);

    if (data.ok) {
      setScreen("ok", "✅ Entrada válida", data.mensaje || "Acceso permitido.");
      playSound("ok");
    } else {
      setScreen("error", "⛔ Entrada rechazada", data.mensaje || "Entrada usada, inválida o no confirmada.");
      playSound("error");
    }
  } catch (error) {
    setScreen(
      "error",
      "⚠️ Error de conexión",
      "No se pudo validar la entrada. Revisa internet, URL del Web App o permisos de Apps Script."
    );
    playSound("error");
    console.error(error);
  }

  setTimeout(() => {
    isProcessing = false;
    if (isRunning) {
      setScreen("idle", "Listo para escanear", "Apunta la cámara al código QR de la entrada.");
    }
  }, SCAN_COOLDOWN_MS);
}

function onScanFailure() {
  // No mostrar errores por cada frame sin QR.
}

async function startScanner() {
  if (isRunning) return;

  if (!APPS_SCRIPT_URL || APPS_SCRIPT_URL === "TU_URL_WEBAPP") {
    setScreen("error", "Falta configurar URL", "Edita app.js y coloca la URL de tu Web App terminada en /exec.");
    return;
  }

  html5QrCode = new Html5Qrcode(scannerElementId);

  const config = {
    fps: 10,
    qrbox: { width: 260, height: 260 },
    aspectRatio: 1.0,
    disableFlip: false,
  };

  try {
    await html5QrCode.start(
      { facingMode: "environment" },
      config,
      onScanSuccess,
      onScanFailure
    );

    isRunning = true;
    startBtn.disabled = true;
    stopBtn.disabled = false;
    setScreen("idle", "Escaneando...", "Apunta la cámara al QR de la entrada.");
  } catch (error) {
    setScreen(
      "error",
      "No se pudo abrir la cámara",
      "Permite el acceso a cámara y usa HTTPS. GitHub Pages ya funciona con HTTPS."
    );
    console.error(error);
  }
}

async function stopScanner() {
  if (!html5QrCode || !isRunning) return;

  try {
    await html5QrCode.stop();
    await html5QrCode.clear();
  } catch (error) {
    console.error(error);
  }

  isRunning = false;
  isProcessing = false;
  startBtn.disabled = false;
  stopBtn.disabled = true;
  setScreen("idle", "Escáner detenido", "Presiona iniciar para volver a escanear.");
}

startBtn.addEventListener("click", startScanner);
stopBtn.addEventListener("click", stopScanner);
