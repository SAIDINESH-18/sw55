# SW55 · Road Cutting Permission & Restoration / Civic Complaint Tracker

A working pilot for **GVMC — Roads, Engineering**: citizens report road/civic
problems with a photo and a ward, officers see only their ward's queue and
close tickets with an after-photo, and admins get a city-wide command view
across all wards. Everyone gets emailed automatically as tickets move.
Built for the hackathon brief (track SW, ref PS90).

This is a real two-process app — **Express API + React frontend** — not a
single mock page, so your teammates can split frontend/backend work and run
each half independently.

**→ For install steps, running it, configuring email, and troubleshooting,
see [`SETUP.md`](./SETUP.md).** This file is the feature overview.

## What's new in this round (2)
- **Agency/contractor field** — every complaint now records who cut the
  road: APEPDCL, Airtel, BSNL, Jio, GVMC UGD, or "Other" with a free-text
  name if it's not on the list.
- **Dynamic wards** — the ward list is no longer hardcoded. An admin can
  add new wards at runtime from the "Users" tab, and reassign which ward
  an existing officer covers.
- **GPS map on every dashboard** — not just admin anymore; citizens see a
  map of their own complaints, officers see their ward's, admin sees all.
- **Optional AI photo review** — when both a before and after photo exist
  on a ticket, officers/admins get a "🖼 AI photo review" button that
  compares the two images via Claude's vision capability and gives a plain-
  language remark on whether the restoration looks complete. Needs
  `ANTHROPIC_API_KEY` set — without it, shows an honest "not available,
  check manually" message instead of pretending to have looked.

## What's new in this round
- **Scoped to road-cut only** — the brief is specifically road cutting
  permission/restoration, so the category dropdown is gone; every ticket is
  "Road Cut / Restoration" by default (`backend/db.js` → `CATEGORIES`).
- **Officers and admins can log tickets too**, not just citizens — for when
  an officer spots a cut while out on patrol, or a complaint comes in over
  the phone to the commissioner's office. Officers are locked to their own
  ward when doing this; admins can log for any ward.
- **GPS auto-capture** — a "📍 Use my current location" button on the filing
  form grabs the browser's GPS coordinates automatically (`navigator.geolocation`),
  no manual lat/long typing needed.
- **Live GPS map** — the admin dashboard has a Leaflet map pinning every
  complaint that has coordinates, colour-coded by status.
- **Location autocomplete** — the location field suggests previously-used
  road names for that ward as you type, instead of everyone free-typing from
  scratch.
- **Ward → officer hint** — picking a ward on the filing form shows which
  officer covers it, before you even submit.
- **Admin can create accounts** — a new "Users" tab lets the admin provision
  citizen/officer/admin accounts directly (officers must be assigned a
  ward), instead of only self-service citizen signup.

## What it does, mapped to the brief

| Brief requirement | Where it lives |
|---|---|
| Permission/complaint database | `backend/db.js` + `backend/routes/complaints.js` |
| Before/after photo app | Citizen "New complaint" form (before photo) + Officer/Admin "Update status" form (after photo), via `multer` upload to `backend/uploads/` |
| Dashboard | `frontend/src/pages/AdminDashboard.jsx` — ward load, filters, stats |
| Role-based login (citizen/officer/admin) | `backend/routes/auth.js` + `frontend/src/pages/Login.jsx` |
| Citizen complains → routes to officer by ward | Officer's `GET /api/complaints` is auto-filtered to their assigned ward |
| Officer & admin track/close with images | `TicketDetail.jsx` status form (status + note + after-photo) |
| Citizen can track their own complaint; officer tracks it too | Both dashboards poll `GET /api/complaints` every 8s — same ticket, two views |
| "AI suggestions" for officers before closing work | `backend/suggestions.js` + `SuggestionsPanel.jsx` (see below) |
| **Email notifications** | `backend/mailer.js`, triggered from `backend/routes/complaints.js` (see below) |

