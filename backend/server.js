const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const path = require("path");
const app = express();
require("dotenv").config({ path: path.join(__dirname, ".env") });

// 1. IMPORTAR RUTAS Y AUTH
const authRoutes = require("./routes/authRoutes");
const transactionRoutes = require("./routes/transactionRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const { requireAuth } = require("./middleware/auth");

const PORT = process.env.PORT || 5000;
const PUBLIC_DIR = path.join(__dirname, "..", "public");

// Necesario detrás de proxies como Render para leer req.ip correctamente
app.set("trust proxy", 1);

// 2. MIDDLEWARES
app.use(
  cors({
    origin: process.env.ALLOWED_ORIGIN || "*",
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
app.use(express.json({ limit: "50mb" }));
app.use(
  express.urlencoded({ limit: "50mb", extended: true, parameterLimit: 50000 }),
);

// 3. SERVIR ARCHIVOS ESTÁTICOS SOLO DESDE public/
app.use(express.static(PUBLIC_DIR));

// 4. RUTAS PÚBLICAS (Healthcheck y Login)
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    db: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
  });
});

app.use("/api/auth", authRoutes);

// 5. RUTAS PROTEGIDAS DE LA API
app.use("/api/transactions", requireAuth, transactionRoutes);
app.use("/api/categories", requireAuth, categoryRoutes);

// === ESCANEO DE TICKETS CON GEMINI VISION (PROTEGIDO) ===
app.post("/api/scan-ticket", requireAuth, async (req, res) => {
  const { imageBase64 } = req.body;
  if (!imageBase64)
    return res.status(400).json({ error: "No se recibió imagen" });

  if (!process.env.GEMINI_API_KEY) {
    return res
      .status(500)
      .json({ error: "GEMINI_API_KEY no está configurada en el servidor" });
  }

  const base64Data = imageBase64.split(",")[1] || imageBase64;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  inline_data: {
                    mime_type: "image/jpeg",
                    data: base64Data,
                  },
                },
                {
                  text: `Analiza este comprobante y extrae la información. 
Determina si es un GASTO (boleta/factura de compra, ticket de consumo) 
o un INGRESO (boleta de venta emitida, recibo de cobro, comprobante de servicio prestado).

Responde ÚNICAMENTE con JSON válido, sin texto, sin backticks, sin explicaciones.
Formato exacto:
{
  "monto": 83.19,
  "descripcion": "nombre del establecimiento o concepto principal",
  "tipo": "expense o income — expense si tú pagaste, income si te pagaron a ti",
  "categoria_gasto": "una de: Comida, Transporte, Servicios, Salud, Entretenimiento, Ropa, Otros — solo si tipo es expense, si no pon null",
  "categoria_ingreso": "una de: Salario, Freelance — solo si tipo es income, si no pon null",
  "fecha": "YYYY-MM-DD o null si no se ve claramente"
}
Si no puedes leer el monto con certeza, pon monto: null.`,
                },
              ],
            },
          ],
        }),
      },
    );

    if (!response.ok) {
      const errBody = await response.text();
      console.error("Gemini API HTTP error:", response.status, errBody);
      return res
        .status(502)
        .json({ error: "Error al comunicarse con el servicio de IA" });
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const clean = text.replace(/```json|```/g, "").trim();
    const parsed = JSON.parse(clean);

    res.json(parsed);
  } catch (err) {
    console.error("Error Gemini Vision:", err);
    res.status(500).json({ error: "No se pudo analizar el ticket" });
  }
});

// 5. CONEXIÓN A MONGODB
const MONGO_URI =
  process.env.MONGO_URI || "mongodb+srv://gastos_admin:GAstos_admin123%40@cluster0.97frkmf.mongodb.net/control_gastos_db?retryWrites=true&w=majority";

const Category = require("./models/Category");

mongoose
  .connect(MONGO_URI)
  .then(async () => {
    console.log("🍃 Conectado a MongoDB");
    // Elimina índice legacy único en `id` para permitir categorías por usuario
    try {
      await Category.collection.dropIndex("id_1");
      console.log("🔧 Índice legacy categories.id_1 eliminado");
    } catch {
      // No existe o ya fue eliminado
    }
  })
  .catch((err) => console.error("❌ Error de conexión:", err));

// 6. RUTA RAÍZ → sirve public/index.html
app.get("/", (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, "index.html"));
});

// 7. INICIAR SERVIDOR
if (!process.env.AUTH_SECRET) {
  console.warn(
    "⚠️  AUTH_SECRET no definido en .env — usando secreto temporal en memoria",
  );
}

app.listen(PORT, () => {
  console.log(`✅ Servidor corriendo en http://localhost:${PORT}`);
  console.log(`🌐 Abre tu app en: http://localhost:${PORT}`);
});
