import React, { useState, useEffect } from 'react';
import { fetchPlants } from '../services/api';
import PlantCard from '../components/PlantCard';

const PlantList = () => {
  const [plants, setPlants] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    // In Week 3, this connects to Prajakta's Backend
    fetchPlants().then(data => setPlants(data));
  }, []);

  const filteredPlants = plants.filter(p => 
    p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    p.category.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="container py-5">
      <div className="search-bar-wrap mb-5">
        <input 
          type="text" 
          className="form-control form-control-lg rounded-pill shadow-sm border-0 px-4"
          placeholder="Search by plant name or AYUSH category (e.g. Ayurveda)..."
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      <div className="row g-4">
        {filteredPlants.map(plant => (
          <div className="col-md-4" key={plant.id}>
             <PlantCard plant={plant} />
          </div>
        ))}
      </div>
    </div>
  );
};