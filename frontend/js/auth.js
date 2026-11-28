console.log("✅ AUTH JS LOADED");

const API_BASE = "http://localhost:5000/api";
const LOGGED_OUT_KEY = "greenmitra:loggedOut";

const getHomeUrl = () => new URL("../index.html", window.location.href).href;

const clearAuthData = () => {
  [
    "token",
    "user",
    "userId",
    "userName",
    "userRole",
    "role",
    "userEmail",
  ].forEach((key) => localStorage.removeItem(key));
};

const redirectHome = () => {
  window.location.replace(getHomeUrl());
};

const validateSession = async (token) => {
  try {
    const response = await fetch(`${API_BASE}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });

    if (response.status === 401 || response.status === 403) {
      clearAuthData();
      redirectHome();
    } else if (!response.ok) {
      throw new Error(`Session validation failed (${response.status})`);
    }
  } catch (error) {
    console.error("Session validation error:", error);
  }
};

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
export const protectPage = (requiredRole) => {
  const token = getToken();
  if (!token) {
    redirectHome();
    return;
  }

  const role = getUserRole();
  const path = window.location.pathname.toLowerCase();
  const pageRole = requiredRole
    || (path.includes("/admin/") ? "admin" : null)
    || (path.includes("/vendor/") || path.endsWith("/vendor-orders.html") ? "vendor" : null);
  const roleMatches = pageRole === "admin"
    ? role === "admin"
    : pageRole === "vendor"
      ? role === "vendor"
      : !pageRole || role === pageRole || (pageRole === "student" && !["admin", "vendor"].includes(role));

  if (!roleMatches) {
    redirectHome();
    return;
  }

  void validateSession(token);
};

export const setupBfcacheProtection = () => {
  window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;

    const token = getToken();
    if (!token) {
      redirectHome();
      return;
    }

    void validateSession(token);
  });
};

export const logout = async () => {
  const token = getToken();
  try {
    if (token) {
      // Call backend logout to blacklist the token
      const response = await fetch(`${API_BASE}/auth/logout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        cache: "no-store",
      });
      if (!response.ok) {
        console.error(`Logout API failed (${response.status})`);
      }
    }
  } catch (err) {
    console.error("Logout API error:", err);
  } finally {
    // Always clear frontend auth data regardless of API call result
    sessionStorage.clear();
    clearAuthData();
    sessionStorage.setItem(LOGGED_OUT_KEY, "true");
    redirectHome();
  }
};
