const express = require('express');
const router = express.Router();
const eventController = require('../controllers/eventController');
const authMiddleware = require('../middleware/authMiddleware');
const chatRoutes = require('./chatRoutes');

// Public route to get events
router.get('/', eventController.getEvents);

// Protected routes
router.use(authMiddleware);
router.post('/', eventController.createEvent);
router.post('/:id/join', eventController.joinEvent);
router.delete('/:id/leave', eventController.leaveEvent);

// Admin only: Remove a rider
router.delete('/:id/riders/:userId', eventController.removeRider);

// Nested chat routes
router.use('/:eventId/messages', chatRoutes);

module.exports = router;
