const express = require("express");
const router = express.Router();

const plantController = require("../controllers/plantController");
const verifyToken = require("../middleware/authMiddleware");
const { permit } = require("../middleware/rbacMiddleware");

router.get("/", plantController.getPlants);
router.get("/search", plantController.searchPlants);
router.get("/vendor/:vendorId", plantController.getVendorPlants);
router.get("/:id", plantController.getPlantById);
router.post("/", verifyToken, permit("admin", "vendor"), plantController.addPlant);
router.post("/add", verifyToken, permit("admin", "vendor"), plantController.addPlant);
router.put("/:id", verifyToken, permit("admin", "vendor"), plantController.updatePlant);
router.put("/update/:id", verifyToken, permit("admin", "vendor"), plantController.updatePlant);
router.put("/:id/status", verifyToken, permit("admin"), plantController.updatePlantStatus);
router.delete("/:id", verifyToken, permit("admin", "vendor"), plantController.deletePlant);
router.delete("/delete/:id", verifyToken, permit("admin", "vendor"), plantController.deletePlant);

module.exports = router;
