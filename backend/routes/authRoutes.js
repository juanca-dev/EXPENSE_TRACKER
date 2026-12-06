const express = require("express");
const router = express.Router();
const { signToken, verifyPin, requireAuth } = require("../middleware/auth");

// Protección simple contra fuerza bruta: máx 5 intentos fallidos cada 5 min por IP
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 5 * 60 * 1000;
const attemptsByIp = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const record = attemptsByIp.get(ip);
  if (!record || now > record.resetAt) {
    return { blocked: false };
  }
  if (record.count >= MAX_ATTEMPTS) {
    const retryAfterSec = Math.ceil((record.resetAt - now) / 1000);
    return { blocked: true, retryAfterSec };
  }
  return { blocked: false };
}

function registerFailure(ip) {
  const now = Date.now();
  const record = attemptsByIp.get(ip);
  if (!record || now > record.resetAt) {
    attemptsByIp.set(ip, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    record.count += 1;
  }
}

function clearFailures(ip) {
  attemptsByIp.delete(ip);
}

// POST /api/auth/login
router.post("/login", (req, res) => {
  const ip = req.ip || "unknown";
  const rate = checkRateLimit(ip);
  if (rate.blocked) {
    return res.status(429).json({
      error: `Demasiados intentos fallidos. Espera ${rate.retryAfterSec}s.`,
    });
  }

  const { pin } = req.body || {};
  if (!pin || typeof pin !== "string") {
    return res.status(400).json({ error: "PIN requerido" });
  }

  if (!verifyPin(pin)) {
    registerFailure(ip);
    return res.status(401).json({ error: "PIN incorrecto" });
  }

  clearFailures(ip);
  const token = signToken({ role: "owner" });
  res.json({ token });
});

// GET /api/auth/verify
router.get("/verify", requireAuth, (req, res) => {
  res.json({ authenticated: true });
});

module.exports = router;
