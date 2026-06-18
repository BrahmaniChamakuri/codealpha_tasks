const express = require('express');
const session = require('express-session');
const path = require('path');
const db = require('./database');

const app = express();

app.use(express.json());
app.use(express.static('public'));
app.use(session({
  secret: 'mystore-secret-key',
  resave: false,
  saveUninitialized: false
}));

// ---- PRODUCT ROUTES ----
app.get('/api/products', (req, res) => {
  const products = db.prepare('SELECT * FROM products').all();
  res.json(products);
});

app.get('/api/products/:id', (req, res) => {
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(req.params.id);
  if (!product) return res.status(404).json({ error: 'Not found' });
  res.json(product);
});

// ---- AUTH ROUTES ----
const bcrypt = require('bcryptjs');

app.post('/api/register', (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password)
    return res.status(400).json({ error: 'All fields required' });
  try {
    const hash = bcrypt.hashSync(password, 10);
    db.prepare('INSERT INTO users (username, email, password) VALUES (?, ?, ?)').run(username, email, hash);
    res.json({ success: true, message: 'Account created!' });
  } catch (e) {
    res.status(400).json({ error: 'Username or email already exists' });
  }
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password))
    return res.status(401).json({ error: 'Invalid email or password' });
  req.session.userId = user.id;
  req.session.username = user.username;
  res.json({ success: true, username: user.username });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

app.get('/api/me', (req, res) => {
  if (!req.session.userId) return res.json({ loggedIn: false });
  res.json({ loggedIn: true, username: req.session.username });
});

// ---- ORDER ROUTES ----
app.post('/api/orders', (req, res) => {
  if (!req.session.userId)
    return res.status(401).json({ error: 'Please login to place an order' });
  const { items, total } = req.body;
  if (!items || !total)
    return res.status(400).json({ error: 'Invalid order data' });
  db.prepare('INSERT INTO orders (user_id, items, total) VALUES (?, ?, ?)').run(req.session.userId, JSON.stringify(items), total);
  res.json({ success: true, message: 'Order placed successfully!' });
});

app.get('/api/orders', (req, res) => {
  if (!req.session.userId)
    return res.status(401).json({ error: 'Not logged in' });
  const orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC').all(req.session.userId);
  res.json(orders);
});

// ---- START SERVER ----
app.listen(4000, () => {
  console.log('Store running at http://localhost:4000');
});