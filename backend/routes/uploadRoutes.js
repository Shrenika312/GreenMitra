const express = require("express");
const router = express.Router();

const uploadController = require("../controllers/uploadController");
const verifyToken = require("../middleware/authMiddleware");
const { permit } = require("../middleware/rbacMiddleware");

router.post("/image", verifyToken, permit("admin", "vendor"), uploadController.uploadImage);
router.post("/model", verifyToken, permit("admin", "vendor"), uploadController.uploadModel);

module.exports = router;
