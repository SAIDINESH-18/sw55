import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { loadDB, saveDB, CATEGORIES, AGENCIES, officersForWard } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { getSuggestions, getPhotoReview } from '../suggestions.js';
import {
  sendMail,
  complaintFiledEmailForCitizen,
  complaintFiledEmailForOfficer,
  statusUpdatedEmailForCitizen,
  overdueDigestEmailForAdmin
} from '../mailer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname) || '.jpg';
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image uploads are allowed'));
    }
    cb(null, true);
  }
});

const router = Router();
router.use(requireAuth);

function canSeeComplaint(user, complaint) {
  if (user.role === 'admin') return true;
  if (user.role === 'citizen') return complaint.citizenId === user.id;
  if (user.role === 'officer') return complaint.ward === user.ward;
  return false;
}

function fileUrl(req, filename) {
  if (!filename) return null;
  return `${req.protocol}://${req.get('host')}/uploads/${filename}`;
}

function serialize(req, c) {
  return { ...c, beforeImageUrl: fileUrl(req, c.beforeImage), afterImageUrl: fileUrl(req, c.afterImage) };
}

function safeUploadSingle(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (err) return res.status(400).json({ error: err.message });
    next();
  });
}

function parseCoord(value) {
  if (value === undefined || value === null || value === '') return null;
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : null;
}

// Meta returns the *live* ward list (admins can add more at runtime),
// agencies, categories, and which officer covers each ward.
router.get('/meta', (req, res) => {
  const db = loadDB();
  const wardOfficers = {};
  db.wards.forEach((ward) => {
    const officers = officersForWard(db, ward);
    wardOfficers[ward] = officers.length ? officers.map((o) => o.name).join(', ') : null;
  });
  res.json({ wards: db.wards, categories: CATEGORIES, agencies: AGENCIES, wardOfficers });
});

// Autocomplete: previously-used locations in a ward, so the location field
// can suggest-as-you-type instead of everyone free-typing from scratch.
router.get('/locations', (req, res, next) => {
  try {
    const db = loadDB();
    const { ward, q } = req.query;
    let locations = db.complaints.map((c) => c.locationText);
    if (ward) locations = db.complaints.filter((c) => c.ward === ward).map((c) => c.locationText);
    if (q) {
      const needle = q.toLowerCase();
      locations = locations.filter((l) => l.toLowerCase().includes(needle));
    }
    const unique = [...new Set(locations)].slice(0, 15);
    res.json(unique);
  } catch (err) {
    next(err);
  }
});

// List — scoped by role
router.get('/', (req, res, next) => {
  try {
    const db = loadDB();
    let list = db.complaints.filter((c) => canSeeComplaint(req.user, c));

    const { ward, status, category } = req.query;
    if (ward) list = list.filter((c) => c.ward === ward);
    if (status) list = list.filter((c) => c.status === status);
    if (category) list = list.filter((c) => c.category === category);

    list = list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json(list.map((c) => serialize(req, c)));
  } catch (err) {
    next(err);
  }
});

// Create — citizens file their own; officers/admins can log on a citizen's
// behalf (e.g. spotted in the field, or reported over phone/in person).
router.post('/', requireRole('citizen', 'officer', 'admin'), safeUploadSingle, async (req, res, next) => {
  try {
    const category = (req.body.category || CATEGORIES[0]).trim();
    const description = (req.body.description || '').trim();
    const locationText = (req.body.locationText || '').trim();
    const agency = (req.body.agency || '').trim();
    const agencyOther = (req.body.agencyOther || '').trim();
    let ward = (req.body.ward || '').trim();

    const db = loadDB();

    // Officers can only log tickets in their own ward — admins can log
    // anywhere. This mirrors the same rule that scopes what they can see.
    if (req.user.role === 'officer') ward = req.user.ward;

    if (!description || !ward || !locationText || !agency) {
      return res.status(400).json({ error: 'description, ward, agency and locationText are all required' });
    }
    if (!CATEGORIES.includes(category)) return res.status(400).json({ error: 'Unrecognised category' });
    if (!db.wards.includes(ward)) return res.status(400).json({ error: 'Unrecognised ward' });
    if (!AGENCIES.includes(agency)) return res.status(400).json({ error: 'Unrecognised agency' });
    if (agency === 'Other' && !agencyOther) {
      return res.status(400).json({ error: 'Please name the agency when selecting "Other"' });
    }

    const now = new Date().toISOString();

    const isCitizen = req.user.role === 'citizen';
    const complaint = {
      id: db.nextComplaintId++,
      citizenId: isCitizen ? req.user.id : null,
      officerId: req.user.role === 'officer' ? req.user.id : null,
      category,
      agency,
      agencyOther: agency === 'Other' ? agencyOther : null,
      description,
      ward,
      locationText,
      lat: parseCoord(req.body.lat),
      lng: parseCoord(req.body.lng),
      beforeImage: req.file ? req.file.filename : null,
      afterImage: null,
      // An officer logging it themselves has already effectively picked it up.
      status: req.user.role === 'officer' ? 'assigned' : 'open',
      reporterName: isCitizen ? null : (req.body.reporterName || '').trim() || null,
      reporterContact: isCitizen ? null : (req.body.reporterContact || '').trim() || null,
      resolutionNote: '',
      createdAt: now,
      updatedAt: now,
      resolvedAt: null
    };
    db.complaints.push(complaint);
    saveDB(db);

    const serialized = serialize(req, complaint);
    res.status(201).json(serialized);

    // Notifications happen after the response is sent — a slow or failing
    // mail server should never delay or break the confirmation.
    if (isCitizen) {
      const citizenMail = complaintFiledEmailForCitizen(complaint);
      sendMail({ to: req.user.email, ...citizenMail }).catch(() => {});
    }

    const wardOfficers = db.users.filter(
      (u) => u.role === 'officer' && u.ward === ward && u.id !== req.user.id
    );
    const officerMail = complaintFiledEmailForOfficer(complaint);
    wardOfficers.forEach((officer) => {
      sendMail({ to: officer.email, ...officerMail }).catch(() => {});
    });
  } catch (err) {
    next(err);
  }
});

