const db = require("../config/db");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess, sendError } = require("../utils/response");

exports.addWishlist = asyncHandler(async (req, res) => {
  const plantId = req.body.plant_id || req.params.plantId;
  if (!plantId) return sendError(res, "plant_id is required", 400);

  await db.promise().query("INSERT IGNORE INTO wishlist (user_id, plant_id) VALUES (?, ?)", [req.userId, plantId]);
  return sendSuccess(res, "Plant added to wishlist", { plant_id: Number(plantId) }, 201);
});

exports.removeWishlist = asyncHandler(async (req, res) => {
  await db.promise().query("DELETE FROM wishlist WHERE user_id = ? AND plant_id = ?", [req.userId, req.params.plantId]);
  return sendSuccess(res, "Plant removed from wishlist");
});

exports.getWishlist = asyncHandler(async (req, res) => {
  const [rows] = await db.promise().query(
    `SELECT w.id AS wishlist_id, w.created_at AS wishlist_created_at, p.*
     FROM wishlist w
     JOIN plants p ON p.id = w.plant_id
     WHERE w.user_id = ?
     ORDER BY w.created_at DESC`,
    [req.userId]
  );
  return sendSuccess(res, "Wishlist fetched successfully", rows);
});
