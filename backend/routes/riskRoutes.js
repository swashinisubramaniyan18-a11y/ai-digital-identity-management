const express = require('express');
const router = express.Router();
const riskController = require('../controllers/riskController');
const authMiddleware = require('../middleware/authMiddleware');
const asyncHandler = require('../utils/asyncHandler');

router.use(authMiddleware);

router.get('/current', asyncHandler(riskController.getCurrentRisk));
router.get('/history', asyncHandler(riskController.getRiskHistory));
router.get('/all', asyncHandler(riskController.getAllRiskReports));

module.exports = router;
