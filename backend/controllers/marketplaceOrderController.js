/**
 * GreenMitra Marketplace Order Controller
 *
 * Complete order lifecycle:
 *
 * Customer:
 *   checkout
 *      ↓
 *   pending_vendor_approval
 *      ↓
 * Vendor:
 *   approved_awaiting_payment
 *      ↓
 * Customer:
 *   online / COD payment
 *      ↓
 *   payment_processing
 *      ↓
 *   payment_completed / cod_confirmed
 *      ↓
 *   order_confirmed
 *      ↓
 * Vendor:
 *   preparing_plant
 *      ↓
 *   packed
 *      ↓
 *   picked_up
 *      ↓
 *   in_transit
 *      ↓
 *   out_for_delivery
 *      ↓
 *   delivered
 *
 * Security:
 * - Plant price is always read from database.
 * - Stock is checked server-side.
 * - Customer cannot modify price.
 * - Vendor can only manage their own orders.
 * - Customer can only access their own orders.
 * - Admin can access all orders.
 * - Razorpay secret stays on backend.
 */

const db = require("../config/db");
const asyncHandler = require("../utils/asyncHandler");
const { sendSuccess, sendError } = require("../utils/response");
const { normalizeRole } = require("../middleware/rbacMiddleware");

const {
  createNotification,
} = require("../services/notificationService");

const {
  emitOrderUpdate,
  emitNotification,
} = require("../services/socketService");

const {
  ORDER_STATUS,
  STATUS_LABELS,
  VALID_TRANSITIONS,
  CANCELABLE_STATUSES,
  STOCK_REDUCED_STATUSES,
  VENDOR_TRACKING_STATUSES,
} = require("../config/marketplaceStatus");

const {
  createPaymentIntent,
  verifyPayment: verifyGatewayPayment,
  verifyRazorpayPayment,
  GATEWAY,
} = require("../services/paymentService");

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const PAYMENT_STATUSES = [
  "Pending",
  "Processing",
  "Paid",
  "Failed",
  "Refunded",
];

const PAYMENT_METHODS = [
  "pending",
  "cod",
  "online",
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const generateOrderId = () => {
  return `ORD-${Date.now().toString().slice(-9)}-${Math.floor(
    1000 + Math.random() * 9000
  )}`;
};

const formatMoney = (value) => {
  return `₹${Number(value || 0).toLocaleString("en-IN")}`;
};

const escapeHtml = (value) => {
  return String(value ?? "").replace(/[&<>"']/g, (c) => {
    switch (c) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return c;
    }
  });
};

/**
 * Resolve delivery address.
 */
const resolveDeliveryAddress = (body, user = {}) => {
  if (
    body &&
    body.delivery_address &&
    typeof body.delivery_address === "string" &&
    body.delivery_address.trim()
  ) {
    return body.delivery_address.trim();
  }

  if (
    body &&
    body.delivery_address &&
    typeof body.delivery_address === "object"
  ) {
    const address = body.delivery_address;

    const parts = [
      address.house_no,
      address.street,
      address.landmark,
      address.city,
      address.state,
      address.pincode,
      address.country,
    ]
      .map((value) => (value == null ? "" : String(value).trim()))
      .filter(Boolean);

    if (parts.length) {
      return parts.join(", ");
    }
  }

  const profileParts = [
    user.address,
    user.street,
    user.city,
    user.state,
    user.pincode,
    user.country,
  ]
    .map((value) => (value == null ? "" : String(value).trim()))
    .filter(Boolean);

  return profileParts.length ? profileParts.join(", ") : null;
};

// ---------------------------------------------------------------------------
// Fetch single order
// ---------------------------------------------------------------------------

const fetchOrder = async (orderId) => {
  const [rows] = await db.promise().query(
    `
    SELECT
      o.*,

      p.name AS plant_name,
      p.scientific_name,
      p.image_url AS plant_image,
      p.stock_quantity,
      p.status AS plant_status,

      u.name AS user_name,
      u.email AS user_email,
      u.phone AS user_phone,

      v.name AS vendor_name,
      v.email AS vendor_email,
      v.phone AS vendor_phone

    FROM orders o

    LEFT JOIN plants p
      ON p.id = o.plant_id

    LEFT JOIN users u
      ON u.id = o.user_id

    LEFT JOIN users v
      ON v.id = o.vendor_id

    WHERE o.id = ?
       OR o.order_id = ?

    LIMIT 1
    `,
    [orderId, orderId]
  );

  return rows[0] || null;
};

// ---------------------------------------------------------------------------
// Tracking
// ---------------------------------------------------------------------------

const logTracking = async ({
  orderId,
  order_id,
  status,
  location,
  notes,
  updated_by,
}) => {
  const [result] = await db.promise().query(
    `
    INSERT INTO order_tracking
      (
        order_id,
        status,
        location,
        notes,
        updated_by
      )
    VALUES (?, ?, ?, ?, ?)
    `,
    [
      orderId,
      status,
      location || null,
      notes || null,
      updated_by || null,
    ]
  );

  if (location) {
    await db.promise().query(
      `
      UPDATE orders
      SET current_location = ?
      WHERE id = ?
      `,
      [location, orderId]
    );
  }

  if (order_id) {
    emitOrderUpdate(orderId, order_id, {
      type: "tracking_update",
      status,
      location: location || undefined,
      notes: notes || undefined,
      tracking: {
        id: result.insertId,
      },
    });
  }

  return result.insertId;
};

// ---------------------------------------------------------------------------
// Order formatting
// ---------------------------------------------------------------------------

const formatOrderSummary = (order) => {
  if (!order) return null;

  return {
    id: order.id,
    order_id: order.order_id,

    plant_id: order.plant_id,
    plant_name: order.plant_name,
    scientific_name: order.scientific_name,
    plant_image: order.plant_image,

    vendor_id: order.vendor_id,
    vendor_name: order.vendor_name,
    vendor_phone: order.vendor_phone,
    vendor_email: order.vendor_email,

    user_id: order.user_id,
    user_name: order.user_name,
    user_phone: order.user_phone,
    user_email: order.user_email,

    customer_name: order.customer_name,
    customer_phone: order.customer_phone,
    customer_email: order.customer_email,

    quantity: Number(order.quantity || 0),

    unit_price: Number(order.unit_price || 0),

    total_amount: Number(order.total_amount || 0),

    delivery_address: order.delivery_address,

    order_status: order.order_status,

    payment_method: order.payment_method,
    payment_status: order.payment_status,

    transaction_id: order.transaction_id,

    tracking_number: order.tracking_number,

    current_location: order.current_location,

    expected_delivery_date:
      order.expected_delivery_date,

    notes: order.notes,

    placed_at:
      order.placed_at ||
      order.created_at,

    created_at:
      order.created_at,

    updated_at:
      order.updated_at,

    status_label:
      STATUS_LABELS[order.order_status] ||
      order.order_status,
  };
};

const formatOrderFull = (order) => {
  if (!order) return null;

  return {
    ...formatOrderSummary(order),

    stock_quantity:
      order.stock_quantity != null
        ? Number(order.stock_quantity)
        : null,

    plant_status:
      order.plant_status || null,
  };
};

// ---------------------------------------------------------------------------
// Core status transition engine
// ---------------------------------------------------------------------------

