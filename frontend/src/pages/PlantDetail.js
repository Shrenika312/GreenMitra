import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { fetchPlants } from '../services/api';

const PlantDetail = () => {
  const { id } = useParams();
  const [plant, setPlant] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) {
      setError('Plant ID not found');
      setLoading(false);
      return;
    }

    // Fetch plant by ID from the plants collection
    // Using the search/fetch approach since we don't have a direct getPlantById in the API service
    const loadPlant = async () => {
      try {
        // Try to get plant by ID from the plants list or search
        const response = await fetch(`${process.env.REACT_APP_API_BASE || '/api'}/plants/${id}`);
        if (response.ok) {
          const payload = await response.json();
          const plantData = payload.data || payload;
          setPlant(plantData);
        } else {
          // Fallback: search in local plants data
          const plants = await fetchPlants();
          const found = plants.items?.find(p => String(p.id) === id || String(p.scientific_name) === id || p.plant_name === id || p.name === id);
          if (found) {
            setPlant(found);
          } else {
            throw new Error('Plant not found');
          }
        }
        setLoading(false);
      } catch (err) {
        console.error('Error loading plant detail:', err);
        setError(err.message || 'Failed to load plant details');
        setLoading(false);
      }
    };

    loadPlant();
  }, [id]);

  if (loading) return <div>Loading plant details...</div>;
  if (error) return <div className="alert alert-danger">{error}</div>;

  return (
    <div className="container py-5">
      <div className="row g-4">
        <div className="col-lg-6">
          <img 
            id="plantImage" 
            src={plant.image_url || '/assets/tulasi.avif'} 
            alt={plant.name || 'Plant'} 
            className="img-fluid rounded-4 shadow-sm" 
          />
        </div>
        <div className="col-lg-6">
          <h1 id="plantName" className="fw-bold mb-3">{plant.name || plant.plant_name || 'Unknown Plant'}</h1>
          <p id="plantScientific" className="text-muted mb-3">{plant.scientific_name || 'Unknown'}</p>
          <div className="mb-3">
            <span id="plantCategory" className="badge bg-success me-2">{plant.category || 'Uncategorized'}</span>
            <span id="plantFamily" className="badge bg-secondary">{plant.family || ''}</span>
          </div>
          <div className="mb-3">
            <span className="fw-bold fs-4 text-success" id="plantPrice">₹{Number(plant.price) || 0}</span>
            <span id="plantStock" className={`badge ms-2 ${plant.stock_quantity > 0 ? 'bg-success' : 'bg-danger'}`}>
              {plant.stock_quantity > 0 ? `In Stock (${plant.stock_quantity})` : 'Out of Stock'}
            </span>
          </div>
          <div className="mb-4">
            <h5>Parts used</h5>
            <p id="plantParts">{plant.plant_parts ? plant.plant_parts.replace(/_/g, ' ') : 'Not available'}</p>
          </div>
          <div className="mb-4">
            <h5>Uses</h5>
            <p id="plantUses">{plant.medicinal_uses || 'Information unavailable'}</p>
          </div>
          <div className="mb-4">
            <h5>Benefits</h5>
            <p id="plantBenefits">{plant.benefits || 'Information unavailable'}</p>
          </div>
          <div className="mb-4">
            <h5>Habitat</h5>
            <p id="plantHabitat">{plant.habitat || 'Information unavailable'}</p>
          </div>
          <div className="d-flex gap-2 flex-wrap">
            <button className="btn btn-success btn-lg flex-fill" onclick="addToCartFromDetail()">
              <i class="bi bi-cart-plus"></i> Add to Cart
            </button>
            <button className="btn btn-outline-success btn-lg" onclick="exploreIn3D()">
              <i class="bi bi-box-seam"></i> Explore in 3D
            </button>
            <button className="btn btn-outline-success btn-lg" onclick="window.location.href='order.html'">Order Now</button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PlantDetail;

// Compatibility with old vanilla JS functions
window.exploreIn3D = () => {
  const selectedId = localStorage.getItem("selectedPlantId");
  if (selectedId) {
    window.location.href = `explore-garden.html?plant=${selectedId}`;
  } else {
    alert("No plant selected for 3D exploration.");
  }
};

window.addToCartFromDetail = () => {
  const selectedId = localStorage.getItem("selectedPlantId");
  if (selectedId) {
    alert(`${selectedId} added to cart (feature placeholder)`);
  } else {
    alert("No plant selected for cart.");
  }
};