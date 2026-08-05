const express = require('express');
const router = express.Router();
const alertController = require('../controllers/alertController');
const authMiddleware = require('../middleware/authMiddleware');
const asyncHandler = require('../utils/asyncHandler');

router.use(authMiddleware);

router.get('/', asyncHandler(alertController.listAlerts));
router.get('/unread-count', asyncHandler(alertController.getUnreadCount));
router.get('/system', asyncHandler(alertController.listSystem));
router.get('/stats', asyncHandler(alertController.getStats));
router.patch('/:id/read', asyncHandler(alertController.markRead));
router.post('/read-all', asyncHandler(alertController.markAllRead));

module.exports = router;
