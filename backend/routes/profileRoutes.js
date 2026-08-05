const express = require('express');
const router = express.Router();
const profileController = require('../controllers/profileController');
const authMiddleware = require('../middleware/authMiddleware');
const asyncHandler = require('../utils/asyncHandler');

router.use(authMiddleware);

router.get('/', asyncHandler(profileController.getProfile));
router.put('/', asyncHandler(profileController.updateProfile));
router.put('/password', asyncHandler(profileController.changePassword));
router.put('/pin', asyncHandler(profileController.setPin));
router.post('/totp/setup', asyncHandler(profileController.setupTotp));
router.post('/totp/verify', asyncHandler(profileController.confirmTotp));
router.delete('/totp', asyncHandler(profileController.disableTotp));
router.put('/notification-prefs', asyncHandler(profileController.updateNotificationPrefs));

module.exports = router;
