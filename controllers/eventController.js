const pool = require('../models/db');
const catchAsync = require('../utils/catchAsync');
const notificationService = require('../utils/notificationService');

exports.getEvents = catchAsync(async (req, res) => {
    // 1. Fetch all events
    const eventsResult = await pool.query("SELECT * FROM events ORDER BY date ASC");
    const events = eventsResult.rows;

    // 2. Fetch all participants WITH user details
    const participantsResult = await pool.query(`
        SELECT ep.event_id, u.id, u.name, u.bike_model as "bikeModel"
        FROM event_participants ep
        JOIN users u ON ep.user_id = u.id
    `);
    const participants = participantsResult.rows;

    // 3. Attach full participant objects to events
    const eventsWithParticipants = events.map(event => {
        return {
            ...event,
            // Convert database snake_case to camelCase for the frontend
            meetupLocation: event.meetup_location,
            createdBy: event.created_by,
            participants: participants
                .filter(p => p.event_id === event.id)
                .map(p => ({
                    id: p.id,
                    name: p.name,
                    bikeModel: p.bikeModel
                }))
        };
    });

    res.json({ status: 'success', data: eventsWithParticipants });
});

exports.createEvent = catchAsync(async (req, res) => {
    if (req.user.role !== "admin") {
        return res.status(403).json({ status: 'error', message: "Access denied. Admin only." });
    }

    const { title, description, date, meetupLocation, latitude, longitude } = req.body;

    const result = await pool.query(
        `INSERT INTO events (title, description, date, meetup_location, latitude, longitude, created_by)
         VALUES($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [title, description, date, meetupLocation, latitude || 0, longitude || 0, req.user.id]
    );

    const newEvent = result.rows[0];

    // Notify ALL users about the new ride (fire-and-forget)
    notificationService.sendNotificationToAllUsers(
        {
            title: '🏍️ New Ride Posted!',
            body: `${newEvent.title} — ${newEvent.meetup_location}. Tap to join!`,
            data: { type: 'new_ride', eventId: newEvent.id }
        },
        req.user.id // skip the admin who created it
    );

    res.status(201).json({ 
        status: 'success', 
        data: { ...newEvent, meetupLocation: newEvent.meetup_location, participants: [] } 
    });
});

exports.joinEvent = catchAsync(async (req, res) => {
    await pool.query(
        "INSERT INTO event_participants(event_id, user_id) VALUES($1, $2) ON CONFLICT DO NOTHING",
        [req.params.id, req.user.id]
    );

    // Notify the ride creator that someone joined
    const eventResult = await pool.query(
        "SELECT title, created_by FROM events WHERE id = $1",
        [req.params.id]
    );
    const event = eventResult.rows[0];
    if (event && event.created_by && event.created_by !== req.user.id) {
        notificationService.sendNotificationToUser(
            event.created_by,
            {
                title: '🙌 New Rider Joined!',
                body: `${req.user.name} has joined your ride: ${event.title}`,
                data: { type: 'rider_joined', eventId: req.params.id }
            }
        );
    }

    res.json({ status: 'success', message: "Joined successfully" });
});

exports.leaveEvent = catchAsync(async (req, res) => {
    await pool.query(
        "DELETE FROM event_participants WHERE event_id=$1 AND user_id=$2",
        [req.params.id, req.user.id]
    );
    res.json({ status: 'success', message: "Left successfully" });
});

exports.removeRider = catchAsync(async (req, res) => {
    // 1. Check if requester is admin
    if (req.user.role !== 'admin') {
        return res.status(403).json({ 
            status: 'error', 
            message: "Access denied. Only admins can remove riders." 
        });
    }

    const { id: eventId, userId } = req.params;

    // 2. Remove from event_participants
    await pool.query(
        "DELETE FROM event_participants WHERE event_id = $1 AND user_id = $2",
        [eventId, userId]
    );

    res.json({ status: 'success', message: "Rider removed successfully" });
});
