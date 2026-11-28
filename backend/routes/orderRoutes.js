const express = require("express");
const router = express.Router();

const orderController = require("../controllers/orderController");
const verifyToken = require("../middleware/authMiddleware");
const { permit } = require("../middleware/rbacMiddleware");

router.post("/", verifyToken, orderController.createOrder);
router.get("/", verifyToken, orderController.getOrders);
router.get("/vendors", verifyToken, permit("admin"), orderController.getVendors);
router.get("/:id/trace", verifyToken, orderController.getOrderTrace);
router.get("/:id", verifyToken, orderController.getOrderTrace);
router.put("/:id", verifyToken, permit("admin", "vendor"), orderController.updateOrderStatus);
router.put("/:id/vendor", verifyToken, permit("admin"), orderController.assignVendor);

module.exports = router;
