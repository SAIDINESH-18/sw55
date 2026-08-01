# SW55 Setup Guide

Follow this top to bottom. Every command is copy-pasteable. It's split into
two halves — hand the "Backend" half to whoever owns the API, and the
"Frontend" half to whoever owns the UI. Both need to run at the same time
for the app to work.

---

## 0. Before you start

You need:
- **Node.js 18 or newer** installed (`node --version` to check). Node 22 is
  what this was built and tested against.
- Two terminal windows/tabs (one for backend, one for frontend).
- No database to install — it uses a local JSON file, no setup needed.
- No email account required to get started — see step 4 for the "dev mode"
  that works with zero configuration.

---

## 1. Unzip and install

```bash
unzip sw55-complaint-tracker.zip
cd sw55

cd backend
npm install
cd ../frontend
npm install
```

That's it for installation. Nothing else to configure yet.

---

## 2. Start the backend

In terminal 1:

```bash
cd sw55/backend
npm run dev
```

You should see:

```
SW55 backend listening on http://localhost:4000
Email mode: DEV (logging to backend/emails.log, not actually sending)
```

**First run only** — this also creates `backend/data.json` automatically,
pre-loaded with 5 demo users and 3 demo complaints. You do not need to
create this file yourself, and you do not need to touch a database.

Leave this terminal running.

---

## 3. Start the frontend

In terminal 2:

```bash
cd sw55/frontend
npm run dev
```

You should see:

```
VITE v5.4.21  ready in 240 ms
➜  Local:   http://localhost:5173/
```

Open **http://localhost:5173** in your browser. You should see the login
screen with a "Demo logins" box at the bottom.

Leave this terminal running too.

---

## 4. Verify it actually works (do this before showing anyone else)

Run the automated check from a **third** terminal, while steps 2 and 3 are
still running:

```bash
cd sw55/backend
npm run smoke-test
```

This hits the real API — logging in, signing up, rejecting bad signups,
filing a complaint with a photo, fetching AI suggestions, resolving a
ticket, and checking that role-based access actually blocks people who
shouldn't see a ticket. You should see:

```
Passed: 19   Failed: 0
```

If anything says `FAIL`, the terminal output right above it tells you
exactly which check failed and what it expected — fix that before demoing.

### Manually walk through it once too
1. Log in as `citizen_demo` / `citizen123`.
2. File a complaint (pick any category/ward, add a photo if you want).
3. Open a second browser tab (or private/incognito window), log in as
   `officer_gajuwaka` / `officer123`.
4. Confirm the complaint shows up in the officer's queue within ~8 seconds.
5. Open it, click **"Get AI work-plan suggestions"**, set status to
   Resolved with a note and an after-photo.
6. Switch back to the citizen tab — it should flip to "Resolved"
   automatically, no refresh needed.
7. Log in as `admin` / `admin123` in a third tab — you should see every
   ward's complaints, and a **"✉ Email overdue digest"** button.

If all seven steps work, the pilot is demo-ready.

---

## 5. Turn on real email (optional, do this once the demo flow above works)

By default, **no real emails are sent**. Every email that *would* go out
gets written to `backend/emails.log` instead, and the terminal running the
backend prints a one-line note for each one. This is intentional — it means
the whole app works before anyone has SMTP credentials.

To send real emails instead, create a file called `backend/.env` (copy
`backend/.env.example` and fill it in):

```bash
cd sw55/backend
cp .env.example .env
```

Then edit `.env` with a text editor. Two common options:

### Option A — Gmail (good for a quick demo)
1. Turn on 2-Step Verification on the Gmail account you'll send from:
   https://myaccount.google.com/security
2. Create an **App Password**: https://myaccount.google.com/apppasswords
   → choose "Mail" as the app → copy the 16-character password it gives you.
