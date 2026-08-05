const express = require('express');
const router = express.Router();
const deviceController = require('../controllers/deviceController');
const authMiddleware = require('../middleware/authMiddleware');
const asyncHandler = require('../utils/asyncHandler');

router.use(authMiddleware);

router.get('/', asyncHandler(deviceController.listDevices));
router.get('/validate', asyncHandler(deviceController.validateDeviceToken));
router.post('/trust', asyncHandler(deviceController.trustCurrentDevice));
router.delete('/:id', asyncHandler(deviceController.revokeDevice));
router.post('/:id/biometric', asyncHandler(deviceController.enrollBiometric));

module.exports = router;
