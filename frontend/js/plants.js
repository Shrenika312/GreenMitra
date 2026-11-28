// 🔥 DIRECT DATA (NO IMPORT)
const AYUSH_PLANTS = [

{ name:"Tulsi", scientific:"Ocimum sanctum", category:"Ayurveda", image:"assets/tulasi.avif", uses:"Boosts immunity" },
{ name:"Ashwagandha", scientific:"Withania somnifera", category:"Ayurveda", image:"assets/ashwagandha.webp", uses:"Reduces stress" },
{ name:"Brahmi", scientific:"Bacopa monnieri", category:"Ayurveda", image:"assets/brahmi.webp", uses:"Improves memory" },

// ... (paste ALL 100 plants here)

];
const plantGrid = document.getElementById("plantGrid");
const searchInput = document.getElementById("searchInput");

let currentFilter = "all";

// 🔥 LOAD PLANTS
function loadPlants() {

  plantGrid.innerHTML = "";

  const filtered = AYUSH_PLANTS.filter(p => {
    return currentFilter === "all" || p.category === currentFilter;
  });

  filtered.forEach(p => {

    const card = `
      <div class="col-md-4 plant-card" data-category="${p.category}">
        <div class="card shadow-sm border-0 rounded-4 overflow-hidden">

          <img src="${p.image}"
               style="height:200px;object-fit:cover;"
               onerror="this.src='assets/tulasi.avif'">

          <div class="card-body">
            <span class="badge bg-success mb-2">${p.category}</span>

            <h5 class="fw-bold">${p.name}</h5>
            <p class="text-muted small">${p.scientific}</p>

            <p class="small text-secondary">${p.uses}</p>

            <button class="btn btn-success w-100 rounded-pill"
              onclick="open3D('${p.name}','${p.image}')">
              View 3D Model
            </button>
          </div>

        </div>
      </div>
    `;

    plantGrid.innerHTML += card;
  });
}

// 🔥 FILTER
document.querySelectorAll(".filter-btn").forEach(btn => {
  btn.addEventListener("click", () => {

    document.querySelectorAll(".filter-btn")
      .forEach(b => b.classList.remove("active"));

    btn.classList.add("active");

    currentFilter = btn.dataset.filter;
    loadPlants();
  });
});

// 🔍 SEARCH
searchInput.addEventListener("input", function () {

  const value = this.value.toLowerCase();

  document.querySelectorAll(".plant-card").forEach(card => {
    card.style.display =
      card.innerText.toLowerCase().includes(value)
        ? "block"
        : "none";
  });
});

// 🔥 REDIRECT
function open3D(name, image) {
  localStorage.setItem("plantName", name);
  localStorage.setItem("plantImage", image);
  window.location.href = "plant-3d.html";
}

window.open3D = open3D;

loadPlants();
