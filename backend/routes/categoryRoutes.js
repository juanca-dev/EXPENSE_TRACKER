const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const Category = require("../models/Category");
const Transaction = require("../models/Transaction");

const DEFAULT_CATEGORIES = [
  { id: "salary", name: "💰 Salario", type: "income" },
  { id: "freelance", name: "💻 Freelance", type: "income" },
  { id: "food", name: "🍎 Comida", type: "expense" },
  { id: "transport", name: "🚗 Transporte", type: "expense" },
  { id: "services", name: "🔌 Servicios", type: "expense" },
  { id: "other", name: "📦 Otros", type: "expense" },
];

// GET /api/categories — devuelve categorías del usuario (inserta iniciales si no tiene)
router.get("/", async (req, res) => {
  try {
    const userId = req.auth.userId;
    let categories = await Category.find({ userId }).sort({ createdAt: 1 });
    if (categories.length === 0) {
      categories = await Category.insertMany(
        DEFAULT_CATEGORIES.map((c) => ({ ...c, userId })),
      );
    }
    res.json(categories);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// POST /api/categories — crea una nueva categoría para el usuario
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
      userId: req.auth.userId,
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

// PUT /api/categories/:id — edita nombre/tipo de una categoría del usuario
router.put("/:id", async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ message: "ID de categoría inválido" });
  }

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

    const existing = await Category.findOne({
      _id: req.params.id,
      userId: req.auth.userId,
    });
    if (!existing) {
      return res.status(404).json({ message: "Categoría no encontrada" });
    }

    const oldName = existing.name;
    existing.name = name;
    existing.type = type;
    const updated = await existing.save();

    // Sincroniza el nuevo nombre en las transacciones existentes del usuario
    if (oldName !== name) {
      await Transaction.updateMany(
        { userId: req.auth.userId, categoryName: oldName },
        { $set: { categoryName: name } },
      );
    }

    res.json(updated);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// DELETE /api/categories/:id — elimina una categoría del usuario
router.delete("/:id", async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ message: "ID de categoría inválido" });
  }

  try {
    const deleted = await Category.findOneAndDelete({
      _id: req.params.id,
      userId: req.auth.userId,
    });
    if (!deleted) {
      return res.status(404).json({ message: "Categoría no encontrada" });
    }
    res.json({ message: "Categoría eliminada" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;
