const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const authMiddleware = require('../middleware/authMiddleware');
const { loginLimiter } = require('../middleware/rateLimiter');
const asyncHandler = require('../utils/asyncHandler');

router.post('/register', asyncHandler(authController.register));
router.post('/verify-registration', asyncHandler(authController.verifyRegistration));
router.post('/login', loginLimiter, asyncHandler(authController.login));
router.post('/verify-pin', asyncHandler(authController.verifyPin));
router.post('/verify-otp', asyncHandler(authController.verifyOtpLogin));
router.post('/verify-totp', asyncHandler(authController.verifyTotpLogin));
router.post('/verify-biometric', asyncHandler(authController.verifyBiometric));
router.post('/check-status', asyncHandler(authController.checkStatus));
router.post('/refresh', asyncHandler(authController.refresh));
router.post('/logout', authMiddleware, asyncHandler(authController.logout));
router.get('/me', authMiddleware, asyncHandler(authController.me));

module.exports = router;
