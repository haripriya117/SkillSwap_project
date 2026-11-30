const express = require('express');
const { requireAuth } = require('../middleware/auth');
const Slot = require('../models/Slot');
const router = express.Router();

router.use(requireAuth);

// Mentors see only their own published slots when mine=true.
// Learners and mentors see only genuinely published, future available slots otherwise.
router.get('/', async (req, res, next) => {
  try {
    const isMine = String(req.query.mine || '').toLowerCase() === 'true';
    const query = isMine
      ? { mentor: req.user._id, status: 'available', startsAt: { $gt: new Date() } }
      : { status: 'available', startsAt: { $gt: new Date() } };

    if (!isMine && req.query.mentorId) query.mentor = req.query.mentorId;

    const slots = await Slot.find(query)
      .populate('mentor', 'name course teachSkills rating')
      .sort({ startsAt: 1 });
    res.json({ slots });
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const roles = Array.isArray(req.user.roles) ? req.user.roles : [];
    // Support legacy accounts while enforcing the new multi-role account model.
    const canMentor = roles.includes('mentor') || req.user.role === 'mentor';
    if (!canMentor) {
      return res.status(403).json({ message: 'Switch to Mentor mode to publish availability.' });
    }

    const startsAt = new Date(req.body.startsAt);
    if (!req.body.topic || !req.body.subtopic || !Number.isFinite(startsAt.getTime()) || startsAt <= new Date()) {
      return res.status(400).json({ message: 'Add a topic, skill and future time.' });
    }

    const slot = await Slot.create({
      mentor: req.user._id,
      topic: String(req.body.topic).trim(),
      subtopic: String(req.body.subtopic).trim(),
      startsAt,
      durationMinutes: Number(req.body.durationMinutes) || 60,
      credits: Number(req.body.credits) || 15,
      mode: req.body.mode === 'In person' ? 'In person' : 'Online',
      location: req.body.location || '',
      status: 'available'
    });
    res.status(201).json({ slot, message: 'Your slot has been published.' });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: 'You already have a slot at that time.' });
    next(error);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const slot = await Slot.findOne({ _id: req.params.id, mentor: req.user._id });
    if (!slot) return res.status(404).json({ message: 'Slot not found.' });
    if (slot.status !== 'available') return res.status(400).json({ message: 'A requested/reserved slot cannot be edited.' });
    for (const key of ['topic', 'subtopic', 'startsAt', 'durationMinutes', 'credits', 'mode', 'location']) {
      if (req.body[key] !== undefined) slot[key] = key === 'startsAt' ? new Date(req.body[key]) : req.body[key];
    }
    await slot.save();
    res.json({ slot });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const slot = await Slot.findOne({ _id: req.params.id, mentor: req.user._id });
    if (!slot) return res.status(404).json({ message: 'Slot not found.' });
    if (slot.status !== 'available') return res.status(400).json({ message: 'This slot has a learner request; respond to it before deleting.' });
    await slot.deleteOne();
    res.json({ message: 'Slot deleted.' });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
