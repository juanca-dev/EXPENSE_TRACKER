const crypto = require("crypto");

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 días
const FALLBACK_SECRET = crypto.randomBytes(32).toString("hex");

function getAuthSecret() {
  return process.env.AUTH_SECRET || FALLBACK_SECRET;
}

function getConfiguredPin() {
  return String(process.env.APP_PIN || "1234").trim();
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(str) {
  const pad = str.length % 4 === 0 ? "" : "=".repeat(4 - (str.length % 4));
  const base64 = str.replace(/-/g, "+").replace(/_/g, "/") + pad;
  return Buffer.from(base64, "base64").toString("utf8");
}

function signToken(payloadObj = {}) {
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const now = Date.now();
  const payload = base64UrlEncode(
    JSON.stringify({
      ...payloadObj,
      iat: now,
      exp: now + TOKEN_TTL_MS,
    }),
  );
  const signature = crypto
    .createHmac("sha256", getAuthSecret())
    .update(`${header}.${payload}`)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return `${header}.${payload}.${signature}`;
}

function verifyToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [header, payload, signature] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(`${header}.${payload}`)
    .digest("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;

  try {
    const decoded = JSON.parse(base64UrlDecode(payload));
    if (!decoded.exp || Date.now() > decoded.exp) return null;
    return decoded;
  } catch {
    return null;
  }
}

function verifyPin(inputPin) {
  const expected = Buffer.from(getConfiguredPin(), "utf8");
  const provided = Buffer.from(String(inputPin || "").trim(), "utf8");
  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(expected, provided);
}

function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  const decoded = verifyToken(token);
  if (!decoded) {
    return res
      .status(401)
      .json({ error: "No autorizado. Inicia sesión con tu PIN." });
  }
  req.auth = decoded;
  next();
}

module.exports = {
  signToken,
  verifyToken,
  verifyPin,
  requireAuth,
};
