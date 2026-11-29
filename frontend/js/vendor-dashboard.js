import { API, BASE_URL } from "./api.js";
import {
  getToken,
  getUserId,
  protectPage,
  logout,
  setupBfcacheProtection,
} from "./auth.js";

const API_BASE = BASE_URL;

protectPage("vendor");
setupBfcacheProtection();

const token = getToken();

const addPlantForm = document.getElementById("addPlantForm");
const traceForm = document.getElementById("traceForm");
const traceResponse = document.getElementById("traceResponse");
const plantPartsContainer = document.getElementById("plantPartsContainer");

document.getElementById("addPlantPart")?.addEventListener("click", () => {
  const entry = plantPartsContainer?.querySelector(".plant-part-entry");
  if (!entry || !plantPartsContainer) return;

  const newEntry = entry.cloneNode(true);
  newEntry.querySelectorAll("input, textarea").forEach((field) => {
    field.value = "";
  });
  newEntry.querySelector(".part-name").value = "";
  plantPartsContainer.append(newEntry);
});

plantPartsContainer?.addEventListener("click", (event) => {
  const removeButton = event.target.closest(".remove-plant-part");
  if (!removeButton) return;

  const entries = plantPartsContainer.querySelectorAll(".plant-part-entry");
  const entry = removeButton.closest(".plant-part-entry");
  if (entries.length > 1) {
    entry.remove();
    return;
  }

  entry.querySelectorAll("input, textarea").forEach((field) => {
    field.value = "";
  });
  entry.querySelector(".part-name").value = "";
});

/*
 * Valid NEXT statuses for each current status.
 *
 * Mirrors VALID_TRANSITIONS + VENDOR_TRACKING_STATUSES in
 * backend/config/marketplaceStatus.js. The server rejects any jump that
 * skips a step (400 "Invalid status transition ..."), so the dropdown must
 * only offer what the backend will actually accept.
 */
const SHIPMENT_TRANSITIONS = {
  order_confirmed: ["preparing_plant"],
  preparing_plant: ["packed"],
  packed: ["picked_up"],
  picked_up: ["in_transit"],
  in_transit: ["out_for_delivery"],
  out_for_delivery: ["delivered"],
};

const getNextStatuses = (currentStatus) =>
  SHIPMENT_TRANSITIONS[currentStatus] || [];

