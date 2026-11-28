import { initNavbar } from "../../store/components/navbar.js";
import {
  getStorePlant,
  createCheckout,
  escapeHtml,
  formatMoney,
  getPlantImage,
  requireAuth,
  getUserName,
  getUserEmail,
} from "./plant-order.js";

initNavbar();

const plantId = new URLSearchParams(window.location.search).get("id");
const detailEl = document.getElementById("plantDetail");

if (!plantId) {
  detailEl.innerHTML = `<div class="alert alert-danger">Invalid plant ID.</div>`;
} else {
  loadPlant();
}

async function loadPlant() {
  try {
    const plant = await getStorePlant(plantId);
    renderPlant(plant);
  } catch (err) {
    detailEl.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
  }
}

function renderPlant(plant) {
  const stock = Number(plant.stock_quantity || 0);
  const stockClass = stock === 0 ? "stock-out" : stock <= 5 ? "stock-low" : "stock-in";
  const stockLabel = stock === 0 ? "Out of Stock" : stock <= 5 ? `Only ${stock} left` : `${stock} in stock`;
  const img = getPlantImage(plant);
  const vendor = plant.vendor || {};

  detailEl.innerHTML = `
    <a href="index.html" class="btn btn-secondary btn-sm mb-3"><i class="bi bi-arrow-left me-1"></i>Back to Plant to Order</a>

    <div class="product-detail">
      <div class="product-img">
        <img src="${escapeHtml(img)}" alt="${escapeHtml(plant.plant_name || plant.name)}" onerror="this.src='../assets/img1.webp'" />
      </div>
      <div class="product-info">
        <span class="card-category">${escapeHtml(plant.category || "General")}</span>
        <h1>${escapeHtml(plant.plant_name || plant.name)}</h1>
        <p class="scientific">${escapeHtml(plant.scientific_name || "")}</p>

        <div class="price">${formatMoney(plant.price)} <span class="card-stock ${stockClass}">${stockLabel}</span></div>

        <div class="panel mb-3">
          <h4><i class="bi bi-info-circle me-2"></i>Description</h4>
          <p style="font-size:0.9rem;color:var(--gm-muted);margin:0;">${escapeHtml(plant.description || "No description available.")}</p>
        </div>

        <div class="panel mb-3">
          <h4><i class="bi bi-heart-pulse me-2"></i>Medicinal Uses</h4>
          <p style="font-size:0.9rem;color:var(--gm-muted);margin:0;">${escapeHtml(plant.medicinal_uses || "No medicinal uses listed.")}</p>
        </div>

        <div class="panel mb-3">
          <h4><i class="bi bi-shop me-2"></i>Vendor</h4>
          <div class="info-grid">
            <div class="info-item"><span class="label">Name</span><span class="value">${escapeHtml(vendor.name || "Vendor")}</span></div>
            <div class="info-item"><span class="label">Phone</span><span class="value">${escapeHtml(vendor.phone || "—")}</span></div>
            <div class="info-item"><span class="label">Email</span><span class="value">${escapeHtml(vendor.email || "—")}</span></div>
          </div>
        </div>

        ${stock > 0 ? `
        <div class="panel">
          <h4><i class="bi bi-bag-check me-2"></i>Place Order</h4>
          <div class="form-group">
            <label>Full Name</label>
            <input type="text" id="customerName" class="form-control" placeholder="Enter your full name" value="${escapeHtml(getUserName())}" />
          </div>
          <div class="form-group">
            <label>Mobile Number</label>
            <input type="tel" id="customerPhone" class="form-control" placeholder="Enter your mobile number" />
          </div>
          <div class="form-group">
            <label>Email</label>
            <input type="email" id="customerEmail" class="form-control" placeholder="Enter your email (optional)" value="${escapeHtml(getUserEmail())}" />
          </div>

          <div class="form-group">
            <label>Delivery Address *</label>
            <div class="address-fields">
              <input type="text" id="addrHouse" class="form-control" placeholder="House / Flat no." />
              <input type="text" id="addrStreet" class="form-control" placeholder="Street / Area *" />
              <input type="text" id="addrLandmark" class="form-control" placeholder="Landmark (optional)" />
              <div class="address-row">
                <input type="text" id="addrCity" class="form-control" placeholder="City *" />
                <input type="text" id="addrState" class="form-control" placeholder="State *" />
              </div>
              <input type="text" id="addrPincode" class="form-control" placeholder="PIN Code *" maxlength="6" />
            </div>
          </div>

          <div class="form-group">
            <label>Quantity</label>
            <div class="qty-selector">
              <button type="button" id="qtyMinus"><i class="bi bi-dash"></i></button>
              <input type="number" id="qty" value="1" min="1" max="${stock}" />
              <button type="button" id="qtyPlus"><i class="bi bi-plus"></i></button>
            </div>
            <small class="text-muted">Max available: ${stock}</small>
          </div>
          <div class="form-group">
            <label>Payment Method</label>
            <div class="payment-options">
              <label class="payment-option">
                <input type="radio" name="paymentMethod" value="cod" checked />
                <span><i class="bi bi-cash-coin me-1"></i>Cash on Delivery</span>
              </label>
              <label class="payment-option">
                <input type="radio" name="paymentMethod" value="online" />
                <span><i class="bi bi-credit-card me-1"></i>Online Payment</span>
              </label>
            </div>
          </div>
          <div class="form-group">
            <label>Total Amount</label>
            <div class="price" id="totalAmount">${formatMoney(plant.price)}</div>
          </div>
          <button id="placeOrder" class="btn btn-success btn-lg btn-block"><i class="bi bi-bag-check me-1"></i>Order Now</button>
          <div id="orderMsg" class="mt-3"></div>
        </div>
        ` : `
        <div class="alert alert-danger"><i class="bi bi-x-circle me-2"></i>This plant is currently out of stock.</div>
        `}
      </div>
    </div>
  `;

  if (stock > 0) {
    const qtyInput = document.getElementById("qty");
    const totalEl = document.getElementById("totalAmount");
    const orderBtn = document.getElementById("placeOrder");
    const orderMsg = document.getElementById("orderMsg");

    const updateTotal = () => {
      const qty = Math.max(1, Math.min(Number(qtyInput.value) || 1, stock));
      qtyInput.value = qty;
      totalEl.textContent = formatMoney(plant.price * qty);
    };

    document.getElementById("qtyMinus").addEventListener("click", () => {
      qtyInput.value = Math.max(1, (Number(qtyInput.value) || 1) - 1);
      updateTotal();
    });
    document.getElementById("qtyPlus").addEventListener("click", () => {
      qtyInput.value = Math.min(stock, (Number(qtyInput.value) || 1) + 1);
      updateTotal();
    });
    qtyInput.addEventListener("change", updateTotal);

    orderBtn.addEventListener("click", async () => {
      if (!requireAuth()) return;
      const qty = Number(qtyInput.value);
      const name = document.getElementById("customerName").value.trim();
      const phone = document.getElementById("customerPhone").value.trim();
      const email = document.getElementById("customerEmail").value.trim();
      const paymentMethod = document.querySelector('input[name="paymentMethod"]:checked')?.value || "cod";
      const address = {
        house_no: document.getElementById("addrHouse").value.trim(),
        street: document.getElementById("addrStreet").value.trim(),
        landmark: document.getElementById("addrLandmark").value.trim(),
        city: document.getElementById("addrCity").value.trim(),
        state: document.getElementById("addrState").value.trim(),
        pincode: document.getElementById("addrPincode").value.trim(),
      };

      if (!qty || qty < 1 || qty > stock) {
        orderMsg.innerHTML = `<div class="alert alert-danger">Please enter a valid quantity (1-${stock}).</div>`;
        return;
      }
      if (!name) {
        orderMsg.innerHTML = `<div class="alert alert-danger">Please enter your full name.</div>`;
        return;
      }
      if (!phone || !/^\d{10}$/.test(phone)) {
        orderMsg.innerHTML = `<div class="alert alert-danger">Please enter a valid 10-digit mobile number.</div>`;
        return;
      }
      if (!address.street || !address.city || !address.state || !address.pincode) {
        orderMsg.innerHTML = `<div class="alert alert-danger">Please fill in your complete delivery address.</div>`;
        return;
      }
      orderBtn.disabled = true;
      orderBtn.innerHTML = `<span class="spinner-border spinner-border-sm me-2"></span>Placing order...`;
      try {
        const result = await createCheckout({
          items: [{ plant_id: plant.id, quantity: qty }],
          customer_name: name,
          customer_phone: phone,
          customer_email: email,
          delivery_address: address,
          payment_method: paymentMethod,
        });
        const order = result.orders?.[0];
        const vendorName = order?.vendor_name || vendor.name || "the vendor";
        const vendorPhone = order?.vendor_phone || vendor.phone || "";
        orderMsg.innerHTML = `<div class="alert alert-success">
          <i class="bi bi-check-circle me-2"></i>Order placed successfully! Order ID: <strong>${escapeHtml(order?.order_id || "")}</strong>.
          <br><i class="bi bi-shop me-1"></i>Order request sent to vendor: <strong>${escapeHtml(vendorName)}</strong>${vendorPhone ? ` (${escapeHtml(vendorPhone)})` : ""}.
          <br>Your order is now <strong>Pending Vendor Approval</strong>. You will be notified once the vendor approves.
          <br><a href="my-orders.html" class="btn btn-success btn-sm mt-2"><i class="bi bi-bag-check me-1"></i>View My Orders</a>
        </div>`;
        orderBtn.style.display = "none";
      } catch (err) {
        orderMsg.innerHTML = `<div class="alert alert-danger">${escapeHtml(err.message)}</div>`;
        orderBtn.disabled = false;
        orderBtn.innerHTML = `<i class="bi bi-bag-check me-1"></i>Order Now`;
      }
    });
  }
}