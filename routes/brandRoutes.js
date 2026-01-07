const express = require('express');
const router = express.Router();
const brandController = require('../controllers/brandController');
const auth = require('../middleware/auth');

router.get('/', auth, brandController.getAllBrands);
router.post('/', auth, brandController.createBrand);
router.put('/:id', auth, brandController.updateBrand);
router.delete('/:id', auth, brandController.deleteBrand);
router.delete('/size/:sizeId', auth, brandController.deleteBrandSize);

module.exports = router;