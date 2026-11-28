const { sendError } = require("../utils/response");

const normalizeRole = (role) => {
  if (role === "student" || role === "researcher") return "customer";
  return role;
};

const permit = (...allowedRoles) => {
  return (req, res, next) => {
    const role = normalizeRole(req.userRole);
    const allowed = allowedRoles.map(normalizeRole);

    if (!role) {
      return sendError(res, "Unauthorized", 401);
    }

    if (!allowed.includes(role)) {
      return sendError(res, "Unauthorized", 403);
    }

    next();
  };
};

module.exports = {
  permit,
  normalizeRole,
};
