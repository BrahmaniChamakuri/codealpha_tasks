const express = require('express');
const session = require('express-session');
const path = require('path');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const db = require('./database');

const app = express();

// File upload setup
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, 'public/uploads/'),
  filename: (req, file, cb) => cb(null, Date.now() + path.extname(file.originalname))
});
const upload = multer({ storage });

app.use(express.json());
app.use(express.static('public'));
app.use(session({
  secret: 'social-app-secret',
  resave: false,
  saveUninitialized: false
}));

// ---- AUTH ----
app.post('/api/register', (req, res) => {
  const { username, email, password } = req.body;
  if (!username || !email || !password)
    return res.status(400).json({ error: 'All fields required' });
  try {
    const hash = bcrypt.hashSync(password, 10);
    db.prepare('INSERT INTO users (username, email, password) VALUES (?, ?, ?)').run(username, email, hash);
    res.json({ success: true });
  } catch (e) {
    res.status(400).json({ error: 'Username or email already taken' });
  }
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password))
    return res.status(401).json({ error: 'Invalid email or password' });
  req.session.userId = user.id;
  req.session.username = user.username;
  res.json({ success: true, username: user.username, id: user.id });
});

app.post('/api/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

app.get('/api/me', (req, res) => {
  if (!req.session.userId) return res.json({ loggedIn: false });
  const user = db.prepare('SELECT id, username, bio, avatar FROM users WHERE id = ?').get(req.session.userId);
  res.json({ loggedIn: true, ...user });
});

// ---- POSTS ----
app.post('/api/posts', upload.single('image'), (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Login required' });
  const { content } = req.body;
  if (!content) return res.status(400).json({ error: 'Content required' });
  const image = req.file ? '/uploads/' + req.file.filename : '';
  db.prepare('INSERT INTO posts (user_id, content, image) VALUES (?, ?, ?)').run(req.session.userId, content, image);
  res.json({ success: true });
});

app.get('/api/posts', (req, res) => {
  const userId = req.session.userId || 0;
  const posts = db.prepare(`
    SELECT posts.*, users.username, users.avatar,
      (SELECT COUNT(*) FROM likes WHERE likes.post_id = posts.id) as like_count,
      (SELECT COUNT(*) FROM likes WHERE likes.post_id = posts.id AND likes.user_id = ?) as liked,
      (SELECT COUNT(*) FROM comments WHERE comments.post_id = posts.id) as comment_count
    FROM posts JOIN users ON posts.user_id = users.id
    ORDER BY posts.created_at DESC
  `).all(userId);
  res.json(posts);
});

app.get('/api/posts/user/:id', (req, res) => {
  const userId = req.session.userId || 0;
  const posts = db.prepare(`
    SELECT posts.*, users.username, users.avatar,
      (SELECT COUNT(*) FROM likes WHERE likes.post_id = posts.id) as like_count,
      (SELECT COUNT(*) FROM likes WHERE likes.post_id = posts.id AND likes.user_id = ?) as liked,
      (SELECT COUNT(*) FROM comments WHERE comments.post_id = posts.id) as comment_count
    FROM posts JOIN users ON posts.user_id = users.id
    WHERE posts.user_id = ?
    ORDER BY posts.created_at DESC
  `).all(userId, req.params.id);
  res.json(posts);
});

app.delete('/api/posts/:id', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Login required' });
  db.prepare('DELETE FROM posts WHERE id = ? AND user_id = ?').run(req.params.id, req.session.userId);
  res.json({ success: true });
});

// ---- LIKES ----
app.post('/api/posts/:id/like', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Login required' });
  const existing = db.prepare('SELECT * FROM likes WHERE post_id = ? AND user_id = ?').get(req.params.id, req.session.userId);
  if (existing) {
    db.prepare('DELETE FROM likes WHERE post_id = ? AND user_id = ?').run(req.params.id, req.session.userId);
    res.json({ liked: false });
  } else {
    db.prepare('INSERT INTO likes (post_id, user_id) VALUES (?, ?)').run(req.params.id, req.session.userId);
    res.json({ liked: true });
  }
});

// ---- COMMENTS ----
app.get('/api/posts/:id/comments', (req, res) => {
  const comments = db.prepare(`
    SELECT comments.*, users.username, users.avatar
    FROM comments JOIN users ON comments.user_id = users.id
    WHERE comments.post_id = ?
    ORDER BY comments.created_at ASC
  `).all(req.params.id);
  res.json(comments);
});

app.post('/api/posts/:id/comments', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Login required' });
  const { content } = req.body;
  if (!content) return res.status(400).json({ error: 'Comment cannot be empty' });
  db.prepare('INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)').run(req.params.id, req.session.userId, content);
  res.json({ success: true });
});

// ---- USERS & FOLLOW ----
app.get('/api/users/:id', (req, res) => {
  const me = req.session.userId || 0;
  const user = db.prepare('SELECT id, username, bio, avatar, created_at FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const followers = db.prepare('SELECT COUNT(*) as c FROM follows WHERE following_id = ?').get(req.params.id).c;
  const following = db.prepare('SELECT COUNT(*) as c FROM follows WHERE follower_id = ?').get(req.params.id).c;
  const isFollowing = db.prepare('SELECT * FROM follows WHERE follower_id = ? AND following_id = ?').get(me, req.params.id);
  res.json({ ...user, followers, following, isFollowing: !!isFollowing });
});

app.post('/api/users/:id/follow', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Login required' });
  if (req.session.userId == req.params.id) return res.status(400).json({ error: "Can't follow yourself" });
  const existing = db.prepare('SELECT * FROM follows WHERE follower_id = ? AND following_id = ?').get(req.session.userId, req.params.id);
  if (existing) {
    db.prepare('DELETE FROM follows WHERE follower_id = ? AND following_id = ?').run(req.session.userId, req.params.id);
    res.json({ following: false });
  } else {
    db.prepare('INSERT INTO follows (follower_id, following_id) VALUES (?, ?)').run(req.session.userId, req.params.id);
    res.json({ following: true });
  }
});

app.post('/api/profile/update', upload.single('avatar'), (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Login required' });
  const { bio } = req.body;
  if (req.file) {
    const avatar = '/uploads/' + req.file.filename;
    db.prepare('UPDATE users SET bio = ?, avatar = ? WHERE id = ?').run(bio, avatar, req.session.userId);
  } else {
    db.prepare('UPDATE users SET bio = ? WHERE id = ?').run(bio, req.session.userId);
  }
  res.json({ success: true });
});

app.listen(3000, () => console.log('App running at http://localhost:3000'));