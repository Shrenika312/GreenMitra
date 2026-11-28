console.log("✅ AUTH JS LOADED");

const API_BASE = "/api";

const loginBtn = document.getElementById("loginBtn");

if (loginBtn) {
  loginBtn.addEventListener("click", async () => {
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value.trim();
    const role = document.querySelector("input[name='userRole']:checked")?.value || "student";

    if (!email || !password) {
      alert("Please fill all fields");
      return;
    }

    try {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ email, password, role })
      });

      const payload = await res.json();
      const data = payload.data || payload;

      if (res.ok) {
        localStorage.setItem("token", data.token);
        localStorage.setItem("userId", data.user?.id || "");
        localStorage.setItem("userName", data.user?.name || email);
        const userRole = (data.user?.role || "student").toLowerCase();

localStorage.setItem("userRole", userRole);

if (userRole === "admin") {
  window.location.href = "admin/dashboard.html";
} else if (userRole === "vendor") {
  window.location.href = "vendor/dashboard.html";
} else {
  window.location.href = "src/student-dashboard.html";
}
      } else {
        alert(payload.message || data.message || "Login failed");
      }
    } catch (err) {
      console.error(err);
      alert("Server error");
    }
  });
}

export const getToken = () => localStorage.getItem("token");
export const getUserRole = () => localStorage.getItem("userRole");
export const getUserName = () => localStorage.getItem("userName");
export const getUserId = () => localStorage.getItem("userId");
export const protectPage = () => {
  // Clear any stale data and check for token
  const token = getToken();
  if (!token) {
    // Redirect to home page instead of login
    window.location.href = "../index.html";
  }
};

// Handle browser back/forward cache (bfcache) to prevent showing stale protected pages
export const setupBfcacheProtection = () => {
  // pageshow event fires when page is loaded from bfcache (back/forward navigation)
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      // Page was restored from bfcache, check auth and reload if needed
      const token = getToken();
      if (!token) {
        // User is not authenticated (e.g., after logout), redirect to home page
        window.location.replace("../index.html");
      } else {
        // Token exists but verify it's still valid by reloading the page
        // This ensures fresh content from server
        window.location.reload();
      }
    }
  });
};

export const logout = async () => {
  try {
    const token = getToken();
    if (token) {
      // Call backend logout to blacklist the token
      await fetch(`${API_BASE}/auth/logout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        }
      });
    }
  } catch (err) {
    console.error("Logout API error:", err);
  } finally {
    // Always clear frontend auth data regardless of API call result
    localStorage.clear();
    sessionStorage.clear();
    // Redirect to home page
    window.location.href = "../index.html";
  }
};
