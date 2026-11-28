import {
  getToken,
  getUserName,
  protectPage,
  logout,
  setupBfcacheProtection,
} from "./auth.js";

protectPage("student");
setupBfcacheProtection();

const token = getToken();
const API_BASE = "http://localhost:5000/api";

const STATUS_LABELS = {
  pending_vendor_approval: "Pending Vendor Approval",
  approved_awaiting_payment: "Approved - Awaiting Payment",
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

  // Legacy compatibility
  pending: "Pending",
  approved: "Approved",
  processing: "Processing",
  dispatched: "Dispatched",
  completed: "Completed",
};

const STATUS_COLORS = {
  pending_vendor_approval: "warning",
  approved_awaiting_payment: "info",
  payment_processing: "info",
  payment_completed: "success",
  payment_failed: "danger",
  cod_confirmed: "success",
  order_confirmed: "success",
  preparing_plant: "primary",
  packed: "primary",
  picked_up: "primary",
  in_transit: "info",
  out_for_delivery: "warning",
  delivered: "success",
  rejected: "danger",
  cancelled: "secondary",

  // Legacy compatibility
  pending: "warning",
  approved: "info",
  processing: "info",
  dispatched: "primary",
  completed: "success",
};

const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));

const formatMoney = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN")}`;

const getOrderStatus = (order) =>
  order?.order_status || order?.status || "pending";

const getOrderDate = (order) =>
  order?.placed_at || order?.created_at || null;

// =====================================================
// Username
// =====================================================

const usernameEl = document.getElementById("username");

if (usernameEl) {
  usernameEl.innerText = "👤 " + (getUserName() || "Student");
}

// =====================================================
// Quick Actions
// =====================================================

window.goPlants = () => {
  window.location.href = "../plants.html";
};

window.goOrders = () => {
  window.location.href = "../plant-order/my-orders.html";
};

window.goToMyOrders = () => {
  const ordersSection = document.getElementById("myOrdersContainer");

  if (ordersSection) {
    ordersSection.scrollIntoView({
      behavior: "smooth",
    });
  }
};

// =====================================================
// Stats
// =====================================================

const setStats = (stats) => {
  const setText = (id, value) => {
    const el = document.getElementById(id);

    if (el) {
      el.innerText = value;
    }
  };

  setText("totalOrders", stats.totalOrders);
  setText("activeOrders", stats.activeOrders);
  setText("delivered", stats.delivered);
  setText("spent", stats.totalItems);
};

const loadStats = async () => {
  if (!token) {
    setStats({
      totalOrders: 0,
      activeOrders: 0,
      delivered: 0,
      totalItems: 0,
    });

    return;
  }

  try {
    // NEW MARKETPLACE ENDPOINT
    const res = await fetch(`${API_BASE}/orders/my-orders`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const payload = await res.json();

    if (!res.ok) {
      const message =
        payload?.message ||
        payload?.error ||
        "Failed to load orders";

      throw new Error(message);
    }

    const data = payload?.data ?? payload;

    const orders = Array.isArray(data)
      ? data
      : Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data?.orders)
          ? data.orders
          : [];

    const totalOrdersCount = orders.length;

    const deliveredOrders = orders.filter((order) => {
      const status = getOrderStatus(order);
      return status === "delivered";
    }).length;

    const activeOrdersCount = orders.filter((order) => {
      const status = getOrderStatus(order);

      return ![
        "delivered",
        "cancelled",
        "rejected",
      ].includes(status);
    }).length;

    const totalItemsCount = orders.reduce(
      (sum, order) =>
        sum + Number(order.quantity || 0),
      0
    );

    setStats({
      totalOrders: totalOrdersCount,
      activeOrders: activeOrdersCount,
      delivered: deliveredOrders,
      totalItems: totalItemsCount,
    });
  } catch (err) {
    console.error("Failed to load dashboard stats:", err);

    setStats({
      totalOrders: 0,
      activeOrders: 0,
      delivered: 0,
      totalItems: 0,
    });
  }
};

