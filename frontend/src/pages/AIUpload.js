import React, { useState } from 'react';
import { identifyPlant } from '../services/api';

const AIUpload = () => {
  const [images, setImages] = useState([]);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files || []).slice(0, 4);
    setImages(files);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!images.length) return;

    setLoading(true);
    const formData = new FormData();
    images.forEach((file) => formData.append('images', file));

    try {
      const data = await identifyPlant(formData);
      setResult(data);
    } catch (err) {
      alert("AI Service is currently offline. Please try again later.");
    }
    setLoading(false);
  };

  return (
    <div className="container py-5 text-center">
      <div className="max-w-600 mx-auto elevate-card p-5 bg-white rounded-5">
        <i className="bi bi-cpu text-success display-4 mb-3"></i>
        <h2 className="fw-bold">AI Plant Scanner</h2>
        <p className="text-muted">Upload 1–3 clear photos (leaf close-up + whole plant) for up to 99% identification accuracy.</p>
        
        <form onSubmit={handleUpload} className="mt-4">
          <input 
            type="file" 
            className="form-control mb-3" 
            accept="image/*" 
            multiple 
            onChange={handleFileChange} 
            required 
          />
          {images.length > 0 && (
            <div className="mb-3 text-secondary small">
              {images.length} image{images.length > 1 ? 's' : ''} selected
            </div>
          )}
          <button className="btn btn-success w-100 py-3 rounded-pill fw-bold" disabled={loading}>
            {loading ? "Analyzing Images..." : "Identify Plant"}
          </button>
        </form>

        {result && (
          <div className="mt-5 animate-slide-up">
            <div className="alert alert-success rounded-4">
              <h4 className="fw-bold mb-1">Result: {result.plant_name || result.species || 'Unknown plant'}</h4>
              <p className="mb-1">Scientific Name: {result.scientific_name || 'Unknown'}</p>
              <p className="mb-1">Confidence Score: {result.confidence ? `${result.confidence}%` : 'N/A'}</p>
              <p className="mb-0">Provider: {result.provider || (result.demo_mode ? 'Built-in fallback' : 'Plant.id')}</p>
            </div>
            <button className="btn btn-outline-success mt-2">View Full Plant Profile</button>
          </div>
        )}
      </div>
    </div>
  );
};

export default AIUpload;