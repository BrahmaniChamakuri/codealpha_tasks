const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const db = require('./database');

const app = express();

app.use(express.json());
app.use(express.static('public'));
app.use(session({
  secret: 'project-tool-secret',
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
  const user = db.prepare('SELECT id, username, email FROM users WHERE id = ?').get(req.session.userId);
  res.json({ loggedIn: true, ...user });
});

app.get('/api/users', (req, res) => {
  const users = db.prepare('SELECT id, username, email FROM users').all();
  res.json(users);
});

// ---- PROJECTS ----
app.get('/api/projects', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Login required' });
  const projects = db.prepare(`
    SELECT projects.*, users.username as owner_name,
      (SELECT COUNT(*) FROM tasks WHERE tasks.project_id = projects.id) as task_count,
      (SELECT COUNT(*) FROM project_members WHERE project_members.project_id = projects.id) as member_count
    FROM projects
    LEFT JOIN users ON projects.owner_id = users.id
    WHERE projects.owner_id = ? OR projects.id IN (
      SELECT project_id FROM project_members WHERE user_id = ?
    )
    ORDER BY projects.created_at DESC
  `).all(req.session.userId, req.session.userId);
  res.json(projects);
});

app.post('/api/projects', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Login required' });
  const { name, description } = req.body;
  if (!name) return res.status(400).json({ error: 'Project name required' });
  const result = db.prepare('INSERT INTO projects (name, description, owner_id) VALUES (?, ?, ?)').run(name, description || '', req.session.userId);
  db.prepare('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)').run(result.lastInsertRowid, req.session.userId, 'owner');
  res.json({ success: true, id: result.lastInsertRowid });
});

app.get('/api/projects/:id', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Login required' });
  const project = db.prepare(`
    SELECT projects.*, users.username as owner_name
    FROM projects LEFT JOIN users ON projects.owner_id = users.id
    WHERE projects.id = ?
  `).get(req.params.id);
  if (!project) return res.status(404).json({ error: 'Project not found' });
  res.json(project);
});

app.delete('/api/projects/:id', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Login required' });
  db.prepare('DELETE FROM comments WHERE task_id IN (SELECT id FROM tasks WHERE project_id = ?)').run(req.params.id);
  db.prepare('DELETE FROM tasks WHERE project_id = ?').run(req.params.id);
  db.prepare('DELETE FROM project_members WHERE project_id = ?').run(req.params.id);
  db.prepare('DELETE FROM projects WHERE id = ? AND owner_id = ?').run(req.params.id, req.session.userId);
  res.json({ success: true });
});

// ---- MEMBERS ----
app.get('/api/projects/:id/members', (req, res) => {
  const members = db.prepare(`
    SELECT users.id, users.username, users.email, project_members.role
    FROM project_members JOIN users ON project_members.user_id = users.id
    WHERE project_members.project_id = ?
  `).all(req.params.id);
  res.json(members);
});

app.post('/api/projects/:id/members', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Login required' });
  const { email } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) return res.status(404).json({ error: 'User not found' });
  try {
    db.prepare('INSERT INTO project_members (project_id, user_id, role) VALUES (?, ?, ?)').run(req.params.id, user.id, 'member');
    res.json({ success: true, username: user.username });
  } catch (e) {
    res.status(400).json({ error: 'User already in project' });
  }
});

// ---- TASKS ----
app.get('/api/projects/:id/tasks', (req, res) => {
  const tasks = db.prepare(`
    SELECT tasks.*, users.username as assigned_username
    FROM tasks LEFT JOIN users ON tasks.assigned_to = users.id
    WHERE tasks.project_id = ?
    ORDER BY tasks.created_at DESC
  `).all(req.params.id);
  res.json(tasks);
});

app.post('/api/projects/:id/tasks', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Login required' });
  const { title, description, priority, assigned_to, due_date } = req.body;
  if (!title) return res.status(400).json({ error: 'Task title required' });
  const result = db.prepare(`
    INSERT INTO tasks (project_id, title, description, priority, assigned_to, due_date, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(req.params.id, title, description || '', priority || 'medium', assigned_to || null, due_date || '', req.session.userId);
  res.json({ success: true, id: result.lastInsertRowid });
});

app.patch('/api/tasks/:id/status', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Login required' });
  const { status } = req.body;
  db.prepare('UPDATE tasks SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ success: true });
});

app.delete('/api/tasks/:id', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Login required' });
  db.prepare('DELETE FROM comments WHERE task_id = ?').run(req.params.id);
  db.prepare('DELETE FROM tasks WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// ---- COMMENTS ----
app.get('/api/tasks/:id/comments', (req, res) => {
  const comments = db.prepare(`
    SELECT comments.*, users.username
    FROM comments JOIN users ON comments.user_id = users.id
    WHERE comments.task_id = ?
    ORDER BY comments.created_at ASC
  `).all(req.params.id);
  res.json(comments);
});

app.post('/api/tasks/:id/comments', (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: 'Login required' });
  const { content } = req.body;
  if (!content) return res.status(400).json({ error: 'Comment required' });
  db.prepare('INSERT INTO comments (task_id, user_id, content) VALUES (?, ?, ?)').run(req.params.id, req.session.userId, content);
  res.json({ success: true });
});

app.listen(5000, () => console.log('Project Tool running at http://localhost:5000'));