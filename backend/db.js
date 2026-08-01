import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, 'data.json');
const TMP_PATH = path.join(__dirname, 'data.json.tmp');

// Used only to seed the initial run. After that, the live ward list lives
// in data.json (db.wards) so an admin can add more wards at runtime.
const DEFAULT_WARDS = [
  '1 · Gajuwaka',
  '7 · Malkapuram',
  '14 · Kancharapalem',
  '22 · Dwaraka Nagar',
  '29 · Seethammadhara',
  '34 · MVP Colony',
  '41 · Pendurthi',
  '48 · Madhurawada',
  '53 · Arilova',
  '60 · Old Town'
];

// Scoped to the actual brief: road cutting permission & restoration only.
export const CATEGORIES = ['Road Cut / Restoration'];

// Common executing agencies for road cuts, plus "Other" with a free-text
// field for anything not on the list (see routes/complaints.js).
export const AGENCIES = ['APEPDCL', 'Airtel', 'BSNL', 'Jio', 'GVMC UGD', 'Other'];

function daysAgoISO(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString();
}

function seedDB() {
  return {
    nextUserId: 6,
    nextComplaintId: 4,
    wards: [...DEFAULT_WARDS],
    users: [
      { id: 1, username: 'admin', password: 'admin123', role: 'admin', name: 'GVMC Commissioner Office', ward: null, email: 'admin@gvmc.gov.in' },
      { id: 2, username: 'officer_gajuwaka', password: 'officer123', role: 'officer', name: 'Officer · Ward 1 Gajuwaka', ward: DEFAULT_WARDS[0], email: 'officer.gajuwaka@gvmc.gov.in' },
      { id: 3, username: 'officer_mvp', password: 'officer123', role: 'officer', name: 'Officer · Ward 34 MVP Colony', ward: DEFAULT_WARDS[5], email: 'officer.mvp@gvmc.gov.in' },
      { id: 4, username: 'officer_dwaraka', password: 'officer123', role: 'officer', name: 'Officer · Ward 22 Dwaraka Nagar', ward: DEFAULT_WARDS[3], email: 'officer.dwaraka@gvmc.gov.in' },
      { id: 5, username: 'citizen_demo', password: 'citizen123', role: 'citizen', name: 'Demo Citizen', ward: null, email: 'citizen.demo@example.com' }
    ],
    complaints: [
      {
        id: 1,
        citizenId: 5,
        officerId: 2,
        category: 'Road Cut / Restoration',
        agency: 'APEPDCL',
        agencyOther: null,
        description: 'APEPDCL cut the road for cable work, edges already crumbling and two-wheelers keep skidding here after rain.',
        ward: DEFAULT_WARDS[0],
        locationText: 'NAD Junction to Gajuwaka Bus Stop stretch',
        lat: 17.6868,
        lng: 83.2185,
        beforeImage: null,
        afterImage: null,
        status: 'in_progress',
        reporterName: null,
        reporterContact: null,
        resolutionNote: '',
        createdAt: daysAgoISO(6),
        updatedAt: daysAgoISO(2),
        resolvedAt: null
      },
      {
        id: 2,
        citizenId: 5,
        officerId: null,
        category: 'Road Cut / Restoration',
        agency: 'APEPDCL',
        agencyOther: null,
        description: 'APEPDCL cut the road for cable work over a week ago, still not restored.',
        ward: DEFAULT_WARDS[5],
        locationText: 'Beach Road service lane, MVP Colony Sector 4',
        lat: 17.7326,
        lng: 83.3332,
        beforeImage: null,
        afterImage: null,
        status: 'open',
        reporterName: null,
        reporterContact: null,
        resolutionNote: '',
        createdAt: daysAgoISO(9),
        updatedAt: daysAgoISO(9),
        resolvedAt: null
      },
      {
        id: 3,
        citizenId: 5,
        officerId: 4,
        category: 'Road Cut / Restoration',
        agency: 'GVMC UGD',
        agencyOther: null,
        description: 'GVMC UGD cut the road for drainage work, restoration was patchy and already sinking.',
        ward: DEFAULT_WARDS[3],
        locationText: 'Dwaraka Nagar Main Road, near Jagadamba Junction',
        lat: 17.7215,
        lng: 83.3061,
        beforeImage: null,
        afterImage: null,
        status: 'resolved',
        reporterName: null,
        reporterContact: null,
        resolutionNote: 'Re-compacted the base layer and resurfaced flush with the road.',
        createdAt: daysAgoISO(12),
        updatedAt: daysAgoISO(1),
        resolvedAt: daysAgoISO(1)
      }
    ]
  };
}

/**
 * Loads the datastore.
 * - If data.json is missing, seeds it fresh (first run).
 * - If data.json exists but is corrupted/unparseable, this throws loudly
 *   instead of silently re-seeding — silently reseeding would look like a
 *   "no errors" success while quietly wiping real complaint/user data.
 * - If data.json is from before the "wards" field existed, backfills it
 *   with the default list so older data still loads cleanly.
 */
export function loadDB() {
  if (!fs.existsSync(DB_PATH)) {
    const seeded = seedDB();
    saveDB(seeded);
    return seeded;
  }

  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  let db;
  try {
    db = JSON.parse(raw);
  } catch (err) {
    throw new Error(
      `data.json exists but is not valid JSON (${err.message}). ` +
      `Refusing to overwrite it automatically — restore from backup or delete ` +
      `backend/data.json manually if you're okay losing pilot data, then restart.`
    );
  }

  if (!Array.isArray(db.wards)) {
    db.wards = [...DEFAULT_WARDS];
    saveDB(db);
  }
  return db;
}

/**
 * Atomic write: write to a temp file then rename over the real file.
 * Prevents a half-written data.json if the process is killed mid-save
 * (e.g. two requests racing, or a crash during write).
 */
export function saveDB(db) {
  fs.writeFileSync(TMP_PATH, JSON.stringify(db, null, 2));
  fs.renameSync(TMP_PATH, DB_PATH);
}

/** Which officer(s) cover a given ward — used for routing + the "this ward
 * is handled by..." hint shown while filing a complaint. */
export function officersForWard(db, ward) {
  return db.users.filter((u) => u.role === 'officer' && u.ward === ward);
}
