const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const path = require("path"); // ← NUEVO
const app = express();
require("dotenv").config();

// 1. IMPORTAR RUTAS
const transactionRoutes = require("./routes/transactionRoutes");

const PORT = process.env.PORT || 5000;

// 2. MIDDLEWARES
app.use(
  cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE"],
    allowedHeaders: ["Content-Type"],
  }),
);
app.use(express.json({ limit: "50mb" }));
app.use(
  express.urlencoded({ limit: "50mb", extended: true, parameterLimit: 50000 }),
);

// 3. SERVIR ARCHIVOS ESTÁTICOS (index.html, app.js, styles.css) ← NUEVO
// __dirname = .../EXPENSE TRACKER/backend
// path.join(..., '..') = .../EXPENSE TRACKER/
app.use(express.static(path.join(__dirname, "..")));

// 4. USAR RUTAS DE LA API
app.use("/api/transactions", transactionRoutes);

// === ESCANEO DE TICKETS CON CLAUDE VISION ===
app.post("/api/scan-ticket", async (req, res) => {
  const { imageBase64 } = req.body;
  if (!imageBase64)
    return res.status(400).json({ error: "No se recibió imagen" });

  const base64Data = imageBase64.split(",")[1] || imageBase64;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
       // `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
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
const MONGO_URI = "mongodb://localhost:27017/control_gastos_db";

mongoose
  .connect(MONGO_URI)
  .then(() => console.log("🍃 Conectado a MongoDB Compass (Local)"))
  .catch((err) => console.error("❌ Error de conexión:", err));

// 6. RUTA RAÍZ → sirve index.html automáticamente gracias al static
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "index.html"));
});

// 7. INICIAR SERVIDOR
app.listen(PORT, () => {
  console.log(`✅ Servidor corriendo en http://localhost:${PORT}`);
  console.log(`🌐 Abre tu app en: http://localhost:${PORT}`);
});
