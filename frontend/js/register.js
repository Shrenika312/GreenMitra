const API_BASE = "http://localhost:5000/api";

const form = document.getElementById("registerForm");

if (form) {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();

    const name = document.getElementById("name").value.trim();
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value.trim();
    const confirmPassword = document.getElementById("confirmPassword").value.trim();
    const role = document.getElementById("role").value;

    let valid = true;

    document.getElementById("nameError").innerText = "";
    document.getElementById("emailError").innerText = "";
    document.getElementById("passwordError").innerText = "";
    document.getElementById("confirmError").innerText = "";

    if (name === "") {
      document.getElementById("nameError").innerText = "Name required";
      valid = false;
    }

    if (!email.includes("@")) {
      document.getElementById("emailError").innerText = "Invalid email";
      valid = false;
    }

    if (password.length < 6) {
      document.getElementById("passwordError").innerText = "Min 6 chars";
      valid = false;
    }

    if (password !== confirmPassword) {
      document.getElementById("confirmError").innerText = "Passwords not match";
      valid = false;
    }

    if (!valid) return;

    try {
      const res = await fetch(`${API_BASE}/auth/register`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({ name, email, password, role })
      });

      const data = await res.json();

      if (res.ok) {
        alert("Registered successfully");
        window.location.href = "login.html";
      } else {
        alert(data.message);
      }

    } catch (err) {
      alert("Server error");
    }
  });
}