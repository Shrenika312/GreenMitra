const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const http = require("http");

require("dotenv").config({ path: path.join(__dirname, ".env") });
require("./config/db");
const { sendError } = require("./utils/response");

const optionalRequire = (name) => {
  try {
    return require(name);
  } catch (error) {
    console.warn(`${name} is not installed. Run npm install to enable it.`);
    return null;
  }
};

const app = express();
const frontendPath = path.join(__dirname, "../frontend");

const helmet = optionalRequire("helmet");
const JS_DELIVR_CDN = "https://cdn.jsdelivr.net";
const GOOGLE_FONTS = "https://fonts.googleapis.com";
const GOOGLE_FONTS_STATIC = "https://fonts.gstatic.com";
const rateLimit = optionalRequire("express-rate-limit");
const morgan = optionalRequire("morgan");

if (helmet) {
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", JS_DELIVR_CDN],
          scriptSrcAttr: ["'none'"],
          styleSrc: ["'self'", "'unsafe-inline'", JS_DELIVR_CDN, GOOGLE_FONTS],
          fontSrc: [JS_DELIVR_CDN, GOOGLE_FONTS_STATIC, "data:"],
          imgSrc: ["'self'", "data:", "blob:", JS_DELIVR_CDN],
          connectSrc: ["'self'", JS_DELIVR_CDN, "ws:", "wss:"],
          objectSrc: ["'none'"],
          upgradeInsecureRequests: [],
        },
      },
    })
  );
}
if (morgan) app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
if (rateLimit) {
  app.use("/api", rateLimit({
    windowMs: 15 * 60 * 1000,
    max: Number(process.env.RATE_LIMIT_MAX || 300),
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many requests" },
  }));
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: Number(process.env.AUTH_RATE_LIMIT_MAX || 20),
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many authentication attempts" },
  });
  app.use("/api/auth/login", authLimiter);
  app.use("/api/auth/register", authLimiter);
}

const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(",").map((o) => o.trim()).filter(Boolean)
  : ["http://localhost:5000", "http://127.0.0.1:5000", "http://localhost:5173", "http://127.0.0.1:5173"];
app.use(cors({
  origin: (origin, cb) => {
    // Allow same-origin / server-to-server (no Origin header) requests.
    if (!origin) return cb(null, true);
    if (allowedOrigins.includes(origin)) return cb(null, true);
    return cb(new Error("CORS origin not allowed"));
  },
  credentials: true,
}));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.use((req, res, next) => {
  const sanitize = (value) => {
    if (typeof value === "string") return value.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "");
    if (Array.isArray(value)) return value.map(sanitize);
    if (value && typeof value === "object") {
      Object.keys(value).forEach((key) => {
        value[key] = sanitize(value[key]);
      });
    }
    return value;
  };
  req.body = sanitize(req.body);
  req.query = sanitize(req.query);
  req.params = sanitize(req.params);
  next();
});

app.use((req, res, next) => {
  if (req.path.startsWith("/api")) {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
  }
  next();
});

// Set cache-control headers to prevent caching of sensitive pages
app.use((req, res, next) => {
  // For HTML pages, prevent caching to avoid back button showing stale authenticated content
  if (req.path.endsWith(".html") || req.path === "/" || !req.path.includes(".")) {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    res.setHeader("Expires", "0");
  }
  next();
});

// Protected HTML pages that require authentication
const protectedHtmlPages = [
  "/admin/dashboard.html",
  "/admin/batch.html",
  "/admin/orders.html",
  "/admin/plants.html",
  "/admin/vendor-routing.html",
  "/vendor/dashboard.html",
  "/src/student-dashboard.html",
  "/order.html",
  "/plant-order/my-orders.html",
  "/plant-order/payment.html",
  "/plant-order/track.html",
  "/plant-order/vendor-orders.html",
  "/plant-order/admin-orders.html"
];

app.use((req, res, next) => {
  if (req.method !== "GET" || req.path.startsWith("/api")) return next();

  const isProtected = protectedHtmlPages.some(page => req.path === page || req.path.endsWith(page));
  if (!isProtected) return next();

  // For protected pages, check for token in Authorization header or localStorage fallback
  // Since HTML pages are static files, we serve them but the JS inside will handle auth
  // However, we can add an additional check here if needed
  next();
});

const authRoutes = require("./routes/authRoutes");
const plantRoutes = require("./routes/plantRoutes");
const plantPartRoutes = require("./routes/plantPartRoutes");
const orderRoutes = require("./routes/orderRoutes");
const traceRoutes = require("./routes/traceRoutes");
const aiRoutes = require("./routes/aiRoutes");
const batchRoutes = require("./routes/batchRoutes");
const uploadRoutes = require("./routes/uploadRoutes");
const wishlistRoutes = require("./routes/wishlistRoutes");
const reviewRoutes = require("./routes/reviewRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const qrRoutes = require("./routes/qrRoutes");
const storeRoutes = require("./routes/storeRoutes");
const marketplaceOrderRoutes = require("./routes/marketplaceOrderRoutes");
const verifyToken = require("./middleware/authMiddleware");
const { initSocket } = require("./services/socketService");

app.use("/api/auth", authRoutes);
app.use("/api/plants", plantRoutes);
app.use("/api/plant-parts", plantPartRoutes);
app.use("/api", marketplaceOrderRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/trace", traceRoutes);
app.use("/api/traceability", traceRoutes);
app.use("/api/batches", batchRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/upload", uploadRoutes);
app.use("/api/wishlist", wishlistRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/qr", qrRoutes);
app.use("/api/store", storeRoutes);

app.get("/api/protected", verifyToken, (req, res) => {
  res.json({
    success: true,
    message: "You accessed a protected route",
    data: { userId: req.userId, role: req.userRole },
  });
});

app.get("/api/__routes", (req, res) => {
  if (process.env.NODE_ENV === "production") return sendError(res, "Not found", 404);
  const routes = [];
  app._router.stack.forEach((layer) => {
    if (layer.route && layer.route.path) {
      routes.push({ path: layer.route.path, methods: layer.route.methods });
    }
  });
  res.json({ success: true, message: "Routes fetched", data: routes });
});

app.use((req, res, next) => {
  if (req.method !== "GET" || req.path.startsWith("/api")) return next();

  const requestedFile = path.normalize(path.join(frontendPath, req.path === "/" ? "index.html" : req.path));
  if (!requestedFile.startsWith(frontendPath)) return res.status(400).send("Invalid request");
  if (fs.existsSync(requestedFile) && fs.statSync(requestedFile).isFile()) return res.sendFile(requestedFile);
  return res.sendFile(path.join(frontendPath, "index.html"));
});

app.use((req, res) => {
  if (req.path.startsWith("/api")) return sendError(res, "Route not found", 404);
  return res.sendFile(path.join(frontendPath, "index.html"));
});

app.use((err, req, res, next) => {
  console.error("SERVER ERROR:", err);
  if (err.code === "ER_DUP_ENTRY") return sendError(res, "Duplicate record already exists", 400);
  if (err.code === "ER_NO_REFERENCED_ROW_2") return sendError(res, "Related record not found", 400);
  return sendError(res, process.env.NODE_ENV === "production" ? "Internal server error" : err.message, err.status || 500);
});

const PORT = process.env.PORT || 5000;
const server = http.createServer(app);
initSocket(server);

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(
      `Port ${PORT} is already in use. Stop the process using it or set a different PORT in backend/.env.`
    );
    process.exit(1);
  }

  throw error;
});

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
