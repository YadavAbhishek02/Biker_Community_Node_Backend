const pool = require('../models/db');
const catchAsync = require('../utils/catchAsync');
const notificationService = require('../utils/notificationService');

exports.getMessages = catchAsync(async (req, res) => {
    const { eventId } = req.params;

    // 1. Verify user is a participant or admin
    if (req.user.role !== 'admin') {
        const participantCheck = await pool.query(
            "SELECT 1 FROM event_participants WHERE event_id = $1 AND user_id = $2",
            [eventId, req.user.id]
        );
        if (participantCheck.rows.length === 0) {
            return res.status(403).json({ 
                status: 'error', 
                message: "Access denied. You must join the ride to see messages." 
            });
        }
    }

    // 2. Fetch messages
    const result = await pool.query(`
        SELECT m.*, u.name as user_name, u.role as user_role
        FROM messages m
        JOIN users u ON m.user_id = u.id
        WHERE m.event_id = $1
        ORDER BY m.created_at ASC
    `, [eventId]);

    res.json({ status: 'success', data: result.rows });
});

exports.sendMessage = catchAsync(async (req, res) => {
    const { eventId } = req.params;
    const { content } = req.body;

    if (!content) {
        return res.status(400).json({ status: 'error', message: "Content is required" });
    }

    // 1. Verify user is a participant or admin
    if (req.user.role !== 'admin') {
        const participantCheck = await pool.query(
            "SELECT 1 FROM event_participants WHERE event_id = $1 AND user_id = $2",
            [eventId, req.user.id]
        );
        if (participantCheck.rows.length === 0) {
            return res.status(403).json({ 
                status: 'error', 
                message: "Access denied. You must join the ride to send messages." 
            });
        }
    }

    // 2. Save message
    const result = await pool.query(
        "INSERT INTO messages (event_id, user_id, content) VALUES ($1, $2, $3) RETURNING *",
        [eventId, req.user.id, content]
    );

    // Fetch user info for response
    const message = {
        ...result.rows[0],
        user_name: req.user.name,
        user_role: req.user.role
    };

    // 3. Send Notifications to other participants
    // Fetch event title for notification
    const eventResult = await pool.query("SELECT title FROM events WHERE id = $1", [eventId]);
    const eventTitle = eventResult.rows[0]?.title || 'Ride Group';

    notificationService.sendNotificationToEventParticipants(
        eventId,
        {
            title: `${eventTitle}: ${req.user.name}`,
            body: content.length > 50 ? content.substring(0, 50) + '...' : content,
            data: {
                type: 'chat',
                eventId: eventId
            }
        },
        req.user.id // Skip the sender
    );

    res.status(201).json({ status: 'success', data: message });
});
