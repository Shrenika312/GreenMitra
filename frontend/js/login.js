import { API } from "./api.js";

const LOGGED_OUT_KEY = "greenmitra:loggedOut";

window.addEventListener("pageshow", (event) => {
  const wasLoggedOut = sessionStorage.getItem(LOGGED_OUT_KEY) === "true";
  const navigationType = performance.getEntriesByType("navigation")[0]?.type;

  if (wasLoggedOut && (event.persisted || navigationType === "back_forward")) {
    window.location.replace(new URL("index.html", window.location.href).href);
    return;
  }

  if (wasLoggedOut) {
    sessionStorage.removeItem(LOGGED_OUT_KEY);
  }

  const token = localStorage.getItem("token");
  if (token) {
    const role = localStorage.getItem("userRole");
    const destination = role === "admin"
      ? "admin/dashboard.html"
      : role === "vendor"
        ? "vendor/dashboard.html"
        : "src/student-dashboard.html";
    window.location.replace(new URL(destination, window.location.href).href);
  }
});

document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("loginForm");

  if (!form) {
    return;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value.trim();
    const role = document.querySelector('input[name="userRole"]:checked').value;

    let valid = true;

    document.querySelectorAll(".error").forEach((el) => {
      el.innerText = "";
    });

    if (email === "") {
      document.getElementById("emailError").innerText = "Email is required";
      valid = false;
    }

    if (password === "") {
      document.getElementById("passwordError").innerText = "Password is required";
      valid = false;
    }

    if (!valid) return;

    try {
      const res = await fetch(API.login, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, role })
      });

      const payload = await res.json();
      const data = payload.data || payload;

      if (!res.ok) {
        alert(payload.message || data.message || "Login failed");
        return;
      }

      localStorage.setItem("token", data.token);
      localStorage.setItem("user", JSON.stringify(data.user));
      localStorage.setItem("userId", data.user?.id || "");
      localStorage.setItem("userName", data.user?.name || email);
      localStorage.setItem("userRole", data.user?.role?.toLowerCase() || "student");
      localStorage.setItem("role", data.user.role);

      if (data.user.role === "admin") {
        window.location.href = "admin/dashboard.html";
      } else if (data.user.role === "vendor") {
        window.location.href = "vendor/dashboard.html";
      } else {
        window.location.href = "src/student-dashboard.html";
      }
    } catch (err) {
      console.error("Login error:", err);
      alert("Server error");
    }
  });
});
