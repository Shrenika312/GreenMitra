const API_BASE = "http://localhost:5000/api";

function getCart() {
  return JSON.parse(localStorage.getItem("cart")) || [];
}

function saveCart(cart) {
  localStorage.setItem("cart", JSON.stringify(cart));
}

function formatMoney(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

async function fetchPlantDetails(plantId) {
  try {
    const res = await fetch(`${API_BASE}/store/plants/${plantId}`, { headers: {} });
    const payload = await res.json();
    return payload.data || payload;
  } catch (err) {
    return null;
  }
}

async function renderCart() {
  const cart = getCart();
  const container = document.getElementById("cartItems");
  const placeOrderStrip = document.getElementById("placeOrderStrip");
  const priceCard = document.getElementById("priceCard");
  const cartCount = document.getElementById("cartCount");

  if (cart.length === 0) {
    container.innerHTML = `
      <div class="empty-cart">
        <i class="bi bi-cart-x"></i>
        <h3>Your cart is empty</h3>
        <p>Add plants from the store to get started.</p>
        <a href="store/index.html" class="btn btn-success"><i class="bi bi-shop me-1"></i>Visit Plant Store</a>
      </div>`;
    placeOrderStrip.style.display = "none";
    priceCard.style.display = "none";
    cartCount.textContent = "(0 items)";
    return;
  }

  const items = [];
  for (const item of cart) {
    const plantId = item.plant_id || item.id;
    if (plantId) {
      const details = await fetchPlantDetails(plantId);
      items.push({
        plant_id: Number(plantId),
        name: details?.plant_name || details?.name || item.name,
        scientific_name: details?.scientific_name || "",
        price: Number(details?.price ?? item.price ?? 0),
        quantity: Number(item.quantity) || 1,
        image_url: details?.image_url || item.image_url,
        vendor_name: details?.vendor_name || "",
      });
    } else {
      items.push({
        plant_id: null,
        name: item.name,
        price: Number(item.price) || 0,
        quantity: Number(item.quantity) || 1,
        image_url: item.image_url,
        vendor_name: item.vendor_name || "",
      });
    }
  }

  container.innerHTML = "";
  let totalQty = 0;
  let totalPrice = 0;

  items.forEach((item, i) => {
    const lineTotal = item.price * item.quantity;
    totalQty += item.quantity;
    totalPrice += lineTotal;
    const imgSrc = item.image_url || "assets/tulasi.avif";

    container.innerHTML += `
      <div class="cart-item" data-index="${i}">
        <div class="cart-item-img">
          <img src="${imgSrc}" alt="${escapeHtml(item.name)}" onerror="this.src='assets/tulasi.avif'" />
        </div>
        <div class="cart-item-info">
          <div class="cart-item-name">${escapeHtml(item.name)}</div>
          <div class="cart-item-sci">${escapeHtml(item.scientific_name)}</div>
          <div class="cart-item-vendor"><i class="bi bi-shop me-1"></i>Seller: ${escapeHtml(item.vendor_name || "GreenMitra")}</div>
          <div class="cart-item-price">
            ${formatMoney(lineTotal)}
            <span class="mrp">${formatMoney(item.price * 1.3)}</span>
            <span class="off">23% off</span>
          </div>
          <div class="qty-stepper">
            <button onclick="updateQty(${i}, -1)" ${item.quantity <= 1 ? "disabled" : ""}><i class="bi bi-dash"></i></button>
            <span>${item.quantity}</span>
            <button onclick="updateQty(${i}, 1)"><i class="bi bi-plus"></i></button>
          </div>
          <div class="cart-actions">
            <button onclick="removeItem(${i})">Remove</button>
          </div>
        </div>
      </div>`;
  });

  cartCount.textContent = `(${totalQty} item${totalQty > 1 ? "s" : ""})`;
  document.getElementById("summaryItemCount").textContent = totalQty;
  document.getElementById("summaryPrice").textContent = formatMoney(totalPrice);
  document.getElementById("summaryTotal").textContent = formatMoney(totalPrice);

  placeOrderStrip.style.display = "flex";
  priceCard.style.display = "block";
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;"
  );
}

function updateQty(index, delta) {
  const cart = getCart();
  if (!cart[index]) return;
  const newQty = (Number(cart[index].quantity) || 1) + delta;
  if (newQty < 1) return;
  cart[index].quantity = newQty;
  saveCart(cart);
  renderCart();
}

function removeItem(index) {
  const cart = getCart();
  cart.splice(index, 1);
  saveCart(cart);
  renderCart();
}

function goCheckout() {
  const cart = getCart();
  if (!cart.length) {
    alert("Your cart is empty.");
    return;
  }
  const token = localStorage.getItem("token");
  if (!token) {
    alert("Please log in to place your order.");
    window.location.href = "login.html?redirect=" + encodeURIComponent("cart.html");
    return;
  }
  window.location.href = "checkout.html";
}

window.updateQty = updateQty;
window.removeItem = removeItem;
window.goCheckout = goCheckout;

renderCart();