const applyStatusTransition = async (
  orderId,
  newStatus,
  actorId,
  actorRole,
  options = {}
) => {
  const {
    location = null,
    notes = null,
  } = options;

  // ---------------------------------------------------------
  // Fetch order
  // ---------------------------------------------------------

  const order = await fetchOrder(orderId);

  if (!order) {
    return {
      ok: false,
      error: "Order not found",
    };
  }

  const currentStatus = order.order_status;

  // ---------------------------------------------------------
  // Same status does not need to be processed again
  // ---------------------------------------------------------

  if (currentStatus === newStatus) {
    return {
      ok: true,
      order,
    };
  }

  // ---------------------------------------------------------
  // Validate status transition
  // ---------------------------------------------------------

  const allowedTransitions =
    VALID_TRANSITIONS[currentStatus] || [];

  if (!allowedTransitions.includes(newStatus)) {
    return {
      ok: false,
      error:
        `Invalid status transition: ` +
        `${currentStatus} -> ${newStatus}`,
    };
  }

  // ---------------------------------------------------------
  // Reduce stock when order becomes confirmed
  // ---------------------------------------------------------

  if (
    newStatus === ORDER_STATUS.ORDER_CONFIRMED
  ) {
    const [stockUpdate] =
      await db.promise().query(
        `
        UPDATE plants
        SET stock_quantity = stock_quantity - ?
        WHERE id = ?
          AND stock_quantity >= ?
        `,
        [
          Number(order.quantity),
          Number(order.plant_id),
          Number(order.quantity),
        ]
      );

    if (stockUpdate.affectedRows === 0) {
      return {
        ok: false,
        error:
          "Insufficient stock at confirmation. " +
          "Please try a smaller quantity.",
      };
    }
  }

  // ---------------------------------------------------------
  // Restore stock if cancelled after stock reduction
  // ---------------------------------------------------------

  const shouldRestoreStock =
    newStatus === ORDER_STATUS.CANCELLED &&
    STOCK_REDUCED_STATUSES.includes(currentStatus);

  if (shouldRestoreStock) {
    await db.promise().query(
      `
      UPDATE plants
      SET stock_quantity = stock_quantity + ?
      WHERE id = ?
      `,
      [
        Number(order.quantity),
        Number(order.plant_id),
      ]
    );
  }

  // ---------------------------------------------------------
  // Default location
  // ---------------------------------------------------------

  let defaultLocation = null;

  if (
    newStatus ===
    ORDER_STATUS.PENDING_VENDOR_APPROVAL
  ) {
    defaultLocation = "GreenMitra Fulfillment";
  }

  if (
    newStatus ===
    ORDER_STATUS.APPROVED_AWAITING_PAYMENT
  ) {
    defaultLocation = "Vendor Facility";
  }

  if (
    newStatus ===
    ORDER_STATUS.ORDER_CONFIRMED
  ) {
    defaultLocation = "Vendor Facility";
  }

  // ---------------------------------------------------------
  // Update order
  // ---------------------------------------------------------

  await db.promise().query(
    `
    UPDATE orders
    SET
      order_status = ?,
      current_location =
        COALESCE(?, current_location)
    WHERE id = ?
    `,
    [
      newStatus,
      location || defaultLocation,
      order.id,
    ]
  );

  // ---------------------------------------------------------
  // Tracking
  // ---------------------------------------------------------

  await logTracking({
    orderId: order.id,
    order_id: order.order_id,
    status: newStatus,
    location:
      location ||
      defaultLocation ||
      null,
    notes,
    updated_by: actorId || null,
  });

  // ---------------------------------------------------------
  // Notifications
  // ---------------------------------------------------------

  const label =
    STATUS_LABELS[newStatus] ||
    newStatus;

  // ---------------------------------------------------------
  // Vendor approval
  // ---------------------------------------------------------

  if (
    newStatus ===
    ORDER_STATUS.APPROVED_AWAITING_PAYMENT
  ) {
    await createNotification({
      userId: order.user_id,
      orderId: order.id,
      type: "order_approved",
      title: "Order Approved",
      message:
        `Your order ${order.order_id} has been approved ` +
        `by ${order.vendor_name || "the vendor"}. ` +
        `You can now complete payment.`,
    });

    emitNotification(order.user_id, {
      orderId: order.id,
      status: newStatus,
      message: "Order approved",
    });
  }

  // ---------------------------------------------------------
  // Vendor rejected
  // ---------------------------------------------------------

  if (
    newStatus === ORDER_STATUS.REJECTED
  ) {
    await createNotification({
      userId: order.user_id,
      orderId: order.id,
      type: "order_rejected",
      title: "Order Rejected",
      message:
        `Your order ${order.order_id} was rejected ` +
        `by the vendor.`,
    });

    emitNotification(order.user_id, {
      orderId: order.id,
      status: newStatus,
      message: "Order rejected",
    });
  }

  // ---------------------------------------------------------
  // Shipment status
  // ---------------------------------------------------------

  if (
    STOCK_REDUCED_STATUSES.includes(newStatus) &&
    newStatus !== ORDER_STATUS.ORDER_CONFIRMED
  ) {
    await createNotification({
      userId: order.user_id,
      orderId: order.id,
      type: "order_status_changed",
      title: "Order Update",
      message:
        `Your order ${order.order_id} is now ${label}.`,
    });

    emitNotification(order.user_id, {
      orderId: order.id,
      status: newStatus,
      label,
      message:
        `Status: ${label}`,
    });
  }

  // ---------------------------------------------------------
  // Cancellation
  // ---------------------------------------------------------

  if (
    newStatus === ORDER_STATUS.CANCELLED
  ) {
    await createNotification({
      userId: order.user_id,
      orderId: order.id,
      type: "order_cancelled",
      title: "Order Cancelled",
      message:
        `Your order ${order.order_id} has been cancelled.`,
    });

    if (order.vendor_id) {
      await createNotification({
        vendorId: order.vendor_id,
        userId: order.vendor_id,
        orderId: order.id,
        type: "order_cancelled",
        title: "Order Cancelled",
        message:
          `Order ${order.order_id} was cancelled.`,
      });
    }

    emitNotification(order.user_id, {
      orderId: order.id,
      status: newStatus,
      message: "Order cancelled",
    });
  }

  // ---------------------------------------------------------
  // Generic order update
  // ---------------------------------------------------------

  emitOrderUpdate(
    order.id,
    order.order_id,
    {
      type: "status_update",
      status: newStatus,
      label,
    }
  );

  // ---------------------------------------------------------
  // Return refreshed order
  // ---------------------------------------------------------

  return {
    ok: true,
    order: await fetchOrder(order.id),
  };
};
// ===========================================================================
// CREATE SINGLE ORDER
// ===========================================================================

