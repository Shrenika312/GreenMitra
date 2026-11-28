/**
 * Socket.IO real-time service for the Plant Store.
 *
 * Provides:
 *  - Authentication of socket connections via JWT.
 *  - Per-user rooms (`user_<id>`) for notifications.
 *  - Per-order rooms (`order_<id>`) for live tracking updates.
 *  - Per-order-list room (`user_orders_<id>`) for order list refreshes.
 *
 * The frontend connects with the same token used for HTTP requests. See
 * `frontend/store/js/socket.js` for the matching client helper.
 */
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");

let io = null;

const initSocket = (httpServer) => {
  io = new Server(httpServer, {
    cors: {
      origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",") : ["*"],
      credentials: true,
    },
    path: "/socket.io/",
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token || socket.handshake.query?.token;
    if (!token) return next(new Error("Authentication required"));
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || "greenmitra_dev_secret");
      socket.userId = decoded.id;
      socket.userRole = decoded.role;
      socket.userName = decoded.name;
      next();
    } catch (err) {
      next(new Error("Authentication failed"));
    }
  });

  io.on("connection", (socket) => {
    const uid = socket.userId;

    // Personal room — receives notifications + order list updates
    socket.join(`user_${uid}`);

    // Subscribe to a specific order's live tracking
    socket.on("track_order", (orderId) => {
      if (orderId) socket.join(`order_${orderId}`);
    });

    // Subscribe to the user's orders list (e.g. my-orders page)
    socket.on("subscribe_orders", () => socket.join(`user_orders_${uid}`));

    socket.on("unsubscribe_order", (orderId) => {
      if (orderId) socket.leave(`order_${orderId}`);
    });

    socket.on("disconnect", () => {
      // rooms are cleaned up automatically by socket.io
    });
  });

  console.log("[socket.io] real-time service initialized");
  return io;
};

const getIO = () => io;

/**
 * Emit a live tracking update to everyone watching an order.
 * Also notifies the order owner.
 */
const emitOrderUpdate = (orderId, userId, payload) => {
  if (!io) return;
  const data = { orderId, ...payload };
  io.to(`order_${orderId}`).emit("order_update", data);
  if (userId) {
    io.to(`user_orders_${userId}`).emit("order_update", data);
    io.to(`user_${userId}`).emit("order_update", data);
  }
};

/**
 * Push a notification to a specific user (and their socket connections).
 */
const emitNotification = (userId, payload) => {
  if (!io) return;
  io.to(`user_${userId}`).emit("notification", payload);
};

module.exports = { initSocket, getIO, emitOrderUpdate, emitNotification };
