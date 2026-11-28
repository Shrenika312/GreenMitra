const db = require("../config/db");
const { generateOrderQRCode } = require("../services/qrService");
const { findVendorForPlant, getAvailableVendors, assignVendorToOrder } = require("../services/vendorAssignmentService");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess, sendError } = require("../utils/response");
const { normalizeRole } = require("../middleware/rbacMiddleware");

const validOrderStatuses = ["pending", "processing", "completed", "cancelled", "verified", "approved", "dispatched", "delivered"];

// Map order statuses to traceability stage names
const ORDER_TRACE_STAGES = {
  approved: { stage: "Order Approved", note: "Order approved by vendor — processing started", location: "Vendor facility" },
  processing: { stage: "Processing", note: "Order is being processed", location: "Vendor facility" },
  dispatched: { stage: "Dispatched", note: "Order dispatched for delivery", location: "In transit" },
  delivered: { stage: "Delivered", note: "Order delivered successfully", location: "Customer location" },
};

// Calculate estimated delivery based on latest trace stage
const calculateEstimatedDelivery = (latestStage) => {
  if (!latestStage) return null;
  const stage = latestStage.toLowerCase();
  if (stage.includes("delivered")) return new Date();
  if (stage.includes("dispatch")) return new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  if (stage.includes("processing")) return new Date(Date.now() + 4 * 24 * 60 * 60 * 1000);
  if (stage.includes("approved")) return new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
  if (stage.includes("order placed")) return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return null;
};


exports.createOrder = asyncHandler(async (req, res) => {
  const user_id = req.userId;
  const { plant_id, plant_name, quantity = 1, batch_id = null } = req.body;

  if (!plant_id && !plant_name) return sendError(res, "plant_id or plant_name is required", 400);
  if (!Number.isInteger(Number(quantity)) || Number(quantity) <= 0) return sendError(res, "Quantity must be at least 1", 400);

  let resolvedPlantId = plant_id;
  if (!resolvedPlantId) {
    const [plants] = await db.promise().query("SELECT id FROM plants WHERE name = ? OR plant_name = ? LIMIT 1", [plant_name, plant_name]);
    if (!plants.length) return sendError(res, "Plant not found", 400);
    resolvedPlantId = plants[0].id;
  }

  const [plantRows] = await db.promise().query("SELECT price, vendor_id, category, name FROM plants WHERE id = ?", [resolvedPlantId]);
  if (!plantRows.length) return sendError(res, "Plant not found", 400);

  const totalAmount = Number(plantRows[0].price || 0) * Number(quantity);

  // Determine the vendor for this order BEFORE inserting so it is always stored on the order
  let vendorId = plantRows[0].vendor_id;
  if (!vendorId) {
    vendorId = await findVendorForPlant(resolvedPlantId, plantRows[0].category);
    // Assign the plant to this vendor so future orders route to them
    await db.promise().query("UPDATE plants SET vendor_id = ? WHERE id = ?", [vendorId, resolvedPlantId]);
  }

  const [result] = await db.promise().query(
    "INSERT INTO orders (user_id, plant_id, quantity, batch_id, total_amount, vendor_id) VALUES (?, ?, ?, ?, ?, ?)",
    [user_id, resolvedPlantId, quantity, batch_id, totalAmount, vendorId]
  );

  const order = { id: result.insertId, user_id, plant_id: resolvedPlantId, batch_id };
  const qr_code = await generateOrderQRCode(order);
  await db.promise().query("UPDATE orders SET qr_code = ? WHERE id = ?", [qr_code, result.insertId]);

  // Create a batch for traceability tracking if none provided
  let newBatchId = batch_id;
  if (!newBatchId) {
    const batchCode = `ORDER-${result.insertId}-${Date.now()}`;
    const [batchResult] = await db.promise().query(
      "INSERT INTO batches (plant_id, vendor_id, batch_code, status) VALUES (?, ?, ?, 'verified')",
      [resolvedPlantId, vendorId, batchCode]
    );
    newBatchId = batchResult.insertId;
    await db.promise().query("UPDATE orders SET batch_id = ? WHERE id = ?", [newBatchId, result.insertId]);
  }

  // Add "Order Placed" trace log so user can track immediately
  await db.promise().query(
    "INSERT INTO traceability_logs (batch_id, stage, location, note) VALUES (?, ?, ?, ?)",
    [newBatchId, "Order Placed", null, "Order placed by customer — awaiting vendor approval"]
  );

  // Notify the vendor about the new order
  await db.promise().query(
    "INSERT INTO notifications (user_id, type, title, message) VALUES (?, ?, ?, ?)",
    [vendorId, "new_order", "New order received", `A new order #${result.insertId} has been placed for ${plantRows[0].name || 'your plant'}. Please review and approve.`]
  );

  return sendSuccess(res, "Order placed successfully", { order_id: result.insertId, qr_code, total_amount: totalAmount, batch_id: newBatchId, vendor_id: vendorId }, 201);
});