exports.createOrder = asyncHandler(
  async (req, res) => {
    const userId = req.userId;

    const role =
      normalizeRole(req.userRole);

    if (
      role !== "customer" &&
      role !== "admin" &&
      role !== "vendor"
    ) {
      return sendError(
        res,
        "Only customers can place store orders",
        403
      );
    }

    const {
      plant_id,
      quantity,
      delivery_address,
      customer_name,
      customer_phone,
      payment_method,
    } = req.body;

    // ---------------------------------------------------------
    // Validate plant
    // ---------------------------------------------------------

    if (!plant_id) {
      return sendError(
        res,
        "plant_id is required",
        400
      );
    }

    const qty = Number(quantity);

    if (
      !Number.isInteger(qty) ||
      qty <= 0
    ) {
      return sendError(
        res,
        "Quantity must be a positive integer",
        400
      );
    }

    // ---------------------------------------------------------
    // Fetch plant
    // ---------------------------------------------------------

    const [plantRows] =
      await db.promise().query(
        `
        SELECT
          p.*,
          v.name AS vendor_name,
          v.id AS v_id,
          v.phone AS vendor_phone,
          v.email AS vendor_email

        FROM plants p

        LEFT JOIN users v
          ON v.id = p.vendor_id

        WHERE p.id = ?

        LIMIT 1
        `,
        [plant_id]
      );

    if (!plantRows.length) {
      return sendError(
        res,
        "Plant not found",
        404
      );
    }

    const plant =
      plantRows[0];

    // ---------------------------------------------------------
    // Validate plant availability
    // ---------------------------------------------------------

    if (plant.status !== "approved") {
      return sendError(
        res,
        "This plant is not available for purchase",
        400
      );
    }

    if (!plant.vendor_id) {
      return sendError(
        res,
        "This plant is not available from a vendor yet",
        400
      );
    }

    if (
      Number(plant.stock_quantity) <= 0
    ) {
      return sendError(
        res,
        "This plant is currently out of stock",
        400
      );
    }

    if (
      qty >
      Number(plant.stock_quantity)
    ) {
      return sendError(
        res,
        `Only ${plant.stock_quantity} unit(s) available in stock`,
        400
      );
    }

    // ---------------------------------------------------------
    // Calculate price from database
    // ---------------------------------------------------------

    const unitPrice =
      Number(plant.price || 0);

    const totalAmount =
      unitPrice * qty;

    // ---------------------------------------------------------
    // Fetch user
    // ---------------------------------------------------------

    const [userRows] =
      await db.promise().query(
        `
        SELECT
          name,
          email,
          phone,
          address,
          city,
          state,
          pincode,
          country

        FROM users

        WHERE id = ?

        LIMIT 1
        `,
        [userId]
      );

    const user =
      userRows[0] || {};

    // ---------------------------------------------------------
    // Resolve address
    // ---------------------------------------------------------

    const resolvedAddress =
      resolveDeliveryAddress(
        {
          delivery_address,
        },
        user
      );

    if (!resolvedAddress) {
      return sendError(
        res,
        "A delivery address is required",
        400
      );
    }

    // ---------------------------------------------------------
    // Customer details
    // ---------------------------------------------------------

    const resolvedCustomerName =
      customer_name &&
      String(customer_name).trim()
        ? String(customer_name).trim()
        : user.name || null;

    const resolvedCustomerPhone =
      customer_phone &&
      String(customer_phone).trim()
        ? String(customer_phone).trim()
        : user.phone || null;

    const resolvedPaymentMethod =
      PAYMENT_METHODS.includes(
        payment_method
      )
        ? payment_method
        : "pending";

    // ---------------------------------------------------------
    // Generate order reference
    // ---------------------------------------------------------

    const orderRef =
      generateOrderId();

    // ---------------------------------------------------------
    // Insert order
    // ---------------------------------------------------------

    const [result] =
      await db.promise().query(
        `
        INSERT INTO orders
        (
          order_id,
          user_id,
          plant_id,
          vendor_id,
          quantity,
          unit_price,
          total_amount,
          delivery_address,
          order_status,
          payment_method,
          payment_status,
          status,
          customer_name,
          customer_phone,
          customer_email
        )

        VALUES
        (
          ?,
          ?,
          ?,
          ?,
          ?,
          ?,
          ?,
          ?,
          ?,
          ?,
          'Pending',
          'pending',
          ?,
          ?,
          ?
        )
        `,
        [
          orderRef,
          userId,
          plant.id,
          plant.vendor_id,
          qty,
          unitPrice,
          totalAmount,
          resolvedAddress,
          ORDER_STATUS.PENDING_VENDOR_APPROVAL,
          resolvedPaymentMethod,
          resolvedCustomerName,
          resolvedCustomerPhone,
          user.email || null,
        ]
      );

    const orderId =
      result.insertId;

    // ---------------------------------------------------------
    // IMPORTANT:
    // Fetch the order AFTER insert.
    // ---------------------------------------------------------

    const full =
      await fetchOrder(orderId);

    if (!full) {
      return sendError(
        res,
        "Order was created but could not be loaded",
        500
      );
    }

    // ---------------------------------------------------------
    // Tracking
    // ---------------------------------------------------------

    await logTracking({
      orderId: full.id,
      order_id: full.order_id,
      status:
        ORDER_STATUS.PENDING_VENDOR_APPROVAL,
      location:
        "GreenMitra Fulfillment",
      notes:
        `Order placed — ${qty} x ${
          plant.name ||
          plant.plant_name
        }. Awaiting vendor approval.`,
      updated_by: userId,
    });

    // ---------------------------------------------------------
    // Vendor notification
    // ---------------------------------------------------------

    await createNotification({
      userId: plant.vendor_id,
      vendorId: plant.vendor_id,
      orderId: full.id,
      type: "new_order",
      title: "New order request",
      message:
        `A new order ${full.order_id} ` +
        `(${qty} x ${
          plant.name ||
          plant.plant_name
        }) has been placed. ` +
        `Please review and approve.`,
    });

    emitNotification(
      plant.vendor_id,
      {
        orderId: full.id,
        type: "new_order",
        message:
          `New order ${full.order_id} ` +
          `awaits your approval.`,
      }
    );

    // ---------------------------------------------------------
    // FINAL RESPONSE
    // ---------------------------------------------------------

    return sendSuccess(
      res,
      "Order placed successfully",
      {
        order_id: full.order_id,
        id: full.id,
        ...formatOrderSummary(full),
      },
      201
    );
  }
);

// ===========================================================================
// CHECKOUT - Create orders from cart items
// ===========================================================================

exports.checkout = asyncHandler(async (req, res) => {
  const userId = req.userId;
  const {
    items,
    customer_name,
    customer_phone,
    customer_email,
    delivery_address,
    payment_method = "pending",
  } = req.body;

  if (!items || !Array.isArray(items) || items.length === 0) {
    return sendError(res, "Items are required", 400);
  }

  const createdOrders = [];

  for (const item of items) {
    const { plant_id, quantity = 1 } = item;

    if (!plant_id) {
      return sendError(res, "plant_id is required for each item", 400);
    }

    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty <= 0) {
      return sendError(res, "Quantity must be a positive integer", 400);
    }

    // Fetch plant
    const [plantRows] = await db.promise().query(
      `SELECT p.*, v.name AS vendor_name, v.id AS v_id, v.phone AS vendor_phone, v.email AS vendor_email
       FROM plants p
       LEFT JOIN users v ON v.id = p.vendor_id
       WHERE p.id = ? LIMIT 1`,
      [plant_id]
    );

    if (!plantRows.length) {
      return sendError(res, "Plant not found", 404);
    }

    const plant = plantRows[0];

    if (plant.status !== "approved") {
      return sendError(res, "This plant is not available for purchase", 400);
    }

    if (!plant.vendor_id) {
      return sendError(res, "This plant is not available from a vendor yet", 400);
    }

    if (Number(plant.stock_quantity) <= 0) {
      return sendError(res, "This plant is currently out of stock", 400);
    }

    if (qty > Number(plant.stock_quantity)) {
      return sendError(res, `Only ${plant.stock_quantity} unit(s) available in stock`, 400);
    }

    const unitPrice = Number(plant.price || 0);
    const totalAmount = unitPrice * qty;

    // Fetch user
    const [userRows] = await db.promise().query(
      `SELECT name, email, phone, address, city, state, pincode, country FROM users WHERE id = ? LIMIT 1`,
      [userId]
    );
    const user = userRows[0] || {};

    // Resolve delivery address
    let addressStr = null;
    if (delivery_address && typeof delivery_address === "object") {
      addressStr = [
        delivery_address.house_no,
        delivery_address.street,
        delivery_address.landmark,
        delivery_address.city,
        delivery_address.state,
        delivery_address.pincode,
        delivery_address.country,
      ]
        .map((v) => (v == null ? "" : String(v).trim()))
        .filter(Boolean)
        .join(", ");
    } else if (delivery_address && typeof delivery_address === "string") {
      addressStr = delivery_address.trim();
    }

    if (!addressStr) {
      return sendError(res, "A delivery address is required", 400);
    }

    const resolvedCustomerName =
      customer_name && String(customer_name).trim()
        ? String(customer_name).trim()
        : user.name || null;
    const resolvedCustomerPhone =
      customer_phone && String(customer_phone).trim()
        ? String(customer_phone).trim()
        : user.phone || null;
    const resolvedCustomerEmail =
      customer_email && String(customer_email).trim()
        ? String(customer_email).trim()
        : user.email || null;

    const orderRef = `ORD-${Date.now().toString().slice(-9)}-${Math.floor(1000 + Math.random() * 9000)}`;

    const [result] = await db.promise().query(
      `INSERT INTO orders
       (order_id, user_id, plant_id, vendor_id, quantity, unit_price, total_amount, delivery_address, order_status, payment_method, payment_status, status, customer_name, customer_phone, customer_email)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?)`,
      [
        orderRef,
        userId,
        plant.id,
        plant.vendor_id,
        qty,
        unitPrice,
        totalAmount,
        addressStr,
        ORDER_STATUS.PENDING_VENDOR_APPROVAL,
        payment_method,
        "Pending",
        resolvedCustomerName,
        resolvedCustomerPhone,
        resolvedCustomerEmail || null,
      ]
    );

    const orderId = result.insertId;
    const full = await fetchOrder(orderId);

    if (!full) {
      return sendError(res, "Order was created but could not be loaded", 500);
    }

    // Tracking
    await logTracking({
      orderId: full.id,
      order_id: full.order_id,
      status: ORDER_STATUS.PENDING_VENDOR_APPROVAL,
      location: "GreenMitra Fulfillment",
      notes: `Order placed — ${qty} x ${plant.name || plant.plant_name}. Awaiting vendor approval.`,
      updated_by: userId,
    });

    // Vendor notification
    await createNotification({
      userId: plant.vendor_id,
      vendorId: plant.vendor_id,
      orderId: full.id,
      type: "new_order",
      title: "New order request",
      message: `A new order ${full.order_id} (${qty} x ${plant.name || plant.plant_name}) has been placed. Please review and approve.`,
    });

    emitNotification(plant.vendor_id, {
      orderId: full.id,
      type: "new_order",
      message: `New order ${full.order_id} awaits your approval.`,
    });

    createdOrders.push({
      order_id: full.order_id,
      id: full.id,
      ...formatOrderSummary(full),
    });
  }

  return sendSuccess(
    res,
    "Checkout completed successfully",
    { orders: createdOrders },
    201
  );
});


