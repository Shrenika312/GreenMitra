const express = require("express");
const router = express.Router();
const aiController = require("../controllers/aiController");
const verifyToken = require("../middleware/authMiddleware");
const { permit } = require("../middleware/rbacMiddleware");

// AI verification can work without login for demo/mock service access.
router.post("/verify", aiController.verifyPlant);
router.post("/disease", aiController.detectDisease);
router.post("/identify", aiController.identifyPlant);
router.post("/recommend", aiController.recommendPlants);
router.post("/chat", aiController.chatbot);
router.post("/description", aiController.generateDescription);
// Data-revealing endpoints require authentication.
router.post("/traceability-summary", verifyToken, aiController.traceabilitySummary);
router.get("/traceability-summary/:batchId", verifyToken, aiController.traceabilitySummary);
router.get("/vendor-assistant", verifyToken, permit("vendor", "admin"), aiController.vendorAssistant);
router.get("/customer-recommendation", verifyToken, aiController.customerRecommendation);
router.get("/qr-assistant/:batchId", verifyToken, aiController.qrAssistant);
router.post("/image-quality", verifyToken, aiController.imageQuality);

module.exports = router;