exports.getOrders = asyncHandler(async (req, res) => {
  const role = normalizeRole(req.userRole);
  const userId = req.userId;

  let sql = `SELECT o.*, p.name AS plant_name, p.scientific_name, u.name AS user_name, b.batch_code,
              v.name AS vendor_name, v.phone AS vendor_phone,
              (SELECT tl.stage FROM traceability_logs tl WHERE tl.batch_id = o.batch_id ORDER BY tl.recorded_at DESC LIMIT 1) AS latest_trace_stage,
              (SELECT tl.location FROM traceability_logs tl WHERE tl.batch_id = o.batch_id ORDER BY tl.recorded_at DESC LIMIT 1) AS latest_trace_location,
              (SELECT tl.note FROM traceability_logs tl WHERE tl.batch_id = o.batch_id ORDER BY tl.recorded_at DESC LIMIT 1) AS latest_trace_note,
              (SELECT tl.recorded_at FROM traceability_logs tl WHERE tl.batch_id = o.batch_id ORDER BY tl.recorded_at DESC LIMIT 1) AS latest_trace_time
             FROM orders o
             LEFT JOIN plants p ON o.plant_id = p.id
             LEFT JOIN users u ON o.user_id = u.id
             LEFT JOIN users v ON v.id = p.vendor_id
             LEFT JOIN batches b ON o.batch_id = b.id`;
  let params = [];

  if (role === "vendor") {
    sql += " WHERE o.vendor_id = ? OR b.vendor_id = ? OR p.vendor_id = ?";
    params = [userId, userId, userId];
  } else if (role === "customer") {
    sql += " WHERE o.user_id = ?";
    params = [userId];
  }

  sql += " ORDER BY o.placed_at DESC";
  const [rows] = await db.promise().query(sql, params);
  return sendSuccess(res, "Orders fetched successfully", rows);
});

