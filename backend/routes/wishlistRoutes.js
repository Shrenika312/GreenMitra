const express = require("express");
const router = express.Router();

const wishlistController = require("../controllers/wishlistController");
const verifyToken = require("../middleware/authMiddleware");

router.get("/", verifyToken, wishlistController.getWishlist);
router.post("/", verifyToken, wishlistController.addWishlist);
router.post("/:plantId", verifyToken, wishlistController.addWishlist);
router.delete("/:plantId", verifyToken, wishlistController.removeWishlist);

module.exports = router;