### About email notifications
Three events send an email automatically:
1. **New complaint filed** → the citizen gets a confirmation, and every
   officer assigned to that ward gets notified.
2. **Status changed** (by officer or admin) → the citizen who filed it gets
   an update, including the resolution note once resolved.
3. **Admin clicks "Email overdue digest"** → the admin gets a list of every
   ticket open 5+ days with no restoration.

By default, no real email account is needed: every email that would be sent
is instead logged to `backend/emails.log`, so the whole app works out of
the box. Wiring up a real SMTP account (Gmail, Mailtrap, etc.) is a
5-minute, no-code step — see **Section 5 of `SETUP.md`**.

### About the "AI suggestions"
Each ticket has a **"Get AI work-plan suggestions"** button for officers/admins.
It returns a priority (High/Medium/Low) with reasons, and a short checklist of
what to check before closing the work — e.g. for a pothole: check depth,
use cold-mix if rain is forecast, barricade while curing.

By default this runs as a **transparent rule-based heuristic** (keyword +
category matching + days-open), so it works fully offline for the demo —
no API key needed. If you set `ANTHROPIC_API_KEY` in `backend/.env`, the
same endpoint instead calls the Claude API for a real generated checklist,
with the heuristic as an automatic fallback if the call fails. Judges can
ask "is this real AI?" and you can honestly say: rule-based by default,
swappable to a live LLM call with one env var.

## Project structure

```
sw55/
  README.md          this file — feature overview
  SETUP.md            step-by-step install/run/email-config/troubleshooting
  backend/
    server.js          Express app entrypoint
    db.js               JSON-file datastore (atomic writes, corruption-safe loads)
    mailer.js            email sending + dev-mode logging + templates
    suggestions.js         heuristic / Claude-backed AI suggestions
    routes/auth.js          login + citizen signup
    routes/complaints.js     complaint CRUD, status updates, email triggers
    middleware/auth.js        token auth + role checks
    scripts/smoke-test.sh       automated end-to-end check, see SETUP.md §4
    .env.example                 copy to .env to configure email/AI
  frontend/
    src/pages/           Login, CitizenDashboard, OfficerDashboard, AdminDashboard
    src/components/       reusable ticket card, status badge, suggestions panel, etc.
```

## Quick start (see SETUP.md for the full walkthrough)

```bash
# terminal 1
cd backend && npm install && npm run dev

# terminal 2
cd frontend && npm install && npm run dev
```

Open **http://localhost:5173**. Demo logins are shown on the login screen
and listed in `SETUP.md`.

## Architecture notes
- **Auth**: deliberately simple (plaintext password match, base64 token) so
  the team can focus hackathon time on the workflow, not crypto. Swap for
  bcrypt + JWT before this touches a real GVMC system — this is flagged
  in-code in `backend/middleware/auth.js`.
- **Storage**: a single `data.json` file via `backend/db.js`, no database
  server to install. Writes are atomic (temp file + rename) so a crash
  mid-save can't corrupt it, and a corrupted file causes a loud error
  instead of a silent reseed/data-loss. Fine for a pilot demo; swap for
  Postgres/SQLite before scaling past a few wards or concurrent writers.
- **Email**: dev-mode logging by default, real SMTP once `.env` is filled
  in. Email failures never fail the API request that triggered them.
- **Live tracking**: implemented as polling (`setInterval` every 8s) rather
  than WebSockets/SSE, to keep the stack dependency-free. If you want true
  push updates for the next iteration, that's the one upgrade worth doing.
- **Photos**: stored on local disk under `backend/uploads/`, served
  statically. Fine for a pilot; move to S3/GCS-equivalent object storage
  before a city-wide rollout.

## Known limitations (be upfront with judges about these)
See **Section 7 of `SETUP.md`** for the full, honest list (auth, storage,
photos, AI mode, ward list) — worth reading before you present.
