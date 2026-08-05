const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const authMiddleware = require('../middleware/authMiddleware');
const asyncHandler = require('../utils/asyncHandler');

router.use(authMiddleware);

router.get('/', asyncHandler(userController.listUsers));
router.patch('/:id/status', asyncHandler(userController.toggleAccountStatus));

module.exports = router;
