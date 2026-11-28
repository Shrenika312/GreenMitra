/**
 * GreenMitra Plant Store — shared API + Socket.IO helper.
 */
export const API_BASE = "http://localhost:5000/api";

export const getToken = () => localStorage.getItem("token");
export const getUserRole = () => localStorage.getItem("userRole") || "guest";
export const getUserName = () => localStorage.getItem("userName") || "";
export const getUserEmail = () => localStorage.getItem("userEmail") || "";
export const getUserId = () => localStorage.getItem("userId") || "";

export const isLoggedIn = () => !!getToken();

let authHistoryGuardInstalled = false;
let validatedToken = null;

const clearAuthData = () => {
  ["token", "user", "userId", "userName", "userRole", "role", "userEmail"]
    .forEach((key) => localStorage.removeItem(key));
};

const redirectHome = () => {
  window.location.replace("../index.html");
};

const validateSession = async (token, force = false) => {
  if (!force && validatedToken === token) return;
  validatedToken = token;

  try {
    const response = await fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });

    if (response.status === 401 || response.status === 403) {
      validatedToken = null;
      clearAuthData();
      redirectHome();
    } else if (!response.ok) {
      throw new Error(`Session validation failed (${response.status})`);
    }
  } catch (error) {
    console.error("Session validation error:", error);
  }
};

/** Generic fetch wrapper that adds auth headers and parses JSON. */
export const apiRequest = async (path, options = {}) => {
  const { method = "GET", body, auth = true } = options;
  const headers = { "Content-Type": "application/json" };
  if (auth) {
    const token = getToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const payload = await res.json();
  if (!res.ok) {
    const err = new Error(payload.message || "Request failed");
    err.status = res.status;
    err.payload = payload;
    throw err;
  }
  return payload.data;
};

export const requireAuth = () => {
  const token = getToken();
  if (!token) {
    window.location.href = "../login.html?redirect=" + encodeURIComponent(window.location.href);
    return false;
  }

  if (!authHistoryGuardInstalled) {
    window.addEventListener("pageshow", (event) => {
      if (!event.persisted) return;

      const restoredToken = getToken();
      if (!restoredToken) {
        redirectHome();
        return;
      }

      void validateSession(restoredToken, true);
    });
    authHistoryGuardInstalled = true;
  }

  void validateSession(token);
  return true;
};

export const requireRole = (...roles) => {
  if (!requireAuth()) return false;
  const role = getUserRole();
  if (!roles.includes(role)) {
    alert("You do not have permission to access this page.");
    window.location.href = "../store/index.html";
    return false;
  }
  return true;
};

/* ------------------------------------------------------------------ */
/* Store / Catalog helpers                                             */
/* ------------------------------------------------------------------ */

export const getStorePlants = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return apiRequest(`/store/plants${qs ? `?${qs}` : ""}`, { auth: false });
};

export const getStorePlant = (id) => apiRequest(`/store/plants/${id}`, { auth: false });
export const getCategories = () => apiRequest("/store/categories", { auth: false });
export const getStoreVendors = () => apiRequest("/store/vendors", { auth: false });

/* ------------------------------------------------------------------ */
/* Order helpers                                                       */
/* ------------------------------------------------------------------ */
export const createOrder = (payload) => apiRequest("/orders", { method: "POST", body: payload });
export const createCheckout = (payload) => apiRequest("/checkout", { method: "POST", body: payload });
export const getMyOrders = () => apiRequest("/orders/my-orders");
export const getOrder = (orderId) => apiRequest(`/orders/${orderId}`);
export const getOrderTracking = (orderId) => apiRequest(`/orders/${orderId}/tracking`);
export const cancelOrder = (orderId, reason) =>
  apiRequest(`/orders/${orderId}/cancel`, { method: "POST", body: { reason } });
export const initiatePayment = (orderId, method) =>
  apiRequest(`/orders/${orderId}/payment`, { method: "POST", body: { method } });
