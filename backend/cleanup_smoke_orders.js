// Inspect then remove leftover synthetic smoke-test orders (SMK- prefix only)
const mysql = require("mysql2");
const c = mysql.createConnection({
  host: "127.0.0.1",
  user: "root",
  password: "Manager",
  database: "greenmitra",
});
c.query(
  `SELECT id, order_id, user_id, order_status, payment_status, delivery_address
   FROM orders WHERE order_id LIKE 'SMK-%'`,
  (e, rows) => {
    if (e) {
      console.log(e.message);
      return c.end();
    }
    console.log("found:", JSON.stringify(rows));
    const ids = rows.map((r) => r.id);
    if (!ids.length) return c.end();
    const onlySmokeAddress = rows.every((r) => r.delivery_address === "Smoke Test Address");
    if (!onlySmokeAddress) {
      console.log("ABORT: unexpected rows");
      return c.end();
    }
    c.query(`DELETE FROM payments WHERE order_id IN (?)`, [ids], () => {
      c.query(`DELETE FROM order_tracking WHERE order_id IN (?)`, [ids], () => {
        c.query(`DELETE FROM notifications WHERE order_id IN (?)`, [ids], () => {
          c.query(`DELETE FROM orders WHERE id IN (?)`, [ids], (e2, res) => {
            console.log(e2 ? e2.message : `deleted orders=${res.affectedRows}`);
            c.end();
          });
        });
      });
    });
  }
);
