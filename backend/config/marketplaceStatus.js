/**
 * Marketplace (Plant Store / Order) workflow configuration.
 *
 * This governs the separate "Plant Store" order lifecycle which is distinct
 * from the legacy `orders.status` flow. The new flow is tracked in the
 * `orders.order_status` column together with the `order_tracking` audit table.
 */

const ORDER_STATUS = Object.freeze({
  PENDING_VENDOR_APPROVAL: "pending_vendor_approval",
  APPROVED_AWAITING_PAYMENT: "approved_awaiting_payment",
  PAYMENT_PROCESSING: "payment_processing",
  PAYMENT_COMPLETED: "payment_completed",
  PAYMENT_FAILED: "payment_failed",
  COD_CONFIRMED: "cod_confirmed",
  ORDER_CONFIRMED: "order_confirmed",
  PREPARING_PLANT: "preparing_plant",
  PACKED: "packed",
  PICKED_UP: "picked_up",
  IN_TRANSIT: "in_transit",
  OUT_FOR_DELIVERY: "out_for_delivery",
  DELIVERED: "delivered",
  REJECTED: "rejected",
  CANCELLED: "cancelled",
});

const STATUS_LABELS = {
  [ORDER_STATUS.PENDING_VENDOR_APPROVAL]: "Pending Vendor Approval",
  [ORDER_STATUS.APPROVED_AWAITING_PAYMENT]: "Approved - Awaiting Payment",
  [ORDER_STATUS.PAYMENT_PROCESSING]: "Payment Processing",
  [ORDER_STATUS.PAYMENT_COMPLETED]: "Payment Completed",
  [ORDER_STATUS.PAYMENT_FAILED]: "Payment Failed",
  [ORDER_STATUS.COD_CONFIRMED]: "COD Confirmed",
  [ORDER_STATUS.ORDER_CONFIRMED]: "Order Confirmed",
  [ORDER_STATUS.PREPARING_PLANT]: "Preparing Plant",
  [ORDER_STATUS.PACKED]: "Packed",
  [ORDER_STATUS.PICKED_UP]: "Picked Up",
  [ORDER_STATUS.IN_TRANSIT]: "In Transit",
  [ORDER_STATUS.OUT_FOR_DELIVERY]: "Out for Delivery",
  [ORDER_STATUS.DELIVERED]: "Delivered",
  [ORDER_STATUS.REJECTED]: "Rejected",
  [ORDER_STATUS.CANCELLED]: "Cancelled",
};

// Allowed transitions — prevents invalid status changes at the application layer.
const VALID_TRANSITIONS = {
  [ORDER_STATUS.PENDING_VENDOR_APPROVAL]: [ORDER_STATUS.APPROVED_AWAITING_PAYMENT, ORDER_STATUS.REJECTED],
  [ORDER_STATUS.APPROVED_AWAITING_PAYMENT]: [
    ORDER_STATUS.COD_CONFIRMED,
    ORDER_STATUS.PAYMENT_PROCESSING,
    ORDER_STATUS.PAYMENT_COMPLETED,
    ORDER_STATUS.REJECTED,
  ],
  [ORDER_STATUS.PAYMENT_PROCESSING]: [ORDER_STATUS.PAYMENT_COMPLETED, ORDER_STATUS.PAYMENT_FAILED],
  [ORDER_STATUS.PAYMENT_COMPLETED]: [ORDER_STATUS.ORDER_CONFIRMED, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.PAYMENT_FAILED]: [ORDER_STATUS.APPROVED_AWAITING_PAYMENT, ORDER_STATUS.PAYMENT_PROCESSING],
  [ORDER_STATUS.COD_CONFIRMED]: [ORDER_STATUS.ORDER_CONFIRMED],
  [ORDER_STATUS.ORDER_CONFIRMED]: [ORDER_STATUS.PREPARING_PLANT, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.PREPARING_PLANT]: [ORDER_STATUS.PACKED, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.PACKED]: [ORDER_STATUS.PICKED_UP, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.PICKED_UP]: [ORDER_STATUS.IN_TRANSIT, ORDER_STATUS.CANCELLED],
  [ORDER_STATUS.IN_TRANSIT]: [ORDER_STATUS.OUT_FOR_DELIVERY],
  [ORDER_STATUS.OUT_FOR_DELIVERY]: [ORDER_STATUS.DELIVERED],
  [ORDER_STATUS.DELIVERED]: [],
  [ORDER_STATUS.REJECTED]: [],
  [ORDER_STATUS.CANCELLED]: [],
};

