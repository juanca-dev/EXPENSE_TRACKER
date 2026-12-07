const mongoose = require('mongoose');

const TransactionSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    description: {
        type: String,
        required: [true, 'La descripción es obligatoria'],
        trim: true
    },
    amount: {
        type: Number,
        required: [true, 'El monto es obligatorio']
    },
    categoryName: {
        type: String,
        required: true
    },
    type: {
        type: String,
        enum: ['income', 'expense'], // Solo permite estos dos valores
        required: true
    },
    date: {
        type: String, // Usamos String para que coincida con tu input de fecha actual
        required: true
    },
    paymentMethod: {
        type: String,
        enum: ['efectivo', 'yape', 'plin', 'transferencia', 'tarjeta'],
        default: 'efectivo'
    },
    receipt: {
        type: String, // Aquí guardaremos el Base64 de la foto
        default: null
    },
    
    
    createdAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model('Transaction', TransactionSchema);