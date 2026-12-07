const express = require("express");
const router = express.Router();
const User = require("../models/User");
const Transaction = require("../models/Transaction");
const Category = require("../models/Category");
const {
  hashPassword,
  verifyPassword,
  signToken,
  requireAuth,
} = require("../middleware/auth");

// Protección contra fuerza bruta: máx 8 intentos fallidos cada 5 min por IP
const MAX_ATTEMPTS = 8;
const WINDOW_MS = 5 * 60 * 1000;
const attemptsByIp = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const record = attemptsByIp.get(ip);
  if (!record || now > record.resetAt) return { blocked: false };
  if (record.count >= MAX_ATTEMPTS) {
    return {
      blocked: true,
      retryAfterSec: Math.ceil((record.resetAt - now) / 1000),
    };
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

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// GET /api/auth/config — indica al frontend si se requiere código de invitación
router.get("/config", (req, res) => {
  res.json({
    requireInviteCode: Boolean((process.env.INVITE_CODE || "").trim()),
  });
});

// POST /api/auth/register
router.post("/register", async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "")
      .trim()
      .toLowerCase();
    const password = String(req.body?.password || "");
    const inviteCode = String(req.body?.inviteCode || "").trim();

    const requiredInvite = (process.env.INVITE_CODE || "").trim();
    if (requiredInvite && inviteCode !== requiredInvite) {
      return res.status(403).json({ error: "Código de invitación incorrecto" });
    }

    if (name.length < 2) {
      return res
        .status(400)
        .json({ error: "El nombre debe tener al menos 2 caracteres" });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: "Ingresa un correo válido" });
    }
    if (password.length < 6) {
      return res
        .status(400)
        .json({ error: "La contraseña debe tener al menos 6 caracteres" });
    }

    const existing = await User.findOne({ email });
    if (existing) {
      return res
        .status(409)
        .json({ error: "Ya existe una cuenta con ese correo" });
    }

    const isFirstUser = (await User.countDocuments()) === 0;

    const user = new User({
      name,
      email,
      passwordHash: hashPassword(password),
    });
    await user.save();

    // Si es el primer usuario creado, hereda los datos previos sin dueño para no perder historial
    if (isFirstUser) {
      await Transaction.updateMany(
        { $or: [{ userId: { $exists: false } }, { userId: null }] },
        { $set: { userId: user._id } },
      );
      await Category.updateMany(
        { $or: [{ userId: { $exists: false } }, { userId: null }] },
        { $set: { userId: user._id } },
      );
    }

    const token = signToken({
      userId: String(user._id),
      name: user.name,
      email: user.email,
    });

    res.status(201).json({
      token,
      user: { id: String(user._id), name: user.name, email: user.email },
    });
  } catch (err) {
    console.error("Error en register:", err);
    res.status(500).json({ error: "No se pudo crear la cuenta" });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  const ip = req.ip || "unknown";
  const rate = checkRateLimit(ip);
  if (rate.blocked) {
    return res.status(429).json({
      error: `Demasiados intentos fallidos. Espera ${rate.retryAfterSec}s.`,
    });
  }

  try {
    const email = String(req.body?.email || "")
      .trim()
      .toLowerCase();
    const password = String(req.body?.password || "");

    if (!email || !password) {
      return res
        .status(400)
        .json({ error: "Ingresa tu correo y contraseña" });
    }

    const user = await User.findOne({ email });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      registerFailure(ip);
      return res.status(401).json({ error: "Correo o contraseña incorrectos" });
    }

    clearFailures(ip);
    const token = signToken({
      userId: String(user._id),
      name: user.name,
      email: user.email,
    });

    res.json({
      token,
      user: { id: String(user._id), name: user.name, email: user.email },
    });
  } catch (err) {
    console.error("Error en login:", err);
    res.status(500).json({ error: "Error al iniciar sesión" });
  }
});

// GET /api/auth/verify
router.get("/verify", requireAuth, (req, res) => {
  res.json({
    authenticated: true,
    user: {
      id: req.auth.userId,
      name: req.auth.name,
      email: req.auth.email,
    },
  });
});

module.exports = router;
