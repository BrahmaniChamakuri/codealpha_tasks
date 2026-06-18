const Database = require('better-sqlite3');
const db = new Database('store.db');

db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    price REAL NOT NULL,
    image TEXT,
    stock INTEGER DEFAULT 10
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    items TEXT NOT NULL,
    total REAL NOT NULL,
    status TEXT DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
`);

// Add sample products if table is empty
const count = db.prepare('SELECT COUNT(*) as c FROM products').get();
if (count.c === 0) {
  const insert = db.prepare('INSERT INTO products (name, description, price, image, stock) VALUES (?, ?, ?, ?, ?)');
  insert.run('Wireless Headphones', 'High quality sound with noise cancellation', 2999, 'https://via.placeholder.com/300x200?text=Headphones', 15);
  insert.run('Mechanical Keyboard', 'RGB backlit, tactile switches', 4499, 'https://via.placeholder.com/300x200?text=Keyboard', 10);
  insert.run('USB-C Hub', '7-in-1 multiport adapter', 1299, 'https://via.placeholder.com/300x200?text=USB+Hub', 20);
  insert.run('Webcam HD', '1080p with built-in mic', 1999, 'https://via.placeholder.com/300x200?text=Webcam', 8);
  insert.run('Mouse Pad XL', 'Extended desk mat, anti-slip', 599, 'https://via.placeholder.com/300x200?text=Mouse+Pad', 25);
  insert.run('LED Desk Lamp', 'Touch control, 3 brightness levels', 899, 'https://via.placeholder.com/300x200?text=Desk+Lamp', 12);
}

module.exports = db;