const express = require("express");
const router = express.Router();

const storeController = require("../controllers/storeController");
const verifyToken = require("../middleware/authMiddleware");

// Public (no auth needed to browse the store)
router.get("/plants", storeController.getStorePlants);
router.get("/plants/:id", storeController.getStorePlantById);
router.get("/categories", storeController.getCategories);
router.get("/vendors", storeController.getStoreVendors);

module.exports = router;
