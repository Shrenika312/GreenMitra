const db = require("../config/db");

/**
 * Smart vendor assignment service.
 * Determines which vendor should receive an order for a given plant.
 *
 * Priority:
 * 1. Plant's assigned vendor (plants.vendor_id)
 * 2. Vendor who created a batch for this plant (batches.vendor_id)
 * 3. Vendor who sells plants in the same category
 * 4. Vendor with the most plants (most active)
 * 5. Any available vendor (round-robin by lowest order count)
 * 6. Admin as last resort
 */

const findVendorForPlant = async (plantId, plantCategory) => {
  // 1. Plant's assigned vendor
  const [plantRows] = await db.promise().query(
    "SELECT vendor_id FROM plants WHERE id = ?",
    [plantId]
  );
  if (plantRows.length && plantRows[0].vendor_id) {
    return plantRows[0].vendor_id;
  }

  // 2. Vendor who created a batch for this plant
  const [batchVendors] = await db.promise().query(
    `SELECT b.vendor_id
     FROM batches b
     WHERE b.plant_id = ? AND b.vendor_id IS NOT NULL
     ORDER BY b.created_at DESC
     LIMIT 1`,
    [plantId]
  );
  if (batchVendors.length) return batchVendors[0].vendor_id;

  // 3. Vendor who sells plants in the same category
  if (plantCategory) {
    const [categoryVendors] = await db.promise().query(
      `SELECT p.vendor_id, COUNT(*) AS plant_count
       FROM plants p
       WHERE p.vendor_id IS NOT NULL AND p.category = ?
       GROUP BY p.vendor_id
       ORDER BY plant_count DESC
       LIMIT 1`,
      [plantCategory]
    );
    if (categoryVendors.length) return categoryVendors[0].vendor_id;
  }

  // 4. Vendor with the most plants (most active)
  const [activeVendors] = await db.promise().query(
    `SELECT p.vendor_id, COUNT(*) AS plant_count
     FROM plants p
     WHERE p.vendor_id IS NOT NULL
     GROUP BY p.vendor_id
     ORDER BY plant_count DESC
     LIMIT 1`
  );
  if (activeVendors.length) return activeVendors[0].vendor_id;

  // 5. Any available vendor — round-robin by lowest pending order count
  const [vendors] = await db.promise().query(
    `SELECT u.id,
            (SELECT COUNT(*) FROM orders o WHERE o.vendor_id = u.id AND o.status = 'pending') AS pending_orders
     FROM users u
     WHERE u.role = 'vendor'
     ORDER BY pending_orders ASC, u.id ASC
     LIMIT 1`
  );
  if (vendors.length) return vendors[0].id;

  // 6. Last resort: admin
  const [admins] = await db.promise().query("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
  return admins.length ? admins[0].id : 1;
};

/**
 * Get all available vendors with their stats for admin assignment UI.
 */
const getAvailableVendors = async () => {
  const [rows] = await db.promise().query(
    `SELECT u.id, u.name, u.email, u.phone,
            (SELECT COUNT(*) FROM plants p WHERE p.vendor_id = u.id) AS total_plants,
            (SELECT COUNT(*) FROM orders o WHERE o.vendor_id = u.id) AS total_orders,
            (SELECT COUNT(*) FROM orders o WHERE o.vendor_id = u.id AND o.status = 'pending') AS pending_orders,
            (SELECT COUNT(*) FROM batches b WHERE b.vendor_id = u.id) AS total_batches
     FROM users u
     WHERE u.role = 'vendor'
     ORDER BY u.name ASC`
  );
  return rows;
};

/**
 * Assign a specific vendor to an order (admin override).
 */
const assignVendorToOrder = async (orderId, vendorId) => {
  const [orders] = await db.promise().query("SELECT id FROM orders WHERE id = ?", [orderId]);
  if (!orders.length) return { error: "Order not found", status: 404 };

  const [vendors] = await db.promise().query("SELECT id, name FROM users WHERE id = ? AND role = 'vendor'", [vendorId]);
  if (!vendors.length) return { error: "Vendor not found", status: 404 };

  await db.promise().query("UPDATE orders SET vendor_id = ? WHERE id = ?", [vendorId, orderId]);

  // Also assign the plant to this vendor so future orders route to them
  const [orderRows] = await db.promise().query("SELECT plant_id FROM orders WHERE id = ?", [orderId]);
  if (orderRows.length && orderRows[0].plant_id) {
    await db.promise().query("UPDATE plants SET vendor_id = ? WHERE id = ?", [vendorId, orderRows[0].plant_id]);
  }

  // Notify the newly assigned vendor
  await db.promise().query(
    "INSERT INTO notifications (user_id, type, title, message) VALUES (?, ?, ?, ?)",
    [vendorId, "order_assigned", "New order assigned to you", `Order #${orderId} has been assigned to you. Please review and approve.`]
  );

  return { vendor: vendors[0] };
};

module.exports = {
  findVendorForPlant,
  getAvailableVendors,
  assignVendorToOrder,
};
