/**
 * GreenMitra Plant Store — shared navigation bar.
 * Injects the store navbar into any page that includes
 * `<div id="store-navbar"></div>` and loads this module.
 */
import { getUserRole, getUserName, isLoggedIn } from "../js/store.js";
import { logout } from "../../js/auth.js";

const renderNav = () => {
  const role = getUserRole();
  const name = getUserName();
  const loggedIn = isLoggedIn();

  const links = [
    { href: "index.html", label: "Plant Store", icon: "bi-shop" },
    { href: "../plant-order/index.html", label: "Plant to Order", icon: "bi-bag-heart" },
    { href: "my-orders.html", label: "My Orders", icon: "bi-bag-check" },
    { href: "notifications.html", label: "Notifications", icon: "bi-bell" },
  ];

  if (role === "vendor" || role === "admin") {
    links.push({ href: "vendor-orders.html", label: "Vendor Orders", icon: "bi-inbox" });
    links.push({ href: "vendor-shipments.html", label: "Shipments", icon: "bi-truck" });
  }
  if (role === "admin") {
    links.push({ href: "admin-orders.html", label: "Admin Monitor", icon: "bi-shield-check" });
  }

  const linkHtml = links
    .map(
      (l) =>
        `<a href="${l.href}" class="${window.location.pathname.endsWith(l.href) ? "active" : ""}"><i class="bi ${l.icon} me-1"></i>${l.label}</a>`
    )
    .join("");

  const authHtml = loggedIn
    ? `<span class="nav-user"><i class="bi bi-person-circle me-1"></i>${name || "User"}</span>
       <a href="#" id="nav-logout" class="btn-primary-sm"><i class="bi bi-box-arrow-right me-1"></i>Logout</a>`
    : `<a href="../login.html" class="btn-primary-sm"><i class="bi bi-box-arrow-in-right me-1"></i>Login</a>`;

  return `
    <nav class="store-nav">
      <div class="nav-inner">
        <a class="brand" href="index.html">
          <span class="logo-circle"><i class="bi bi-leaf-fill"></i></span>
          GreenMitra <span style="font-weight:600;color:var(--gm-muted);font-size:0.85rem;">Plant Store</span>
        </a>
        <div class="nav-links">
          ${linkHtml}
          ${authHtml}
        </div>
      </div>
    </nav>
  `;
};

export const initNavbar = () => {
  const mount = document.getElementById("store-navbar");
  if (!mount) return;
  mount.innerHTML = renderNav();

  const logoutBtn = document.getElementById("nav-logout");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", (e) => {
      e.preventDefault();
      void logout();
    });
  }
};