import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import authRoutes from './routes/auth.js';
import complaintsRoutes from './routes/complaints.js';
import adminRoutes from './routes/admin.js';
import { isDevMode } from './mailer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.get('/api/health', (req, res) => res.json({ ok: true, service: 'sw55-backend', emailMode: isDevMode() ? 'dev-log' : 'smtp' }));
app.use('/api/auth', authRoutes);
app.use('/api/complaints', complaintsRoutes);
app.use('/api/admin', adminRoutes);

// 404 for anything under /api that didn't match a route above
app.use('/api', (req, res) => res.status(404).json({ error: 'No such API endpoint' }));

// Malformed JSON bodies (e.g. a stray comma) land here as a SyntaxError from
// express.json() — return a clean 400 instead of the default HTML error page.
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Malformed JSON in request body' });
  }
  next(err);
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Server error', detail: err.message });
});

app.listen(PORT, () => {
  console.log(`SW55 backend listening on http://localhost:${PORT}`);
  console.log(`Email mode: ${isDevMode() ? 'DEV (logging to backend/emails.log, not actually sending)' : 'SMTP configured, sending real emails'}`);
});
