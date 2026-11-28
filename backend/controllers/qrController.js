const db = require("../config/db");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess, sendError } = require("../utils/response");

exports.getBatchQrDetails = asyncHandler(async (req, res) => {
  const [batchRows] = await db.promise().query(
    `SELECT b.*, p.name AS plant_name, p.scientific_name, p.medicinal_uses, p.description,
            u.name AS vendor_name, u.email AS vendor_email
     FROM batches b
     LEFT JOIN plants p ON p.id = b.plant_id
     LEFT JOIN users u ON u.id = b.vendor_id
     WHERE b.id = ?`,
    [req.params.batchId]
  );
  if (!batchRows.length) return sendError(res, "Batch not found", 404);

  const [timeline] = await db.promise().query("SELECT * FROM traceability_logs WHERE batch_id = ? ORDER BY timestamp ASC", [req.params.batchId]);
  return sendSuccess(res, "QR details fetched successfully", {
    batch: batchRows[0],
    timeline,
    delivery_status: batchRows[0].status,
  });
});
