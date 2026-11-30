const express = require('express');
const mongoose = require('mongoose');

const { requireAuth } = require('../middleware/auth');

const User = require('../models/User');
const Session = require('../models/Session');
const Slot = require('../models/Slot');
const Transaction = require('../models/Transaction');
const Notification = require('../models/Notification');
const Feedback = require('../models/Feedback');

const router = express.Router();

router.use(requireAuth);

function hasRole(user, role) {
    return Array.isArray(user.roles)
        ? user.roles.includes(role)
        : user.role === role;
}

async function notify(userId, message, type, dbSession = null) {
    const notification = {
        user: userId,
        message,
        type,
        link: '/sessions'
    };

    if (dbSession) {
        await Notification.create([notification], { session: dbSession });
    } else {
        await Notification.create(notification);
    }
}

async function feedbackWasSubmitted(sessionId, userId) {
    return Boolean(await Feedback.exists({
        session: sessionId,
        from: userId
    }));
}

function present(session, feedbackSubmitted = false) {
    if (!session) return null;

    return {
        _id: String(session._id),
        learner: session.learner
            ? {
                _id: String(session.learner._id || session.learner),
                name: session.learner.name || '',
                email: session.learner.email || ''
            }
            : null,
        mentor: session.mentor
            ? {
                _id: String(session.mentor._id || session.mentor),
                name: session.mentor.name || '',
                email: session.mentor.email || ''
            }
            : null,
        slot: session.slot,
        topic: session.topic,
        subtopic: session.subtopic,
        scheduledAt: session.scheduledAt,
        durationMinutes: session.durationMinutes,
        credits: session.credits,
        mode: session.mode,
        location: session.location,
        status: session.status,
        requestedTime: session.requestedTime,
        feedbackSubmitted,
        createdAt: session.createdAt
    };
}

async function getPopulatedSession(id, userId) {
    const session = await Session.findById(id)
        .populate('learner', 'name email')
        .populate('mentor', 'name email');

    if (!session) return null;

    const submitted = await feedbackWasSubmitted(session._id, userId);
    return present(session, submitted);
}

// GET /api/sessions - list sessions for the signed-in user
router.get('/', async (req, res, next) => {
    try {
        const sessions = await Session.find({
            $or: [
                { learner: req.user._id },
                { mentor: req.user._id }
            ]
        })
            .populate('learner', 'name email')
            .populate('mentor', 'name email')
            .sort({ scheduledAt: 1 });

        const result = await Promise.all(
            sessions.map(async session => {
                const submitted = await feedbackWasSubmitted(
                    session._id,
                    req.user._id
                );
                return present(session, submitted);
            })
        );

        res.json({ sessions: result });
    } catch (error) {
        next(error);
    }
});

// POST /api/sessions - learner books an available mentor slot
router.post('/', async (req, res, next) => {
    const dbSession = await mongoose.startSession();

    try {
        if (!hasRole(req.user, 'learner')) {
            return res.status(403).json({
                message: 'Only learners can request a session.'
            });
        }

        const { slotId } = req.body;

        if (!mongoose.isValidObjectId(slotId)) {
            return res.status(400).json({
                message: 'Please select a valid availability slot.'
            });
        }

        let bookingId;

        await dbSession.withTransaction(async () => {
            const slot = await Slot.findOneAndUpdate(
                {
                    _id: slotId,
                    status: 'available',
                    startsAt: { $gt: new Date() }
                },
                { $set: { status: 'reserved' } },
                { new: true, session: dbSession }
            );

            if (!slot) throw new Error('SLOT_UNAVAILABLE');

            if (String(slot.mentor) === String(req.user._id)) {
                throw new Error('CANNOT_BOOK_OWN_SLOT');
            }

            const mentor = await User.findById(slot.mentor).session(dbSession);

            if (!mentor || !hasRole(mentor, 'mentor')) {
                throw new Error('INVALID_MENTOR');
            }

            const learner = await User.findOneAndUpdate(
                {
                    _id: req.user._id,
                    credits: { $gte: slot.credits }
                },
                { $inc: { credits: -slot.credits } },
                { new: true, session: dbSession }
            );

            if (!learner) throw new Error('INSUFFICIENT_CREDITS');

            const [booking] = await Session.create([{
                learner: learner._id,
                mentor: mentor._id,
                slot: slot._id,
                topic: slot.topic,
                subtopic: slot.subtopic,
                scheduledAt: slot.startsAt,
                durationMinutes: slot.durationMinutes,
                credits: slot.credits,
                mode: slot.mode,
                location: slot.location,
                status: 'pending'
            }], { session: dbSession });

            await Transaction.create([{
                user: learner._id,
                session: booking._id,
                kind: 'spent',
                amount: slot.credits,
                description: `Request for ${slot.subtopic}`,
                balanceAfter: learner.credits
            }], { session: dbSession });

            await notify(
                mentor._id,
                `${learner.name} requested ${slot.subtopic} on ${slot.startsAt.toLocaleString()}.`,
                'booking_request',
                dbSession
            );

            bookingId = booking._id;
        });

        const booking = await getPopulatedSession(bookingId, req.user._id);

        res.status(201).json({
            session: booking,
            message: 'Request sent. The mentor must approve it.'
        });
    } catch (error) {
        const errors = {
            SLOT_UNAVAILABLE: [409, 'That slot is no longer available.'],
            CANNOT_BOOK_OWN_SLOT: [400, 'You cannot book your own slot.'],
            INVALID_MENTOR: [400, 'The selected mentor is invalid.'],
            INSUFFICIENT_CREDITS: [400, 'Not enough credits. Teach a session to earn more.']
        };

        if (errors[error.message]) {
            return res.status(errors[error.message][0]).json({
                message: errors[error.message][1]
            });
        }

        next(error);
    } finally {
        await dbSession.endSession();
    }
});

