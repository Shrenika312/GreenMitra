const db = require("../config/db");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess, sendError } = require("../utils/response");

const countOne = async (sql, params = []) => {
  const [rows] = await db.promise().query(sql, params);
  return rows[0]?.count || 0;
};

const sumOne = async (sql, params = []) => {
  const [rows] = await db.promise().query(sql, params);
  return Number(rows[0]?.total || 0);
};

exports.vendorAnalytics = asyncHandler(async (req, res) => {
  const role = String(req.userRole || "").toLowerCase();
  // Vendors may only view their own analytics; admins may view any vendor.
  let vendorId = req.params.vendorId || req.userId;
  if (role === "vendor") vendorId = req.userId;
  if (role !== "admin" && role !== "vendor") return sendError(res, "Unauthorized", 403);

  const [monthlySales] = await db.promise().query(
    `SELECT
        DATE_FORMAT(o.placed_at, '%Y-%m') AS month,
        SUM(o.total_amount) AS revenue
     FROM orders o
     LEFT JOIN plants p ON p.id = o.plant_id
     WHERE
        (o.vendor_id = ? OR p.vendor_id = ?)
        AND o.order_status NOT IN ('rejected', 'cancelled')
     GROUP BY month
     ORDER BY month`,
    [vendorId, vendorId]
  );

  return sendSuccess(res, "Vendor analytics fetched successfully", {
    /* =====================================================
       TOTAL PLANTS
    ===================================================== */
    total_plants: await countOne(
      `SELECT COUNT(*) AS count
       FROM plants
       WHERE vendor_id = ?`,
      [vendorId]
    ),

    /* =====================================================
       TOTAL ORDERS
    ===================================================== */
    orders: await countOne(
      `SELECT COUNT(*) AS count
       FROM orders o
       LEFT JOIN plants p ON p.id = o.plant_id
       WHERE
          (o.vendor_id = ? OR p.vendor_id = ?)
          AND o.order_status NOT IN ('rejected', 'cancelled')`,
      [vendorId, vendorId]
    ),

    /* =====================================================
       REVENUE
    ===================================================== */
    revenue: await sumOne(
      `SELECT SUM(o.total_amount) AS total
       FROM orders o
       LEFT JOIN plants p ON p.id = o.plant_id
       WHERE
          (o.vendor_id = ? OR p.vendor_id = ?)
          AND o.order_status NOT IN ('rejected', 'cancelled')`,
      [vendorId, vendorId]
    ),

    /* =====================================================
       PENDING ORDER APPROVAL
       THIS IS THE IMPORTANT FIX
    ===================================================== */
    pending_approval: await countOne(
      `SELECT COUNT(*) AS count
       FROM orders o
       LEFT JOIN plants p ON p.id = o.plant_id
       WHERE
          (o.vendor_id = ? OR p.vendor_id = ?)
          AND o.order_status = 'pending_vendor_approval'`,
      [vendorId, vendorId]
    ),

    /* =====================================================
       SOLD PLANTS
    ===================================================== */
    sold_plants: await sumOne(
      `SELECT SUM(o.quantity) AS total
       FROM orders o
       LEFT JOIN plants p ON p.id = o.plant_id
       WHERE
          (o.vendor_id = ? OR p.vendor_id = ?)
          AND o.order_status = 'delivered'`,
      [vendorId, vendorId]
    ),

    /* =====================================================
       LOW STOCK
    ===================================================== */
    low_stock: await countOne(
      `SELECT COUNT(*) AS count
       FROM plants
       WHERE vendor_id = ?
         AND stock_quantity <= 5`,
      [vendorId]
    ),

    /* =====================================================
       MONTHLY SALES
    ===================================================== */
    monthly_sales: monthlySales,
  });
});

exports.adminAnalytics = asyncHandler(async (req, res) => {
  const [monthlySales] = await db.promise().query(
    `SELECT DATE_FORMAT(placed_at, '%Y-%m') AS month, SUM(total_amount) AS revenue
     FROM orders
     GROUP BY month
     ORDER BY month`
  );
  const [categoryStats] = await db.promise().query(
    "SELECT category, COUNT(*) AS total FROM plants GROUP BY category ORDER BY total DESC"
  );

  return sendSuccess(res, "Admin analytics fetched successfully", {
    total_users: await countOne("SELECT COUNT(*) AS count FROM users"),
    total_vendors: await countOne("SELECT COUNT(*) AS count FROM users WHERE role = 'vendor'"),
    total_plants: await countOne("SELECT COUNT(*) AS count FROM plants"),
    pending_plants: await countOne("SELECT COUNT(*) AS count FROM plants WHERE status = 'pending'"),
    orders: await countOne("SELECT COUNT(*) AS count FROM orders"),
    revenue: await sumOne("SELECT SUM(total_amount) AS total FROM orders"),
    monthly_sales: monthlySales,
    category_statistics: categoryStats,
  });
});
