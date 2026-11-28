const mysql = require("mysql2");

// Test 1: 127.0.0.1 with password Manager (the .env config)
const tests = [
  { host: "127.0.0.1", port: 3306, user: "root", password: "Manager", label: "127.0.0.1 + password Manager" },
  { host: "localhost", port: 3306, user: "root", password: "Manager", label: "localhost + password Manager" },
  { host: "127.0.0.1", port: 3306, user: "root", password: "", label: "127.0.0.1 + empty password" },
  { host: "localhost", port: 3306, user: "root", password: "", label: "localhost + empty password" },
];

(async () => {
  for (const t of tests) {
    console.log("\n=== ", t.label, " ===");
    const conn = mysql.createConnection({ ...t, connectTimeout: 5000 });
    try {
      await conn.promise().query("SELECT VERSION() AS v, CURRENT_USER() AS u");
      console.log("  OK");
    } catch (e) {
      console.log("  FAIL:", e.code, "-", e.message);
    } finally {
      try { conn.end(); } catch {} 
    }
  }
  process.exit(0);
})();