const STATUS_LABELS = {
  pending_vendor_approval: "Pending Approval",
  approved_awaiting_payment: "Awaiting Payment",
  payment_processing: "Payment Processing",
  payment_completed: "Payment Completed",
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

const statusLabel = (status) =>
  STATUS_LABELS[status] ||
  (status
    ? status.charAt(0).toUpperCase() + status.slice(1).replaceAll("_", " ")
    : "Pending");

const statusBadge = (status) => {
  const safeStatus = status || "pending_vendor_approval";

  return `
    <span class="status-badge status-${escapeHtml(safeStatus)}">
      ${escapeHtml(statusLabel(safeStatus))}
    </span>
  `;
};

/* =========================================================
   ANALYTICS
========================================================= */

const loadAnalytics = async () => {
  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.innerText = value;
  };

  try {
    const res = await fetch(`${API_BASE}/dashboard/vendor`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const payload = await res.json();
    const data = payload.data || payload;

    if (!res.ok) {
      throw new Error(data.message || "Failed to load analytics");
    }

    setText("totalPlants", data.total_plants ?? 0);
    setText("pendingApproval", data.pending_approval ?? 0);
    setText("totalOrders", data.orders ?? 0);
    setText("totalRevenue", formatMoney(data.revenue ?? 0));
    setText("lowStock", data.low_stock ?? 0);
  } catch (err) {
    console.error("Analytics error:", err);
  }
};

/* =========================================================
   VENDOR PLANTS
========================================================= */

const loadMyPlants = async () => {
  const container = document.getElementById("myPlants");

  if (!container) return;

  const userId = getUserId();

  if (!userId) {
    container.innerHTML = `
      <div class="text-center text-muted py-4">
        Unable to identify your account.
      </div>
    `;
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/plants/vendor/${userId}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const payload = await res.json();
    const data = payload.data || payload;

    if (!res.ok) {
      throw new Error(data.message || "Failed to load plants");
    }

    const myPlants = Array.isArray(data)
      ? data
      : data.items || [];

    if (!myPlants.length) {
      container.innerHTML = `
        <div class="text-center text-muted py-4">
          You have not added any plants yet.
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <table class="table table-hover align-middle">
        <thead>
          <tr>
            <th>Image</th>
            <th>Plant</th>
            <th>Category</th>
            <th>Price</th>
            <th>Stock</th>
            <th>Seeds</th>
            <th>Status</th>
            <th>Inventory</th>
          </tr>
        </thead>

        <tbody>
          ${myPlants
            .map(
              (plant) => `
                <tr>
                  <td>
                    ${
                      plant.image_url
                        ? `
                          <img
                            src="/${escapeHtml(plant.image_url)}"
                            alt="${escapeHtml(
                              plant.name || plant.plant_name
                            )}"
                            style="
                              width:50px;
                              height:50px;
                              object-fit:cover;
                              border-radius:8px;
                              border:2px solid #1a1a1a;
                            "
                          >
                        `
                        : `
                          <div
                            style="
                              width:50px;
                              height:50px;
                              background:#e0e0e0;
                              border-radius:8px;
                              display:flex;
                              align-items:center;
                              justify-content:center;
                              color:#888;
                              font-size:.7rem;
                            "
                          >
                            No image
                          </div>
                        `
                    }
                  </td>

                  <td class="fw-bold">
                    ${escapeHtml(
                      plant.name || plant.plant_name
                    )}
                  </td>

                  <td>
                    ${escapeHtml(plant.category || "N/A")}
                  </td>

                  <td>
                    ${formatMoney(plant.price)}
                  </td>

                  <td>
                    ${escapeHtml(plant.stock_quantity ?? 0)}
                  </td>

                  <td>
                    ${plant.seed_available ? "Yes" : "No"}
                  </td>

                  <td>
                    ${statusBadge(plant.status)}
                  </td>

                  <td>
                    <div class="d-flex gap-2">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        class="form-control form-control-sm"
                        value="${escapeHtml(plant.stock_quantity ?? 0)}"
                        data-stock-input
                        aria-label="Stock quantity for ${escapeHtml(
                          plant.name || plant.plant_name
                        )}"
                        style="width: 90px;"
                      >
                      <button
                        type="button"
                        class="btn btn-sm btn-outline-success"
                        data-update-stock
                        data-plant-id="${escapeHtml(plant.id)}"
                      >Update</button>
                    </div>
                  </td>
                </tr>
              `
            )
            .join("")}
        </tbody>
      </table>
    `;
  } catch (err) {
    console.error("Plants error:", err);

    container.innerHTML = `
      <div class="text-center text-danger py-4">
        Unable to load your plants.
      </div>
    `;
  }
};

