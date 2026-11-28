import { getToken, protectPage, logout, setupBfcacheProtection } from "./auth.js";

protectPage();
setupBfcacheProtection();

const token = getToken();
const traceList = document.getElementById("traceList");

window.fetchBatchTrace = async () => {
  const batchId = document.getElementById("batchIdInput").value.trim();
  if (!batchId) {
    traceList.innerHTML = `<div class="alert alert-warning">Enter a batch ID first.</div>`;
    return;
  }

  traceList.innerHTML = `<div class="alert alert-info">Loading trace logs...</div>`;
  try {
    const res = await fetch(`/api/trace/${batchId}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Failed to load trace");

    if (!data.length) {
      traceList.innerHTML = `<div class="alert alert-secondary">No trace records found.</div>`;
      return;
    }

    traceList.innerHTML = data.map(item => `
      <div class="card mb-3">
        <div class="card-body">
          <h5 class="card-title">${item.stage}</h5>
          <p class="card-text"><strong>Location:</strong> ${item.location || "N/A"}</p>
          <p class="card-text"><strong>Note:</strong> ${item.note || "No notes"}</p>
          <p class="text-muted small">Recorded: ${new Date(item.recorded_at).toLocaleString()}</p>
        </div>
      </div>
    `).join("");
  } catch (err) {
    console.error(err);
    traceList.innerHTML = `<div class="alert alert-danger">${err.message}</div>`;
  }
};

window.logout = logout;