// ===========================================================================
// USER: MY ORDERS
// ===========================================================================

exports.getMyOrders = asyncHandler(
  async (req, res) => {
    const userId =
      req.userId;

    const [rows] =
      await db.promise().query(
        `
        SELECT
          o.*,

          p.name AS plant_name,
          p.scientific_name,
          p.image_url AS plant_image,

          v.name AS vendor_name,
          v.phone AS vendor_phone,
          v.email AS vendor_email

        FROM orders o

        LEFT JOIN plants p
          ON p.id = o.plant_id

        LEFT JOIN users v
          ON v.id = o.vendor_id

        WHERE o.user_id = ?

        ORDER BY o.created_at DESC
        `,
        [userId]
      );

    return sendSuccess(
      res,
      "Orders fetched successfully",
      rows.map(formatOrderSummary)
    );
  }
);

// ===========================================================================
// GET ORDER BY ID
// ===========================================================================

exports.getOrderById = asyncHandler(
  async (req, res) => {
    const order =
      await fetchOrder(
        req.params.orderId
      );

    if (!order) {
      return sendError(
        res,
        "Order not found",
        404
      );
    }

    const role =
      normalizeRole(
        req.userRole
      );

    if (
      role === "customer" &&
      Number(order.user_id) !==
        Number(req.userId)
    ) {
      return sendError(
        res,
        "Unauthorized",
        403
      );
    }

    if (
      role === "vendor" &&
      Number(order.vendor_id) !==
        Number(req.userId)
    ) {
      return sendError(
        res,
        "Unauthorized",
        403
      );
    }

    return sendSuccess(
      res,
      "Order fetched successfully",
      formatOrderFull(order)
    );
  }
);

// ===========================================================================
// CANCEL ORDER
// ===========================================================================

exports.cancelOrder = asyncHandler(
  async (req, res) => {
    const userId =
      req.userId;

    const role =
      normalizeRole(
        req.userRole
      );

    const order =
      await fetchOrder(
        req.params.orderId
      );

    if (!order) {
      return sendError(
        res,
        "Order not found",
        404
      );
    }

    if (
      role === "customer" &&
      Number(order.user_id) !==
        Number(userId)
    ) {
      return sendError(
        res,
        "Unauthorized",
        403
      );
    }

    if (
      !CANCELABLE_STATUSES.includes(
        order.order_status
      )
    ) {
      return sendError(
        res,
        "This order can no longer be cancelled",
        400
      );
    }

    const reason =
      req.body &&
      req.body.reason
        ? String(req.body.reason)
        : "";

    const result =
      await applyStatusTransition(
        order.id,
        ORDER_STATUS.CANCELLED,
        userId,
        role,
        {
          notes: reason
            ? `Cancelled: ${reason}`
            : "Order cancelled",
        }
      );

    if (!result.ok) {
      return sendError(
        res,
        result.error,
        400
      );
    }

    return sendSuccess(
      res,
      "Order cancelled successfully",
      formatOrderSummary(
        result.order
      )
    );
  }
);

// ===========================================================================
// ORDER TRACKING
// ===========================================================================

exports.getOrderTracking =
  asyncHandler(
    async (req, res) => {
      const order =
        await fetchOrder(
          req.params.orderId
        );

      if (!order) {
        return sendError(
          res,
          "Order not found",
          404
        );
      }

      const role =
        normalizeRole(
          req.userRole
        );

      if (
        role === "customer" &&
        Number(order.user_id) !==
          Number(req.userId)
      ) {
        return sendError(
          res,
          "Unauthorized",
          403
        );
      }

      if (
        role === "vendor" &&
        Number(order.vendor_id) !==
          Number(req.userId)
      ) {
        return sendError(
          res,
          "Unauthorized",
          403
        );
      }

      const [rows] =
        await db.promise().query(
          `
          SELECT
            ot.*,
            u.name AS updated_by_name

          FROM order_tracking ot

          LEFT JOIN users u
            ON u.id = ot.updated_by

          WHERE ot.order_id = ?

          ORDER BY ot.created_at ASC
          `,
          [order.id]
        );

      return sendSuccess(
        res,
        "Order tracking fetched successfully",
        {
          order:
            formatOrderSummary(order),

          tracking:
            rows,
        }
      );
    }
  );

// ===========================================================================
// INITIATE PAYMENT
// ===========================================================================

exports.initiatePayment =
  asyncHandler(
    async (req, res) => {
      const userId =
        req.userId;

      const role =
        normalizeRole(
          req.userRole
        );

      const method =
        req.body &&
        req.body.method
          ? String(req.body.method)
          : "";

      if (
        !["cod", "online"].includes(
          method
        )
      ) {
        return sendError(
          res,
          "Valid payment method (cod|online) is required",
          400
        );
      }

      const order =
        await fetchOrder(
          req.params.orderId
        );

      if (!order) {
        return sendError(
          res,
          "Order not found",
          404
        );
      }

      if (
        Number(order.user_id) !==
        Number(userId)
      ) {
        return sendError(
          res,
          "Unauthorized",
          403
        );
      }

      // Payment is allowed after vendor approval, or after a failed online
      // attempt that the customer is retrying.
      if (
        order.order_status !==
        ORDER_STATUS.APPROVED_AWAITING_PAYMENT &&
        order.order_status !==
        ORDER_STATUS.PAYMENT_FAILED
      ) {
        return sendError(
          res,
          "Payment can only be initiated after vendor approval",
          400
        );
      }

      // -----------------------------------------------------
      // Prevent duplicate paid payment
      // -----------------------------------------------------

      const [paidRows] =
        await db.promise().query(
          `
          SELECT id

          FROM payments

          WHERE order_id = ?
            AND payment_status = 'Paid'

          LIMIT 1
          `,
          [order.id]
        );

      if (paidRows.length) {
        return sendError(
          res,
          "Order already paid",
          400
        );
      }

      // =====================================================
      // COD
      // =====================================================

      if (method === "cod") {
        const [pay] =
          await db.promise().query(
            `
            INSERT INTO payments
            (
              order_id,
              user_id,
              amount,
              payment_method,
              payment_status,
              transaction_id,
              payment_date
            )

            VALUES
            (
              ?,
              ?,
              ?,
              'cod',
              'Pending',
              ?,
              NOW()
            )
            `,
            [
              order.id,
              userId,
              order.total_amount,
              `COD-${order.order_id}`,
            ]
          );

        await db.promise().query(
          `
          UPDATE orders

          SET
            payment_method = 'cod',
            payment_status = 'Pending'

          WHERE id = ?
          `,
          [order.id]
        );

        // COD confirmed
        const codTransition =
          await applyStatusTransition(
            order.id,
            ORDER_STATUS.COD_CONFIRMED,
            userId,
            role,
            {
              notes:
                "Cash on Delivery selected — payment pending on delivery",
            }
          );

        if (!codTransition.ok) {
          return sendError(
            res,
            codTransition.error,
            400
          );
        }

        // Order confirmed
        const confirmTransition =
          await applyStatusTransition(
            order.id,
            ORDER_STATUS.ORDER_CONFIRMED,
            userId,
            role,
            {
              location:
                "Vendor Facility",
              notes:
                "COD order confirmed — preparing your plant",
            }
          );

        if (!confirmTransition.ok) {
          return sendError(
            res,
            confirmTransition.error,
            400
          );
        }

        emitOrderUpdate(
          order.id,
          userId,
          {
            type: "payment_update",
            payment_method: "cod",
            payment_status: "Pending",
          }
        );

        return sendSuccess(
          res,
          "COD order confirmed",
          {
            ...formatOrderSummary(
              await fetchOrder(
                order.id
              )
            ),

            payment: {
              id: pay.insertId,
              method: "cod",
              status: "Pending",
              transaction_id:
                `COD-${order.order_id}`,
            },
          }
        );
      }

      // =====================================================
      // ONLINE PAYMENT
      // =====================================================

      const intent =
        await createPaymentIntent({
          orderId: order.id,
          orderRef: order.order_id,
          amount: order.total_amount,
          currency: "INR",
          userName:
            order.user_name,
          userEmail:
            order.user_email,
        });

      // -----------------------------------------------------
      // Save payment as Processing
      // -----------------------------------------------------

      const transactionReference =
        intent.gateway === "razorpay"
          ? `rzp_${intent.gateway_order_id}`
          : `test_${intent.gateway_order_id}`;

      const [pay] =
        await db.promise().query(
          `
         INSERT INTO payments
(
  order_id,
  user_id,
  amount,
  payment_method,
  transaction_id,
  gateway_order_id,
  payment_status,
  payment_date
)

         VALUES
(
  ?,
  ?,
  ?,
  'online',
  ?,
  ?,
  'Processing',
  NOW()
)
          `,
         [
  order.id,
  userId,
  order.total_amount,
  transactionReference,
  intent.gateway_order_id,
]
        );

      await db.promise().query(
        `
        UPDATE orders

        SET
          payment_method = 'online',
          payment_status = 'Processing',
          transaction_id = ?

        WHERE id = ?
        `,
        [
          transactionReference,
          order.id,
        ]
      );

      // -----------------------------------------------------
      // Move order to payment_processing
      // -----------------------------------------------------

      const transition =
        await applyStatusTransition(
          order.id,
          ORDER_STATUS.PAYMENT_PROCESSING,
          userId,
          role,
          {
            notes:
              "Online payment initiated — awaiting confirmation",
          }
        );

      if (!transition.ok) {
        return sendError(
          res,
          transition.error,
          400
        );
      }

      emitOrderUpdate(
        order.id,
        userId,
        {
          type: "payment_update",
          payment_method: "online",
          payment_status: "Processing",
        }
      );

      return sendSuccess(
        res,
        "Payment intent created",
        {
          order_id:
            order.order_id,

          id:
            order.id,

          payment: {
            id:
              pay.insertId,

            method:
              "online",

            status:
              "Processing",

            amount:
              Number(order.total_amount),

            gateway:
              intent.gateway,

            test_mode:
              Boolean(intent.test_mode),

            key_id:
              intent.key_id,

            gateway_order_id:
              intent.gateway_order_id,

            currency:
              intent.currency,

            name:
              intent.name,

            description:
              intent.description,
          },
        }
      );
    }
  );