// =====================================================
// My Orders
// =====================================================

const ordersContainer =
  document.getElementById("myOrdersContainer");

const loadMyOrders = async () => {
  if (!ordersContainer) {
    return;
  }

  ordersContainer.innerHTML = `
    <div class="text-center text-muted py-4">
      <div class="spinner-border text-success mb-2"></div>
      <br>
      Loading your orders...
    </div>
  `;

  if (!token) {
    ordersContainer.innerHTML = `
      <div class="alert alert-warning">
        Please log in to view your orders.
      </div>
    `;

    return;
  }

  try {
    // IMPORTANT:
    // Do NOT use /api/orders here.
    // The marketplace student endpoint is /api/orders/my-orders.
    const res = await fetch(
      `${API_BASE}/orders/my-orders`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const payload = await res.json();

    if (!res.ok) {
      const message =
        payload?.message ||
        payload?.error ||
        "Failed to load orders";

      throw new Error(message);
    }

    const data = payload?.data ?? payload;

    const orders = Array.isArray(data)
      ? data
      : Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data?.orders)
          ? data.orders
          : [];

    if (!orders.length) {
      ordersContainer.innerHTML = `
        <div class="card p-4 shadow-sm text-center">
          <i class="bi bi-bag-plus display-4 text-muted mb-3"></i>

          <h5>You haven't placed any orders yet</h5>

          <p class="text-muted">
            Browse plants and place your first order!
          </p>

          <a
            href="../order.html"
            class="btn btn-success"
          >
            <i class="bi bi-cart-plus me-1"></i>
            Order Plants
          </a>
        </div>
      `;

      return;
    }

    ordersContainer.innerHTML = orders
      .map((order) => {
        const status = getOrderStatus(order);

        const statusLabel =
          STATUS_LABELS[status] || status;

        const statusColor =
          STATUS_COLORS[status] || "secondary";

        const orderNumber =
          order.order_id || order.id;

        const orderDate =
          getOrderDate(order);

        return `
          <div class="card p-3 shadow-sm mb-3 order-card">

            <div class="d-flex justify-content-between align-items-start">

              <div>
                <h6 class="fw-bold mb-1">
                  Order #${escapeHtml(orderNumber)}
                </h6>

                <p class="small text-muted mb-1">
                  ${escapeHtml(
                    order.plant_name ||
                    order.plantName ||
                    "Unknown Plant"
                  )}
                </p>

                <p class="small mb-0">
                  <i class="bi bi-box me-1"></i>
                  Qty: ${Number(order.quantity || 0)}

                  <span class="mx-1">•</span>

                  <i class="bi bi-currency-rupee me-1"></i>
                  Total:
                  ${formatMoney(order.total_amount)}
                </p>

                ${
                  orderDate
                    ? `
                      <p class="small text-muted mb-0">
                        Placed:
                        ${new Date(
                          orderDate
                        ).toLocaleDateString()}
                      </p>
                    `
                    : ""
                }
              </div>

              <span class="badge bg-${statusColor}">
                ${escapeHtml(statusLabel)}
              </span>

            </div>

            ${
              order.vendor_name
                ? `
                  <div class="mt-2 small">
                    <strong>Vendor:</strong>
                    ${escapeHtml(order.vendor_name)}
                  </div>
                `
                : ""
            }

            ${
              order.payment_status
                ? `
                  <div class="mt-1 small">
                    <strong>Payment:</strong>
                    ${escapeHtml(order.payment_status)}
                  </div>
                `
                : ""
            }

            ${
              order.latest_trace_stage ||
              order.current_location
                ? `
                  <div class="mt-2 small">

                    ${
                      order.latest_trace_stage
                        ? `
                          <span class="badge bg-outline-success border border-success text-success">
                            <i class="bi bi-geo-alt me-1"></i>
                            ${escapeHtml(
                              order.latest_trace_stage
                            )}
                          </span>
                        `
                        : ""
                    }

                    ${
                      order.current_location
                        ? `
                          <span class="text-muted ms-2">
                            📍
                            ${escapeHtml(
                              order.current_location
                            )}
                          </span>
                        `
                        : ""
                    }

                  </div>
                `
                : `
                  <div class="mt-2 small text-muted">
                    <i class="bi bi-hourglass me-1"></i>
                    ${
                      status ===
                      "pending_vendor_approval"
                        ? "Waiting for vendor to approve..."
                        : "No tracking updates yet."
                    }
                  </div>
                `
            }

            <div class="mt-3">

              <button
                class="btn btn-outline-success btn-sm"
                onclick="viewOrderTrace(${Number(order.id)})"
              >
                <i class="bi bi-geo-alt me-2"></i>
                View Traceability
              </button>

            </div>

          </div>
        `;
      })
      .join("");
  } catch (err) {
    console.error(
      "Failed to load student orders:",
      err
    );

    ordersContainer.innerHTML = `
      <div class="alert alert-danger">
        <strong>Unable to load orders.</strong>
        <br>
        ${escapeHtml(err.message)}
      </div>
    `;
  }
};

