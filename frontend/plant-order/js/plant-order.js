/**
 * GreenMitra Plant to Order — shared API + Socket.IO helper.
 *
 * Re-exports everything from the existing store helper so the
 * Plant to Order section can import cleanly without duplicating code.
 */

export {
  API_BASE,

  // Authentication / user helpers
  getToken,
  getUserRole,
  getUserName,
  getUserEmail,
  getUserId,
  isLoggedIn,
  requireAuth,
  requireRole,

  // Generic API
  apiRequest,

  // Store / catalog
  getStorePlants,
  getStorePlant,
  getCategories,
  getStoreVendors,

  // Orders
  createOrder,
  createCheckout,
  getMyOrders,
  getOrder,
  getOrderTracking,
  cancelOrder,

  // Payments
  initiatePayment,
  verifyPayment,

  // Vendor
  getVendorOrders,
  approveOrder,
  rejectOrder,
  updateOrderStatus,
  updateOrderTracking,

  // Admin
  getAllOrders,
  getAdminOrder,
  updateAdminOrderStatus,
  updateAdminTracking,

  // Notifications
  getNotifications,
  markNotificationRead,

  // Socket.IO
  connectSocket,
  trackOrderLive,
  subscribeMyOrdersLive,

  // Formatting / display
  escapeHtml,
  formatMoney,
  formatDate,
  formatDateOnly,

  // Status helpers
  STATUS_LABELS,
  STATUS_BADGE,
  statusBadgeClass,
  TRACK_TIMELINE,
  VENDOR_TRACKING_STATUSES,
  VALID_TRANSITIONS,
  getNextStatuses,

  // Plant image
  getPlantImage,
} from "../../store/js/store.js";