// ===========================================================================
// VERIFY PAYMENT
// ===========================================================================

exports.verifyPayment =
  asyncHandler(
    async (req, res) => {
      const userId =
        req.userId;

      const {
        paymentId,
        signature,
        gatewayOrderId,
      } = req.body || {};

      const order =
        await fetchOrder(
          req.params.orderId
        );

      if (!order) {
        return sendError(
          res,
          "Order not found",
          404
        );
      }

      if (
        Number(order.user_id) !==
        Number(userId)
      ) {
        return sendError(
          res,
          "Unauthorized",
          403
        );
      }

      const completedStatuses = [
        ORDER_STATUS.PAYMENT_COMPLETED,
        ORDER_STATUS.COD_CONFIRMED,
        ORDER_STATUS.ORDER_CONFIRMED,
        ORDER_STATUS.PREPARING_PLANT,
        ORDER_STATUS.PACKED,
        ORDER_STATUS.PICKED_UP,
        ORDER_STATUS.IN_TRANSIT,
        ORDER_STATUS.OUT_FOR_DELIVERY,
        ORDER_STATUS.DELIVERED,
      ];

      if (
        order.payment_status === "Paid" ||
        completedStatuses.includes(order.order_status)
      ) {
        return sendSuccess(
          res,
          "Payment already completed",
          formatOrderSummary(order)
        );
      }

      if (
        order.order_status !==
        ORDER_STATUS.PAYMENT_PROCESSING
      ) {
        return sendError(
          res,
          "Payment is not in a verifiable state",
          400
        );
      }

      const [pendingPayments] =
        await db.promise().query(
          `
          SELECT
            id,
            gateway_order_id,
            amount

          FROM payments

          WHERE order_id = ?
            AND payment_status = 'Processing'
            AND payment_method = 'online'

          ORDER BY id DESC

          LIMIT 1
          `,
          [order.id]
        );

      const pendingPayment =
        pendingPayments[0];

      if (
        !pendingPayment ||
        !pendingPayment.gateway_order_id
      ) {
        return sendError(
          res,
          "No pending online payment was found for this order",
          400
        );
      }

      // -----------------------------------------------------
      // IMPORTANT RAZORPAY / TEST FIX
      // -----------------------------------------------------
      //
      // Do NOT hard-code gateway = "razorpay".
      //
      // When PAYMENT_GATEWAY=test,
      // paymentService.verifyPayment()
      // must receive "test".
      //
      const gateway =
        GATEWAY === "razorpay"
          ? "razorpay"
          : "test";

      let verified = false;

      if (gateway === "razorpay") {
        const razorpayVerification =
          await verifyRazorpayPayment({
            gatewayOrderId:
              pendingPayment.gateway_order_id,
            paymentId,
            signature,
            expectedAmount:
              order.total_amount,
            expectedCurrency:
              "INR",
          });

        verified =
          Boolean(
            razorpayVerification &&
            razorpayVerification.verified
          );
      } else {
        verified = verifyGatewayPayment({
          gateway,
          signature,
          gatewayOrderId:
            pendingPayment.gateway_order_id,
          paymentId,
        });
      }

      // -----------------------------------------------------
      // Payment failed
      // -----------------------------------------------------

      if (!verified) {
        await db.promise().query(
          `
          UPDATE payments

          SET payment_status = 'Failed'

          WHERE order_id = ?

            AND payment_status = 'Processing'

          ORDER BY id DESC

          LIMIT 1
          `,
          [order.id]
        );

        await db.promise().query(
          `
          UPDATE orders

          SET payment_status = 'Failed'

          WHERE id = ?
          `,
          [order.id]
        );

        const failedTransition =
          await applyStatusTransition(
            order.id,
            ORDER_STATUS.PAYMENT_FAILED,
            userId,
            normalizeRole(
              req.userRole
            ),
            {
              notes:
                "Online payment verification failed",
            }
          );

        if (!failedTransition.ok) {
          return sendError(
            res,
            failedTransition.error,
            400
          );
        }

        return sendError(
          res,
          "Payment verification failed",
          400
        );
      }

      // -----------------------------------------------------
      // Payment successful
      // -----------------------------------------------------

      const transactionId =
        paymentId ||
        signature ||
        order.transaction_id ||
        null;

      const [payUpdate] =
        await db.promise().query(
          `
          UPDATE payments

          SET
            payment_status = 'Paid',
            transaction_id = ?,
            payment_date = NOW()

          WHERE order_id = ?

            AND payment_status = 'Processing'

            AND payment_method = 'online'
          `,
          [
            transactionId,
            order.id,
          ]
        );

      if (
        payUpdate.affectedRows === 0
      ) {
        return sendError(
          res,
          "Payment already processed or not found",
          400
        );
      }

      await db.promise().query(
        `
        UPDATE orders

        SET
          payment_method = 'online',
          payment_status = 'Paid',
          transaction_id = ?

        WHERE id = ?
        `,
        [
          transactionId,
          order.id,
        ]
      );

      // -----------------------------------------------------
      // payment_processing
      // → payment_completed
      // -----------------------------------------------------

      const paymentCompleted =
        await applyStatusTransition(
          order.id,
          ORDER_STATUS.PAYMENT_COMPLETED,
          userId,
          normalizeRole(
            req.userRole
          ),
          {
            notes:
              `Payment successful. Transaction: ${
                transactionId || "N/A"
              }`,
          }
        );

      if (!paymentCompleted.ok) {
        return sendError(
          res,
          paymentCompleted.error,
          400
        );
      }

      // -----------------------------------------------------
      // payment_completed
      // → order_confirmed
      // -----------------------------------------------------

      const orderConfirmed =
        await applyStatusTransition(
          order.id,
          ORDER_STATUS.ORDER_CONFIRMED,
          userId,
          normalizeRole(
            req.userRole
          ),
          {
            location:
              "Vendor Facility",

            notes:
              "Payment successful — order confirmed and preparing your plant",
          }
        );

      if (!orderConfirmed.ok) {
        return sendError(
          res,
          orderConfirmed.error,
          400
        );
      }

      // -----------------------------------------------------
      // Notify vendor
      // -----------------------------------------------------

      if (order.vendor_id) {
        await createNotification({
          userId:
            order.vendor_id,

          vendorId:
            order.vendor_id,

          orderId:
            order.id,

          type:
            "payment_completed",

          title:
            "Payment received",

          message:
            `Customer paid for order ${order.order_id}. ` +
            `You can now prepare the shipment.`,
        });

        emitNotification(
          order.vendor_id,
          {
            orderId:
              order.id,

            type:
              "payment_completed",
          }
        );
      }

      const refreshed =
        await fetchOrder(
          order.id
        );

      return sendSuccess(
        res,
        "Payment successful and order confirmed",
        formatOrderSummary(
          refreshed
        )
      );
    }
  );

