/**
 * Temporary helper: list all vendor accounts (email only; passwords are hashed).
 * Delete this file after use.
 */
require("dotenv").config({ path: require("path").join(__dirname, ".env") });
const mysql = require("mysql2/promise");

(async () => {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "greenmitra",
  });

  const [rows] = await conn.query(
    "SELECT id, name, email, phone, role FROM users WHERE role = 'vendor' ORDER BY id"
  );
  console.log("Vendor accounts:");
  rows.forEach((r) =>
    console.log(`  #${r.id} | ${r.name} | ${r.email} | phone: ${r.phone || "-"} | password: <bcrypt-hashed, not retrievable>`)
  );

  // Also check plants owned by each vendor
  const [plants] = await conn.query(
    "SELECT p.id, p.name, p.vendor_id FROM plants p WHERE p.vendor_id IS NOT NULL ORDER BY p.vendor_id"
  );
  console.log("\nPlants assigned to vendors:");
  plants.forEach((p) => console.log(`  plant #${p.id} "${p.name}" -> vendor_id ${p.vendor_id}`));

  await conn.end();
})().catch((e) => {
  console.error("Query failed:", e.message);
  process.exit(1);
});