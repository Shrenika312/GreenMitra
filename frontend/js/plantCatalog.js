const API_BASE = "http://localhost:5000/api";
const plantGrid = document.getElementById("plantGrid");
const searchInput = document.getElementById("searchInput");
const filterButtons = document.querySelectorAll(".filter-btn");

let plantData = [];
let currentFilter = "all";

const formatPlantParts = (parts) => {
  if (!parts) return "Not available";
  return parts.replace(/_/g, " ");
};

const renderPlants = (plants) => {
  plantGrid.innerHTML = "";

  if (plants.length === 0) {
    plantGrid.innerHTML = `<div class="col-12 text-center text-muted">No plants found.</div>`;
    return;
  }

  const escapeHtml = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "\u0026amp;",
      "<": "\u0026lt;",
      ">": "\u0026gt;",
      '"': "\u0026quot;",
      "'": "\u0026#39;",
    }[char]));

  const cards = plants.map((plant) => {
    const isInStock = Number(plant.stock_quantity) > 0;
    return `
      <div class="col-md-4">
        <div class="card border-0 shadow-lg rounded-4 overflow-hidden h-100">
          <img src="${plant.image_url || 'assets/tulasi.avif'}" style="height:220px;object-fit:cover" alt="${escapeHtml(plant.name || plant.plant_name)}">
          <div class="card-body">
            <h5 class="fw-bold">${escapeHtml(plant.name || plant.plant_name)}</h5>
            <p class="text-muted small mb-2">${escapeHtml(plant.scientific_name || '')}</p>
            <span class="badge bg-success mb-2">${formatPlantParts(plant.plant_parts)}</span>
            <p class="small mt-2">${escapeHtml(plant.benefits || plant.medicinal_uses || 'AYUSH plant benefits and use guidance.')}</p>
            <p class="small text-muted mb-2">${escapeHtml(plant.category || 'Ayurveda')} • ${escapeHtml(plant.family || 'Medicinal plant')}</p>
            <div class="d-grid gap-2">
              <button class="btn btn-success rounded-pill catalog-action" data-action="view" data-plant-id="${plant.id}">View Details</button>
              <button class="btn btn-outline-success rounded-pill catalog-action" data-action="explore3d" data-plant-id="${plant.id}">
                <i class="bi bi-box-seam"></i> Explore in 3D
              </button>
              <button class="btn btn-outline-success rounded-pill catalog-action" ${isInStock ? '' : 'disabled'}
                      data-action="add-to-cart" data-plant-id="${plant.id}">
                <i class="bi bi-cart-plus"></i> Add to Cart
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  });

  plantGrid.innerHTML = cards.join("");
};

const loadPlants = async () => {
  try {
    const response = await fetch(`${API_BASE}/plants`);
    const results = await response.json();
    const payload = results.data || results;
    plantData = Array.isArray(payload) ? payload : (payload.items || []);
    applyFilter();
  } catch (error) {
    console.error("Could not load plant data", error);
    plantGrid.innerHTML = `<div class="col-12 text-center text-danger">Unable to load plant catalog.</div>`;
  }
};

const applyFilter = () => {
  const searchTerm = searchInput?.value.toLowerCase() || "";

  const filtered = plantData.filter((plant) => {
    const matchesCategory = currentFilter === "all" || plant.category === currentFilter;
    const matchesSearch = plant.name.toLowerCase().includes(searchTerm) || (plant.scientific_name || "").toLowerCase().includes(searchTerm);
    return matchesCategory && matchesSearch;
  });

  renderPlants(filtered);
};

window.viewPlantDetail = (id) => {
  localStorage.setItem("selectedPlantId", id);
  window.location.href = `plant-detail.html?id=${id}`;
};

window.explorePlant3D = (id) => {
  localStorage.setItem("selectedPlantId", id);
  window.location.href = `explore-garden.html?plant=${id}`;
};

window.addToCartFromCatalog = (plant) => {
  const cart = JSON.parse(localStorage.getItem("cart")) || [];
  const existing = cart.find((item) => Number(item.plant_id) === Number(plant.id));
  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({
      plant_id: plant.id,
      name: plant.name,
      price: Number(plant.price) || 0,
      quantity: 1,
      image_url: plant.image_url || "assets/tulasi.avif",
      batch_id: null,
    });
  }
  localStorage.setItem("cart", JSON.stringify(cart));
  alert(`${plant.name} added to cart!`);
};

filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    filterButtons.forEach((btn) => btn.classList.remove("btn-success"));
    filterButtons.forEach((btn) => btn.classList.add("btn-outline-success"));
    button.classList.remove("btn-outline-success");
    button.classList.add("btn-success");
    currentFilter = button.dataset.filter;
    applyFilter();
  });
});

searchInput?.addEventListener("input", applyFilter);

// Refresh button (no inline event handler)
const refreshBtn = document.getElementById("refreshBtn");
refreshBtn?.addEventListener("click", () => {
  window.location.reload();
});

// Event delegation for catalog card buttons
// (avoids inline onclick handlers, which are blocked by CSP script-src-attr 'none')
plantGrid.addEventListener("click", (event) => {
  const button = event.target.closest(".catalog-action");
  if (!button || button.disabled) return;

  const plantId = Number(button.dataset.plantId);
  const plant = plantData.find((p) => Number(p.id) === plantId);
  if (!plant) return;

  const action = button.dataset.action;
  if (action === "view") {
    window.viewPlantDetail(plant.id);
  } else if (action === "explore3d") {
    window.explorePlant3D(plant.id);
  } else if (action === "add-to-cart") {
    window.addToCartFromCatalog(plant);
  }
});

// Image error fallback via capture-phase delegation
// (error events do not bubble, so use capture mode)
plantGrid.addEventListener(
  "error",
  (event) => {
    const img = event.target;
    if (img.tagName === "IMG" && img.src && !img.src.endsWith("tulasi.avif")) {
      img.src = "assets/tulasi.avif";
    }
  },
  true
);

loadPlants();
