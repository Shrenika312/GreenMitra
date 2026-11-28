import {
  protectPage,
  logout,
  setupBfcacheProtection,
  getToken,
} from "./auth.js";
import { getNextStatuses } from "../store/js/store.js";

protectPage("admin");
setupBfcacheProtection();

const API_BASE = "http://localhost:5000/api";
const orderList = document.getElementById("orderList");
const token = getToken();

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

const statusLabels = {
  pending_vendor_approval: "Pending Vendor Approval",
  approved_awaiting_payment: "Approved — Awaiting Payment",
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

const statusColor = (status) => {
  switch (status) {
    case "pending_vendor_approval":
      return "warning";

    case "approved_awaiting_payment":
      return "info";

    case "payment_processing":
      return "primary";

    case "payment_completed":
    case "cod_confirmed":
    case "order_confirmed":
      return "success";

    case "preparing_plant":
    case "packed":
    case "picked_up":
    case "in_transit":
    case "out_for_delivery":
      return "primary";

    case "delivered":
      return "success";

    case "payment_failed":
    case "rejected":
    case "cancelled":
      return "danger";

    default:
      return "secondary";
  }
};

/**
 * Statuses the backend will accept for this order: the current status
 * (no-op selection) plus its valid transitions. The server rejects
 * anything else with 400 "Invalid status transition ...".
 */
const selectableStatuses = (currentStatus) => [
  currentStatus,
  ...getNextStatuses(currentStatus).filter((s) => s !== currentStatus),
];

const apiFetch = async (url, options = {}) => {
  const response = await fetch(url, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      payload.message ||
      payload.error ||
      "Request failed"
    );
  }

  return payload.data ?? payload;
};

const loadOrders = async () => {
  orderList.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border text-success mb-2"></div>
      <br>
      Loading orders...
    </div>
  `;

  try {
    /*
     * IMPORTANT:
     * Use marketplace admin endpoint.
     *
     * NOT:
     *   /api/orders
     *
     * Correct:
     *   /api/admin/orders
     */
    const data = await apiFetch(`${API_BASE}/admin/orders`);

    const orders = Array.isArray(data)
      ? data
      : Array.isArray(data.items)
        ? data.items
        : Array.isArray(data.orders)
          ? data.orders
          : [];

    if (!orders.length) {
      orderList.innerHTML = `
        <div class="text-center text-muted py-5">
          <i class="bi bi-bag-x display-4 d-block mb-3 text-secondary"></i>
          <h5>No orders found</h5>
          <p class="mb-0">
            Customer orders will appear here after checkout.
          </p>
        </div>
      `;
      return;
    }

    const rows = orders.map((order) => {
      const status = order.order_status || "pending_vendor_approval";

      return `
        <tr>
          <td>
            <strong>
              ${escapeHtml(order.order_id || `#${order.id}`)}
            </strong>
            <br>
            <small class="text-muted">
              ID: ${escapeHtml(order.id)}
            </small>
          </td>

          <td>
            <strong>
              ${escapeHtml(
                order.customer_name ||
                order.user_name ||
                "N/A"
              )}
            </strong>

            <br>

            <small class="text-muted">
              ${escapeHtml(
                order.customer_email ||
                order.user_email ||
                ""
              )}
            </small>

            ${
              order.customer_phone || order.user_phone
                ? `
                  <br>
                  <small>
                    ${escapeHtml(
                      order.customer_phone ||
                      order.user_phone
                    )}
                  </small>
                `
                : ""
            }
          </td>

          <td>
            <strong>
              ${escapeHtml(order.plant_name || "N/A")}
            </strong>

            ${
              order.scientific_name
                ? `
                  <br>
                  <small class="text-muted">
                    ${escapeHtml(order.scientific_name)}
                  </small>
                `
                : ""
            }
          </td>

          <td>
            ${escapeHtml(order.vendor_name || "N/A")}
          </td>

          <td>
            ${escapeHtml(order.quantity ?? 0)}
          </td>

          <td>
            <strong>
              ${formatMoney(order.total_amount)}
            </strong>
          </td>

          <td>
            <span class="badge bg-${statusColor(status)}">
              ${escapeHtml(
                statusLabels[status] || status
              )}
            </span>

            <br>

            <small class="text-muted">
              ${
                escapeHtml(
                  order.payment_status || "Pending"
                )
              }
            </small>
          </td>

          <td>
            <select
              class="form-select form-select-sm status-select"
              data-order-id="${escapeHtml(order.id)}"
            >
              ${selectableStatuses(status)
                .map(
                  (s) => `
                    <option
                      value="${s}"
                      ${status === s ? "selected" : ""}
                    >
                      ${escapeHtml(
                        statusLabels[s] || s
                      )}
                    </option>
                  `
                )
                .join("")}
            </select>

            <button
              type="button"
              class="btn btn-success btn-sm mt-2 update-status-btn"
              data-order-id="${escapeHtml(order.id)}"
            >
              <i class="bi bi-check-lg me-1"></i>
              Update
            </button>
          </td>
        </tr>
      `;
    }).join("");

    orderList.innerHTML = `
      <table class="table table-hover align-middle">
        <thead>
          <tr>
            <th>Order</th>
            <th>Customer</th>
            <th>Plant</th>
            <th>Vendor</th>
            <th>Qty</th>
            <th>Total</th>
            <th>Status</th>
            <th>Update</th>
          </tr>
        </thead>

        <tbody>
          ${rows}
        </tbody>
      </table>
    `;

    attachUpdateHandlers();

  } catch (error) {
    console.error("Admin orders error:", error);

    orderList.innerHTML = `
      <div class="alert alert-danger">
        <strong>Unable to load orders.</strong>
        <br>
        ${escapeHtml(error.message)}
      </div>
    `;
  }
};

const attachUpdateHandlers = () => {
  document
    .querySelectorAll(".update-status-btn")
    .forEach((button) => {

      button.addEventListener("click", async () => {
        const orderId = button.dataset.orderId;

        const select = document.querySelector(
          `.status-select[data-order-id="${orderId}"]`
        );

        if (!select) return;

        const status = select.value;

        if (!status) {
          alert("Please select a status.");
          return;
        }

        const originalHtml = button.innerHTML;

        button.disabled = true;

        button.innerHTML = `
          <span class="spinner-border spinner-border-sm me-1"></span>
          Updating...
        `;

        try {
          /*
           * IMPORTANT:
           *
           * Old API:
           * PUT /api/orders/:id
           *
           * New marketplace API:
           * PUT /api/admin/orders/:orderId/status
           */
          await apiFetch(
            `${API_BASE}/admin/orders/${encodeURIComponent(orderId)}/status`,
            {
              method: "PUT",
              body: JSON.stringify({
                status,
              }),
            }
          );

          alert(
            `Order ${orderId} status updated to ${
              statusLabels[status] || status
            }.`
          );

          await loadOrders();

        } catch (error) {
          console.error(
            "Order status update error:",
            error
          );

          alert(
            `Failed to update order:\n${error.message}`
          );

          button.disabled = false;
          button.innerHTML = originalHtml;
        }
      });
    });
};

window.logout = logout;

loadOrders();