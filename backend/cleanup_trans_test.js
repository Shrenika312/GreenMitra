// Remove leftover synthetic transition-test data (SMT- orders / smoketrans_ users)
const mysql = require("mysql2");
const c = mysql.createConnection({
  host: "127.0.0.1",
  user: "root",
  password: "Manager",
  database: "greenmitra",
});
c.query(`SELECT id, order_id, vendor_id FROM orders WHERE order_id LIKE 'SMT-%'`, (e, rows) => {
  if (e) { console.log(e.message); return c.end(); }
  console.log("found orders:", JSON.stringify(rows));
  const ids = rows.map((r) => r.id);
  const finish = () => {
    c.query(`DELETE FROM users WHERE email LIKE 'smoketrans_%'`, (e2, r2) => {
      console.log(e2 ? e2.message : `users deleted=${r2.affectedRows}`);
      c.end();
    });
  };
  if (!ids.length) return finish();
  c.query(`DELETE FROM order_tracking WHERE order_id IN (?)`, [ids], () => {
    c.query(`DELETE FROM notifications WHERE order_id IN (?)`, [ids], () => {
      c.query(`DELETE FROM orders WHERE id IN (?)`, [ids], (e3, r3) => {
        console.log(e3 ? e3.message : `orders deleted=${r3.affectedRows}`);
        finish();
      });
    });
  });
});
