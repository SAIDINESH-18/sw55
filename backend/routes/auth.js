import { Router } from 'express';
import { loadDB, saveDB } from '../db.js';

const router = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-zA-Z0-9_.]{3,32}$/;

function issueToken(userId) {
  return Buffer.from(String(userId)).toString('base64');
}

function publicUser(u) {
  return { id: u.id, username: u.username, role: u.role, name: u.name, ward: u.ward, email: u.email || null };
}

router.post('/login', (req, res) => {
  const { username, password } = req.body || {};
  if (!username || !password) {
    return res.status(400).json({ error: 'username and password are required' });
  }

  let db;
  try {
    db = loadDB();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }

  const user = db.users.find((u) => u.username === username.trim() && u.password === password);
  if (!user) return res.status(401).json({ error: 'Invalid username or password' });

  res.json({ token: issueToken(user.id), user: publicUser(user) });
});

// Citizens can self-register. Officers/admins are provisioned by seed data
// (in a real rollout, the admin would create officer accounts per ward).
router.post('/register-citizen', (req, res) => {
  const { username, password, name, email } = req.body || {};

  const cleanUsername = (username || '').trim();
  const cleanName = (name || '').trim();
  const cleanEmail = (email || '').trim().toLowerCase();

  if (!cleanUsername || !password || !cleanName || !cleanEmail) {
    return res.status(400).json({ error: 'name, username, email and password are all required' });
  }
  if (!USERNAME_RE.test(cleanUsername)) {
    return res.status(400).json({ error: 'Username must be 3-32 characters: letters, numbers, "_" or "." only' });
  }
  if (password.length < 4) {
    return res.status(400).json({ error: 'Password must be at least 4 characters' });
  }
  if (!EMAIL_RE.test(cleanEmail)) {
    return res.status(400).json({ error: 'That email address does not look valid' });
  }

  let db;
  try {
    db = loadDB();
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }

  if (db.users.some((u) => u.username === cleanUsername)) {
    return res.status(409).json({ error: 'That username is already taken' });
  }
  if (db.users.some((u) => u.email === cleanEmail)) {
    return res.status(409).json({ error: 'An account already exists with that email' });
  }

  const user = {
    id: db.nextUserId++,
    username: cleanUsername,
    password,
    name: cleanName,
    email: cleanEmail,
    role: 'citizen',
    ward: null
  };

  db.users.push(user);
  try {
    saveDB(db);
  } catch (err) {
    return res.status(500).json({ error: `Could not save new account: ${err.message}` });
  }

  res.status(201).json({ token: issueToken(user.id), user: publicUser(user) });
});

export default router;
