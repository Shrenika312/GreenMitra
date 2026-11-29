import React from 'react';
import { Link } from 'react-router-dom';

const Home = () => {
  return (
    <div className="home-hero">
      <div className="container text-center py-5">
        <span className="badge bg-success-light text-success px-3 py-2 mb-3">🌿 AYUSH Certified Portal</span>
        <h1 className="display-3 fw-bold mb-4">Discover the Power of <br/> <span className="text-success">Nature's Pharmacy</span></h1>
        <p className="lead text-muted mb-5 mx-auto" style={{maxWidth: '700px'}}>
          Explore 3D medicinal plants, identify species with AI, and track authentic herbal supplies directly from verified farmers.
        </p>
        <div className="d-flex justify-content-center gap-3">
          <Link to="/plants" className="btn btn-success btn-lg px-5 rounded-pill shadow">Explore Garden</Link>
          <Link to="/ai-upload" className="btn btn-outline-success btn-lg px-5 rounded-pill">AI Identification</Link>
        </div>

        {/* Quick Stats Section */}
        <div className="container mt-5">
          <div className="row g-4 text-center">
            <div className="col-md-4">
              <div className="p-4 bg-white rounded-4 shadow-sm">
                <h3 className="text-success fw-bold">500+</h3>
                <p className="mb-0 text-muted">Verified Plants</p>
              </div>
            </div>
            <div className="col-md-4">
              <div className="p-4 bg-white rounded-4 shadow-sm">
                <h3 className="text-success fw-bold">100+</h3>
                <p className="mb-0 text-muted">Active Vendors</p>
              </div>
            </div>
            <div className="col-md-4">
              <div className="p-4 bg-white rounded-4 shadow-sm">
                <h3 className="text-success fw-bold">98%</h3>
                <p className="mb-0 text-muted">Customer Satisfaction</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Home;