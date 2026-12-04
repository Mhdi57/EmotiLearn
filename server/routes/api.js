const express = require('express');
const router = express.Router();
const History = require('../models/History');

// GET /api/history - Retrieve all history records, sorted by date descending
router.get('/history', async (req, res) => {
  try {
    const history = await History.find().sort({ date: -1 });
    res.json(history);
  } catch (error) {
    console.error('Error fetching history:', error);
    res.status(500).json({ error: 'Failed to fetch history' });
  }
});

// POST /api/history - Create a new history record
router.post('/history', async (req, res) => {
  try {
    const id = req.body.id || Date.now().toString();
    const childName = req.body.childName || req.body.child_name || 'Friend';
    const emotion = req.body.emotion;
    const detectedEmotion = req.body.detectedEmotion || req.body.detected_emotion || null;
    const level = req.body.level !== undefined ? Number(req.body.level) : 1;
    const success = req.body.success;
    const starsEarned = req.body.starsEarned !== undefined ? req.body.starsEarned : req.body.stars_earned;
    const date = req.body.date || req.body.timestamp;

    // Basic validation
    if (!id || !childName || !emotion || success === undefined || starsEarned === undefined) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const newHistory = new History({
      id,
      childName,
      emotion,
      detectedEmotion,
      level,
      success,
      starsEarned: Number(starsEarned),
      characterId: req.body.characterId || null,
      hintsUsed: Number(req.body.hintsUsed || 0),
      durationSeconds: Number(req.body.durationSeconds || 0),
      date: date || new Date()
    });

    const savedHistory = await newHistory.save();
    res.status(201).json(savedHistory);
  } catch (error) {
    console.error('Error saving history:', error);
    // If it's a duplicate ID, return a more specific error or just return ok since it might be a retry
    if (error.code === 11000) {
       return res.status(409).json({ error: 'History record already exists' });
    }
    res.status(500).json({ error: 'Failed to save history' });
  }
});

// DELETE /api/history/clear - Clear all history (useful for testing or reset)
router.delete('/history/clear', async (req, res) => {
    try {
        await History.deleteMany({});
        res.json({ message: 'History cleared' });
    } catch (error) {
        console.error('Error clearing history:', error);
        res.status(500).json({ error: 'Failed to clear history' });
    }
});

module.exports = router;
