import { BASE_URL } from './api.js';

const params = new URLSearchParams(window.location.search);
const plantId = params.get('id');

const plantName = document.getElementById('plantName');
const plantScientific = document.getElementById('plantScientific');
const plantCategory = document.getElementById('plantCategory');
const plantFamily = document.getElementById('plantFamily');
const plantParts = document.getElementById('plantParts');
const plantUses = document.getElementById('plantUses');
const plantBenefits = document.getElementById('plantBenefits');
const plantHabitat = document.getElementById('plantHabitat');
const plantImage = document.getElementById('plantImage');
const plantPrice = document.getElementById('plantPrice');
const plantStock = document.getElementById('plantStock');

let currentPlant = null;

async function loadPlantDetails() {
  if (!plantId) {
    plantName.textContent = 'Plant not found';
    return;
  }

  try {
    const response = await fetch(`${BASE_URL}/plants/${plantId}`);
    if (!response.ok) {
      throw new Error('Unable to load plant details.');
    }
    const payload = await response.json();
    const plant = payload.data || payload;
    currentPlant = plant;

    plantName.textContent = plant.name;
    plantScientific.textContent = plant.scientific_name;
    plantCategory.textContent = plant.category;
    plantFamily.textContent = plant.family;
    plantParts.textContent = plant.plant_parts ? plant.plant_parts.replace(/_/g, ' ') : 'Not available';
    plantUses.textContent = plant.medicinal_uses || 'Information unavailable';
    plantBenefits.textContent = plant.description || 'Information unavailable';
    plantHabitat.textContent = plant.habitat || 'Information unavailable';
    plantImage.src = plant.image_url || 'assets/tulasi.avif';
    plantImage.alt = plant.name;

    if (plantPrice) {
      plantPrice.textContent = `\u20b9${Number(plant.price ?? 0)}`;
    }
    if (plantStock) {
      const stock = Number(plant.stock_quantity ?? 0);
      plantStock.textContent = stock > 0 ? `In Stock (${stock})` : 'Out of Stock';
      plantStock.className = `badge ms-2 ${stock > 0 ? 'bg-success' : 'bg-danger'}`;
    }
    const addBtn = document.getElementById('addToCartBtn');
    if (addBtn) {
      addBtn.disabled = Number(plant.stock_quantity ?? 0) <= 0;
    }
  } catch (error) {
    plantName.textContent = 'Plant details unavailable';
    plantScientific.textContent = '';
    console.error(error);
  }
}

window.exploreIn3D = () => {
  if (!currentPlant) {
    alert("Plant details not loaded yet.");
    return;
  }
  localStorage.setItem("selectedPlantId", currentPlant.id);
  window.location.href = `explore-garden.html?plant=${currentPlant.id}`;
};

window.addToCartFromDetail = () => {
  if (!currentPlant) {
    alert('Plant details not loaded yet.');
    return;
  }
  const cart = JSON.parse(localStorage.getItem("cart")) || [];
  const existing = cart.find((item) => Number(item.plant_id) === Number(currentPlant.id));
  if (existing) {
    existing.quantity += 1;
  } else {
    cart.push({
      plant_id: currentPlant.id,
      name: currentPlant.name || currentPlant.plant_name,
      price: Number(currentPlant.price) || 0,
      quantity: 1,
      image_url: currentPlant.image_url || "assets/tulasi.avif",
      batch_id: null,
    });
  }
  localStorage.setItem("cart", JSON.stringify(cart));
  alert(`${currentPlant.name} added to cart!`);
};

loadPlantDetails();