export const verifyPayment = (orderId, payload) =>
  apiRequest(`/orders/${orderId}/verify-payment`, { method: "POST", body: payload });

/* ------------------------------------------------------------------ */
/* Vendor / Admin helpers                                              */
/* ------------------------------------------------------------------ */
export const getVendorOrders = () => apiRequest("/vendor/orders");
export const approveOrder = (orderId, notes) =>
  apiRequest(`/vendor/orders/${orderId}/approve`, { method: "PUT", body: { notes } });
export const rejectOrder = (orderId, reason) =>
  apiRequest(`/vendor/orders/${orderId}/reject`, { method: "PUT", body: { reason } });
export const updateOrderStatus = (orderId, payload) =>
  apiRequest(`/vendor/orders/${orderId}/status`, { method: "PUT", body: payload });
export const updateOrderTracking = (orderId, payload) =>
  apiRequest(`/vendor/orders/${orderId}/tracking`, { method: "PUT", body: payload });

export const getAllOrders = (params = {}) => {
  const qs = new URLSearchParams(params).toString();
  return apiRequest(`/admin/orders${qs ? `?${qs}` : ""}`);
};
export const getAdminOrder = (orderId) => apiRequest(`/admin/orders/${orderId}`);
export const updateAdminOrderStatus = (orderId, payload) =>
  apiRequest(`/admin/orders/${orderId}/status`, { method: "PUT", body: payload });
export const updateAdminTracking = (orderId, payload) =>
  apiRequest(`/admin/orders/${orderId}/tracking`, { method: "PUT", body: payload });

/* ------------------------------------------------------------------ */
/* Notifications                                                       */
/* ------------------------------------------------------------------ */
export const getNotifications = () => apiRequest("/notifications");
export const markNotificationRead = (id) =>
  apiRequest(`/notifications/${id}/read`, { method: "PUT" });

/* ------------------------------------------------------------------ */
/* Socket.IO — live tracking / notifications                           */
/* ------------------------------------------------------------------ */
let socket = null;

export const connectSocket = () => {
  if (socket) return socket;
  const token = getToken();
  if (!token) return null;
  if (typeof window.io === "undefined") return null;
  socket = window.io({ auth: { token }, path: "/socket.io/" });
  return socket;
};

export const trackOrderLive = (orderId, onUpdate) => {
  const s = connectSocket();
  if (!s) return null;
  s.emit("track_order", orderId);
  s.on("order_update", (payload) => {
    if (payload.orderId === orderId || String(payload.orderId) === String(orderId)) {
      onUpdate(payload);
    }
  });
  return s;
};

export const subscribeMyOrdersLive = (onUpdate) => {
  const s = connectSocket();
  if (!s) return null;
  s.emit("subscribe_orders");
  s.on("order_update", onUpdate);
  return s;
};

/* ------------------------------------------------------------------ */
/* Display / formatting helpers                                        */
/* ------------------------------------------------------------------ */
export const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (c) =>
    c === "&" ? "\u0026amp;" : c === "<" ? "\u0026lt;" : c === ">" ? "\u0026gt;" : c === '"' ? "\u0026quot;" : "\u0026#39;"
  );

