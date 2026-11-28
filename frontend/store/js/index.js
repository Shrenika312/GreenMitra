import { initNavbar } from "../components/navbar.js";
import {
  getStorePlants,
  getCategories,
  getStoreVendors,
  escapeHtml,
  formatMoney,
  getPlantImage,
  isLoggedIn,
} from "./store.js";

initNavbar();

const resultsEl = document.getElementById("results");
const paginationEl = document.getElementById("pagination");
const searchEl = document.getElementById("search");
const categoryEl = document.getElementById("category");
const vendorEl = document.getElementById("vendor");
const minPriceEl = document.getElementById("minPrice");
const maxPriceEl = document.getElementById("maxPrice");
const availabilityEl = document.getElementById("availability");
const sortEl = document.getElementById("sort");
const applyBtn = document.getElementById("applyFilters");

let currentPage = 1;
const LIMIT = 12;

const loadFilters = async () => {
  try {
    const [categories, vendors] = await Promise.all([getCategories(), getStoreVendors()]);
    categoryEl.innerHTML = `<option value="">All Categories</option>` +
      categories.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
    vendorEl.innerHTML = `<option value="">All Vendors</option>` +
      vendors.map((v) => `<option value="${v.id}">${escapeHtml(v.name)}</option>`).join("");
  } catch (err) {
    console.error("Failed to load filters:", err);
  }
};

const buildQuery = () => {
  const params = {
    page: currentPage,
    limit: LIMIT,
    search: searchEl.value.trim(),
    category: categoryEl.value,
    vendor_id: vendorEl.value,
    minPrice: minPriceEl.value,
    maxPrice: maxPriceEl.value,
    availability: availabilityEl.value,
    sort: sortEl.value,
  };
  // Remove empty values
  Object.keys(params).forEach((k) => {
    if (params[k] === "" || params[k] === undefined) delete params[k];
  });
  return params;
};

const renderCard = (plant) => {
  const stock = Number(plant.stock_quantity || 0);
  const stockClass = stock === 0 ? "stock-out" : stock <= 5 ? "stock-low" : "stock-in";
  const stockLabel = stock === 0 ? "Out of Stock" : stock <= 5 ? `Only ${stock} left` : `${stock} in stock`;
  const img = getPlantImage(plant);
  const orderDisabled = stock === 0 ? "disabled" : "";

  return `
    <div class="plant-card">
      <div class="card-img">
        <img src="${escapeHtml(img)}" alt="${escapeHtml(plant.plant_name || plant.name)}" loading="lazy" onerror="this.src='../assets/img1.webp'" />
      </div>
      <div class="card-body">
        <span class="card-category">${escapeHtml(plant.category || "General")}</span>
        <h3 class="card-name">${escapeHtml(plant.plant_name || plant.name)}</h3>
        <p class="card-scientific">${escapeHtml(plant.scientific_name || "")}</p>
        <p class="card-desc">${escapeHtml(plant.description || plant.medicinal_uses || "")}</p>
        <div class="card-price-row">
          <span class="card-price">${formatMoney(plant.price)}</span>
          <span class="card-stock ${stockClass}">${stockLabel}</span>
        </div>
        <div class="card-vendor">
          <i class="bi bi-shop"></i> ${escapeHtml(plant.vendor?.name || "Vendor")}
        </div>
        <div class="card-actions">
          <a class="btn btn-details" href="plant.html?id=${plant.id}"><i class="bi bi-eye me-1"></i>Details</a>
          <a class="btn btn-order ${orderDisabled}" href="plant.html?id=${plant.id}"><i class="bi bi-bag-plus me-1"></i>Order</a>
        </div>
      </div>
    </div>
  `;
};

const renderPagination = (pagination) => {
  const { page, pages } = pagination;
  if (pages <= 1) {
    paginationEl.innerHTML = "";
    return;
  }
  let html = `<button ${page <= 1 ? "disabled" : ""} data-page="${page - 1}"><i class="bi bi-chevron-left"></i></button>`;
  for (let i = 1; i <= pages; i++) {
    html += `<button class="${i === page ? "active" : ""}" data-page="${i}">${i}</button>`;
  }
  html += `<button ${page >= pages ? "disabled" : ""} data-page="${page + 1}"><i class="bi bi-chevron-right"></i></button>`;
  paginationEl.innerHTML = html;
  paginationEl.querySelectorAll("button[data-page]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const p = Number(btn.dataset.page);
      if (p >= 1 && p <= pages) {
        currentPage = p;
        loadPlants();
      }
    });
  });
};

const loadPlants = async () => {
  resultsEl.innerHTML = `<div class="spinner-wrap"><div class="spinner"></div>Loading plants...</div>`;
  try {
    const data = await getStorePlants(buildQuery());
    const items = data.items || [];
    if (!items.length) {
      resultsEl.innerHTML = `
        <div class="empty-state" style="grid-column:1/-1;">
          <i class="bi bi-search"></i>
          <h4>No plants found</h4>
          <p>Try adjusting your search or filters.</p>
        </div>`;
      paginationEl.innerHTML = "";
      return;
    }
    resultsEl.innerHTML = items.map(renderCard).join("");
    renderPagination(data.pagination);
  } catch (err) {
    resultsEl.innerHTML = `<div class="alert alert-danger" style="grid-column:1/-1;">${escapeHtml(err.message)}</div>`;
  }
};

applyBtn.addEventListener("click", () => {
  currentPage = 1;
  loadPlants();
});

// Enter key on search triggers filter
searchEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    currentPage = 1;
    loadPlants();
  }
});

// Debounced search on input
let debounceTimer;
searchEl.addEventListener("input", () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    currentPage = 1;
    loadPlants();
  }, 500);
});

loadFilters();
loadPlants();

window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    loadPlants();
  }
});
