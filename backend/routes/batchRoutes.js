const express = require('express');
const router = express.Router();

const batchController = require('../controllers/batchController');
const verifyToken = require('../middleware/authMiddleware');
const { permit } = require('../middleware/rbacMiddleware');

router.get('/', verifyToken, batchController.getBatches);
router.get('/:id', verifyToken, batchController.getBatchById);
router.post('/', verifyToken, permit('vendor','admin'), batchController.createBatch);
router.post('/add', verifyToken, permit('vendor','admin'), batchController.createBatch);
router.put('/:id', verifyToken, permit('vendor','admin'), batchController.updateBatch);
router.put('/update/:id', verifyToken, permit('vendor','admin'), batchController.updateBatch);
router.delete('/:id', verifyToken, permit('vendor','admin'), batchController.deleteBatch);
router.delete('/delete/:id', verifyToken, permit('vendor','admin'), batchController.deleteBatch);

module.exports = router;
