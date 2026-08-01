import { Router } from 'express';
import { loadDB, saveDB } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_RE = /^[a-zA-Z0-9_.]{3,32}$/;
const ROLES = ['citizen', 'officer', 'admin'];

function publicUser(u) {
  return { id: u.id, username: u.username, role: u.role, name: u.name, ward: u.ward, email: u.email || null };
}

const router = Router();
router.use(requireAuth, requireRole('admin'));

// List every account — for the admin's "Manage Users" tab. Passwords never
// leave the server, even to another admin.
router.get('/users', (req, res, next) => {
  try {
    const db = loadDB();
    res.json(db.users.map(publicUser));
  } catch (err) {
    next(err);
  }
});

// Create an account of any role. This is the one place officers/admins get
// provisioned — citizens can also self-register from the login screen, but
// only an admin can create another officer or admin.
router.post('/users', (req, res, next) => {
  try {
    const { username, password, name, email, role, ward } = req.body || {};

    const cleanUsername = (username || '').trim();
    const cleanName = (name || '').trim();
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanRole = (role || '').trim();

    if (!cleanUsername || !password || !cleanName || !cleanEmail || !cleanRole) {
      return res.status(400).json({ error: 'name, username, email, password and role are all required' });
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
    if (!ROLES.includes(cleanRole)) {
      return res.status(400).json({ error: `Role must be one of: ${ROLES.join(', ')}` });
    }

    const db = loadDB();

    let cleanWard = null;
    if (cleanRole === 'officer') {
      if (!ward || !db.wards.includes(ward)) {
        return res.status(400).json({ error: 'Officers must be assigned a valid ward' });
      }
      cleanWard = ward;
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
      role: cleanRole,
      ward: cleanWard
    };
    db.users.push(user);
    saveDB(db);

    res.status(201).json(publicUser(user));
  } catch (err) {
    next(err);
  }
});

// Reassign (or assign for the first time) which ward an officer covers.
router.patch('/users/:id/ward', (req, res, next) => {
  try {
    const db = loadDB();
    const targetUser = db.users.find((u) => u.id === parseInt(req.params.id, 10));
    if (!targetUser) return res.status(404).json({ error: 'User not found' });
    if (targetUser.role !== 'officer') {
      return res.status(400).json({ error: 'Only officer accounts have a ward assignment' });
    }

    const { ward } = req.body || {};
    if (!ward || !db.wards.includes(ward)) {
      return res.status(400).json({ error: 'Provide a valid, existing ward' });
    }

    targetUser.ward = ward;
    saveDB(db);
    res.json(publicUser(targetUser));
  } catch (err) {
    next(err);
  }
});

// Add a new ward to the live list — e.g. expanding the pilot to another
// zone. Ward names just need to be unique; no special format required.
router.post('/wards', (req, res, next) => {
  try {
    const { name } = req.body || {};
    const cleanName = (name || '').trim();
    if (!cleanName) return res.status(400).json({ error: 'Ward name is required' });

    const db = loadDB();
    if (db.wards.includes(cleanName)) {
      return res.status(409).json({ error: 'That ward already exists' });
    }

    db.wards.push(cleanName);
    saveDB(db);
    res.status(201).json({ wards: db.wards });
  } catch (err) {
    next(err);
  }
});

router.get('/wards', (req, res, next) => {
  try {
    const db = loadDB();
    res.json({ wards: db.wards });
  } catch (err) {
    next(err);
  }
});

export default router;
