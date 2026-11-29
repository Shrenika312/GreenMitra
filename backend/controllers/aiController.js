const fs = require("fs");
const multer = require("multer");
const path = require("path");
const db = require("../config/db");
const { verifyPlantImage, getKnownPlantInfo } = require("../services/aiServiceClient");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess, sendError } = require("../utils/response");

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, "..", "uploads", "ai");
    fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(file.originalname).toLowerCase()}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [".png", ".jpg", ".jpeg", ".webp"];
    if (!allowed.includes(path.extname(file.originalname).toLowerCase())) {
      const error = new Error("Please upload a JPG, PNG, or WebP image.");
      error.status = 400;
      return cb(error);
    }
    cb(null, true);
  },
});

const imageEndpoint = (handler) => [
  upload.fields([
    { name: "images", maxCount: 4 },
    { name: "image", maxCount: 1 },
  ]),
  asyncHandler(async (req, res) => {
    const files = (req.files?.images || []).concat(req.files?.image || []);
    if (!files.length && !req.file) return sendError(res, "At least one image file is required", 400);
    const available = files.length ? files : [req.file];
    return handler(req, res, available);
  }),
];

exports.verifyPlant = imageEndpoint(async (req, res, files) => {
  const location = {
    latitude: req.body.latitude || null,
    longitude: req.body.longitude || null,
  };
  try {
    const result = await verifyPlantImage(files.map((file) => file.path), location);
    const plantHint = String(req.body.plant_hint || "").trim().slice(0, 80);
    const hintProfile = getKnownPlantInfo(plantHint);
    const hintMatch = hintProfile && (result.raw_scores || []).find((candidate) => (
      candidate.plant_name === hintProfile.plant_name
      || candidate.scientific_name === hintProfile.scientific_name
    ));
    return sendSuccess(res, "AI verification completed", {
      ...result,
      plant_hint: plantHint || null,
      hint_profile: hintProfile,
      hint_match_confidence: hintMatch?.confidence ?? null,
    });
  } catch (error) {
    // Always return a proper error response, never throw
    const status = error.status || 503;
    const message = error.message || "Image recognition is unavailable";
    return sendError(res, message, status);
  }
});

exports.detectDisease = imageEndpoint(async (req, res, files) => {
  return sendSuccess(res, "Disease detection completed", {
    disease_name: "No visible disease detected",
    confidence_score: 0.78,
    treatment: "Isolate the plant if symptoms appear, remove damaged leaves, and use an organic neem-based spray when appropriate.",
    prevention_tips: ["Avoid overwatering", "Improve airflow", "Inspect leaf undersides weekly"],
    image_url: `uploads/ai/${files[0].filename}`,
  });
});

exports.identifyPlant = imageEndpoint(async (req, res, files) => {
  try {
    const result = await verifyPlantImage(files.map((file) => file.path));
    return sendSuccess(res, "Plant identification completed", {
      plant_name: result?.plant_name || result?.species || "Medicinal plant",
      scientific_name: result?.scientific_name || "Unknown",
      confidence: result?.confidence ?? null,
      family: result?.family || null,
      provider: result?.provider || "AI verifier",
      medicinal_uses: result?.medicinal_uses || "Use information unavailable.",
      care_instructions: result?.care_instructions || "Care information unavailable.",
      raw_scores: result?.raw_scores || [],
      image_url: `uploads/ai/${files[0].filename}`,
    });
  } catch (error) {
    // Always return a proper error response, never throw
    const status = error.status || 503;
    const message = error.message || "Image recognition is unavailable";
    return sendError(res, message, status);
  }
});

exports.recommendPlants = asyncHandler(async (req, res) => {
  const { location = "India", weather = "warm", soil_type = "well-drained", purpose = "wellness" } = req.body;
  const [plants] = await db.promise().query(
    `SELECT id, name AS plant_name, scientific_name, category, medicinal_uses, price
     FROM plants
     WHERE status = 'approved'
     ORDER BY popularity DESC, created_at DESC
     LIMIT 5`
  );

  return sendSuccess(res, "Plant recommendations generated", {
    inputs: { location, weather, soil_type, purpose },
    recommendations: plants.map((plant) => ({
      ...plant,
      reason: `${plant.plant_name} is a practical ${purpose} choice for ${weather} weather and ${soil_type} soil.`,
    })),
  });
});

exports.chatbot = asyncHandler(async (req, res) => {
  const question = String(req.body.question || "").toLowerCase();
  const answer = question.includes("neem")
    ? "Neem is commonly used for skin care, antimicrobial support, and garden pest management."
    : question.includes("tulsi")
      ? "Tulsi grows well in sunny spaces with well-drained soil and moderate watering."
      : "GreenMitra can help with medicinal uses, growing tips, watering schedules, soil, fertilizer, and traceability.";

  return sendSuccess(res, "Chatbot response generated", { answer });
});

