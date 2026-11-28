const jwt = require("jsonwebtoken");
const { sendError } = require("../utils/response");
const { isTokenBlacklisted } = require("../utils/tokenBlacklist");

const verifyToken = (req, res, next) => {
  const authHeader = req.headers.authorization || req.headers["Authorization"];

  if (!authHeader) {
    return sendError(res, "Unauthorized", 401);
  }

  const token = authHeader.startsWith("Bearer ") ? authHeader.split(" ")[1] : authHeader;
  
  // Check if token has been blacklisted (e.g., after logout)
  if (isTokenBlacklisted(token)) {
    return sendError(res, "Unauthorized - Token invalidated", 401);
  }
  
  const secret = process.env.JWT_SECRET || "greenmitra_dev_secret";

  jwt.verify(token, secret, (err, decoded) => {
    if (err) {
      return sendError(res, "Unauthorized", 401);
    }

    req.userId = decoded.id;
    req.userRole = decoded.role;
    req.user = decoded;
    next();
  });
};

module.exports = verifyToken;
