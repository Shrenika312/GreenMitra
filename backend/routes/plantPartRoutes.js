const express = require("express");
const router = express.Router();

const plantPartController = require("../controllers/plantPartController");
const verifyToken = require("../middleware/authMiddleware");
const { permit } = require("../middleware/rbacMiddleware");

// Public endpoints
router.get("/plant/:plantId", plantPartController.getPlantParts);
router.get("/scientific/:scientificName", plantPartController.getPlantPartsByScientificName);
router.get("/:id", plantPartController.getPlantPartById);

// Protected endpoints (admin/vendor)
router.post("/plant/:plantId", verifyToken, permit("admin", "vendor"), plantPartController.addPlantPart);
router.put("/:id", verifyToken, permit("admin", "vendor"), plantPartController.updatePlantPart);
router.delete("/:id", verifyToken, permit("admin", "vendor"), plantPartController.deletePlantPart);

module.exports = router;