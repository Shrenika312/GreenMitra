const db = require("../config/db");
const { generateBatchQRCode } = require("../services/qrService");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess, sendError } = require("../utils/response");
const { normalizeRole } = require("../middleware/rbacMiddleware");

const validBatchStatuses = ["raw", "verified", "packaged", "dispatched", "delivered"];

const assertBatchAccess = async (batchId, req) => {
  const [rows] = await db.promise().query("SELECT * FROM batches WHERE id = ?", [batchId]);
  if (!rows.length) return { error: "Batch not found", status: 404 };
  const role = normalizeRole(req.userRole);
  if (role === "admin") return { batch: rows[0] };
  if (role === "vendor" && Number(rows[0].vendor_id) === Number(req.userId)) return { batch: rows[0] };
  return { error: "Unauthorized", status: 403 };
};

exports.createBatch = asyncHandler(async (req, res) => {
  const vendor_id = normalizeRole(req.userRole) === "admin" && req.body.vendor_id ? req.body.vendor_id : req.userId;
  const {
    plant_id,
    batch_code,
    harvest_date = null,
    packaging_date = null,
    expiry_date = null,
    quantity_available = 0,
    quality_grade = "B",
    status = "verified",
  } = req.body;

  if (!plant_id || !batch_code) return sendError(res, "plant_id and batch_code are required", 400);
  if (!validBatchStatuses.includes(status)) return sendError(res, "Invalid batch status", 400);

  const [result] = await db.promise().query(
    `INSERT INTO batches
     (plant_id, vendor_id, batch_code, harvest_date, packaging_date, expiry_date, quantity_available, quality_grade, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [plant_id, vendor_id, batch_code, harvest_date, packaging_date, expiry_date, quantity_available, quality_grade, status]
  );

  const [batchRows] = await db.promise().query("SELECT * FROM batches WHERE id = ?", [result.insertId]);
  const qr_code = await generateBatchQRCode(batchRows[0]);
  await db.promise().query("UPDATE batches SET qr_code = ? WHERE id = ?", [qr_code, result.insertId]);
  await db.promise().query(
    "INSERT INTO notifications (user_id, type, title, message) VALUES (?, ?, ?, ?)",
    [vendor_id, "batch_created", "Batch created", `Batch ${batch_code} has been created.`]
  );

  return sendSuccess(res, "Batch created", { batch_id: result.insertId, qr_code }, 201);
});

exports.getBatches = asyncHandler(async (req, res) => {
  const role = normalizeRole(req.userRole);
  const userId = req.userId;

  let sql = `SELECT b.*, p.name AS plant_name, u.name AS vendor_name
             FROM batches b
             LEFT JOIN plants p ON b.plant_id = p.id
             LEFT JOIN users u ON b.vendor_id = u.id`;
  const params = [];

  if (role === "vendor") {
    sql += " WHERE b.vendor_id = ?";
    params.push(userId);
  }
  sql += " ORDER BY b.created_at DESC";

  const [rows] = await db.promise().query(sql, params);
  return sendSuccess(res, "Batches fetched successfully", rows);
});

exports.getBatchById = asyncHandler(async (req, res) => {
  const access = await assertBatchAccess(req.params.id, req);
  if (access.error) return sendError(res, access.error, access.status);
  const batch = access.batch;

  const [rows] = await db.promise().query(
    `SELECT b.*, p.name AS plant_name, p.scientific_name, p.medicinal_uses, u.name AS vendor_name
     FROM batches b
     LEFT JOIN plants p ON b.plant_id = p.id
     LEFT JOIN users u ON b.vendor_id = u.id
     WHERE b.id = ?`,
    [req.params.id]
  );
  if (!rows.length) return sendError(res, "Batch not found", 404);
  return sendSuccess(res, "Batch fetched successfully", rows[0]);
});

exports.updateBatch = asyncHandler(async (req, res) => {
  const access = await assertBatchAccess(req.params.id, req);
  if (access.error) return sendError(res, access.error, access.status);

  const updates = {
    harvest_date: req.body.harvest_date ?? access.batch.harvest_date,
    packaging_date: req.body.packaging_date ?? access.batch.packaging_date,
    expiry_date: req.body.expiry_date ?? access.batch.expiry_date,
    quantity_available: req.body.quantity_available ?? access.batch.quantity_available,
    status: req.body.status ?? access.batch.status,
    quality_grade: req.body.quality_grade ?? access.batch.quality_grade,
    qr_code: req.body.qr_code ?? access.batch.qr_code,
  };
  if (!validBatchStatuses.includes(updates.status)) return sendError(res, "Invalid batch status", 400);

  await db.promise().query(
    `UPDATE batches SET harvest_date = ?, packaging_date = ?, expiry_date = ?,
       quantity_available = ?, status = ?, quality_grade = ?, qr_code = ?
     WHERE id = ?`,
    [
      updates.harvest_date,
      updates.packaging_date,
      updates.expiry_date,
      updates.quantity_available,
      updates.status,
      updates.quality_grade,
      updates.qr_code,
      req.params.id,
    ]
  );

  return sendSuccess(res, "Batch updated");
});

exports.deleteBatch = asyncHandler(async (req, res) => {
  const access = await assertBatchAccess(req.params.id, req);
  if (access.error) return sendError(res, access.error, access.status);

  await db.promise().query("DELETE FROM batches WHERE id = ?", [req.params.id]);
  return sendSuccess(res, "Batch deleted");
});
