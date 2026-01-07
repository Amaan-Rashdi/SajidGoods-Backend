const express = require('express');
const router = express.Router();
const arrivalVoucherController = require('../controllers/arrivalVoucherController');
const auth = require('../middleware/auth');

router.get('/', auth, arrivalVoucherController.getAllVouchers);
router.get('/next-lot', auth, arrivalVoucherController.getNextLotNumber); // NEW
router.get('/:id', auth, arrivalVoucherController.getVoucherById);
router.post('/', auth, arrivalVoucherController.createVoucher);
router.put('/:id', auth, arrivalVoucherController.updateVoucher);
router.delete('/:id', auth, arrivalVoucherController.deleteVoucher);

module.exports = router;