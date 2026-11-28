const express = require("express");
const router = express.Router();

const notificationController = require("../controllers/notificationController");
const verifyToken = require("../middleware/authMiddleware");

router.get("/", verifyToken, notificationController.getNotifications);
router.put("/:id/read", verifyToken, notificationController.markRead);
router.delete("/:id", verifyToken, notificationController.deleteNotification);

module.exports = router;
