import { getToken, protectPage, logout, setupBfcacheProtection } from "./auth.js";

protectPage();
setupBfcacheProtection();

const token = getToken();
const API_BASE = "http://localhost:5000/api";

const formatMoney = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

const loadDashboard = async () => {
  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.innerText = value;
  };

  try {
    const res = await fetch(`${API_BASE}/dashboard/admin`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const payload = await res.json();
    const data = payload.data || payload;
    if (!res.ok) throw new Error(data.message || "Failed to load dashboard");

    setText("totalUsers", data.total_users ?? 0);
    setText("totalVendors", data.total_vendors ?? 0);
    setText("totalPlants", data.total_plants ?? 0);
    setText("pendingPlants", data.pending_plants ?? 0);
    setText("totalOrders", data.orders ?? 0);
    setText("totalRevenue", formatMoney(data.revenue ?? 0));

    const monthly = Array.isArray(data.monthly_sales) ? data.monthly_sales : [];
    const categories = Array.isArray(data.category_statistics) ? data.category_statistics : [];

    if (window.Chart) {
      const salesChartEl = document.getElementById("salesChart");
      if (salesChartEl) {
        new Chart(salesChartEl, {
          type: "bar",
          data: {
            labels: monthly.map((item) => item.month || "N/A"),
            datasets: [{
              label: "Revenue (₹)",
              data: monthly.map((item) => Number(item.revenue) || 0),
              backgroundColor: "rgba(46, 125, 50, 0.8)",
              borderColor: "#1b5e20",
              borderWidth: 2,
              borderRadius: 8
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { labels: { color: "#1a472a", font: { weight: "bold" } } }
            },
            scales: {
              x: { ticks: { color: "#333" }, grid: { color: "rgba(0,0,0,0.05)" } },
              y: { ticks: { color: "#333" }, grid: { color: "rgba(0,0,0,0.05)" } }
            }
          }
        });
      }

      const categoryChartEl = document.getElementById("categoryChart");
      if (categoryChartEl) {
        new Chart(categoryChartEl, {
          type: "doughnut",
          data: {
            labels: categories.map((item) => item.category || "Other"),
            datasets: [{
              data: categories.map((item) => Number(item.total) || 0),
              backgroundColor: ["#1b5e20", "#4caf50", "#81c784", "#2e7d32", "#a5d6a7", "#0d2818", "#66bb6a", "#388e3c"],
              borderWidth: 1
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { labels: { color: "#1a472a", font: { size: 11, weight: "bold" } } }
            }
          }
        });
      }
    }
  } catch (err) {
    console.error(err);
  }
};

window.logout = logout;

loadDashboard();