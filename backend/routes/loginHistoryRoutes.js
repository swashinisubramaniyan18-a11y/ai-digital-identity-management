const express = require('express');
const router = express.Router();
const loginHistoryController = require('../controllers/loginHistoryController');
const authMiddleware = require('../middleware/authMiddleware');
const asyncHandler = require('../utils/asyncHandler');

router.use(authMiddleware);

router.get('/', asyncHandler(loginHistoryController.getHistory));
router.get('/stats', asyncHandler(loginHistoryController.getStats));
router.get('/system-stats', asyncHandler(loginHistoryController.getSystemStats));

module.exports = router;
