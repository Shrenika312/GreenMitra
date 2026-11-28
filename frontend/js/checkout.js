const API_BASE = "http://localhost:5000/api";

let cartHasUnavailableItems = false;

/* =========================================================
   Helpers
========================================================= */

function getCart() {
  try {
    const cart = JSON.parse(localStorage.getItem("cart"));
    return Array.isArray(cart) ? cart : [];
  } catch (err) {
    console.error("Invalid cart data:", err);
    return [];
  }
}

function formatMoney(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
  })}`;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };

    return entities[char];
  });
}

function showErr(id, message) {
  const element = document.getElementById(id);

  if (element) {
    element.textContent = message || "";
  }
}

function clearErrors() {
  [
    "errName",
    "errPhone",
    "errHouse",
    "errStreet",
    "errCity",
    "errState",
    "errPincode",
  ].forEach((id) => showErr(id, ""));
}

/* =========================================================
   Address
========================================================= */

function getAddress() {
  return {
    house_no:
      document.getElementById("addrHouse")?.value.trim() || "",

    street:
      document.getElementById("addrStreet")?.value.trim() || "",

    landmark:
      document.getElementById("addrLandmark")?.value.trim() || "",

    city:
      document.getElementById("addrCity")?.value.trim() || "",

    state:
      document.getElementById("addrState")?.value.trim() || "",

    pincode:
      document.getElementById("addrPincode")?.value.trim() || "",
  };
}

function updateAddrPreview() {
  const address = getAddress();
  const preview = document.getElementById("addrPreview");

  if (!preview) {
    return;
  }

  const parts = [
    address.house_no,
    address.street,
    address.landmark,
    address.city,
    address.state,
    address.pincode,
  ].filter(Boolean);

  if (parts.length >= 2) {
    preview.textContent = `Deliver to: ${parts.join(", ")}`;
    preview.classList.add("show");
  } else {
    preview.textContent = "";
    preview.classList.remove("show");
  }
}

/* =========================================================
   Plant API
========================================================= */

async function fetchPlantDetails(plantId) {
  try {
    const response = await fetch(
      `/api/plants/${encodeURIComponent(plantId)}`,
      { cache: "no-store" }
    );

    if (!response.ok) {
      console.error(
        `Failed to fetch plant ${plantId}: HTTP ${response.status}`
      );

      return null;
    }

    const payload = await response.json();

    return payload.data || payload;
  } catch (error) {
    console.error(
      `Failed to fetch plant ${plantId}:`,
      error
    );

    return null;
  }
}

/* =========================================================
   Render Checkout Summary
========================================================= */

async function renderSummary() {
  const cart = getCart();

  const summaryElement =
    document.getElementById("orderSummary");

  const priceElement =
    document.getElementById("priceBreakdown");

  const placeOrderButton =
    document.getElementById("placeOrderBtn");

  if (!summaryElement || !priceElement) {
    return;
  }

  if (!cart.length) {
    summaryElement.innerHTML = `
      <p class="text-muted">
        Your cart is empty.
        <a href="store/index.html">Go to Store</a>
      </p>
    `;

    priceElement.innerHTML = "";

    if (placeOrderButton) {
      placeOrderButton.disabled = true;
    }

    return;
  }

  const items = [];

  cartHasUnavailableItems = false;

  for (const item of cart) {
    const plantId = item.plant_id || item.id;

    let details = null;

    if (plantId) {
      details = await fetchPlantDetails(plantId);
    }

    if (plantId && !details) {
      cartHasUnavailableItems = true;
    }

    const price = Number(
      details?.price ??
        item.price ??
        0
    );

    const quantity =
      Number(item.quantity) || 1;

    items.push({
      plantId,

      name:
        details?.plant_name ||
        details?.name ||
        item.name ||
        "Plant",

      price,

      quantity,

      image_url:
        details?.image_url ||
        item.image_url ||
        "",
    });
  }

  let html = "";

  let total = 0;

  let totalQuantity = 0;

  items.forEach((item) => {
    const lineTotal =
      item.price * item.quantity;

    total += lineTotal;

    totalQuantity += item.quantity;

    const image =
      item.image_url ||
      "assets/tulasi.avif";

    html += `
      <div class="summary-item">
        <img
          src="${escapeHtml(image)}"
          alt="${escapeHtml(item.name)}"
          onerror="this.src='assets/tulasi.avif'"
        />

        <div class="info">
          <div class="name">
            ${escapeHtml(item.name)}
          </div>

          <div
            class="text-muted"
            style="font-size: 0.8rem;"
          >
            ${formatMoney(item.price)}
            × ${item.quantity}
          </div>
        </div>

        <div class="price">
          ${formatMoney(lineTotal)}
        </div>
      </div>
    `;
  });

  summaryElement.innerHTML = html;

  if (cartHasUnavailableItems) {
    priceElement.innerHTML = `
      <div class="alert alert-warning mb-0">
        One or more plants in your cart are no longer
        available from a marketplace vendor.
        Remove them from the cart and try again.
      </div>
    `;

    if (placeOrderButton) {
      placeOrderButton.disabled = true;
    }

    return;
  }

  priceElement.innerHTML = `
    <div class="price-row">
      <span>
        Price (${totalQuantity}
        item${totalQuantity > 1 ? "s" : ""})
      </span>

      <span>
        ${formatMoney(total)}
      </span>
    </div>

    <div class="price-row">
      <span>Delivery Charges</span>

      <span class="free">
        FREE
      </span>
    </div>

    <div class="price-row total">
      <span>Total Amount</span>

      <span>
        ${formatMoney(total)}
      </span>
    </div>
  `;

  if (placeOrderButton) {
    placeOrderButton.disabled = false;
  }
}

/* =========================================================
   Validation
========================================================= */

function validate() {
  clearErrors();

  let valid = true;

  const name =
    document.getElementById("coName")?.value.trim() || "";

  const phone =
    document.getElementById("coPhone")?.value.trim() || "";

  const address = getAddress();

  if (!name) {
    showErr(
      "errName",
      "Please enter your full name"
    );

    valid = false;
  }

  if (!phone) {
    showErr(
      "errPhone",
      "Please enter your mobile number"
    );

    valid = false;
  } else if (!/^\d{10}$/.test(phone)) {
    showErr(
      "errPhone",
      "Enter a valid 10-digit mobile number"
    );

    valid = false;
  }

  if (!address.house_no) {
    showErr(
      "errHouse",
      "House/Flat no. is required"
    );

    valid = false;
  }

  if (!address.street) {
    showErr(
      "errStreet",
      "Street/Area is required"
    );

    valid = false;
  }

  if (!address.city) {
    showErr(
      "errCity",
      "City is required"
    );

    valid = false;
  }

  if (!address.state) {
    showErr(
      "errState",
      "State is required"
    );

    valid = false;
  }

  if (!address.pincode) {
    showErr(
      "errPincode",
      "PIN code is required"
    );

    valid = false;
  } else if (!/^\d{6}$/.test(address.pincode)) {
    showErr(
      "errPincode",
      "Enter a valid 6-digit PIN code"
    );

    valid = false;
  }

  return valid;
}

/* =========================================================
   Place Order
========================================================= */

async function placeOrder() {
  const cart = getCart();

  if (!cart.length) {
    alert("Your cart is empty.");
    return;
  }

  if (cartHasUnavailableItems) {
    alert(
      "Remove unavailable plants from your cart before placing the order."
    );

    return;
  }

  const token =
    localStorage.getItem("token");

  if (!token) {
    alert(
      "Please log in to place your order."
    );

    window.location.href =
      "login.html?redirect=" +
      encodeURIComponent("checkout.html");

    return;
  }

  if (!validate()) {
    return;
  }

  const name =
    document.getElementById("coName")?.value.trim() || "";

  const phone =
    document.getElementById("coPhone")?.value.trim() || "";

  const email =
    document.getElementById("coEmail")?.value.trim() || "";

  const paymentMethod =
    document.querySelector(
      'input[name="paymentMethod"]:checked'
    )?.value || "cod";

  const address = getAddress();

  const items = cart.map((item) => ({
    plant_id: Number(
      item.plant_id || item.id
    ),

    quantity:
      Number(item.quantity) || 1,
  }));

  const button =
    document.getElementById("placeOrderBtn");

  const buttonText =
    document.getElementById("placeBtnText");

  if (button) {
    button.disabled = true;
  }

  if (buttonText) {
    buttonText.innerHTML = `
      <span
        class="spinner-border spinner-border-sm me-2"
      ></span>
      Placing order...
    `;
  }

  try {
    const response = await fetch(
      `${API_BASE}/checkout`,
      {
        method: "POST",
        cache: "no-store",

        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },

        body: JSON.stringify({
          items,

          customer_name: name,

          customer_phone: phone,

          customer_email: email,

          delivery_address: address,

          payment_method: paymentMethod,
        }),
      }
    );

    const text =
      await response.text();

    if (!text) {
      throw new Error(
        "Server returned an empty response. Please try again."
      );
    }

    let data;

    try {
      data = JSON.parse(text);
    } catch (parseError) {
      console.error(
        "Invalid JSON response:",
        text
      );

      throw new Error(
        "Server returned an invalid response."
      );
    }

    if (!response.ok) {
      throw new Error(
        data.message ||
          data.error ||
          "Failed to place order"
      );
    }

    console.log(
      "Checkout successful:",
      data
    );

    localStorage.removeItem("cart");

    showSuccess(
      data.data?.orders ||
        data.orders ||
        []
    );
  } catch (error) {
    console.error(
      "Checkout error:",
      error
    );

    alert(
      "Checkout failed: " +
        (error.message ||
          "Please try again.")
    );

    if (button) {
      button.disabled = false;
    }

    if (buttonText) {
      buttonText.textContent =
        "Place Order";
    }
  }
}

/* =========================================================
   Success
========================================================= */

function showSuccess(orders) {
  const references =
    document.getElementById("orderRefs");

  if (!references) {
    return;
  }

  if (Array.isArray(orders) && orders.length) {
    references.innerHTML = orders
      .map((order) => {
        const orderReference =
          order.order_id ||
          order.id ||
          "Order";

        const plantName =
          order.plant_name ||
          "Plant";

        const quantity =
          order.quantity || 1;

        return `
          <div class="ref">
            Order
            <strong>
              ${escapeHtml(orderReference)}
            </strong>
            &mdash;
            ${escapeHtml(plantName)}
            (Qty ${escapeHtml(quantity)})
          </div>
        `;
      })
      .join("");
  } else {
    references.innerHTML = `
      <div class="ref">
        Your order has been placed successfully.
      </div>
    `;
  }

  const checkoutContainer =
    document.getElementById("coContainer");

  const successContainer =
    document.getElementById("coSuccess");

  if (checkoutContainer) {
    checkoutContainer.style.display = "none";
  }

  if (successContainer) {
    successContainer.style.display = "grid";
  }
}

/* =========================================================
   Address Preview Events
========================================================= */

[
  "addrHouse",
  "addrStreet",
  "addrLandmark",
  "addrCity",
  "addrState",
  "addrPincode",
].forEach((id) => {
  const element =
    document.getElementById(id);

  if (element) {
    element.addEventListener(
      "input",
      updateAddrPreview
    );
  }
});

/* =========================================================
   Page Initialization
========================================================= */

window.addEventListener(
  "DOMContentLoaded",
  () => {
    const name =
      localStorage.getItem("userName") || "";

    const email =
      localStorage.getItem("userEmail") || "";

    const nameInput =
      document.getElementById("coName");

    const emailInput =
      document.getElementById("coEmail");

    if (name && nameInput) {
      nameInput.value = name;
    }

    if (email && emailInput) {
      emailInput.value = email;
    }

    updateAddrPreview();

    renderSummary();
  }
);

window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    renderSummary();
  }
});

/* =========================================================
   Make placeOrder available to checkout.html
========================================================= */

window.placeOrder = placeOrder;