// PATCH /api/sessions/:id/respond - mentor accepts/rejects a booking or reschedule
router.patch('/:id/respond', async (req, res, next) => {
    const dbSession = await mongoose.startSession();

    try {
        if (!hasRole(req.user, 'mentor')) {
            return res.status(403).json({
                message: 'Only mentors can respond to requests.'
            });
        }

        const { action } = req.body;

        if (!['accept', 'reject'].includes(action)) {
            return res.status(400).json({
                message: 'Choose accept or reject.'
            });
        }

        let resultMessage = '';

        await dbSession.withTransaction(async () => {
            const booking = await Session.findOne({
                _id: req.params.id,
                mentor: req.user._id,
                status: { $in: ['pending', 'reschedule_requested'] }
            }).session(dbSession);

            if (!booking) throw new Error('REQUEST_NOT_FOUND');

            if (booking.status === 'reschedule_requested') {
                if (action === 'accept') {
                    if (!booking.requestedTime) {
                        throw new Error('RESCHEDULE_TIME_MISSING');
                    }

                    // The learner must choose a time the mentor has published.
                    // Reserve that exact slot atomically before changing the booking.
                    const newSlot = await Slot.findOneAndUpdate(
                        {
                            mentor: booking.mentor,
                            startsAt: booking.requestedTime,
                            status: 'available'
                        },
                        { $set: { status: 'reserved' } },
                        { new: true, session: dbSession }
                    );

                    if (!newSlot) throw new Error('RESCHEDULE_SLOT_UNAVAILABLE');

                    // Release the previous slot only after the new one is secured.
                    if (booking.slot) {
                        await Slot.findOneAndUpdate(
                            {
                                _id: booking.slot,
                                status: 'reserved'
                            },
                            { $set: { status: 'available' } },
                            { session: dbSession }
                        );
                    }

                    booking.slot = newSlot._id;
                    booking.scheduledAt = newSlot.startsAt;
                    booking.durationMinutes = newSlot.durationMinutes;
                    booking.mode = newSlot.mode;
                    booking.location = newSlot.location;
                    booking.requestedTime = null;
                    booking.status = 'accepted';

                    resultMessage = 'New session time approved.';
                } else {
                    booking.requestedTime = null;
                    booking.status = 'accepted';
                    resultMessage = 'Reschedule request declined. Original time remains confirmed.';
                }

                await booking.save({ session: dbSession });

                await notify(
                    booking.learner,
                    action === 'accept'
                        ? 'Your new session time has been approved.'
                        : 'Your reschedule request was declined. Your original session time remains confirmed.',
                    action === 'accept' ? 'accepted' : 'reschedule_rejected',
                    dbSession
                );

                return;
            }

            if (action === 'accept') {
                booking.status = 'accepted';
                await booking.save({ session: dbSession });

                resultMessage = 'Session request accepted.';

                await notify(
                    booking.learner,
                    `Your ${booking.subtopic} session request was accepted.`,
                    'accepted',
                    dbSession
                );
            } else {
                booking.status = 'rejected';
                await booking.save({ session: dbSession });

                const learner = await User.findByIdAndUpdate(
                    booking.learner,
                    { $inc: { credits: booking.credits } },
                    { new: true, session: dbSession }
                );

                if (!learner) throw new Error('LEARNER_NOT_FOUND');

                await Transaction.create([{
                    user: booking.learner,
                    session: booking._id,
                    kind: 'refunded',
                    amount: booking.credits,
                    description: `Refund: ${booking.subtopic} request declined`,
                    balanceAfter: learner.credits
                }], { session: dbSession });

                if (booking.slot) {
                    await Slot.findOneAndUpdate(
                        { _id: booking.slot, status: 'reserved' },
                        { $set: { status: 'available' } },
                        { session: dbSession }
                    );
                }

                resultMessage = 'Request rejected. Credits refunded.';

                await notify(
                    booking.learner,
                    `Your ${booking.subtopic} request was declined. Credits have been refunded.`,
                    'rejected',
                    dbSession
                );
            }
        });

        res.json({
            session: await getPopulatedSession(req.params.id, req.user._id),
            message: resultMessage
        });
    } catch (error) {
        if (error.message === 'REQUEST_NOT_FOUND') {
            return res.status(404).json({
                message: 'Request not found or already handled.'
            });
        }
        if (error.message === 'RESCHEDULE_TIME_MISSING') {
            return res.status(400).json({
                message: 'The requested new time is missing.'
            });
        }
        if (error.message === 'RESCHEDULE_SLOT_UNAVAILABLE') {
            return res.status(409).json({
                message: 'That time is no longer available. Ask the learner to choose another available slot.'
            });
        }
        if (error.message === 'LEARNER_NOT_FOUND') {
            return res.status(404).json({ message: 'Learner account not found.' });
        }
        next(error);
    } finally {
        await dbSession.endSession();
    }
});

