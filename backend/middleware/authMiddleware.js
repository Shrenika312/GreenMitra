const jwt = require("jsonwebtoken");
const { sendError } = require("../utils/response");
const { isTokenBlacklisted } = require("../utils/tokenBlacklist");

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("JWT_SECRET must be set in production");
    }
    console.warn("WARNING: JWT_SECRET not set; using insecure dev fallback. Set JWT_SECRET in backend/.env");
    return "greenmitra_dev_secret";
  }
  if (secret.length < 16) {
    console.warn("WARNING: JWT_SECRET is very short; use at least 32 random characters");
  }
  return secret;
};

const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization || req.headers["Authorization"];

  if (!authHeader) {
    return sendError(res, "Unauthorized", 401);
  }

  const token = authHeader.startsWith("Bearer ") ? authHeader.split(" ")[1] : authHeader;
  if (!token) {
    return sendError(res, "Unauthorized", 401);
  }

  let secret;
  try {
    secret = getJwtSecret();
  } catch (e) {
    return sendError(res, "Server configuration error", 500);
  }

  // Check if token has been blacklisted (e.g., after logout)
  try {
    if (await isTokenBlacklisted(token)) {
      return sendError(res, "Unauthorized - Token invalidated", 401);
    }
  } catch (e) {
    // fail open only on infra error; log it
    console.error("blacklist check failed:", e.message);
  }

  jwt.verify(token, secret, { algorithms: ["HS256"] }, (err, decoded) => {
    if (err) {
      return sendError(res, "Unauthorized", 401);
    }
    if (!decoded || !decoded.id || !decoded.role) {
      return sendError(res, "Unauthorized - invalid token claims", 401);
    }
    req.userId = decoded.id;
    req.userRole = decoded.role;
    req.user = decoded;
    next();
  });
};

module.exports = verifyToken;