// Detail
router.get('/:id', (req, res, next) => {
  try {
    const db = loadDB();
    const complaint = db.complaints.find((c) => c.id === parseInt(req.params.id, 10));
    if (!complaint) return res.status(404).json({ error: 'Not found' });
    if (!canSeeComplaint(req.user, complaint)) return res.status(403).json({ error: 'Not allowed' });
    res.json(serialize(req, complaint));
  } catch (err) {
    next(err);
  }
});

// AI-assisted suggestions for the officer/admin planning the fix
router.get('/:id/suggestions', requireRole('officer', 'admin'), async (req, res, next) => {
  try {
    const db = loadDB();
    const complaint = db.complaints.find((c) => c.id === parseInt(req.params.id, 10));
    if (!complaint) return res.status(404).json({ error: 'Not found' });
    if (!canSeeComplaint(req.user, complaint)) return res.status(403).json({ error: 'Not allowed' });

    const suggestions = await getSuggestions(complaint);
    res.json(suggestions);
  } catch (err) {
    next(err);
  }
});

// Optional: AI review of the before/after photos themselves (not just the
// text) — only meaningful once both photos exist. Falls back to a plain
// manual-checklist message if ANTHROPIC_API_KEY isn't set.
router.get('/:id/photo-review', requireRole('officer', 'admin'), async (req, res, next) => {
  try {
    const db = loadDB();
    const complaint = db.complaints.find((c) => c.id === parseInt(req.params.id, 10));
    if (!complaint) return res.status(404).json({ error: 'Not found' });
    if (!canSeeComplaint(req.user, complaint)) return res.status(403).json({ error: 'Not allowed' });
    if (!complaint.beforeImage || !complaint.afterImage) {
      return res.status(400).json({ error: 'Both a before photo and an after photo are needed for photo review' });
    }

    const review = await getPhotoReview({
      beforePath: path.join(UPLOAD_DIR, complaint.beforeImage),
      afterPath: path.join(UPLOAD_DIR, complaint.afterImage)
    });
    res.json(review);
  } catch (err) {
    next(err);
  }
});

// Status update — officer (own ward) or admin, optional after-photo
router.patch('/:id/status', requireRole('officer', 'admin'), safeUploadSingle, async (req, res, next) => {
  try {
    const db = loadDB();
    const complaint = db.complaints.find((c) => c.id === parseInt(req.params.id, 10));
    if (!complaint) return res.status(404).json({ error: 'Not found' });
    if (!canSeeComplaint(req.user, complaint)) return res.status(403).json({ error: 'Not allowed' });

    const { status, resolutionNote } = req.body;
    const allowed = ['open', 'assigned', 'in_progress', 'resolved'];
    if (status && !allowed.includes(status)) return res.status(400).json({ error: 'Invalid status' });

    const statusChanged = status && status !== complaint.status;

    if (status) complaint.status = status;
    if (resolutionNote !== undefined) complaint.resolutionNote = resolutionNote;
    if (req.file) complaint.afterImage = req.file.filename;
    if (req.user.role === 'officer' && !complaint.officerId) complaint.officerId = req.user.id;
    complaint.updatedAt = new Date().toISOString();
    if (status === 'resolved') complaint.resolvedAt = complaint.updatedAt;
    if (status && status !== 'resolved') complaint.resolvedAt = null;

    saveDB(db);
    res.json(serialize(req, complaint));

    if (statusChanged && complaint.citizenId) {
      const citizen = db.users.find((u) => u.id === complaint.citizenId);
      const mail = statusUpdatedEmailForCitizen(complaint);
      sendMail({ to: citizen?.email, ...mail }).catch(() => {});
    }
  } catch (err) {
    next(err);
  }
});

// Reassign — admin only
router.patch('/:id/assign', requireRole('admin'), (req, res, next) => {
  try {
    const db = loadDB();
    const complaint = db.complaints.find((c) => c.id === parseInt(req.params.id, 10));
    if (!complaint) return res.status(404).json({ error: 'Not found' });

    const { ward, officerId } = req.body;
    if (ward) {
      if (!db.wards.includes(ward)) return res.status(400).json({ error: 'Unrecognised ward' });
      complaint.ward = ward;
    }
    if (officerId !== undefined) complaint.officerId = officerId;
    complaint.updatedAt = new Date().toISOString();

    saveDB(db);
    res.json(serialize(req, complaint));
  } catch (err) {
    next(err);
  }
});

// Admin-triggered digest of overdue (5+ days, unresolved) tickets, emailed
// to the admin's own address. Wire this to a daily cron in production;
// for the pilot it's a button the admin can click.
router.post('/overdue-digest', requireRole('admin'), async (req, res, next) => {
  try {
    const db = loadDB();
    const overdue = db.complaints.filter((c) => {
      if (c.status === 'resolved') return false;
      const days = Math.round((Date.now() - new Date(c.createdAt)) / 86400000);
      return days >= 5;
    });

    if (overdue.length === 0) {
      return res.json({ sent: false, count: 0, message: 'Nothing overdue right now.' });
    }

    const mail = overdueDigestEmailForAdmin(overdue);
    const result = await sendMail({ to: req.user.email, ...mail });
    res.json({ sent: true, count: overdue.length, mailResult: result });
  } catch (err) {
    next(err);
  }
});

export default router;