// PATCH /api/sessions/:id/reschedule - learner requests another published slot time
router.patch('/:id/reschedule', async (req, res, next) => {
    try {
        if (!hasRole(req.user, 'learner')) {
            return res.status(403).json({
                message: 'Only learners can request a new time.'
            });
        }

        const newTime = new Date(req.body.scheduledAt);

        if (!Number.isFinite(newTime.getTime()) || newTime <= new Date()) {
            return res.status(400).json({
                message: 'Choose a valid future date and time.'
            });
        }

        const booking = await Session.findOne({
            _id: req.params.id,
            learner: req.user._id,
            status: 'accepted'
        });

        if (!booking) {
            return res.status(400).json({
                message: 'Only your accepted sessions can be rescheduled.'
            });
        }

        const matchingSlot = await Slot.findOne({
            mentor: booking.mentor,
            startsAt: newTime,
            status: 'available'
        });

        if (!matchingSlot) {
            return res.status(400).json({
                message: 'Choose one of the mentor’s available time slots.'
            });
        }

        const updated = await Session.findOneAndUpdate(
            {
                _id: booking._id,
                learner: req.user._id,
                status: 'accepted'
            },
            {
                $set: {
                    requestedTime: newTime,
                    status: 'reschedule_requested'
                }
            },
            { new: true }
        );

        if (!updated) {
            return res.status(409).json({
                message: 'This session was updated already. Refresh and try again.'
            });
        }

        await notify(
            updated.mentor,
            `${req.user.name} requested a new time for ${updated.subtopic}: ${newTime.toLocaleString()}.`,
            'reschedule'
        );

        res.json({
            message: 'New time request sent to the mentor.',
            session: updated
        });
    } catch (error) {
        next(error);
    }
});

// PATCH /api/sessions/:id/cancel - participant cancels an active booking
router.patch('/:id/cancel', async (req, res, next) => {
    const dbSession = await mongoose.startSession();

    try {
        let otherUser;
        let sessionTopic;

        await dbSession.withTransaction(async () => {
            const booking = await Session.findOneAndUpdate(
                {
                    _id: req.params.id,
                    $or: [
                        { learner: req.user._id },
                        { mentor: req.user._id }
                    ],
                    status: { $in: ['pending', 'accepted', 'reschedule_requested'] }
                },
                {
                    $set: {
                        status: 'cancelled',
                        requestedTime: null
                    }
                },
                { new: true, session: dbSession }
            );

            if (!booking) throw new Error('CANNOT_CANCEL');

            const learner = await User.findByIdAndUpdate(
                booking.learner,
                { $inc: { credits: booking.credits } },
                { new: true, session: dbSession }
            );

            if (!learner) throw new Error('LEARNER_NOT_FOUND');

            await Transaction.create([{
                user: booking.learner,
                session: booking._id,
                kind: 'refunded',
                amount: booking.credits,
                description: `Refund for cancelled ${booking.subtopic}`,
                balanceAfter: learner.credits
            }], { session: dbSession });

            if (booking.slot) {
                await Slot.findOneAndUpdate(
                    { _id: booking.slot, status: 'reserved' },
                    { $set: { status: 'available' } },
                    { session: dbSession }
                );
            }

            otherUser = String(booking.learner) === String(req.user._id)
                ? booking.mentor
                : booking.learner;
            sessionTopic = booking.subtopic;

            await notify(
                otherUser,
                `${sessionTopic} session was cancelled. Learner credits were refunded.`,
                'cancelled',
                dbSession
            );
        });

        res.json({
            message: 'Session cancelled. Learner credits refunded.'
        });
    } catch (error) {
        if (error.message === 'CANNOT_CANCEL') {
            return res.status(400).json({
                message: 'This session cannot be cancelled or is already handled.'
            });
        }
        if (error.message === 'LEARNER_NOT_FOUND') {
            return res.status(404).json({ message: 'Learner account not found.' });
        }
        next(error);
    } finally {
        await dbSession.endSession();
    }
});

