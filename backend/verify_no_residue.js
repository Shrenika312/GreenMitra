// Verify no smoke-test residue remains in the database
const mysql = require("mysql2");
const c = mysql.createConnection({
  host: "127.0.0.1",
  user: "root",
  password: "Manager",
  database: "greenmitra",
});
c.query(
  `SELECT
     (SELECT COUNT(*) FROM users WHERE email LIKE 'smoketest_%') AS temp_users,
     (SELECT COUNT(*) FROM orders WHERE order_id LIKE 'SMK-%') AS temp_orders,
     (SELECT COUNT(*) FROM payments WHERE transaction_id LIKE 'SMKTXN-%') AS temp_payments`,
  (e, r) => {
    console.log(e ? e.message : JSON.stringify(r[0]));
    c.end();
  }
);
