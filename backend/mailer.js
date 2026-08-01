import nodemailer from 'nodemailer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOG_PATH = path.join(__dirname, 'emails.log');

function buildTransport() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_SECURE } = process.env;
  if (!SMTP_HOST) return null; // signals dev/log-only mode, see sendMail()

  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT ? parseInt(SMTP_PORT, 10) : 587,
    secure: SMTP_SECURE === 'true', // true for port 465, false for 587/25
    auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined
  });
}

// Built once at startup. If you edit backend/.env you need to restart the
// server for it to take effect (env vars are read once, on process start).
const transporter = buildTransport();
const FROM_ADDRESS = process.env.SMTP_FROM || 'SW55 Road Cut Tracker <no-reply@sw55.local>';

/**
 * Sends an email, or — if no SMTP_* env vars are configured — logs what
 * *would* have been sent to backend/emails.log instead, so the whole app
 * works out of the box before anyone sets up real email credentials.
 *
 * This never throws: an email failure should never break the API request
 * that triggered it (e.g. a citizen filing a complaint shouldn't get a 500
 * just because the mail server hiccupped).
 */
export async function sendMail({ to, subject, text, html }) {
  if (!to) {
    console.warn(`sendMail skipped — no recipient email on record for "${subject}"`);
    return { skipped: true, reason: 'no-recipient' };
  }

  if (!transporter) {
    const entry =
      `\n[${new Date().toISOString()}] DEV MODE — SMTP not configured, not actually sent\n` +
      `To: ${to}\nSubject: ${subject}\n${text}\n${'-'.repeat(60)}\n`;
    try {
      fs.appendFileSync(LOG_PATH, entry);
    } catch (err) {
      console.error('Could not write to emails.log:', err.message);
    }
    console.log(`(dev mode) would email ${to}: "${subject}" — see backend/emails.log`);
    return { devMode: true };
  }

  try {
    const info = await transporter.sendMail({ from: FROM_ADDRESS, to, subject, text, html });
    console.log(`Email sent to ${to}: ${info.messageId}`);
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.error(`Email to ${to} failed:`, err.message);
    return { error: err.message };
  }
}

export function isDevMode() {
  return transporter === null;
}

// --- Templates -------------------------------------------------------

const STATUS_LABELS = {
  open: 'Open',
  assigned: 'Assigned to an officer',
  in_progress: 'In Progress',
  resolved: 'Resolved'
};

export function complaintFiledEmailForCitizen(complaint) {
  return {
    subject: `We've logged your complaint SW55-${String(complaint.id).padStart(4, '0')}`,
    text:
      `Thanks for reporting this — here's a confirmation for your records.\n\n` +
      `Ticket: SW55-${String(complaint.id).padStart(4, '0')}\n` +
      `Category: ${complaint.category}\n` +
      `Location: ${complaint.locationText}\n` +
      `Ward: ${complaint.ward}\n\n` +
      `You'll get another email as soon as an officer updates the status. ` +
      `You can also track it live by logging back into the tracker.`
  };
}

export function complaintFiledEmailForOfficer(complaint) {
  return {
    subject: `New complaint in your ward: SW55-${String(complaint.id).padStart(4, '0')}`,
    text:
      `A new complaint just came in for your ward.\n\n` +
      `Ticket: SW55-${String(complaint.id).padStart(4, '0')}\n` +
      `Category: ${complaint.category}\n` +
      `Location: ${complaint.locationText}\n` +
      `Description: ${complaint.description}\n\n` +
      `Log in to the officer dashboard to see the photo, get AI work-plan ` +
      `suggestions, and update its status.`
  };
}

export function statusUpdatedEmailForCitizen(complaint) {
  const label = STATUS_LABELS[complaint.status] || complaint.status;
  const noteLine = complaint.resolutionNote ? `\nOfficer's note: ${complaint.resolutionNote}\n` : '';
  return {
    subject: `Update on SW55-${String(complaint.id).padStart(4, '0')}: ${label}`,
    text:
      `Your complaint's status just changed.\n\n` +
      `Ticket: SW55-${String(complaint.id).padStart(4, '0')}\n` +
      `Location: ${complaint.locationText}\n` +
      `New status: ${label}\n${noteLine}\n` +
      `Log back in to see any before/after photos.`
  };
}

export function overdueDigestEmailForAdmin(overdueList) {
  const lines = overdueList
    .map((c) => `- SW55-${String(c.id).padStart(4, '0')} · Ward ${c.ward} · ${c.locationText}`)
    .join('\n');
  return {
    subject: `${overdueList.length} complaint(s) overdue for restoration`,
    text:
      `These complaints have been open 5+ days with no restoration yet:\n\n${lines}\n\n` +
      `Log in to the admin dashboard to reassign or escalate.`
  };
}
