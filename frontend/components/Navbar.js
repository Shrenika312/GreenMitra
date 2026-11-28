import React from 'react';
import { Link, useLocation } from 'react-router-dom';

const Navbar = () => {
  const location = useLocation();

  return (
    <nav className="navbar navbar-expand-lg modern-nav sticky-top bg-white border-bottom">
      <div className="container">
        {/* Brand Logo / Home Link */}
        <Link className="navbar-brand d-flex align-items-center" to="/">
          <div className="logo-circle me-2 bg-success text-white rounded-circle d-flex align-items-center justify-content-center" style={{width: '35px', height: '35px'}}>
            <i className="bi bi-leaf-fill"></i>
          </div>
          <span className="brand-text fw-bold">AYUSH <span className="text-success">Portal</span></span>
        </Link>

        {/* The "Back to Home" Button - Only shows if NOT on the home page */}
        {location.pathname !== '/' && (
          <Link to="/" className="btn btn-outline-success btn-sm rounded-pill px-3 ms-3 d-none d-md-inline-block">
            <i className="bi bi-house-door me-1"></i> Back to Home
          </Link>
        )}

        <button className="navbar-toggler border-0" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav">
          <span className="navbar-toggler-icon"></span>
        </button>

        <div className="collapse navbar-collapse" id="mainNav">
          <ul className="navbar-nav ms-auto align-items-center">
            <li className="nav-item">
              <Link className={`nav-link px-3 ${location.pathname === '/' ? 'active text-success' : ''}`} to="/">Home</Link>
            </li>
            <li className="nav-item">
              <Link className={`nav-link px-3 ${location.pathname === '/plants' ? 'active text-success' : ''}`} to="/plants">Garden Explorer</Link>
            </li>
            <li className="nav-item">
              <Link className={`nav-link px-3 ${location.pathname === '/ai-upload' ? 'active text-success' : ''}`} to="/ai-upload">AI Scanner</Link>
            </li>
            <li className="nav-item ms-lg-3">
              <Link className="btn btn-success px-4 rounded-pill" to="/login">Login</Link>
            </li>
          </ul>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;