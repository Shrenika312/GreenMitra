function addToCart() {
  let cart = JSON.parse(localStorage.getItem("cart")) || [];

  cart.push({
    plant_id: 1,
    name: "Tulsi",
    price: 199,
    quantity: 1,
    batch_id: null
  });

  localStorage.setItem("cart", JSON.stringify(cart));
  alert("Added to cart");
}