// ===========================================================================
// VENDOR: GET ORDERS
// ===========================================================================

exports.getVendorOrders =
  asyncHandler(
    async (req, res) => {
      const vendorId =
        req.userId;

      const role =
        normalizeRole(
          req.userRole
        );

      const [rows] =
        await db.promise().query(
          `
          SELECT
            o.*,

            p.name AS plant_name,
            p.scientific_name,
            p.image_url AS plant_image,

            u.name AS user_name,
            u.email AS user_email,
            u.phone AS user_phone

          FROM orders o

          LEFT JOIN plants p
            ON p.id = o.plant_id

          LEFT JOIN users u
            ON u.id = o.user_id

          ${
            role === "admin"
              ? ""
              : "WHERE o.vendor_id = ?"
          }

          ORDER BY o.created_at DESC
          `,
          role === "admin"
            ? []
            : [vendorId]
        );

      return sendSuccess(
        res,
        "Orders fetched successfully",
        rows.map(
          formatOrderSummary
        )
      );
    }
  );

// ===========================================================================
// VENDOR: APPROVE
// ===========================================================================

exports.approveOrder =
  asyncHandler(
    async (req, res) => {
      const vendorId =
        req.userId;

      const role =
        normalizeRole(
          req.userRole
        );

      const order =
        await fetchOrder(
          req.params.orderId
        );

      if (!order) {
        return sendError(
          res,
          "Order not found",
          404
        );
      }

      if (
        role !== "admin" &&
        Number(order.vendor_id) !==
          Number(vendorId)
      ) {
        return sendError(
          res,
          "Unauthorized",
          403
        );
      }

      if (
        order.order_status !==
        ORDER_STATUS.PENDING_VENDOR_APPROVAL
      ) {
        return sendError(
          res,
          "Only pending orders can be approved",
          400
        );
      }

      const result =
        await applyStatusTransition(
          order.id,
          ORDER_STATUS.APPROVED_AWAITING_PAYMENT,
          vendorId,
          role,
          {
            location:
              "Vendor Facility",

            notes:
              req.body &&
              req.body.notes
                ? `Approved: ${req.body.notes}`
                : "Order approved by vendor — awaiting payment",
          }
        );

      if (!result.ok) {
        return sendError(
          res,
          result.error,
          400
        );
      }

      if (
        req.body &&
        req.body.expected_delivery_date
      ) {
        await db.promise().query(
          `
          UPDATE orders

          SET expected_delivery_date = ?

          WHERE id = ?
          `,
          [
            req.body.expected_delivery_date,
            order.id,
          ]
        );
      }

      const refreshed =
        await fetchOrder(
          order.id
        );

      return sendSuccess(
        res,
        "Order approved",
        formatOrderSummary(
          refreshed
        )
      );
    }
  );

// ===========================================================================
// VENDOR: REJECT
// ===========================================================================

exports.rejectOrder =
  asyncHandler(
    async (req, res) => {
      const vendorId =
        req.userId;

      const role =
        normalizeRole(
          req.userRole
        );

      const order =
        await fetchOrder(
          req.params.orderId
        );

      if (!order) {
        return sendError(
          res,
          "Order not found",
          404
        );
      }

      if (
        role !== "admin" &&
        Number(order.vendor_id) !==
          Number(vendorId)
      ) {
        return sendError(
          res,
          "Unauthorized",
          403
        );
      }

      if (
        order.order_status !==
        ORDER_STATUS.PENDING_VENDOR_APPROVAL
      ) {
        return sendError(
          res,
          "Only pending orders can be rejected",
          400
        );
      }

      const reason =
        req.body &&
        req.body.reason
          ? ` - ${req.body.reason}`
          : "";

      const result =
        await applyStatusTransition(
          order.id,
          ORDER_STATUS.REJECTED,
          vendorId,
          role,
          {
            notes:
              `Rejected by vendor${reason}`,
          }
        );

      if (!result.ok) {
        return sendError(
          res,
          result.error,
          400
        );
      }

      return sendSuccess(
        res,
        "Order rejected",
        formatOrderSummary(
          result.order
        )
      );
    }
  );

// ===========================================================================
// VENDOR: UPDATE ORDER STATUS
// ===========================================================================

exports.updateVendorOrderStatus =
  asyncHandler(
    async (req, res) => {
      const vendorId =
        req.userId;

      const role =
        normalizeRole(
          req.userRole
        );

      const {
        status,
        location,
        notes,
        tracking_number,
        expected_delivery_date,
      } = req.body || {};

      const order =
        await fetchOrder(
          req.params.orderId
        );

      if (!order) {
        return sendError(
          res,
          "Order not found",
          404
        );
      }

      if (
        role !== "admin" &&
        Number(order.vendor_id) !==
          Number(vendorId)
      ) {
        return sendError(
          res,
          "Unauthorized",
          403
        );
      }

      if (!status) {
        return sendError(
          res,
          "status is required",
          400
        );
      }

      if (
        !VENDOR_TRACKING_STATUSES.includes(
          status
        )
      ) {
        return sendError(
          res,
          "Invalid vendor shipment status",
          400
        );
      }

      const allowed =
        VALID_TRANSITIONS[
          order.order_status
        ] || [];

      if (
        !allowed.includes(status)
      ) {
        return sendError(
          res,
          `Invalid status transition from ${order.order_status} to ${status}`,
          400
        );
      }

      // -----------------------------------------------------
      // Shipment metadata
      // -----------------------------------------------------

      const sets = [];
      const params = [];

      if (tracking_number) {
        sets.push(
          "tracking_number = ?"
        );

        params.push(
          tracking_number
        );
      }

      if (location) {
        sets.push(
          "current_location = ?"
        );

        params.push(
          location
        );
      }

      if (expected_delivery_date) {
        sets.push(
          "expected_delivery_date = ?"
        );

        params.push(
          expected_delivery_date
        );
      }

      if (sets.length) {
        await db.promise().query(
          `
          UPDATE orders

          SET ${sets.join(", ")}

          WHERE id = ?
          `,
          [
            ...params,
            order.id,
          ]
        );
      }

      const result =
        await applyStatusTransition(
          order.id,
          status,
          vendorId,
          role,
          {
            location,
            notes,
          }
        );

      if (!result.ok) {
        return sendError(
          res,
          result.error,
          400
        );
      }

      return sendSuccess(
        res,
        "Order status updated",
        formatOrderSummary(
          await fetchOrder(
            order.id
          )
        )
      );
    }
  );

// ===========================================================================
// VENDOR: UPDATE TRACKING
// ===========================================================================

exports.updateVendorTracking =
  asyncHandler(
    async (req, res) => {
      const vendorId =
        req.userId;

      const role =
        normalizeRole(
          req.userRole
        );

      const {
        location,
        notes,
        tracking_number,
        expected_delivery_date,
      } = req.body || {};

      const order =
        await fetchOrder(
          req.params.orderId
        );

      if (!order) {
        return sendError(
          res,
          "Order not found",
          404
        );
      }

      if (
        role !== "admin" &&
        Number(order.vendor_id) !==
          Number(vendorId)
      ) {
        return sendError(
          res,
          "Unauthorized",
          403
        );
      }

      const sets = [];
      const params = [];

      if (tracking_number) {
        sets.push(
          "tracking_number = ?"
        );

        params.push(
          tracking_number
        );
      }

      if (location) {
        sets.push(
          "current_location = ?"
        );

        params.push(
          location
        );
      }

      if (expected_delivery_date) {
        sets.push(
          "expected_delivery_date = ?"
        );

        params.push(
          expected_delivery_date
        );
      }

      if (notes) {
        sets.push(
          "notes = CONCAT(COALESCE(notes, ''), ?)"
        );

        params.push(
          `${order.notes ? "\n" : ""}${notes}`
        );
      }

      if (sets.length) {
        await db.promise().query(
          `
          UPDATE orders

          SET ${sets.join(", ")}

          WHERE id = ?
          `,
          [
            ...params,
            order.id,
          ]
        );
      }

      if (
        location ||
        notes
      ) {
        await logTracking({
          orderId:
            order.id,

          order_id:
            order.order_id,

          status:
            order.order_status,

          location,
          notes,

          updated_by:
            vendorId,
        });
      }

      return sendSuccess(
        res,
        "Tracking updated",
        formatOrderSummary(
          await fetchOrder(
            order.id
          )
        )
      );
    }
  );