// Statuses from which a customer may cancel (before the shipment is in transit).
const CANCELABLE_STATUSES = [
  ORDER_STATUS.PENDING_VENDOR_APPROVAL,
  ORDER_STATUS.APPROVED_AWAITING_PAYMENT,
  ORDER_STATUS.PAYMENT_PROCESSING,
  ORDER_STATUS.PAYMENT_COMPLETED,
  ORDER_STATUS.PAYMENT_FAILED,
  ORDER_STATUS.COD_CONFIRMED,
  ORDER_STATUS.ORDER_CONFIRMED,
  ORDER_STATUS.PREPARING_PLANT,
  ORDER_STATUS.PACKED,
  ORDER_STATUS.PICKED_UP,
];

// Statuses from which stock has already been reserved/reduced (>= ORDER_CONFIRMED).
const STOCK_REDUCED_STATUSES = [
  ORDER_STATUS.ORDER_CONFIRMED,
  ORDER_STATUS.PREPARING_PLANT,
  ORDER_STATUS.PACKED,
  ORDER_STATUS.PICKED_UP,
  ORDER_STATUS.IN_TRANSIT,
  ORDER_STATUS.OUT_FOR_DELIVERY,
  ORDER_STATUS.DELIVERED,
];

// Statuses a vendor may set on the shipment tracking dashboard.
const VENDOR_TRACKING_STATUSES = [
  ORDER_STATUS.PREPARING_PLANT,
  ORDER_STATUS.PACKED,
  ORDER_STATUS.PICKED_UP,
  ORDER_STATUS.IN_TRANSIT,
  ORDER_STATUS.OUT_FOR_DELIVERY,
  ORDER_STATUS.DELIVERED,
];

// Human-readable timeline display order (used by the Track Order page).
const TRACE_TIMELINE = [
  { status: ORDER_STATUS.PENDING_VENDOR_APPROVAL, label: "Order Placed" },
  { status: ORDER_STATUS.APPROVED_AWAITING_PAYMENT, label: "Vendor Approved" },
  { status: ORDER_STATUS.PAYMENT_COMPLETED, label: "Payment Confirmed" },
  { status: ORDER_STATUS.COD_CONFIRMED, label: "Payment Confirmed" },
  { status: ORDER_STATUS.ORDER_CONFIRMED, label: "Order Confirmed" },
  { status: ORDER_STATUS.PREPARING_PLANT, label: "Plant Being Prepared" },
  { status: ORDER_STATUS.PACKED, label: "Packed" },
  { status: ORDER_STATUS.PICKED_UP, label: "Picked Up" },
  { status: ORDER_STATUS.IN_TRANSIT, label: "In Transit" },
  { status: ORDER_STATUS.OUT_FOR_DELIVERY, label: "Out for Delivery" },
  { status: ORDER_STATUS.DELIVERED, label: "Delivered" },
];

const isTransitionAllowed = (fromStatus, toStatus) => {
  const allowed = VALID_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
};

// Returns the set of statuses that should appear as "completed" in the timeline
// up to and including the given status.
const timelineOrder = TRACE_TIMELINE.map((t) => t.status);

module.exports = {
  ORDER_STATUS,
  STATUS_LABELS,
  VALID_TRANSITIONS,
  CANCELABLE_STATUSES,
  STOCK_REDUCED_STATUSES,
  VENDOR_TRACKING_STATUSES,
  TRACE_TIMELINE,
  timelineOrder,
  isTransitionAllowed,
};