// PATCH /api/sessions/:id/complete - learner confirms completion; mentor earns credits once
router.patch('/:id/complete', async (req, res, next) => {
    const dbSession = await mongoose.startSession();

    try {
        if (!hasRole(req.user, 'learner')) {
            return res.status(403).json({
                message: 'Only learners can confirm session completion.'
            });
        }

        await dbSession.withTransaction(async () => {
            const booking = await Session.findOneAndUpdate(
                {
                    _id: req.params.id,
                    learner: req.user._id,
                    status: 'accepted'
                },
                { $set: { status: 'completed' } },
                { new: true, session: dbSession }
            );

            if (!booking) throw new Error('CANNOT_COMPLETE');

            const mentor = await User.findByIdAndUpdate(
                booking.mentor,
                {
                    $inc: {
                        credits: booking.credits,
                        sessionsTaught: 1
                    }
                },
                { new: true, session: dbSession }
            );

            if (!mentor) throw new Error('MENTOR_NOT_FOUND');

            await Transaction.create([{
                user: mentor._id,
                session: booking._id,
                kind: 'earned',
                amount: booking.credits,
                description: `Taught ${booking.subtopic}`,
                balanceAfter: mentor.credits
            }], { session: dbSession });

            await notify(
                booking.learner,
                `${booking.subtopic} session completed. You can now leave feedback.`,
                'feedback',
                dbSession
            );

            await notify(
                mentor._id,
                `Your ${booking.subtopic} session was marked as completed. You earned ${booking.credits} credits.`,
                'session_completed',
                dbSession
            );
        });

        res.json({
            message: 'Session completed. Mentor earned credits.'
        });
    } catch (error) {
        if (error.message === 'CANNOT_COMPLETE') {
            return res.status(400).json({
                message: 'Only your accepted sessions can be completed. This session may already be completed.'
            });
        }
        if (error.message === 'MENTOR_NOT_FOUND') {
            return res.status(404).json({ message: 'Mentor account not found.' });
        }
        next(error);
    } finally {
        await dbSession.endSession();
    }
});

// POST /api/sessions/:id/feedback - each participant may submit one feedback entry
router.post('/:id/feedback', async (req, res, next) => {
    const dbSession = await mongoose.startSession();

    try {
        const rating = Number(req.body.rating);
        const comment = String(req.body.comment || '').trim();

        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            return res.status(400).json({
                message: 'Rating must be between 1 and 5.'
            });
        }

        if (comment.length > 500) {
            return res.status(400).json({
                message: 'Feedback cannot exceed 500 characters.'
            });
        }

        await dbSession.withTransaction(async () => {
            const booking = await Session.findOne({
                _id: req.params.id,
                status: 'completed',
                $or: [
                    { learner: req.user._id },
                    { mentor: req.user._id }
                ]
            }).session(dbSession);

            if (!booking) throw new Error('FEEDBACK_UNAVAILABLE');

            const recipient = String(booking.learner) === String(req.user._id)
                ? booking.mentor
                : booking.learner;

            await Feedback.create([{
                session: booking._id,
                from: req.user._id,
                to: recipient,
                rating,
                comment
            }], { session: dbSession });

            // Only learner-to-mentor ratings contribute to the mentor's public rating.
            if (String(recipient) === String(booking.mentor)) {
                const result = await Feedback.aggregate([
                    { $match: { to: booking.mentor } },
                    {
                        $group: {
                            _id: null,
                            average: { $avg: '$rating' }
                        }
                    }
                ]).session(dbSession);

                await User.findByIdAndUpdate(
                    booking.mentor,
                    { $set: { rating: result[0]?.average || 5 } },
                    { session: dbSession }
                );
            }

            await notify(
                recipient,
                'You received new session feedback.',
                'feedback',
                dbSession
            );
        });

        res.json({
            message: 'Feedback submitted successfully. Thank you!'
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                message: 'You already submitted feedback for this session.'
            });
        }
        if (error.message === 'FEEDBACK_UNAVAILABLE') {
            return res.status(400).json({
                message: 'Feedback is available only to participants after session completion.'
            });
        }
        next(error);
    } finally {
        await dbSession.endSession();
    }
});

module.exports = router;