// ===========================================================================
// ADMIN: GET ALL ORDERS
// ===========================================================================

exports.getAllOrders =
  asyncHandler(
    async (req, res) => {
      const where = [];
      const params = [];

      const {
        status: statusFilter,
        vendor_id,
        search,
      } = req.query || {};

      if (statusFilter) {
        where.push(
          "o.order_status = ?"
        );

        params.push(
          statusFilter
        );
      }

      if (vendor_id) {
        where.push(
          "o.vendor_id = ?"
        );

        params.push(
          Number(vendor_id)
        );
      }

      if (search) {
        const escaped =
          String(search).replace(
            /[\\%_]/g,
            "\\$&"
          );

        const like =
          `%${escaped}%`;

        where.push(
          `
          (
            o.order_id LIKE ?
            OR u.name LIKE ?
            OR v.name LIKE ?
            OR p.name LIKE ?
          )
          `
        );

        params.push(
          like,
          like,
          like,
          like
        );
      }

      const whereSql =
        where.length
          ? `WHERE ${where.join(" AND ")}`
          : "";

      const [rows] =
        await db.promise().query(
          `
          SELECT
            o.*,

            p.name AS plant_name,
            p.scientific_name,
            p.image_url AS plant_image,

            u.name AS user_name,
            u.email AS user_email,

            v.name AS vendor_name,
            v.email AS vendor_email

          FROM orders o

          LEFT JOIN plants p
            ON p.id = o.plant_id

          LEFT JOIN users u
            ON u.id = o.user_id

          LEFT JOIN users v
            ON v.id = o.vendor_id

          ${whereSql}

          ORDER BY o.created_at DESC
          `,
          params
        );

      return sendSuccess(
        res,
        "All orders fetched successfully",
        rows.map(
          formatOrderSummary
        )
      );
    }
  );

// ===========================================================================
// ADMIN: GET ONE ORDER
// ===========================================================================

exports.getAdminOrderById =
  asyncHandler(
    async (req, res) => {
      const order =
        await fetchOrder(
          req.params.orderId
        );

      if (!order) {
        return sendError(
          res,
          "Order not found",
          404
        );
      }

      const [payments] =
        await db.promise().query(
          `
          SELECT *

          FROM payments

          WHERE order_id = ?

          ORDER BY created_at DESC
          `,
          [order.id]
        );

      const [tracking] =
        await db.promise().query(
          `
          SELECT
            ot.*,
            u.name AS updated_by_name

          FROM order_tracking ot

          LEFT JOIN users u
            ON u.id = ot.updated_by

          WHERE ot.order_id = ?

          ORDER BY ot.created_at ASC
          `,
          [order.id]
        );

      return sendSuccess(
        res,
        "Order fetched successfully",
        {
          order:
            formatOrderFull(order),

          payments,

          tracking,
        }
      );
    }
  );

// ===========================================================================
// ADMIN: UPDATE ORDER STATUS
// ===========================================================================

exports.updateAdminOrderStatus =
  asyncHandler(
    async (req, res) => {
      const {
        status,
        location,
        notes,
      } = req.body || {};

      if (!status) {
        return sendError(
          res,
          "status is required",
          400
        );
      }

      const allStatuses =
        Object.values(
          ORDER_STATUS
        );

      if (
        !allStatuses.includes(
          status
        )
      ) {
        return sendError(
          res,
          "Invalid status",
          400
        );
      }

      const order =
        await fetchOrder(
          req.params.orderId
        );

      if (!order) {
        return sendError(
          res,
          "Order not found",
          404
        );
      }

      const result =
        await applyStatusTransition(
          order.id,
          status,
          req.userId,
          "admin",
          {
            location,
            notes,
          }
        );

      if (!result.ok) {
        return sendError(
          res,
          result.error,
          400
        );
      }

      return sendSuccess(
        res,
        "Order status updated by admin",
        formatOrderSummary(
          await fetchOrder(
            order.id
          )
        )
      );
    }
  );

// ===========================================================================
// MULTI-ITEM CHECKOUT
// ===========================================================================