3. Fill in `backend/.env`:
   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_USER=youraddress@gmail.com
   SMTP_PASS=the16characterapppassword
   SMTP_FROM="SW55 Road Cut Tracker <youraddress@gmail.com>"
   ```
4. Restart the backend (`Ctrl+C` then `npm run dev` again — env vars are
   only read once, at startup).
5. You should now see `Email mode: SMTP configured, sending real emails` in
   the startup log.

### Option B — Mailtrap (good for testing without spamming real inboxes)
1. Create a free account at https://mailtrap.io and open a sandbox inbox.
2. Copy the SMTP credentials it shows you (host, port, username, password).
3. Fill in `backend/.env` with those values (`SMTP_SECURE=false`, port
   is usually `2525`).
4. Restart the backend. Every email now lands in your Mailtrap inbox instead
   of a real person's mailbox — safe for testing during the hackathon.

### When do emails actually get sent?
| Event | Who gets emailed |
|---|---|
| Citizen files a new complaint | The citizen (confirmation) + every officer assigned to that ward |
| Officer/admin changes a ticket's status | The citizen who filed it |
| Admin clicks "Email overdue digest" | The admin's own address, with a list of every 5+ day old open ticket |

Email sending failures never break the app — if SMTP is misconfigured or
the mail server is down, the API request still succeeds and the failure is
only logged to the terminal, not shown as an error to the user. Check the
terminal running the backend if you're not sure an email went out.

---

## 6. Common problems

**"Port 4000 already in use"**
Something else is already running on that port (maybe a previous copy of
this same backend that didn't shut down cleanly). Find and stop it:
```bash
# macOS/Linux
lsof -i :4000
kill <the PID it shows>
```
Or change the port: add `PORT=4001` to `backend/.env` and update
`frontend/vite.config.js`'s proxy target to match.

**"Cannot find module 'express'" (or similar)**
You skipped `npm install` in that folder, or ran it in the wrong folder.
Run `npm install` again from inside `backend/` (or `frontend/`).

**Frontend loads but every request fails / network errors in the browser console**
The backend isn't running, or died. Check terminal 1 — if it shows an
error, fix that first. The frontend proxies `/api` to
`http://localhost:4000`, so the backend must be up.

**"data.json exists but is not valid JSON" error on every request**
Someone hand-edited `backend/data.json` and broke its JSON syntax (a
missing comma, etc.), or a previous run was killed mid-write. The app
refuses to silently overwrite it — deliberately, so you don't lose real
pilot data by accident. Options:
- Fix the JSON syntax by hand (any JSON validator/linter will point at the
  exact spot), or
- If you don't care about the current data, delete `backend/data.json` and
  restart the backend — it will re-seed with fresh demo data.

**Signup says "That username is already taken" but you've never used it**
Someone else on your team already created that account (it's one shared
`data.json` file). Pick a different username, or delete `backend/data.json`
to reset everyone back to the 5 seed accounts.

**"Use my current location" button doesn't do anything / browser blocks it**
Browsers only allow GPS access on `localhost` or an HTTPS site — `http://localhost:5173`
qualifies automatically, so this should just work in dev. If you deploy this
somewhere later, that server needs HTTPS for the button to work. If the
browser shows a permission prompt, the user has to click "Allow".

**Map on the admin dashboard shows a blank grey box**
The map tiles come from OpenStreetMap over the internet — it needs a live
network connection to render. It'll still show pins once tiles load; if
you're fully offline, the map area will just stay blank (the rest of the
app doesn't need internet, only this map tile layer does).

**Emails aren't showing up in my real inbox**
Check `backend/emails.log` first — if entries are appearing there, SMTP
isn't configured (or `.env` wasn't picked up because you didn't restart the
server after creating it). If nothing's in `emails.log` either, check the
backend terminal for an `Email to ... failed:` line, which will show the
actual SMTP error.

---

## 7. What's demo-grade vs. production-grade (be upfront about this)

This was built to prove the workflow end-to-end for a hackathon pilot, not
to go live for all of GVMC tomorrow. Known shortcuts, so nobody's caught
off guard by a judge's question:

- **Auth**: passwords are stored in plain text and sessions are a simple
  encoded ID, not hashed passwords + JWT. Fine for a pilot with 5-10 known
  users; needs hardening (`bcrypt`, real JWT/session expiry) before wider use.
- **Storage**: one JSON file (`backend/data.json`), not a real database.
  Writes are atomic (safe from partial corruption) but it isn't built for
  many concurrent writers. Swap for Postgres/SQLite before scaling past a
  handful of wards.
- **Live tracking**: polling every 8 seconds, not WebSockets. Simple and
  reliable; a bit chattier on the network than push-based updates would be.
- **Photos**: stored on local disk under `backend/uploads/`, not cloud
  object storage. Fine for a pilot; move before a city-wide rollout.
- **AI suggestions**: rule-based by default (transparent, no API key
  needed); becomes real Claude-generated suggestions if you set
  `ANTHROPIC_API_KEY` in `.env`.
- **Ward list**: a placeholder set of 10 Visakhapatnam wards. Swap in
  GVMC's actual ward register once the pilot zone is locked (`backend/db.js`,
  the `WARDS` array).
