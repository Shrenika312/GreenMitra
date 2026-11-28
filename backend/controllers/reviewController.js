const db = require("../config/db");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess, sendError } = require("../utils/response");

exports.upsertReview = asyncHandler(async (req, res) => {
  const plantId = req.params.plantId || req.body.plant_id;
  const rating = Number(req.body.rating);
  const review = req.body.review || null;

  if (!plantId) return sendError(res, "plant_id is required", 400);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return sendError(res, "Rating must be between 1 and 5", 400);

  await db.promise().query(
    `INSERT INTO plant_reviews (user_id, plant_id, rating, review)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE rating = VALUES(rating), review = VALUES(review)`,
    [req.userId, plantId, rating, review]
  );
  return sendSuccess(res, "Review saved successfully");
});

exports.getPlantReviews = asyncHandler(async (req, res) => {
  const [reviews] = await db.promise().query(
    `SELECT r.*, u.name AS user_name
     FROM plant_reviews r
     LEFT JOIN users u ON u.id = r.user_id
     WHERE r.plant_id = ?
     ORDER BY r.created_at DESC`,
    [req.params.plantId]
  );
  const [ratingRows] = await db.promise().query(
    "SELECT COALESCE(AVG(rating), 0) AS average_rating, COUNT(*) AS total_reviews FROM plant_reviews WHERE plant_id = ?",
    [req.params.plantId]
  );
  return sendSuccess(res, "Reviews fetched successfully", {
    average_rating: Number(ratingRows[0].average_rating),
    total_reviews: ratingRows[0].total_reviews,
    reviews,
  });
});
