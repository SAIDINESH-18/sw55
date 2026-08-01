import { loadDB } from '../db.js';

// Demo-grade auth: token is base64("userId") issued at login.
// This is NOT secure for production — swap for JWT + hashed passwords before
// this ever touches a real GVMC deployment. Good enough for a hackathon pilot.
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing auth token' });

  let userId;
  try {
    userId = parseInt(Buffer.from(token, 'base64').toString('utf-8'), 10);
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }

  const db = loadDB();
  const user = db.users.find((u) => u.id === userId);
  if (!user) return res.status(401).json({ error: 'Invalid token' });

  req.user = user;
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: `Requires role: ${roles.join(' or ')}` });
    }
    next();
  };
}