// =====================================================
// View Order Tracking
// =====================================================

window.viewOrderTrace = async (orderId) => {
  try {
    const res = await fetch(
      `${API_BASE}/orders/${orderId}/tracking`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    const payload = await res.json();

    if (!res.ok) {
      const message =
        payload?.message ||
        payload?.error ||
        "Failed to load traceability";

      throw new Error(message);
    }

    const data = payload?.data ?? payload;

    const order = data?.order || {};
    const tracking =
      data?.tracking ||
      data?.timeline ||
      [];

    const currentLocation =
      data?.current_location ||
      order?.current_location ||
      null;

    const estimatedDelivery =
      data?.estimated_delivery ||
      order?.expected_delivery_date ||
      null;

    // -------------------------------------------------
    // Timeline
    // -------------------------------------------------

    let timelineHtml = "";

    if (tracking.length) {
      timelineHtml = tracking
        .map((log, index) => {
          const isLast =
            index === tracking.length - 1;

          const status =
            log.status ||
            log.stage ||
            "Updated";

          const location =
            log.location || "";

          const notes =
            log.notes ||
            log.note ||
            "";

          const timestamp =
            log.created_at ||
            log.recorded_at ||
            log.timestamp ||
            null;

          return `
            <div class="d-flex mb-3">

              <div class="flex-shrink-0">

                <div
                  class="
                    rounded-circle
                    d-flex
                    align-items-center
                    justify-content-center
                    ${
                      isLast
                        ? "bg-success"
                        : "bg-secondary"
                    }
                  "
                  style="
                    width: 30px;
                    height: 30px;
                  "
                >
                  <i
                    class="
                      bi
                      ${
                        isLast
                          ? "bi-arrow-right"
                          : "bi-check"
                      }
                      text-white
                      small
                    "
                  ></i>
                </div>

              </div>

              <div class="ms-2">

                <strong class="d-block">
                  ${escapeHtml(status)}
                </strong>

                ${
                  location
                    ? `
                      <small class="text-muted d-block">
                        📍
                        ${escapeHtml(location)}
                      </small>
                    `
                    : ""
                }

                ${
                  notes
                    ? `
                      <small class="text-muted d-block">
                        ${escapeHtml(notes)}
                      </small>
                    `
                    : ""
                }

                ${
                  timestamp
                    ? `
                      <small class="text-muted">
                        ${new Date(
                          timestamp
                        ).toLocaleString()}
                      </small>
                    `
                    : ""
                }

              </div>

            </div>
          `;
        })
        .join("");
    } else {
      timelineHtml = `
        <div class="text-center text-muted py-3">

          <i class="bi bi-info-circle me-1"></i>

          No traceability events recorded yet.

          <br>

          Your order will be traced once
          the vendor starts processing it.

        </div>
      `;
    }

    // -------------------------------------------------
    // Delivery
    // -------------------------------------------------

    let deliveryInfo = "";

    if (estimatedDelivery) {
      deliveryInfo = `
        <div class="alert alert-success py-2 small mb-2">

          <i class="bi bi-truck me-1"></i>

          Estimated delivery:

          <strong>
            ${new Date(
              estimatedDelivery
            ).toLocaleDateString()}
          </strong>

        </div>
      `;
    }

    // -------------------------------------------------
    // Current location
    // -------------------------------------------------

    let locationInfo = "";

    if (currentLocation) {
      locationInfo = `
        <div class="alert alert-info py-2 small mb-2">

          <i class="bi bi-geo-alt me-1"></i>

          Current location:

          <strong>
            ${escapeHtml(currentLocation)}
          </strong>

        </div>
      `;
    }

    // -------------------------------------------------
    // Vendor
    // -------------------------------------------------

    let vendorInfo = "";

    if (order.vendor_name) {
      vendorInfo = `
        <p class="mb-1">
          <strong>Vendor:</strong>

          ${escapeHtml(order.vendor_name)}

          ${
            order.vendor_phone
              ? `(${escapeHtml(
                  order.vendor_phone
                )})`
              : ""
          }
        </p>
      `;
    }

    // -------------------------------------------------
    // Modal
    // -------------------------------------------------

    const modalHtml = `
      <div
        class="modal fade show d-block"
        id="traceModal"
        tabindex="-1"
        style="background: rgba(0,0,0,0.5);"
      >

        <div
          class="
            modal-dialog
            modal-dialog-centered
            modal-lg
          "
        >

          <div
            class="modal-content"
            style="border-radius: 15px;"
          >

            <div class="modal-header">

              <h5 class="modal-title fw-bold">

                <i class="bi bi-geo-alt me-2"></i>

                Track Order #
                ${escapeHtml(
                  order.order_id ||
                  order.id ||
                  orderId
                )}

              </h5>

              <button
                type="button"
                class="btn-close"
                onclick="closeTraceModal()"
              ></button>

            </div>

            <div class="modal-body">

              <h6 class="fw-bold mb-3">
                Order Details
              </h6>

              <p class="mb-1">
                <strong>Plant:</strong>
                ${escapeHtml(
                  order.plant_name ||
                  "N/A"
                )}
              </p>

              <p class="mb-1">
                <strong>Quantity:</strong>
                ${Number(
                  order.quantity || 0
                )}
              </p>

              <p class="mb-1">
                <strong>Total:</strong>
                ${formatMoney(
                  order.total_amount
                )}
              </p>

              ${vendorInfo}

              ${locationInfo}

              ${deliveryInfo}

              <h6 class="fw-bold mb-3 mt-4">
                Traceability Timeline
              </h6>

              <div id="traceTimeline">
                ${timelineHtml}
              </div>

            </div>

          </div>

        </div>

      </div>
    `;

    // Remove an existing modal first
    const existingModal =
      document.getElementById("traceModal");

    if (existingModal) {
      existingModal.remove();
    }

    document.body.insertAdjacentHTML(
      "beforeend",
      modalHtml
    );
  } catch (err) {
    console.error(
      "Failed to load traceability:",
      err
    );

    alert(
      err.message ||
      "Failed to load traceability"
    );
  }
};

// =====================================================
// Close Tracking Modal
// =====================================================

window.closeTraceModal = () => {
  const modal =
    document.getElementById("traceModal");

  if (modal) {
    modal.remove();
  }
};

// =====================================================
// Logout
// =====================================================

window.logout = logout;

// =====================================================
// Initial Load
// =====================================================

loadStats();
loadMyOrders();