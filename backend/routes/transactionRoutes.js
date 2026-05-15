const express = require('express');
const router = express.Router();
const Transaction = require('../models/Transaction'); // El modelo que creamos antes


// 1. OBTENER TODAS LAS TRANSACCIONES (GET)
router.get('/', async (req, res) => {
    try {
        const transactions = await Transaction.find().sort({ createdAt: -1 });
        res.json(transactions);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// 2. CREAR UNA NUEVA TRANSACCIÓN (POST)
router.post('/', async (req, res) => {
    const transaction = new Transaction(req.body);
    try {
        const newTransaction = await transaction.save();
        res.status(201).json(newTransaction);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

// 3. ELIMINAR UNA TRANSACCIÓN (DELETE)
router.delete('/:id', async (req, res) => {
    try {
        await Transaction.findByIdAndDelete(req.params.id);
        res.json({ message: 'Transacción eliminada' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

module.exports = router;