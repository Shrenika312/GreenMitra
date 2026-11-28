const express = require("express");
const router = express.Router();

const traceController = require("../controllers/traceController");
const verifyToken = require("../middleware/authMiddleware");
const { permit } = require("../middleware/rbacMiddleware");

router.post("/", verifyToken, permit("admin", "vendor"), traceController.addTrace);
router.post("/add", verifyToken, permit("admin", "vendor"), traceController.addTrace);
router.get("/history/:batchId", traceController.getHistory);
router.get("/:batchId", verifyToken, traceController.getTrace);
router.put("/:id", verifyToken, permit("admin", "vendor"), traceController.updateTrace);
router.delete("/:id", verifyToken, permit("admin", "vendor"), traceController.deleteTrace);

module.exports = router;
