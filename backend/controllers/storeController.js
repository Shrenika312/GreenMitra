/**
 * Plant Store controllers.
 *
 * These endpoints serve the public "Plant Store" marketplace. They return
 * ONLY plants that are: uploaded by a vendor, approved by admin, in stock.
 *
 * This is intentionally separate from the legacy /api/plants browsing flow so
 * that the existing plant-management pages are not affected.
 */
const db = require("../config/db");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess, sendError } = require("../utils/response");

const escapeLike = (s) => String(s).replace(/[\\%_]/g, "\\$&");

const formatPlantForStore = (p) => ({
  id: p.id,
  name: p.name,
  plant_name: p.plant_name,
  scientific_name: p.scientific_name,
  description: p.description,
  medicinal_uses: p.medicinal_uses,
  benefits: p.benefits,
  category: p.category,
  family: p.family,
  price: Number(p.price),
  unit_price: Number(p.price),
  stock_quantity: Number(p.stock_quantity),
  seed_available: !!p.seed_available,
  image_url: p.image_url,
  status: p.status,
  popularity: Number(p.popularity),
  vendor: {
    id: p.vendor_id,
    name: p.vendor_name,
    phone: p.vendor_phone,
    email: p.vendor_email,
  },
  availability: Number(p.stock_quantity) > 0 ? "in_stock" : "out_of_stock",
  is_available: Number(p.stock_quantity) > 0,
});

/**
 * GET /api/store/plants
 * Browse marketplace plants with search, category, price, availability,
 * vendor, sorting and pagination filters.
 */
exports.getStorePlants = asyncHandler(async (req, res) => {
  const {
    search = "",
    category = "",
    vendor_id = "",
    minPrice,
    maxPrice,
    availability = "in_stock", // "in_stock" | "all"
    sort = "newest",
  } = req.query;

  const page = Math.max(parseInt(req.query.page || "1", 10), 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit || "12", 10), 1), 100);
  const offset = (page - 1) * limit;

  const where = ["p.status = 'approved'", "p.vendor_id IS NOT NULL"];
  const params = [];

  if (search) {
    const like = `%${escapeLike(search)}%`;
    where.push("(p.name LIKE ? OR p.plant_name LIKE ? OR p.scientific_name LIKE ? OR p.medicinal_uses LIKE ? OR p.description LIKE ?)");
    params.push(like, like, like, like, like);
  }
  if (category) {
    where.push("p.category = ?");
    params.push(category);
  }
  if (vendor_id) {
    where.push("p.vendor_id = ?");
    params.push(Number(vendor_id));
  }
  if (minPrice !== undefined && minPrice !== "") {
    where.push("p.price >= ?");
    params.push(Number(minPrice));
  }
  if (maxPrice !== undefined && maxPrice !== "") {
    where.push("p.price <= ?");
    params.push(Number(maxPrice));
  }
  if (availability === "in_stock") {
    where.push("p.stock_quantity > 0");
  }

  const orderBy = {
    newest: "p.created_at DESC",
    price_asc: "p.price ASC",
    price_desc: "p.price DESC",
    popularity: "p.popularity DESC, p.created_at DESC",
    alphabetical: "COALESCE(p.plant_name, p.name) ASC",
  }[sort] || "p.created_at DESC";

  const whereSql = `WHERE ${where.join(" AND ")}`;
  const [rows] = await db.promise().query(
    `SELECT p.*, v.name AS vendor_name, v.phone AS vendor_phone, v.email AS vendor_email,
            COUNT(r.id) AS review_count
     FROM plants p
     LEFT JOIN users v ON v.id = p.vendor_id
     LEFT JOIN plant_reviews r ON r.plant_id = p.id
     ${whereSql}
     GROUP BY p.id
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );

  const [countRows] = await db.promise().query(
    `SELECT COUNT(DISTINCT p.id) AS total
     FROM plants p
     LEFT JOIN users v ON v.id = p.vendor_id
     ${whereSql}`,
    params
  );

  const items = rows.map(formatPlantForStore);
  return sendSuccess(res, "Store plants fetched successfully", {
    items,
    pagination: {
      page,
      limit,
      total: countRows[0].total,
      pages: Math.ceil(countRows[0].total / limit),
    },
    filters: { search, category, vendor_id, availability, sort },
  });
});

/**
 * GET /api/store/plants/:id
 * Full plant detail (vendor info, stock) — only visible if approved + by a vendor.
 */
exports.getStorePlantById = asyncHandler(async (req, res) => {
  const [rows] = await db.promise().query(
    `SELECT p.*, v.name AS vendor_name, v.phone AS vendor_phone, v.email AS vendor_email
     FROM plants p
     LEFT JOIN users v ON v.id = p.vendor_id
     WHERE p.id = ? AND p.status = 'approved' AND p.vendor_id IS NOT NULL`,
    [req.params.id]
  );

  if (!rows.length) return sendError(res, "Plant not found", 404);

  const plant = rows[0];
  return sendSuccess(res, "Plant fetched successfully", {
    ...formatPlantForStore(plant),
    benefits: plant.benefits,
    habitat: plant.habitat,
    family: plant.family,
    seed_available: !!plant.seed_available,
    plant_parts: plant.plant_parts,
  });
});

/**
 * GET /api/store/categories
 * Distinct categories from approved, vendor-owned, in-stock plants.
 */
exports.getCategories = asyncHandler(async (req, res) => {
  const [rows] = await db.promise().query(
    `SELECT DISTINCT category FROM plants
     WHERE status = 'approved' AND vendor_id IS NOT NULL AND stock_quantity > 0 AND category IS NOT NULL
     ORDER BY category ASC`
  );
  return sendSuccess(res, "Categories fetched successfully", rows.map((r) => r.category));
});

/**
 * GET /api/store/vendors
 * Vendors that have approved, in-stock plants.
 */
exports.getStoreVendors = asyncHandler(async (req, res) => {
  const [rows] = await db.promise().query(
    `SELECT DISTINCT v.id, v.name, v.email, v.phone,
            (SELECT COUNT(*) FROM plants p2 WHERE p2.vendor_id = v.id AND p2.status = 'approved' AND p2.stock_quantity > 0) AS product_count
     FROM users v
     JOIN plants p ON p.vendor_id = v.id
     WHERE p.status = 'approved' AND p.stock_quantity > 0 AND v.role IN ('vendor','admin')
     ORDER BY product_count DESC, v.name ASC`
  );
  return sendSuccess(res, "Vendors fetched successfully", rows);
});

module.exports = {
  getStorePlants: exports.getStorePlants,
  getStorePlantById: exports.getStorePlantById,
  getCategories: exports.getCategories,
  getStoreVendors: exports.getStoreVendors,
};
