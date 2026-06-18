// Cart helpers
function getCart() {
  return JSON.parse(localStorage.getItem('cart') || '[]');
}

function saveCart(cart) {
  localStorage.setItem('cart', JSON.stringify(cart));
}

function addToCart(id, name, price, image) {
  let cart = getCart();
  const existing = cart.find(item => item.id === id);
  if (existing) {
    existing.qty += 1;
  } else {
    cart.push({ id, name, price, image, qty: 1 });
  }
  saveCart(cart);
  updateCartCount();
  alert(`✅ "${name}" added to cart!`);
}

function updateCartCount() {
  const cart = getCart();
  const total = cart.reduce((sum, item) => sum + item.qty, 0);
  const el = document.getElementById('cart-count');
  if (el) el.textContent = total;
}

// Auth helpers
async function loadNav() {
  const res = await fetch('/api/me');
  const data = await res.json();
  const authLink = document.getElementById('auth-link');
  const logoutBtn = document.getElementById('logout-btn');
  const usernameDisplay = document.getElementById('username-display');

  if (data.loggedIn) {
    if (authLink) authLink.style.display = 'none';
    if (logoutBtn) logoutBtn.style.display = 'inline-block';
    if (usernameDisplay) {
      usernameDisplay.textContent = 'Hi, ' + data.username;
      usernameDisplay.style.display = 'inline';
    }
  }
}

async function logout() {
  await fetch('/api/logout', { method: 'POST' });
  location.href = 'index.html';
}