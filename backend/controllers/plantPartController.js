const db = require("../config/db");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess, sendError } = require("../utils/response");

exports.getPlantParts = asyncHandler(async (req, res) => {
  const { plantId } = req.params;
  const [rows] = await db.promise().query(
    "SELECT * FROM plant_parts WHERE plant_id = ? ORDER BY id ASC",
    [plantId]
  );
  return sendSuccess(res, "Plant parts fetched successfully", rows);
});

exports.getPlantPartsByScientificName = asyncHandler(async (req, res) => {
  const { scientificName } = req.params;
  const decodedName = decodeURIComponent(scientificName);
  
  // First, find the plant by scientific name
  const [plantRows] = await db.promise().query(
    "SELECT id FROM plants WHERE scientific_name = ? LIMIT 1",
    [decodedName]
  );
  
  if (!plantRows.length) {
    return sendSuccess(res, "No plant parts found", []);
  }
  
  // Then fetch plant parts for that plant
  const [rows] = await db.promise().query(
    "SELECT * FROM plant_parts WHERE plant_id = ? ORDER BY id ASC",
    [plantRows[0].id]
  );
  return sendSuccess(res, "Plant parts fetched successfully", rows);
});

exports.getPlantPartById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const [rows] = await db.promise().query(
    "SELECT * FROM plant_parts WHERE id = ?",
    [id]
  );
  if (!rows.length) return sendError(res, "Plant part not found", 404);
  return sendSuccess(res, "Plant part fetched successfully", rows[0]);
});

exports.addPlantPart = asyncHandler(async (req, res) => {
  const { plantId } = req.params;
  const { part_name, medicinal_uses, benefits, traditional_uses, preparation, safety_information, model_node_name } = req.body;

  if (!part_name) return sendError(res, "part_name is required", 400);

  const [result] = await db.promise().query(
    `INSERT INTO plant_parts
     (plant_id, part_name, medicinal_uses, benefits, traditional_uses, preparation, safety_information, model_node_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [plantId, part_name, medicinal_uses || null, benefits || null, traditional_uses || null, preparation || null, safety_information || null, model_node_name || null]
  );

  return sendSuccess(res, "Plant part added successfully", { id: result.insertId }, 201);
});

exports.updatePlantPart = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { part_name, medicinal_uses, benefits, traditional_uses, preparation, safety_information, model_node_name } = req.body;

  const [result] = await db.promise().query(
    `UPDATE plant_parts SET
       part_name = COALESCE(?, part_name),
       medicinal_uses = COALESCE(?, medicinal_uses),
       benefits = COALESCE(?, benefits),
       traditional_uses = COALESCE(?, traditional_uses),
       preparation = COALESCE(?, preparation),
       safety_information = COALESCE(?, safety_information),
       model_node_name = COALESCE(?, model_node_name)
     WHERE id = ?`,
    [part_name, medicinal_uses, benefits, traditional_uses, preparation, safety_information, model_node_name, id]
  );

  if (result.affectedRows === 0) return sendError(res, "Plant part not found", 404);
  return sendSuccess(res, "Plant part updated successfully");
});

exports.deletePlantPart = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const [result] = await db.promise().query("DELETE FROM plant_parts WHERE id = ?", [id]);
  if (result.affectedRows === 0) return sendError(res, "Plant part not found", 404);
  return sendSuccess(res, "Plant part deleted successfully");
});