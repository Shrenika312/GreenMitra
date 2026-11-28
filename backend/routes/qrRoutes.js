const express = require("express");
const router = express.Router();

const qrController = require("../controllers/qrController");

router.get("/batch/:batchId", qrController.getBatchQrDetails);

module.exports = router;