exports.checkout =
  asyncHandler(
    async (req, res) => {
      const userId =
        req.userId;

      const role =
        normalizeRole(
          req.userRole
        );

      if (
        role !== "customer" &&
        role !== "admin" &&
        role !== "vendor"
      ) {
        return sendError(
          res,
          "Only customers can place orders",
          403
        );
      }

      const {
        items,
        customer_name,
        customer_phone,
        customer_email,
        delivery_address,
        payment_method,
      } = req.body || {};

      // -----------------------------------------------------
      // Address
      // -----------------------------------------------------

      let resolvedAddress = "";

      if (
        delivery_address &&
        typeof delivery_address === "object"
      ) {
        resolvedAddress =
          resolveDeliveryAddress(
            {
              delivery_address,
            },
            {}
          ) || "";
      } else if (
        delivery_address &&
        typeof delivery_address === "string"
      ) {
        resolvedAddress =
          delivery_address.trim();
      }

      if (!resolvedAddress) {
        // Try stored user profile
        const [profileRows] =
          await db.promise().query(
            `
            SELECT
              name,
              email,
              phone,
              address,
              city,
              state,
              pincode,
              country

            FROM users

            WHERE id = ?

            LIMIT 1
            `,
            [userId]
          );

        const profile =
          profileRows[0] || {};

        resolvedAddress =
          resolveDeliveryAddress(
            {},
            profile
          ) || "";
      }

      if (!resolvedAddress) {
        return sendError(
          res,
          "A delivery address is required",
          400
        );
      }

      // -----------------------------------------------------
      // Cart validation
      // -----------------------------------------------------

      if (
        !Array.isArray(items) ||
        items.length === 0
      ) {
        return sendError(
          res,
          "Your cart is empty",
          400
        );
      }

      // -----------------------------------------------------
      // User
      // -----------------------------------------------------

      const [userRows] =
        await db.promise().query(
          `
          SELECT
            name,
            email,
            phone

          FROM users

          WHERE id = ?

          LIMIT 1
          `,
          [userId]
        );

      const user =
        userRows[0] || {};

      const resolvedCustomerName =
        customer_name &&
        String(customer_name).trim()
          ? String(customer_name).trim()
          : user.name || null;

      const resolvedCustomerPhone =
        customer_phone &&
        String(customer_phone).trim()
          ? String(customer_phone).trim()
          : user.phone || null;

      const resolvedCustomerEmail =
        customer_email &&
        String(customer_email).trim()
          ? String(customer_email).trim()
          : user.email || null;

      const resolvedPaymentMethod =
        ["cod", "online"].includes(
          payment_method
        )
          ? payment_method
          : "cod";

      // -----------------------------------------------------
      // Validate every item BEFORE inserting
      // -----------------------------------------------------

      const validated = [];

      for (
        const raw of items
      ) {
        const plant_id =
          Number(
            raw.plant_id
          );

        const qty =
          Number(
            raw.quantity
          );

        if (
          !Number.isInteger(
            plant_id
          ) ||
          plant_id <= 0
        ) {
          return sendError(
            res,
            "Each cart item needs a valid plant_id",
            400
          );
        }

        if (
          !Number.isInteger(qty) ||
          qty <= 0
        ) {
          return sendError(
            res,
            "Quantity must be a positive integer for every item",
            400
          );
        }

        const [plantRows] =
          await db.promise().query(
            `
            SELECT
              p.*,

              v.name AS vendor_name,
              v.id AS v_id,
              v.phone AS vendor_phone,
              v.email AS vendor_email

            FROM plants p

            LEFT JOIN users v
              ON v.id = p.vendor_id

            WHERE p.id = ?

            LIMIT 1
            `,
            [plant_id]
          );

        if (!plantRows.length) {
          return sendError(
            res,
            `Plant ${plant_id} not found`,
            404
          );
        }

        const plant =
          plantRows[0];

        if (
          plant.status !==
          "approved"
        ) {
          return sendError(
            res,
            `"${plant.name || plant.plant_name}" is not available for purchase`,
            400
          );
        }

        if (
          !plant.vendor_id
        ) {
          return sendError(
            res,
            `"${plant.name || plant.plant_name}" is not available from a vendor yet`,
            400
          );
        }

        if (
          Number(
            plant.stock_quantity
          ) <= 0
        ) {
          return sendError(
            res,
            `"${plant.name || plant.plant_name}" is out of stock`,
            400
          );
        }

        if (
          qty >
          Number(
            plant.stock_quantity
          )
        ) {
          return sendError(
            res,
            `Only ${plant.stock_quantity} unit(s) of "${plant.name || plant.plant_name}" available`,
            400
          );
        }

        const unitPrice =
          Number(
            plant.price || 0
          );

        validated.push({
          plant,
          qty,
          unitPrice,
        });
      }

      // -----------------------------------------------------
      // Create one marketplace order per cart item
      // -----------------------------------------------------

      const created = [];

      for (
        const item of validated
      ) {
        const {
          plant,
          qty,
          unitPrice,
        } = item;

        const totalAmount =
          unitPrice * qty;

        const orderRef =
          generateOrderId();

        const [result] =
          await db.promise().query(
            `
            INSERT INTO orders
            (
              order_id,
              user_id,
              plant_id,
              vendor_id,
              quantity,
              unit_price,
              total_amount,
              delivery_address,
              order_status,
              payment_method,
              payment_status,
              status,
              customer_name,
              customer_phone,
              customer_email
            )

            VALUES
            (
              ?,
              ?,
              ?,
              ?,
              ?,
              ?,
              ?,
              ?,
              ?,
              ?,
              'Pending',
              'pending',
              ?,
              ?,
              ?
            )
            `,
            [
              orderRef,
              userId,
              plant.id,
              plant.vendor_id,
              qty,
              unitPrice,
              totalAmount,
              resolvedAddress,
              ORDER_STATUS.PENDING_VENDOR_APPROVAL,
              resolvedPaymentMethod,
              resolvedCustomerName,
              resolvedCustomerPhone,
              resolvedCustomerEmail,
            ]
          );

        const orderId =
          result.insertId;

        // ---------------------------------------------------
        // FIXED:
        // We DO NOT use `order.order_id` here.
        // `order` does not exist.
        //
        // We use orderRef or fetch the newly-created order.
        // ---------------------------------------------------

        const full =
          await fetchOrder(
            orderId
          );

        if (!full) {
          return sendError(
            res,
            `Order ${orderRef} was created but could not be loaded`,
            500
          );
        }

        // ---------------------------------------------------
        // Tracking
        // ---------------------------------------------------

        await logTracking({
          orderId:
            full.id,

          order_id:
            full.order_id,

          status:
            ORDER_STATUS.PENDING_VENDOR_APPROVAL,

          location:
            "GreenMitra Fulfillment",

          notes:
            `Order placed — ${qty} x ${
              plant.name ||
              plant.plant_name
            }. Awaiting vendor approval.`,

          updated_by:
            userId,
        });

        // ---------------------------------------------------
        // Notify vendor
        // ---------------------------------------------------

        await createNotification({
          userId:
            plant.vendor_id,

          vendorId:
            plant.vendor_id,

          orderId:
            full.id,

          type:
            "new_order",

          title:
            "New order request",

          message:
            `A new order ${full.order_id} ` +
            `(${qty} x ${
              plant.name ||
              plant.plant_name
            }) has been placed. ` +
            `Please review and approve.`,
        });

        emitNotification(
          plant.vendor_id,
          {
            orderId:
              full.id,

            type:
              "new_order",

            message:
              `New order ${full.order_id} ` +
              `awaits your approval.`,
          }
        );

        // ---------------------------------------------------
        // Add successfully-created order
        // ---------------------------------------------------

        created.push(
          formatOrderSummary(
            full
          )
        );
      }

      // -----------------------------------------------------
      // Calculate cart total
      // -----------------------------------------------------

      const totalAmount =
        created.reduce(
          (
            total,
            order
          ) =>
            total +
            Number(
              order.total_amount || 0
            ),
          0
        );

      // -----------------------------------------------------
      // FINAL CHECKOUT RESPONSE
      // -----------------------------------------------------

      return sendSuccess(
        res,
        "Order placed successfully",
        {
          orders:
            created,

          order_ids:
            created.map(
              (order) =>
                order.order_id
            ),

          total_items:
            created.length,

          total_amount:
            totalAmount,

          payment_method:
            resolvedPaymentMethod,
        },
        201
      );
    }
  );

// ===========================================================================
// ADMIN: UPDATE TRACKING
// ===========================================================================

exports.updateAdminTracking =
  asyncHandler(
    async (req, res) => {
      const {
        status,
        location,
        notes,
        tracking_number,
        expected_delivery_date,
      } = req.body || {};

      const order =
        await fetchOrder(
          req.params.orderId
        );

      if (!order) {
        return sendError(
          res,
          "Order not found",
          404
        );
      }

      // -----------------------------------------------------
      // Shipment metadata
      // -----------------------------------------------------

      const sets = [];
      const params = [];

      if (tracking_number) {
        sets.push(
          "tracking_number = ?"
        );

        params.push(
          tracking_number
        );
      }

      if (location) {
        sets.push(
          "current_location = ?"
        );

        params.push(
          location
        );
      }

      if (expected_delivery_date) {
        sets.push(
          "expected_delivery_date = ?"
        );

        params.push(
          expected_delivery_date
        );
      }

      if (sets.length) {
        await db.promise().query(
          `
          UPDATE orders

          SET ${sets.join(", ")}

          WHERE id = ?
          `,
          [
            ...params,
            order.id,
          ]
        );
      }

      // -----------------------------------------------------
      // Status update
      // -----------------------------------------------------

      if (status) {
        const allStatuses =
          Object.values(
            ORDER_STATUS
          );

        if (
          !allStatuses.includes(
            status
          )
        ) {
          return sendError(
            res,
            "Invalid status",
            400
          );
        }

        const result =
          await applyStatusTransition(
            order.id,
            status,
            req.userId,
            "admin",
            {
              location,
              notes,
            }
          );

        if (!result.ok) {
          return sendError(
            res,
            result.error,
            400
          );
        }

        return sendSuccess(
          res,
          "Order status updated",
          formatOrderFull(
            await fetchOrder(
              order.id
            )
          )
        );
      }

      // -----------------------------------------------------
      // Tracking note
      // -----------------------------------------------------

      if (
        location ||
        notes
      ) {
        await logTracking({
          orderId:
            order.id,

          order_id:
            order.order_id,

          status:
            order.order_status,

          location,
          notes,

          updated_by:
            req.userId,
        });
      }

      return sendSuccess(
        res,
        "Tracking updated",
        formatOrderFull(
          await fetchOrder(
            order.id
          )
        )
      );
    }
  );

// ===========================================================================
// EXPORTS
// ===========================================================================

module.exports = {
  createOrder:
    exports.createOrder,

  checkout:
    exports.checkout,

  getMyOrders:
    exports.getMyOrders,

  getOrderById:
    exports.getOrderById,

  cancelOrder:
    exports.cancelOrder,

  getOrderTracking:
    exports.getOrderTracking,

  initiatePayment:
    exports.initiatePayment,

  verifyPayment:
    exports.verifyPayment,

  getVendorOrders:
    exports.getVendorOrders,

  approveOrder:
    exports.approveOrder,

  rejectOrder:
    exports.rejectOrder,

  updateVendorOrderStatus:
    exports.updateVendorOrderStatus,

  updateVendorTracking:
    exports.updateVendorTracking,

  getAllOrders:
    exports.getAllOrders,

  getAdminOrderById:
    exports.getAdminOrderById,

  updateAdminOrderStatus:
    exports.updateAdminOrderStatus,

  updateAdminTracking:
    exports.updateAdminTracking,

  fetchOrder,

  formatOrderSummary,

  formatOrderFull,
};
