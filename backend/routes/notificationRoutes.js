const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notificationController');
const authMiddleware = require('../middleware/authMiddleware');
const asyncHandler = require('../utils/asyncHandler');

router.use(authMiddleware);

router.get('/', asyncHandler(notificationController.listNotifications));
router.post('/test', asyncHandler(notificationController.testChannels));

module.exports = router;