document.getElementById("myPlants")?.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-update-stock]");
  if (!button) return;

  const row = button.closest("tr");
  const input = row?.querySelector("[data-stock-input]");
  const rawStock = input?.value.trim();
  const plantId = button.dataset.plantId;
  const stockQuantity = Number(rawStock);

  if (
    !rawStock ||
    !/^\d+$/.test(rawStock) ||
    !Number.isSafeInteger(stockQuantity)
  ) {
    alert("Enter a whole-number stock quantity of 0 or more.");
    input?.focus();
    return;
  }

  button.disabled = true;
  button.textContent = "Saving...";

  try {
    const res = await fetch(`${API.plants}/${encodeURIComponent(plantId)}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        stock_quantity: stockQuantity,
      }),
    });

    const payload = await res.json();
    const data = payload.data || payload;

    if (!res.ok) {
      throw new Error(data.message || "Failed to update stock.");
    }

    alert(
      stockQuantity > 0
        ? "Stock updated. If this plant is approved, it will be available in Plant to Order."
        : "Stock updated to 0. This plant will not be available to order until stock is added."
    );
    await loadMyPlants();
  } catch (err) {
    console.error("Stock update error:", err);
    alert(err.message || "Failed to update stock.");
  } finally {
    button.disabled = false;
    button.textContent = "Update";
  }
});

/* =========================================================
   VENDOR ORDERS
   NEW MARKETPLACE API
========================================================= */

const loadVendorOrders = async () => {
  const container = document.getElementById("vendorOrders");

  if (!container) return;

  container.innerHTML = `
    <div class="text-center text-muted py-4">
      <div class="spinner-border text-success mb-2"></div>
      <br>
      Loading orders...
    </div>
  `;

  try {
    const res = await fetch(`${API_BASE}/vendor/orders`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const payload = await res.json();
    const data = payload.data || payload;

    if (!res.ok) {
      throw new Error(
        data.message || "Failed to load vendor orders"
      );
    }

    const orders = Array.isArray(data)
      ? data
      : data.items || data.orders || [];

    if (!orders.length) {
      container.innerHTML = `
        <div class="text-center text-muted py-4">
          <i class="bi bi-bag-x display-5 d-block mb-2"></i>
          No orders received yet.
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="table-responsive">
        <table class="table table-hover align-middle">

          <thead>
            <tr>
              <th>Order #</th>
              <th>Customer</th>
              <th>Plant</th>
              <th>Qty</th>
              <th>Total</th>
              <th>Payment</th>
              <th>Status</th>
              <th>Action</th>
              <th>Trace</th>
            </tr>
          </thead>

          <tbody>
            ${orders
              .map((order) => {
                const currentStatus =
                  order.order_status ||
                  order.status ||
                  "pending_vendor_approval";

                const isPendingApproval =
                  currentStatus ===
                  "pending_vendor_approval";

                /*
                 * Only offer statuses the backend will accept from the
                 * current status — invalid jumps are rejected with 400.
                 */
                const nextStatuses = getNextStatuses(currentStatus);

                const canShip = nextStatuses.length > 0;

                return `
                  <tr>

                    <!-- ORDER -->
                    <td class="fw-bold">
                      #${escapeHtml(
                        order.order_id || order.id
                      )}
                    </td>

                    <!-- CUSTOMER -->
                    <td>
                      <strong>
                        ${escapeHtml(
                          order.customer_name ||
                          order.user_name ||
                          "N/A"
                        )}
                      </strong>

                      ${
                        order.customer_email ||
                        order.user_email
                          ? `
                            <div class="small text-muted">
                              ${escapeHtml(
                                order.customer_email ||
                                order.user_email
                              )}
                            </div>
                          `
                          : ""
                      }

                      ${
                        order.customer_phone
                          ? `
                            <div class="small text-muted">
                              ${escapeHtml(
                                order.customer_phone
                              )}
                            </div>
                          `
                          : ""
                      }
                    </td>

                    <!-- PLANT -->
                    <td>
                      ${escapeHtml(
                        order.plant_name || "N/A"
                      )}
                    </td>

                    <!-- QUANTITY -->
                    <td>
                      ${escapeHtml(
                        order.quantity ?? 0
                      )}
                    </td>

                    <!-- TOTAL -->
                    <td>
                      ${formatMoney(
                        order.total_amount
                      )}
                    </td>

                    <!-- PAYMENT -->
                    <td>
                      <span class="small">
                        ${escapeHtml(
                          order.payment_status ||
                          "Pending"
                        )}
                      </span>
                    </td>

                    <!-- STATUS -->
                    <td>
                      ${statusBadge(currentStatus)}
                    </td>

                    <!-- ACTION -->
                    <td>

                      ${
                        isPendingApproval
                          ? `
                            <div class="d-flex gap-1">

                              <button
                                class="btn btn-sm btn-success"
                                onclick="approveVendorOrder(${Number(
                                  order.id
                                )})"
                              >
                                <i class="bi bi-check-circle me-1"></i>
                                Approve
                              </button>

                              <button
                                class="btn btn-sm btn-outline-danger"
                                onclick="rejectVendorOrder(${Number(
                                  order.id
                                )})"
                              >
                                <i class="bi bi-x-circle me-1"></i>
                                Reject
                              </button>

                            </div>
                          `
                          : canShip
                          ? `
                            <select
                              class="form-select form-select-sm order-status-select"
                              data-order-id="${escapeHtml(
                                order.id
                              )}"
                              data-current-status="${escapeHtml(
                                currentStatus
                              )}"
                              onchange="updateVendorOrderStatus(this)"
                            >

                              <option
                                value=""
                                selected
                                disabled
                              >
                                Select status
                              </option>

                              ${nextStatuses
                                .map(
                                  (status) => `
                                    <option
                                      value="${status}"
                                    >
                                      ${escapeHtml(
                                        statusLabel(
                                          status
                                        )
                                      )}
                                    </option>
                                  `
                                )
                                .join("")}

                            </select>
                          `
                          : `
                            <span class="text-muted small">
                              Waiting for customer/payment
                            </span>
                          `
                      }

                    </td>

                    <!-- TRACKING -->
                    <td>
                      <button
                        class="btn btn-sm btn-outline-info"
                        onclick="viewVendorOrderTrace(${Number(
                          order.id
                        )})"
                        title="View tracking"
                      >
                        <i class="bi bi-geo-alt"></i>
                      </button>
                    </td>

                  </tr>
                `;
              })
              .join("")}
          </tbody>

        </table>
      </div>
    `;
  } catch (err) {
    console.error(
      "Vendor orders error:",
      err
    );

    container.innerHTML = `
      <div class="text-center text-danger py-4">
        <i class="bi bi-exclamation-triangle me-1"></i>
        Unable to load orders.
        <div class="small mt-1">
          ${escapeHtml(
            err.message || "Unknown error"
          )}
        </div>
      </div>
    `;
  }
};

/* =========================================================
   APPROVE VENDOR ORDER
========================================================= */

window.approveVendorOrder = async (orderId) => {
  if (!orderId) return;

  const confirmed = confirm(
    `Approve order #${orderId}?`
  );

  if (!confirmed) return;

  try {
    const res = await fetch(
      `${API_BASE}/vendor/orders/${orderId}/approve`,
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      }
    );

    const payload = await res.json();

    console.log("Approve order response:", payload);

    if (!res.ok) {
      throw new Error(
        payload?.message ||
        payload?.error ||
        "Failed to approve order"
      );
    }

    alert(
      payload?.message ||
      `Order #${orderId} approved successfully.`
    );

    await loadVendorOrders();

    if (typeof loadAnalytics === "function") {
      await loadAnalytics();
    }

  } catch (error) {
    console.error(
      "Approve order error:",
      error
    );

    alert(
      error?.message ||
      "Unable to approve order."
    );
  }
};


