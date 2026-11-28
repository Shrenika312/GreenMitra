const crypto = require("crypto");
const db = require("../config/db");

const revoked = new Map();

const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");

const cleanup = () => {
  const now = Date.now();
  for (const [hash, exp] of revoked.entries()) {
    if (exp <= now) revoked.delete(hash);
  }
};

const runQuery = (sql, params) => db.promise().query(sql, params);

const blacklistToken = (token, expiresAtMs) => {
  if (!token) return;
  const hash = hashToken(token);
  const exp = expiresAtMs || Date.now() + 24 * 60 * 60 * 1000;
  revoked.set(hash, exp);
  const expiresSql = new Date(exp).toISOString().slice(0, 19).replace("T", " ");
  runQuery(
    "INSERT INTO revoked_tokens (token_hash, expires_at) VALUES (?, ?) ON DUPLICATE KEY UPDATE expires_at = VALUES(expires_at)",
    [hash, expiresSql]
  ).catch((err) => {
    if (err && !/revoked_tokens/.test(err.message)) {
      console.error("tokenBlacklist.blacklistToken persist error:", err.message);
    }
  });
};

const isTokenBlacklisted = async (token) => {
  if (!token) return false;
  const hash = hashToken(token);
  cleanup();
  const cached = revoked.get(hash);
  if (cached && cached > Date.now()) return true;
  try {
    const [rows] = await runQuery(
      "SELECT 1 FROM revoked_tokens WHERE token_hash = ? AND expires_at > NOW() LIMIT 1",
      [hash]
    );
    if (rows && rows.length) {
      revoked.set(hash, Date.now() + 60 * 1000);
      return true;
    }
  } catch (err) {
  }
  return false;
};

const startCleanup = () => {
  setInterval(() => {
    runQuery("DELETE FROM revoked_tokens WHERE expires_at <= NOW()").catch(() => {});
    cleanup();
  }, 60 * 60 * 1000).unref();
};
startCleanup();

module.exports = { blacklistToken, isTokenBlacklisted, hashToken };