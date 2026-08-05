const express = require('express');
const router = express.Router();
const reportController = require('../controllers/reportController');
const authMiddleware = require('../middleware/authMiddleware');
const asyncHandler = require('../utils/asyncHandler');

router.use(authMiddleware);

router.get('/overview', asyncHandler(reportController.overview));
router.get('/download', asyncHandler(reportController.download));

module.exports = router;
