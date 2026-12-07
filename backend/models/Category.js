const mongoose = require("mongoose");

const CategorySchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true,
  },
  id: {
    type: String,
    required: true,
    trim: true,
  },
  name: {
    type: String,
    required: [true, "El nombre de la categoría es obligatorio"],
    trim: true,
  },
  type: {
    type: String,
    enum: ["income", "expense"],
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

CategorySchema.index({ userId: 1, id: 1 }, { unique: true });

module.exports = mongoose.model("Category", CategorySchema);
