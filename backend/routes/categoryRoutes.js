const express = require("express");
const router = express.Router();
const Category = require("../models/Category");

const DEFAULT_CATEGORIES = [
  { id: "salary", name: "💰 Salario", type: "income" },
  { id: "freelance", name: "💻 Freelance", type: "income" },
  { id: "food", name: "🍎 Comida", type: "expense" },
  { id: "transport", name: "🚗 Transporte", type: "expense" },
  { id: "services", name: "🔌 Servicios", type: "expense" },
  { id: "other", name: "📦 Otros", type: "expense" },
];

// GET /api/categories — devuelve categorías (si está vacía la colección, inserta las iniciales)
router.get("/", async (req, res) => {
  try {
    let categories = await Category.find().sort({ createdAt: 1 });
    if (categories.length === 0) {
      categories = await Category.insertMany(DEFAULT_CATEGORIES);
    }
    res.json(categories);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/categories — crea una nueva categoría
router.post("/", async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    const type = req.body?.type;
    if (name.length < 2) {
      return res
        .status(400)
        .json({ message: "El nombre debe tener al menos 2 caracteres" });
    }
    if (!["income", "expense"].includes(type)) {
      return res.status(400).json({ message: "Tipo de categoría inválido" });
    }

    const newCat = new Category({
      id: "cat_" + Date.now(),
      name,
      type,
    });
    const saved = await newCat.save();
    res.status(201).json(saved);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;
