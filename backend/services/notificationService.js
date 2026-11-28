/**
 * Database-backed notification helper for the Plant Store / Marketplace.
 *
 * Re-uses the existing `notifications` table and simply extends it with
 * `vendor_id` and `order_id` columns (added idempotently in db.js) so that
 * marketplace events can target users, vendors, and specific orders.
 */
const db = require("../config/db");

/**
 * Create a notification.
 * @param {Object} opts
 * @param {number} [opts.userId]   recipient user id (customers are users too)
 * @param {number} [opts.vendorId] vendor id (optional, explicit)
 * @param {number} [opts.orderId]  related order id
 * @param {string} opts.type       notification type (e.g. "order_placed")
 * @param {string} opts.title      short title
 * @param {string} opts.message    message body
 * @returns {Promise<number>} inserted notification id
 */
const createNotification = async ({ userId, vendorId, orderId, type, title, message }) => {
  if (!title && !message) return null;
  const [result] = await db.promise().query(
    `INSERT INTO notifications
       (user_id, vendor_id, order_id, type, title, message)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [userId || null, vendorId || null, orderId || null, type || null, title || "", message || ""]
  );
  return result.insertId;
};

module.exports = { createNotification };
