const express = require("express");
const router = express.Router();

const orderController = require("../controllers/marketplaceOrderController");
const verifyToken = require("../middleware/authMiddleware");
const { permit } = require("../middleware/rbacMiddleware");

// =====================
// User (customer) routes
// =====================
router.post("/orders", verifyToken, permit("customer", "admin", "vendor"), orderController.createOrder);
router.post("/checkout", verifyToken, permit("customer", "admin", "vendor"), orderController.checkout);
router.get("/orders/my-orders", verifyToken, permit("customer", "admin", "vendor"), orderController.getMyOrders);
router.get("/orders/:orderId", verifyToken, orderController.getOrderById);
router.post("/orders/:orderId/cancel", verifyToken, permit("customer", "admin"), orderController.cancelOrder);
router.get("/orders/:orderId/tracking", verifyToken, orderController.getOrderTracking);
router.post("/orders/:orderId/payment", verifyToken, permit("customer", "admin"), orderController.initiatePayment);
router.post("/orders/:orderId/verify-payment", verifyToken, permit("customer", "admin"), orderController.verifyPayment);

// =====================
// Vendor routes
// =====================
router.get("/vendor/orders", verifyToken, permit("vendor", "admin"), orderController.getVendorOrders);
router.put("/vendor/orders/:orderId/approve", verifyToken, permit("vendor", "admin"), orderController.approveOrder);
router.put("/vendor/orders/:orderId/reject", verifyToken, permit("vendor", "admin"), orderController.rejectOrder);
router.put("/vendor/orders/:orderId/status", verifyToken, permit("vendor", "admin"), orderController.updateVendorOrderStatus);
router.put("/vendor/orders/:orderId/tracking", verifyToken, permit("vendor", "admin"), orderController.updateVendorTracking);

// =====================
// Admin routes
// =====================
router.get("/admin/orders", verifyToken, permit("admin"), orderController.getAllOrders);
router.get("/admin/orders/:orderId", verifyToken, permit("admin"), orderController.getAdminOrderById);
router.put("/admin/orders/:orderId/status", verifyToken, permit("admin"), orderController.updateAdminOrderStatus);
router.put("/admin/orders/:orderId/tracking", verifyToken, permit("admin"), orderController.updateAdminTracking);

module.exports = router;
