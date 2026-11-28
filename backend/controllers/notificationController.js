const db = require("../config/db");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess, sendError } = require("../utils/response");
const { normalizeRole } = require("../middleware/rbacMiddleware");

exports.getNotifications = asyncHandler(async (req, res) => {
  const [rows] = await db.promise().query(
    "SELECT * FROM notifications WHERE user_id IS NULL OR user_id = ? ORDER BY created_at DESC",
    [req.userId]
  );
  return sendSuccess(res, "Notifications fetched successfully", rows);
});

exports.markRead = asyncHandler(async (req, res) => {
  await db.promise().query("UPDATE notifications SET is_read = 1 WHERE id = ? AND (user_id IS NULL OR user_id = ?)", [req.params.id, req.userId]);
  return sendSuccess(res, "Notification marked as read");
});

/*
 * DELETE /api/notifications/:id
 * Owner or admin may delete a notification.
 */
exports.deleteNotification = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const role = normalizeRole(req.userRole);

  const [rows] = await db.promise().query(
    "SELECT id, user_id FROM notifications WHERE id = ?",
    [id]
  );

  if (!rows.length) {
    return sendError(res, "Notification not found", 404);
  }

  const notification = rows[0];

  // Admin can delete any notification; otherwise must be the owner.
  if (role !== "admin" && Number(notification.user_id) !== Number(req.userId)) {
    return sendError(res, "Unauthorized", 403);
  }

  await db.promise().query("DELETE FROM notifications WHERE id = ?", [id]);
  return sendSuccess(res, "Notification deleted successfully");
});
