const admin = require('firebase-admin');
const pool = require('../models/db');

const path = require('path');

// Initialize Firebase Admin (requires service account key)
try {
    const serviceAccountPath = path.join(__dirname, '..', 'serviceAccountKey.json');
    const serviceAccount = require(serviceAccountPath);
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });
    console.log('Firebase Admin initialized successfully');
} catch (error) {
    console.warn('Firebase Admin could not be initialized. Please ensure serviceAccountKey.json exists in the root folder.');
    console.warn('Error:', error.message);
}

/**
 * Send a push notification to a specific user
 * @param {string} userId - The ID of the user to notify
 * @param {object} notification - { title, body, data }
 */
exports.sendNotificationToUser = async (userId, { title, body, data }) => {
    try {
        // 1. Get user's FCM token from DB
        const result = await pool.query('SELECT fcm_token FROM users WHERE id = $1', [userId]);
        const fcmToken = result.rows[0]?.fcm_token;

        if (!fcmToken) {
            console.log(`No FCM token found for user ${userId}`);
            return;
        }

        // 2. Construct message
        const message = {
            notification: {
                title,
                body,
            },
            data: data || {},
            token: fcmToken,
        };

        // 3. Send message
        const response = await admin.messaging().send(message);
        console.log('Successfully sent message:', response);
        return response;
    } catch (error) {
        console.error('Error sending notification:', error);
    }
};

/**
 * Send a notification to all participants of an event
 * @param {string} eventId - The ID of the event
 * @param {object} notification - { title, body, data }
 */
exports.sendNotificationToEventParticipants = async (eventId, { title, body, data }, skipUserId = null) => {
    try {
        // 1. Get all participants' FCM tokens
        const query = `
            SELECT u.fcm_token 
            FROM users u
            JOIN event_participants ep ON u.id = ep.user_id
            WHERE ep.event_id = $1 AND u.fcm_token IS NOT NULL
            ${skipUserId ? 'AND u.id != $2' : ''}
        `;
        const params = skipUserId ? [eventId, skipUserId] : [eventId];
        const result = await pool.query(query, params);
        
        const tokens = result.rows.map(r => r.fcm_token);

        if (tokens.length === 0) return;

        // 2. Send multicast message
        const message = {
            notification: { title, body },
            data: data || {},
            tokens: tokens,
        };

        const response = await admin.messaging().sendEachForMulticast(message);
        console.log(`${response.successCount} messages were sent successfully`);
        return response;
    } catch (error) {
        console.error('Error sending multicast notification:', error);
    }
};

/**
 * Send a notification to ALL users (e.g., when a new ride is created)
 * @param {object} notification - { title, body, data }
 * @param {string|null} skipUserId - Optional user ID to skip (e.g., the creator)
 */
exports.sendNotificationToAllUsers = async ({ title, body, data }, skipUserId = null) => {
    try {
        const query = `
            SELECT fcm_token FROM users
            WHERE fcm_token IS NOT NULL
            ${skipUserId ? 'AND id != $1' : ''}
        `;
        const params = skipUserId ? [skipUserId] : [];
        const result = await pool.query(query, params);

        const tokens = result.rows.map(r => r.fcm_token);
        if (tokens.length === 0) {
            console.log('No FCM tokens found for any users. No notifications sent.');
            return;
        }

        const message = {
            notification: { title, body },
            data: data || {},
            tokens: tokens,
        };

        const response = await admin.messaging().sendEachForMulticast(message);
        console.log(`[New Ride] ${response.successCount}/${tokens.length} notifications sent successfully`);
        return response;
    } catch (error) {
        console.error('Error sending broadcast notification:', error);
    }
};
