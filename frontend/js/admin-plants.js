import { getToken, protectPage, logout, setupBfcacheProtection } from "./auth.js";

protectPage();
setupBfcacheProtection();

const token = getToken();
const plantList = document.getElementById("plantList");
const filterButtons = document.querySelectorAll(".filter-btn");
let currentFilter = "pending";

const API_BASE = "http://localhost:5000/api";

const statusBadge = (status) => {
  const cls = `status-badge status-${status}`;
  return `<span class="${cls}">${status.charAt(0).toUpperCase() + status.slice(1)}</span>`;
};

const escapeHtml = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "\u0026amp;",
    "<": "\u0026lt;",
    ">": "\u0026gt;",
    '"': "\u0026quot;",
    "'": "\u0026#39;",
  }[char]));

/*
 * DB stores relative paths like "uploads/images/x.jpg" or "assets/tulasi.avif".
 * This page lives at /admin/plants.html, so a bare relative path would resolve
 * to /admin/uploads/... or /admin/assets/... (SPA-fallback HTML, not an image),
 * which triggers the onerror tulsi fallback for EVERY row. Normalize to a
 * root-relative URL so it works from any page depth.
 */
const DEFAULT_PLANT_IMAGE = "/assets/tulasi.avif";

const resolvePlantImage = (url) => {
  if (!url) return DEFAULT_PLANT_IMAGE;
  if (/^(https?:)?\/\//.test(url) || url.startsWith("data:") || url.startsWith("blob:")) return url;
  if (url.startsWith("/")) return url;
  return `/${url}`;
};

const loadPlants = async () => {
  plantList.innerHTML = `<div class="text-center text-muted py-5"><div class="spinner-border text-success mb-2"></div><br>Loading plants...</div>`;

  try {
    const params = currentFilter === "all" ? "limit=100" : `status=${currentFilter}&limit=100`;
    const res = await fetch(`${API_BASE}/plants?${params}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const payload = await res.json();
    const data = payload.data || payload;
    if (!res.ok) throw new Error(data.message || "Failed to load plants");

    const plants = Array.isArray(data) ? data : (data.items || []);

    if (!plants.length) {
      plantList.innerHTML = `
        <div class="text-center text-muted py-5">
          <i class="bi bi-inbox display-4 d-block mb-3 text-secondary"></i>
          No ${currentFilter !== "all" ? currentFilter : ""} plants found.
        </div>`;
      return;
    }

    const rows = plants.map((plant) => `
      <tr>
        <td>
          <img src="${escapeHtml(resolvePlantImage(plant.image_url))}" class="plant-thumb" alt="${escapeHtml(plant.name || plant.plant_name || 'Plant')}" onerror="this.src='${DEFAULT_PLANT_IMAGE}'">
        </td>
        <td class="fw-bold">${escapeHtml(plant.name || plant.plant_name)}</td>
        <td class="text-muted small">${escapeHtml(plant.scientific_name || '')}</td>
        <td>${escapeHtml(plant.vendor_name || 'N/A')}</td>
        <td>₹${escapeHtml(plant.price ?? 'N/A')}</td>
        <td>${escapeHtml(plant.stock_quantity ?? 'N/A')}</td>
        <td>${statusBadge(plant.status)}</td>
        <td>
          <a class="btn btn-sm btn-outline-success action-btn" href="../plant-detail.html?id=${plant.id}" target="_blank">
            <i class="bi bi-eye"></i> View
          </a>
          ${plant.status === "pending" ? `
            <button class="btn btn-sm btn-success action-btn" onclick="setStatus(${plant.id}, 'approved')">
              <i class="bi bi-check-lg"></i> Approve
            </button>
            <button class="btn btn-sm btn-danger action-btn" onclick="setStatus(${plant.id}, 'rejected')">
              <i class="bi bi-x-lg"></i> Reject
            </button>
          ` : `
            <button class="btn btn-sm btn-outline-primary action-btn" onclick="setStatus(${plant.id}, 'pending')">
              <i class="bi bi-arrow-counterclockwise"></i> Reset
            </button>
          `}
          <button class="btn btn-sm btn-outline-danger action-btn" onclick="deletePlant(${plant.id})">
            <i class="bi bi-trash"></i>
          </button>
        </td>
      </tr>
    `).join("");

    plantList.innerHTML = `
      <table class="table table-hover align-middle">
        <thead>
          <tr>
            <th>Image</th>
            <th>Name</th>
            <th>Scientific</th>
            <th>Vendor</th>
            <th>Price</th>
            <th>Stock</th>
            <th>Status</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;
  } catch (error) {
    console.error(error);
    plantList.innerHTML = `<div class="text-center text-danger py-5">Unable to load plants. ${escapeHtml(error.message)}</div>`;
  }
};

window.setStatus = async (id, status) => {
  const confirmed = confirm(`Are you sure you want to ${status === "approved" ? "approve" : "reject"} this plant?`);
  if (!confirmed) return;

  try {
    const res = await fetch(`${API_BASE}/plants/${id}/status`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ status })
    });
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.message || "Update failed");
    alert(`Plant ${status} successfully.`);
    loadPlants();
  } catch (error) {
    alert(error.message);
  }
};

window.deletePlant = async (id) => {
  const confirmed = confirm("Delete this plant permanently?");
  if (!confirmed) return;

  try {
    const res = await fetch(`${API_BASE}/plants/${id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` }
    });
    const payload = await res.json();
    if (!res.ok) throw new Error(payload.message || "Delete failed");
    alert("Plant deleted.");
    loadPlants();
  } catch (error) {
    alert(error.message);
  }
};

filterButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    filterButtons.forEach((b) => {
      b.classList.remove("btn-success");
      b.classList.add("btn-outline-success");
      if (b.dataset.status === "all") b.classList.add("btn-outline-secondary");
    });
    btn.classList.remove("btn-outline-success", "btn-outline-secondary");
    btn.classList.add("btn-success");
    currentFilter = btn.dataset.status;
    loadPlants();
  });
});

window.logout = logout;

loadPlants();