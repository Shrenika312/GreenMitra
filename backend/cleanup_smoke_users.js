// Cleanup any leftover smoke-test users from prior runs
(async () => {
  const mysql = require("mysql2");
  const c = mysql.createConnection({
    host: "127.0.0.1",
    user: "root",
    password: "Manager",
    database: "greenmitra",
  });
  c.query("DELETE FROM users WHERE email LIKE ?", ["smoketest_%@example.com"], (e, r) => {
    console.log(e ? e.message : `leftover temp users deleted=${r.affectedRows}`);
    c.end();
  });
})();
