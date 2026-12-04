const mongoose = require('mongoose');

const historySchema = new mongoose.Schema({
  id: {
    type: String,
    required: true,
    unique: true
  },
  childName: {
    type: String,
    required: true,
  },
  emotion: {
    type: String,
    required: true,
  },
  detectedEmotion: {
    type: String,
    default: null,
  },
  level: {
    type: Number,
    default: 1,
  },
  success: {
    type: Boolean,
    required: true,
  },
  starsEarned: {
    type: Number,
    required: true,
  },
  characterId: {
    type: String,
    default: null,
  },
  hintsUsed: {
    type: Number,
    default: 0,
  },
  durationSeconds: {
    type: Number,
    default: 0,
  },
  date: {
    type: Date,
    default: Date.now,
  }
});

module.exports = mongoose.model('History', historySchema);