/* =========================================================
   REJECT VENDOR ORDER
========================================================= */

window.rejectVendorOrder = async (orderId) => {
  if (!orderId) return;

  const reason = prompt(
    `Enter rejection reason for order #${orderId}:`
  );

  if (reason === null) {
    return;
  }

  try {
    const res = await fetch(
      `${API_BASE}/vendor/orders/${orderId}/reject`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          reason: reason.trim() || "Rejected by vendor",
        }),
      }
    );

    const payload = await res.json();

    if (!res.ok) {
      throw new Error(
        payload.message ||
          "Failed to reject order"
      );
    }

    alert(
      `Order #${orderId} rejected.`
    );

    await loadVendorOrders();
    await loadAnalytics();
  } catch (error) {
    console.error(
      "Reject order error:",
      error
    );

    alert(
      error.message ||
        "Unable to reject order."
    );
  }
};

/* =========================================================
   UPDATE VENDOR ORDER STATUS
========================================================= */

window.updateVendorOrderStatus = async (select) => {
  const orderId = select.dataset.orderId;
  const status = select.value;

  if (!orderId || !status) return;

  select.disabled = true;

  try {
    const res = await fetch(
      `${API_BASE}/vendor/orders/${orderId}/status`,
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status,
        }),
      }
    );

    const payload = await res.json();

    if (!res.ok) {
      throw new Error(
        payload.message || "Failed to update order status"
      );
    }

    alert(
      `Order #${orderId} status updated to ${statusLabel(
        status
      )}.`
    );

    await loadVendorOrders();
    await loadAnalytics();
  } catch (error) {
    console.error("Status update error:", error);

    alert(
      error.message ||
        "Unable to update order status."
    );

    await loadVendorOrders();
  } finally {
    select.disabled = false;
  }
};