exports.updateOrderStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!validOrderStatuses.includes(status)) return sendError(res, "Invalid order status", 400);

  const role = normalizeRole(req.userRole);
  const userId = req.userId;
  const orderId = req.params.id;

  const [orders] = await db.promise().query(
    `SELECT
      o.*,
      p.name AS plant_name,
      p.scientific_name,
      u.name AS user_name,
      b.batch_code,
      v.name AS vendor_name,
      v.phone AS vendor_phone,
      COALESCE(o.vendor_id, p.vendor_id) AS resolved_vendor_id
    FROM orders o
    LEFT JOIN plants p ON o.plant_id = p.id
    LEFT JOIN users u ON o.user_id = u.id
    LEFT JOIN users v ON v.id = COALESCE(o.vendor_id, p.vendor_id)
    LEFT JOIN batches b ON o.batch_id = b.id
    WHERE o.id = ?`,
    [orderId]
  );

  if (!orders.length) return sendError(res, "Order not found", 404);
  const order = orders[0];
  const orderVendorId = Number(order.resolved_vendor_id || order.vendor_id);

  // Authorization: only admin or the owning vendor may change status.
  if (role === "vendor" && orderVendorId !== Number(userId)) {
    return sendError(res, "Unauthorized", 403);
  }
  if (role !== "admin" && role !== "vendor") {
    return sendError(res, "Unauthorized", 403);
  }

  await db.promise().query("UPDATE orders SET status = ?, order_status = ? WHERE id = ?", [status, status, orderId]);
  await db.promise().query(
    "INSERT INTO notifications (user_id, type, title, message) VALUES (?, ?, ?, ?)",
    [order.user_id, "order_status_changed", "Order status changed", `Your order #${orderId} is now ${status}.`]
  );

  // Auto-create traceability log for delivery-related statuses
  if (ORDER_TRACE_STAGES[status]) {
    let batchId = order.batch_id;

    if (!batchId) {
      const batchCode = `ORDER-${orderId}-${Date.now()}`;
      let vId = orderVendorId;
      if (!vId) {
        const [admins] = await db.promise().query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
        vId = admins.length ? admins[0].id : 1;
      }
      const [batchResult] = await db.promise().query(
        "INSERT INTO batches (plant_id, vendor_id, batch_code, status) VALUES (?, ?, ?, 'verified')",
        [order.plant_id, vId, batchCode]
      );
      batchId = batchResult.insertId;
      await db.promise().query("UPDATE orders SET batch_id = ? WHERE id = ?", [batchId, orderId]);
    }

    await db.promise().query(
      "INSERT INTO traceability_logs (batch_id, stage, location, note) VALUES (?, ?, ?, ?)",
      [batchId, ORDER_TRACE_STAGES[status].stage, ORDER_TRACE_STAGES[status].location, ORDER_TRACE_STAGES[status].note]
    );
  }

  return sendSuccess(res, "Order status updated successfully");
});
// Fetch traceability timeline for a specific order
exports.getOrderTrace = asyncHandler(async (req, res) => {
  const orderId = req.params.id;
  const role = normalizeRole(req.userRole);
  const userId = req.userId;

  const [orders] = await db.promise().query(
    `SELECT o.*, p.name AS plant_name, p.scientific_name, p.image_url,
            COALESCE(o.vendor_id, p.vendor_id) AS vendor_id,
            u.name AS user_name, u.phone AS user_phone,
            v.name AS vendor_name, v.phone AS vendor_phone
     FROM orders o
     LEFT JOIN plants p ON o.plant_id = p.id
     LEFT JOIN users u ON o.user_id = u.id
     LEFT JOIN users v ON v.id = COALESCE(o.vendor_id, p.vendor_id)
     WHERE o.id = ?`,
    [orderId]
  );

  if (!orders.length) return sendError(res, "Order not found", 404);

  const order = orders[0];

  // Access control: vendors can view their own orders, customers their own
  if (role === "vendor" && Number(order.vendor_id) !== Number(userId)) {
    return sendError(res, "Unauthorized", 403);
  }
  if (role === "customer" && Number(order.user_id) !== Number(userId)) {
    return sendError(res, "Unauthorized", 403);
  }

  const batchId = order.batch_id;

  if (!batchId) {
    return sendSuccess(res, "No traceability data available yet", {
      order,
      timeline: [],
      current_location: null,
      estimated_delivery: null,
    });
  }

  // Get traceability timeline
  const [timeline] = await db.promise().query(
    "SELECT * FROM traceability_logs WHERE batch_id = ? ORDER BY recorded_at ASC",
    [batchId]
  );

  // Get batch info
  const [batches] = await db.promise().query("SELECT * FROM batches WHERE id = ?", [batchId]);

  // Calculate estimated delivery based on latest trace stage
  const latestStage = timeline.length ? timeline[timeline.length - 1].stage : null;
  const latestLog = timeline.length ? timeline[timeline.length - 1] : null;
  const estimatedDelivery = calculateEstimatedDelivery(latestStage);

  return sendSuccess(res, "Order traceability fetched successfully", {
    order,
    batch: batches[0] || null,
    timeline,
    current_location: latestLog ? latestLog.location : null,
    estimated_delivery: estimatedDelivery,
  });
});

// Get all available vendors for admin order assignment
exports.getVendors = asyncHandler(async (req, res) => {
  const vendors = await getAvailableVendors();
  return sendSuccess(res, "Vendors fetched successfully", vendors);
});

// Admin assigns a specific vendor to an order
exports.assignVendor = asyncHandler(async (req, res) => {
  const { vendor_id } = req.body;
  if (!vendor_id) return sendError(res, "vendor_id is required", 400);

  const result = await assignVendorToOrder(req.params.id, vendor_id);
  if (result.error) return sendError(res, result.error, result.status);

  return sendSuccess(res, `Order #${req.params.id} assigned to ${result.vendor.name}`, { vendor: result.vendor });
});
