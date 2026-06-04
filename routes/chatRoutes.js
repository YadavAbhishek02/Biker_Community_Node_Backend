const express = require('express');
const router = express.Router({ mergeParams: true });
const chatController = require('../controllers/chatController');
const authMiddleware = require('../middleware/authMiddleware');

router.use(authMiddleware);

router.get('/', chatController.getMessages);
router.post('/', chatController.sendMessage);

module.exports = router;
