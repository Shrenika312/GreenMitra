const db = require("../config/db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess, sendError } = require("../utils/response");
const { required } = require("../utils/validation");
const { blacklistToken } = require("../utils/tokenBlacklist");

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("JWT_SECRET must be set in production");
    }
    return "greenmitra_dev_secret";
  }
  return secret;
};

// Roles that a user may self-register as. Privileged roles (admin) are never
// self-assignable; vendors can self-register but are subject to admin review.
const SELF_REGISTER_ROLES = ["customer", "student", "researcher", "vendor"];

exports.register = asyncHandler(async (req, res) => {
  const validationError = required(req.body, ["name", "email", "password"]);
  if (validationError) return sendError(res, validationError, 400);

  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  // Never trust a client-supplied privileged role. Only allow safe self-service roles.
  const requestedRole = req.body.role;
  const role = SELF_REGISTER_ROLES.includes(requestedRole) ? requestedRole : "customer";

  if (name.length < 2) return sendError(res, "Name is too short", 400);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendError(res, "Invalid email", 400);
  if (password.length < 6) return sendError(res, "Password must be at least 6 characters", 400);

  // Prevent duplicate accounts (case-insensitive email).
  const [existing] = await db.promise().query("SELECT id FROM users WHERE LOWER(email) = ?", [email]);
  if (existing.length) return sendError(res, "An account with this email already exists", 409);

  const hashedPassword = await bcrypt.hash(password, 10);
  const [result] = await db.promise().query(
    "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
    [name, email, hashedPassword, role]
  );

  return sendSuccess(res, "User registered successfully", { id: result.insertId }, 201);
});

exports.login = asyncHandler(async (req, res) => {
  const validationError = required(req.body, ["email", "password"]);
  if (validationError) return sendError(res, validationError, 400);

  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  const [results] = await db.promise().query("SELECT * FROM users WHERE LOWER(email) = ?", [email]);
  // Generic message to avoid user enumeration.
  const genericError = "Invalid email or password";
  if (results.length === 0) return sendError(res, genericError, 401);

  const user = results[0];
  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) return sendError(res, genericError, 401);

  // The DB role is authoritative; ignore any client-supplied role hint.
  const secret = getJwtSecret();
  const expiresIn = process.env.JWT_EXPIRES_IN || "1d";
  const token = jwt.sign(
    { id: user.id, role: user.role, name: user.name, email: user.email, jti: crypto.randomUUID() },
    secret,
    { expiresIn, algorithm: "HS256" }
  );

  return sendSuccess(res, "Login successful", {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
  });
});

exports.logout = asyncHandler(async (req, res) => {
  const authHeader = req.headers.authorization || req.headers["Authorization"];
  const token = authHeader && authHeader.startsWith("Bearer ") ? authHeader.split(" ")[1] : authHeader;
  if (token) {
    // Revoke until the token's natural expiry.
    let expiresAtMs;
    try {
      const decoded = jwt.decode(token);
      if (decoded && decoded.exp) expiresAtMs = decoded.exp * 1000;
    } catch (e) {
      // ignore
    }
    blacklistToken(token, expiresAtMs);
  }
  return sendSuccess(res, "Logout successful");
});

exports.me = asyncHandler(async (req, res) => {
  const [rows] = await db.promise().query(
    "SELECT id, name, email, role, institution, phone, address, city, state, pincode, country, created_at FROM users WHERE id = ?",
    [req.userId]
  );
  if (!rows.length) return sendError(res, "User not found", 404);
  return sendSuccess(res, "User fetched", rows[0]);
});