const express = require("express");
const router = express.Router();

const reviewController = require("../controllers/reviewController");
const verifyToken = require("../middleware/authMiddleware");

router.get("/plants/:plantId", reviewController.getPlantReviews);
router.post("/plants/:plantId", verifyToken, reviewController.upsertReview);

module.exports = router;
