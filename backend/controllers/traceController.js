const db = require("../config/db");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess, sendError } = require("../utils/response");
const { normalizeRole } = require("../middleware/rbacMiddleware");

const assertTraceAccess = async (batchId, req) => {
  const [rows] = await db.promise().query("SELECT * FROM batches WHERE id = ?", [batchId]);
  if (!rows.length) return { error: "Batch not found", status: 404 };
  if (normalizeRole(req.userRole) === "vendor" && Number(rows[0].vendor_id) !== Number(req.userId)) {
    return { error: "Unauthorized", status: 403 };
  }
  return { batch: rows[0] };
};

exports.addTrace = asyncHandler(async (req, res) => {
  const { batch_id, stage, location = null, note = null, timestamp = null } = req.body;
  if (!batch_id || !stage) return sendError(res, "batch_id and stage are required", 400);

  const access = await assertTraceAccess(batch_id, req);
  if (access.error) return sendError(res, access.error, access.status);

  const [result] = await db.promise().query(
    "INSERT INTO traceability_logs (batch_id, stage, location, note, timestamp) VALUES (?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP))",
    [batch_id, stage, location, note, timestamp]
  );
  await db.promise().query(
    "INSERT INTO notifications (user_id, type, title, message) VALUES (?, ?, ?, ?)",
    [access.batch.vendor_id, "traceability_updated", "Traceability updated", `${stage} was added to batch ${access.batch.batch_code}.`]
  );

  return sendSuccess(res, "Stage added successfully", { id: result.insertId }, 201);
});

exports.getTrace = asyncHandler(async (req, res) => {
  const [rows] = await db.promise().query(
    "SELECT * FROM traceability_logs WHERE batch_id = ? ORDER BY timestamp ASC",
    [req.params.batchId || req.params.id]
  );
  return sendSuccess(res, "Traceability timeline fetched successfully", rows);
});

exports.updateTrace = asyncHandler(async (req, res) => {
  const [logs] = await db.promise().query("SELECT * FROM traceability_logs WHERE id = ?", [req.params.id]);
  if (!logs.length) return sendError(res, "Traceability log not found", 404);

  const access = await assertTraceAccess(logs[0].batch_id, req);
  if (access.error) return sendError(res, access.error, access.status);

  await db.promise().query(
    `UPDATE traceability_logs
     SET stage = COALESCE(?, stage), location = COALESCE(?, location), note = COALESCE(?, note), timestamp = COALESCE(?, timestamp)
     WHERE id = ?`,
    [req.body.stage, req.body.location, req.body.note, req.body.timestamp, req.params.id]
  );
  return sendSuccess(res, "Traceability log updated successfully");
});

exports.deleteTrace = asyncHandler(async (req, res) => {
  const [logs] = await db.promise().query("SELECT * FROM traceability_logs WHERE id = ?", [req.params.id]);
  if (!logs.length) return sendError(res, "Traceability log not found", 404);

  const access = await assertTraceAccess(logs[0].batch_id, req);
  if (access.error) return sendError(res, access.error, access.status);

  await db.promise().query("DELETE FROM traceability_logs WHERE id = ?", [req.params.id]);
  return sendSuccess(res, "Traceability log deleted successfully");
});

exports.getHistory = asyncHandler(async (req, res) => {
  const batchId = req.params.batchId || req.params.id;
  const [batchRows] = await db.promise().query(
    `SELECT b.*, p.name AS plant_name, p.medicinal_uses, u.name AS vendor_name
     FROM batches b
     LEFT JOIN plants p ON p.id = b.plant_id
     LEFT JOIN users u ON u.id = b.vendor_id
     WHERE b.id = ?`,
    [batchId]
  );
  if (!batchRows.length) return sendError(res, "Batch not found", 404);

  const [timeline] = await db.promise().query("SELECT * FROM traceability_logs WHERE batch_id = ? ORDER BY timestamp ASC", [batchId]);
  const summary = timeline.length
    ? `This plant was ${timeline.map((item) => `${item.stage.toLowerCase()} at ${item.location || "an unspecified location"} on ${new Date(item.timestamp).toDateString()}`).join(", ")}.`
    : "No traceability stages have been recorded for this batch yet.";

  return sendSuccess(res, "Batch history fetched successfully", {
    batch: batchRows[0],
    timeline,
    summary,
  });
});
