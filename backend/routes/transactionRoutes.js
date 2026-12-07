const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const Transaction = require("../models/Transaction");

// 1. OBTENER TODAS LAS TRANSACCIONES DEL USUARIO (GET)
router.get("/", async (req, res) => {
  try {
    const transactions = await Transaction.find({
      userId: req.auth.userId,
    }).sort({ createdAt: -1 });
    res.json(transactions);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 2. CREAR UNA NUEVA TRANSACCIÓN (POST)
router.post("/", async (req, res) => {
  try {
    const {
      description,
      amount,
      categoryName,
      type,
      date,
      paymentMethod,
      receipt,
    } = req.body;
    const transaction = new Transaction({
      userId: req.auth.userId,
      description,
      amount,
      categoryName,
      type,
      date,
      paymentMethod: paymentMethod || "efectivo",
      receipt: receipt ?? null,
    });
    const newTransaction = await transaction.save();
    res.status(201).json(newTransaction);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// 3. ACTUALIZAR UNA TRANSACCIÓN DEL USUARIO (PUT)
router.put("/:id", async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ message: "ID de transacción inválido" });
  }

  try {
    const {
      description,
      amount,
      categoryName,
      type,
      date,
      paymentMethod,
      receipt,
    } = req.body;
    const updateData = {
      description,
      amount,
      categoryName,
      type,
      date,
      paymentMethod: paymentMethod || "efectivo",
    };
    if (receipt !== undefined) {
      updateData.receipt = receipt;
    }

    const updated = await Transaction.findOneAndUpdate(
      { _id: req.params.id, userId: req.auth.userId },
      updateData,
      { new: true, runValidators: true },
    );

    if (!updated) {
      return res.status(404).json({ message: "Transacción no encontrada" });
    }

    res.json(updated);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// 4. ELIMINAR UNA TRANSACCIÓN DEL USUARIO (DELETE)
router.delete("/:id", async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ message: "ID de transacción inválido" });
  }

  try {
    const deleted = await Transaction.findOneAndDelete({
      _id: req.params.id,
      userId: req.auth.userId,
    });
    if (!deleted) {
      return res.status(404).json({ message: "Transacción no encontrada" });
    }
    res.json({ message: "Transacción eliminada" });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;