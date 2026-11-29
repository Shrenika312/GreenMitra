const mysql = require("mysql2");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const config = {
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  connectTimeout: 5000,
};

console.log("Testing MySQL connection to:", config.host, ":", config.port, "user:", config.user);

const conn = mysql.createConnection(config);
conn.connect((err) => {
  if (err) {
    console.error("CONNECTION FAILED:", err.code, err.message);
    process.exit(1);
  }
  conn.query("SELECT VERSION() AS version, CURRENT_USER() AS user", (err2, results) => {
    if (err2) {
      console.error("QUERY FAILED:", err2.code, err2.message);
      process.exit(1);
    }
    console.log("CONNECTION OK:", JSON.stringify(results));
    conn.end();
    process.exit(0);
  });
});
