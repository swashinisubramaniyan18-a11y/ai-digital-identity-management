const express = require('express');
const router = express.Router();
const approvalController = require('../controllers/approvalController');
const authMiddleware = require('../middleware/authMiddleware');
const asyncHandler = require('../utils/asyncHandler');

router.use(authMiddleware);

router.get('/pending', asyncHandler(approvalController.listPending));
router.post('/:id/decide', asyncHandler(approvalController.decide));

module.exports = router;