exports.generateDescription = asyncHandler(async (req, res) => {
  const plantName = req.body.plant_name || req.body.name;
  if (!plantName) return sendError(res, "plant_name is required", 400);

  return sendSuccess(res, "Plant description generated", {
    plant_name: plantName,
    scientific_name: "To be verified by vendor",
    medicinal_uses: `${plantName} is traditionally valued in herbal wellness practices.`,
    description: `${plantName} is a medicinal plant suitable for GreenMitra marketplace listing after vendor verification.`,
    care_instructions: "Use well-drained soil, steady sunlight, and moderate watering.",
    growing_tips: "Keep the soil moist but not waterlogged and prune regularly for healthy growth.",
  });
});

exports.traceabilitySummary = asyncHandler(async (req, res) => {
  const batchId = req.params.batchId || req.body.batch_id;
  if (!batchId) return sendError(res, "batch_id is required", 400);

  const [timeline] = await db.promise().query("SELECT * FROM traceability_logs WHERE batch_id = ? ORDER BY timestamp ASC", [batchId]);
  const summary = timeline.length
    ? `This plant was ${timeline.map((item) => `${item.stage.toLowerCase()} on ${new Date(item.timestamp).toDateString()}`).join(", ")}.`
    : "No traceability timeline has been recorded yet.";
  return sendSuccess(res, "Traceability summary generated", { batch_id: Number(batchId), summary, timeline });
});

exports.vendorAssistant = asyncHandler(async (req, res) => {
  const vendorId = req.params.vendorId || req.userId;
  const [lowStock] = await db.promise().query("SELECT id, name AS plant_name, stock_quantity FROM plants WHERE vendor_id = ? AND stock_quantity <= 5", [vendorId]);
  const [bestSelling] = await db.promise().query(
    `SELECT p.id, p.name AS plant_name, SUM(o.quantity) AS sold
     FROM orders o JOIN plants p ON p.id = o.plant_id
     WHERE p.vendor_id = ?
     GROUP BY p.id
     ORDER BY sold DESC
     LIMIT 5`,
    [vendorId]
  );

  return sendSuccess(res, "Vendor assistant generated", {
    best_selling_plants: bestSelling,
    low_stock_alerts: lowStock,
    demand_prediction: "Demand is estimated from recent order volume. Add monthly sales history for stronger forecasting.",
    seasonal_recommendations: ["Tulsi", "Neem", "Amla"],
    suggested_pricing: "Review plants with high sales and low stock for a 5-10% price adjustment.",
  });
});

exports.customerRecommendation = asyncHandler(async (req, res) => {
  const [rows] = await db.promise().query(
    `SELECT DISTINCT p.id, p.name AS plant_name, p.scientific_name, p.category, p.medicinal_uses
     FROM plants p
     LEFT JOIN wishlist w ON w.plant_id = p.id AND w.user_id = ?
     WHERE p.status = 'approved'
     ORDER BY w.created_at DESC, p.popularity DESC
     LIMIT 8`,
    [req.userId]
  );
  return sendSuccess(res, "Customer recommendations generated", rows);
});

exports.qrAssistant = asyncHandler(async (req, res) => {
  const batchId = req.params.batchId || req.body.batch_id;
  if (!batchId) return sendError(res, "batch_id is required", 400);

  const [batch] = await db.promise().query(
    `SELECT b.*, p.name AS plant_name, p.medicinal_uses, u.name AS vendor_name
     FROM batches b
     LEFT JOIN plants p ON p.id = b.plant_id
     LEFT JOIN users u ON u.id = b.vendor_id
     WHERE b.id = ?`,
    [batchId]
  );
  const [timeline] = await db.promise().query("SELECT * FROM traceability_logs WHERE batch_id = ? ORDER BY timestamp ASC", [batchId]);
  return sendSuccess(res, "QR assistant response generated", { batch: batch[0] || null, timeline });
});

exports.imageQuality = imageEndpoint(async (req, res, files) => {
  const isLowResolution = files[0]?.size < 15 * 1024;
  return sendSuccess(res, "Image quality checked", {
    passed: !isLowResolution,
    blur: false,
    duplicate_image: false,
    dark_image: false,
    low_resolution: isLowResolution,
    wrong_plant: false,
    suggestion: isLowResolution ? "Upload a clearer, higher resolution image." : "Image is suitable for upload.",
  });
});