export const formatMoney = (value) =>
  `\u20B9${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export const formatDate = (value, withTime = true) => {
  if (!value) return "\u2014";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
};

export const formatDateOnly = (value) => {
  if (!value) return "\u2014";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
};

export const STATUS_LABELS = {
  pending_vendor_approval: "Pending Vendor Approval",
  approved_awaiting_payment: "Approved \u2014 Awaiting Payment",
  payment_processing: "Payment Processing",
  payment_completed: "Payment Completed",
  payment_failed: "Payment Failed",
  cod_confirmed: "COD Confirmed",
  order_confirmed: "Order Confirmed",
  preparing_plant: "Preparing Plant",
  packed: "Packed",
  picked_up: "Picked Up",
  in_transit: "In Transit",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

export const STATUS_BADGE = {
  pending_vendor_approval: "status-pending",
  approved_awaiting_payment: "status-approved",
  payment_processing: "status-processing",
  payment_completed: "status-paid",
  payment_failed: "status-failed",
  cod_confirmed: "status-cod",
  order_confirmed: "status-confirmed",
  preparing_plant: "status-preparing",
  packed: "status-packed",
  picked_up: "status-picked",
  in_transit: "status-transit",
  out_for_delivery: "status-out",
  delivered: "status-delivered",
  rejected: "status-rejected",
  cancelled: "status-cancelled",
};

export const statusBadgeClass = (status) => STATUS_BADGE[status] || "status-pending";

export const TRACK_TIMELINE = [
  { status: "pending_vendor_approval", label: "Order Placed" },
  { status: "approved_awaiting_payment", label: "Vendor Approved" },
  { status: "payment_completed", label: "Payment Confirmed" },
  { status: "cod_confirmed", label: "Payment Confirmed" },
  { status: "order_confirmed", label: "Order Confirmed" },
  { status: "preparing_plant", label: "Plant Being Prepared" },
  { status: "packed", label: "Packed" },
  { status: "picked_up", label: "Picked Up" },
  { status: "in_transit", label: "In Transit" },
  { status: "out_for_delivery", label: "Out for Delivery" },
  { status: "delivered", label: "Delivered" },
];

export const VENDOR_TRACKING_STATUSES = [
  "preparing_plant",
  "packed",
  "picked_up",
  "in_transit",
  "out_for_delivery",
  "delivered",
];

/**
 * Mirrors VALID_TRANSITIONS in backend/config/marketplaceStatus.js.
 *
 * The server rejects any status change that is not listed here (400
 * "Invalid status transition ..."), so status dropdowns must only offer
 * these options instead of every known status.
 */
export const VALID_TRANSITIONS = {
  pending_vendor_approval: ["approved_awaiting_payment", "rejected"],
  approved_awaiting_payment: [
    "cod_confirmed",
    "payment_processing",
    "payment_completed",
    "rejected",
  ],
  payment_processing: ["payment_completed", "payment_failed"],
  payment_completed: ["order_confirmed", "cancelled"],
  payment_failed: ["approved_awaiting_payment", "payment_processing"],
  cod_confirmed: ["order_confirmed"],
  order_confirmed: ["preparing_plant", "cancelled"],
  preparing_plant: ["packed", "cancelled"],
  packed: ["picked_up", "cancelled"],
  picked_up: ["in_transit", "cancelled"],
  in_transit: ["out_for_delivery"],
  out_for_delivery: ["delivered"],
  delivered: [],
  rejected: [],
  cancelled: [],
};

/** Statuses that can follow the given status (never includes the status itself). */
export const getNextStatuses = (currentStatus) =>
  VALID_TRANSITIONS[currentStatus] || [];

/**
 * Normalize a stored image path into a root-relative URL.
 *
 * The DB stores mixed formats: "uploads/images/x.jpg" (vendor uploads, no
 * leading slash), "assets/x.webp" (seed data), "/uploads/..." (already
 * absolute) and full external URLs. Bare relative paths break on nested
 * pages like /plant-order/index.html (they resolve to /plant-order/uploads/
 * -> 404 -> onerror placeholder for every card), so always return a
 * root-relative or absolute URL that works from any page depth.
 */
export const getPlantImage = (plant) => {
  if (!plant) return "/assets/img1.webp";
  const url = plant.image_url || plant.plant_image;
  if (!url) return "/assets/img1.webp";
  if (/^(https?:)?\/\//.test(url) || url.startsWith("data:") || url.startsWith("blob:")) return url;
  if (url.startsWith("../")) return url.replace(/^\.\.\//, "/");
  if (url.startsWith("/")) return url;
  return `/${url}`;
};
