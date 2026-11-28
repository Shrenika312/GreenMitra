const express = require("express");
const router = express.Router();

const dashboardController = require("../controllers/dashboardController");
const verifyToken = require("../middleware/authMiddleware");
const { permit } = require("../middleware/rbacMiddleware");

router.get("/vendor", verifyToken, permit("vendor", "admin"), dashboardController.vendorAnalytics);
router.get("/vendor/:vendorId", verifyToken, permit("vendor", "admin"), dashboardController.vendorAnalytics);
router.get("/admin", verifyToken, permit("admin"), dashboardController.adminAnalytics);

module.exports = router;
