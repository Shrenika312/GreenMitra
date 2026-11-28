const db = require("../config/db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess, sendError } = require("../utils/response");
const { required } = require("../utils/validation");
const { blacklistToken } = require("../utils/tokenBlacklist");

exports.register = asyncHandler(async (req, res) => {
  const validationError = required(req.body, ["name", "email", "password"]);
  if (validationError) return sendError(res, validationError, 400);

  const { name, email, password, role = "customer" } = req.body;
  const allowedRoles = ["customer", "student", "researcher", "vendor", "admin"];
  if (!allowedRoles.includes(role)) return sendError(res, "Invalid role selected", 400);

  const hashedPassword = bcrypt.hashSync(password, 10);
  const [result] = await db.promise().query(
    "INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)",
    [name, email, hashedPassword, role]
  );

  return sendSuccess(res, "User registered successfully", { id: result.insertId }, 201);
});

exports.login = asyncHandler(async (req, res) => {
  const validationError = required(req.body, ["email", "password"]);
  if (validationError) return sendError(res, validationError, 400);

  const { email, password, role } = req.body;
  const [results] = await db.promise().query("SELECT * FROM users WHERE email = ?", [email]);
  if (results.length === 0) return sendError(res, "User not found", 400);

  const user = results[0];
  if (role && user.role !== role) return sendError(res, `This account is registered as ${user.role}`, 400);

  const isMatch = bcrypt.compareSync(password, user.password);
  if (!isMatch) return sendError(res, "Invalid password", 400);

  const token = jwt.sign(
    { id: user.id, role: user.role, name: user.name, email: user.email },
    process.env.JWT_SECRET || "greenmitra_dev_secret",
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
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
  // Blacklist the token so it cannot be used even if still valid
  const authHeader = req.headers.authorization || req.headers["Authorization"];
  const token = authHeader && authHeader.startsWith("Bearer ") ? authHeader.split(" ")[1] : authHeader;
  if (token) blacklistToken(token);
  return sendSuccess(res, "Logout successful");
});