/* =========================================================
   VIEW ORDER TRACKING
   NEW MARKETPLACE API
========================================================= */

window.viewVendorOrderTrace = async (orderId) => {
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
    const data = payload.data || payload;

    if (!res.ok) {
      throw new Error(
        data.message || "Failed to load tracking"
      );
    }

    const order = data.order || {};
    const timeline =
      data.timeline ||
      data.tracking ||
      [];

    const currentLocation =
      data.current_location ||
      order.current_location ||
      null;

    const estimatedDelivery =
      data.estimated_delivery ||
      order.expected_delivery_date ||
      null;

    let timelineHtml = "";

    if (timeline.length) {
      timelineHtml = timeline
        .map((log, index) => {
          const isLast =
            index === timeline.length - 1;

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
                    width:30px;
                    height:30px;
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
                  ${escapeHtml(
                    log.status ||
                    log.stage ||
                    "Update"
                  )}
                </strong>

                ${
                  log.location
                    ? `
                      <small class="text-muted d-block">
                        📍 ${escapeHtml(
                          log.location
                        )}
                      </small>
                    `
                    : ""
                }

                ${
                  log.notes || log.note
                    ? `
                      <small class="text-muted d-block">
                        ${escapeHtml(
                          log.notes ||
                          log.note
                        )}
                      </small>
                    `
                    : ""
                }

                ${
                  log.created_at ||
                  log.recorded_at
                    ? `
                      <small class="text-muted">
                        ${new Date(
                          log.created_at ||
                          log.recorded_at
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
          No tracking events recorded yet.
        </div>
      `;
    }

    const locationInfo = currentLocation
      ? `
        <div class="alert alert-info py-2 small">
          <i class="bi bi-geo-alt me-1"></i>
          Current location:
          <strong>
            ${escapeHtml(currentLocation)}
          </strong>
        </div>
      `
      : "";

    const deliveryInfo = estimatedDelivery
      ? `
        <div class="alert alert-success py-2 small">
          <i class="bi bi-truck me-1"></i>
          Expected delivery:
          <strong>
            ${new Date(
              estimatedDelivery
            ).toLocaleDateString()}
          </strong>
        </div>
      `
      : "";

    const modalHtml = `
      <div
        class="modal fade show d-block"
        id="vendorTraceModal"
        tabindex="-1"
        style="background:rgba(0,0,0,.5);"
      >

        <div class="modal-dialog modal-dialog-centered modal-lg">

          <div
            class="modal-content"
            style="border-radius:15px;"
          >

            <div class="modal-header">

              <h5 class="modal-title fw-bold">
                <i class="bi bi-geo-alt me-2"></i>
                Order #${escapeHtml(
                  order.order_id ||
                  order.id ||
                  orderId
                )}
                — Tracking
              </h5>

              <button
                type="button"
                class="btn-close"
                onclick="closeVendorTraceModal()"
              ></button>

            </div>

            <div class="modal-body">

              <h6 class="fw-bold mb-3">
                Order Details
              </h6>

              <p class="mb-1">
                <strong>Customer:</strong>
                ${escapeHtml(
                  order.customer_name ||
                  order.user_name ||
                  "N/A"
                )}
              </p>

              <p class="mb-1">
                <strong>Plant:</strong>
                ${escapeHtml(
                  order.plant_name ||
                  "N/A"
                )}
              </p>

              <p class="mb-1">
                <strong>Quantity:</strong>
                ${escapeHtml(
                  order.quantity ?? 0
                )}
              </p>

              <p class="mb-3">
                <strong>Total:</strong>
                ${formatMoney(
                  order.total_amount
                )}
              </p>

              ${locationInfo}

              ${deliveryInfo}

              <h6 class="fw-bold mb-3 mt-3">
                Tracking Timeline
              </h6>

              <div id="vendorTraceTimeline">
                ${timelineHtml}
              </div>

            </div>

          </div>

        </div>

      </div>
    `;

    const oldModal =
      document.getElementById(
        "vendorTraceModal"
      );

    if (oldModal) {
      oldModal.remove();
    }

    document.body.insertAdjacentHTML(
      "beforeend",
      modalHtml
    );
  } catch (err) {
    console.error(
      "Tracking error:",
      err
    );

    alert(
      err.message ||
        "Failed to load tracking"
    );
  }
};

window.closeVendorTraceModal = () => {
  const modal =
    document.getElementById(
      "vendorTraceModal"
    );

  if (modal) {
    modal.remove();
  }
};

/* =========================================================
   ADD PLANT
========================================================= */

if (addPlantForm) {
  addPlantForm.addEventListener(
    "submit",
    async (e) => {
      e.preventDefault();

      const name =
        document
          .getElementById("name")
          .value.trim();

      const scientific_name =
        document
          .getElementById(
            "scientific_name"
          )
          .value.trim();

      const medicinal_uses =
        document
          .getElementById(
            "medicinal_uses"
          )
          .value.trim();

      const category =
        document
          .getElementById("category")
          .value.trim();

      const price =
        parseFloat(
          document.getElementById(
            "price"
          ).value
        ) || 0;

      const stock_quantity =
        parseInt(
          document.getElementById(
            "stock_quantity"
          ).value,
          10
        ) || 0;

      const seed_available =
        document.getElementById(
          "seed_available"
        ).value === "true";

      const plantParts = Array.from(
        plantPartsContainer?.querySelectorAll(".plant-part-entry") || []
      ).map((entry) => ({
        part_name: entry.querySelector(".part-name").value.trim(),
        benefits: entry.querySelector(".part-benefits").value.trim(),
        traditional_uses: entry.querySelector(".part-traditional-uses").value.trim(),
        preparation: entry.querySelector(".part-preparation").value.trim(),
        safety_information: entry.querySelector(".part-safety").value.trim(),
      }));

      const incompletePart = plantParts.some((part) => {
        const hasDetails = Object.entries(part).some(
          ([key, value]) => key !== "part_name" && value
        );
        return hasDetails && !part.part_name;
      });
      if (incompletePart) {
        alert("Please select a part name for each part with information.");
        return;
      }

      const selectedParts = plantParts.filter((part) => part.part_name);
      const selectedPartNames = selectedParts.map((part) => part.part_name);
      if (new Set(selectedPartNames).size !== selectedPartNames.length) {
        alert("Each plant part can only be added once.");
        return;
      }

      const imageFile =
        document.getElementById(
          "plant_image"
        ).files[0];

      if (
        price < 0 ||
        stock_quantity < 0
      ) {
        alert(
          "Price and stock must be non-negative."
        );
        return;
      }

      const submitButton =
        addPlantForm.querySelector(
          "button[type='submit']"
        );

      submitButton.disabled = true;
      submitButton.textContent =
        "Adding...";

      try {
        let image_url = null;

        if (
          imageFile &&
          imageFile.size > 0
        ) {
          const imageFormData =
            new FormData();

          imageFormData.append(
            "file",
            imageFile
          );

          const uploadRes =
            await fetch(
              `${API_BASE}/upload/image`,
              {
                method: "POST",
                headers: {
                  Authorization:
                    `Bearer ${token}`,
                },
                body: imageFormData,
              }
            );

          const uploadPayload =
            await uploadRes.json();

          if (!uploadRes.ok) {
            throw new Error(
              uploadPayload.message ||
                "Image upload failed"
            );
          }

          image_url =
            uploadPayload.data?.url ||
            uploadPayload.url;
        }

        const res = await fetch(
          `${API.plants}/add`,
          {
            method: "POST",
            headers: {
              "Content-Type":
                "application/json",
              Authorization:
                `Bearer ${token}`,
            },
            body: JSON.stringify({
              name,
              scientific_name,
              medicinal_uses,
              category,
              price,
              stock_quantity,
              seed_available,
              image_url,
            }),
          }
        );

        const payload =
          await res.json();

        const data =
          payload.data || payload;

        if (!res.ok) {
          throw new Error(
            payload.message ||
              data.message ||
              "Failed to add plant"
          );
        }

        const plantId =
          data.id ||
          data.insertId;

        if (plantId && selectedParts.length) {
          for (const part of selectedParts) {
          const partName = part.part_name;
          const partBenefits = part.benefits;

          const partTraditionalUses = part.traditional_uses;

          const partPreparation = part.preparation;

          const partSafety = part.safety_information;

          try {
            const partRes =
              await fetch(
                `${API_BASE}/plant-parts/plant/${plantId}`,
                {
                  method: "POST",
                  headers: {
                    "Content-Type":
                      "application/json",
                    Authorization:
                      `Bearer ${token}`,
                  },
                  body: JSON.stringify({
                    part_name:
                      partName,
                    benefits:
                      partBenefits ||
                      null,
                    traditional_uses:
                      partTraditionalUses ||
                      null,
                    preparation:
                      partPreparation ||
                      null,
                    safety_information:
                      partSafety ||
                      null,
                  }),
                }
              );

            const partPayload =
              await partRes.json();

            if (!partRes.ok) {
              throw new Error(
                partPayload.message ||
                  `Failed to add ${partName} information`
              );
            }
          } catch (partErr) {
            throw partErr;
          }
          }
        }

        alert(
          "Plant added successfully! It will appear after admin approval."
        );

        addPlantForm.reset();
        plantPartsContainer
          ?.querySelectorAll(".plant-part-entry")
          .forEach((entry, index) => {
            if (index > 0) entry.remove();
          });

        loadAnalytics();
        loadMyPlants();
      } catch (err) {
        console.error(
          "Add plant error:",
          err
        );

        alert(
          err.message ||
            "Add plant failed"
        );
      } finally {
        submitButton.disabled = false;
        submitButton.textContent =
          "Add Plant";
      }
    }
  );
}

/* =========================================================
   TRACE FORM
========================================================= */

if (traceForm) {
  traceForm.addEventListener(
    "submit",
    async (e) => {
      e.preventDefault();

      const batch_id =
        document
          .getElementById(
            "batch_id"
          )
          .value.trim();

      const stage =
        document
          .getElementById(
            "stage"
          )
          .value.trim();

      const location =
        document
          .getElementById(
            "location"
          )
          .value.trim();

      const note =
        document
          .getElementById(
            "note"
          )
          .value.trim();

      traceResponse.innerHTML = `
        <div class="alert alert-info py-2 small">
          Adding trace event...
        </div>
      `;

      try {
        const res =
          await fetch(
            `/api/trace/add`,
            {
              method: "POST",
              headers: {
                "Content-Type":
                  "application/json",
                Authorization:
                  `Bearer ${token}`,
              },
              body: JSON.stringify({
                batch_id,
                stage,
                location,
                note,
              }),
            }
          );

        const payload =
          await res.json();

        const data =
          payload.data || payload;

        if (!res.ok) {
          throw new Error(
            payload.message ||
              data.message ||
              "Failed to add trace"
          );
        }

        traceResponse.innerHTML = `
          <div class="alert alert-success py-2 small">
            ${escapeHtml(
              payload.message ||
                "Stage added successfully."
            )}
          </div>
        `;

        traceForm.reset();
      } catch (err) {
        console.error(
          "Trace error:",
          err
        );

        traceResponse.innerHTML = `
          <div class="alert alert-danger py-2 small">
            ${escapeHtml(
              err.message ||
                "Trace failed"
            )}
          </div>
        `;
      }
    }
  );
}

/* =========================================================
   LOGOUT
========================================================= */

window.logout = logout;

/* =========================================================
   INITIAL LOAD
========================================================= */

loadAnalytics();
loadMyPlants();
loadVendorOrders();