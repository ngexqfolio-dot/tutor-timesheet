import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuid } from 'uuid';
import { readDb, updateDb } from './store.js';
import { enrichSession, sessionDurationMinutes, sessionAmount } from './calc.js';
import { formatMoney } from './formatMoney.js';
import { parseISO, addMinutes, formatISO, isValid } from 'date-fns';
import {
  requireAuth,
  verifyPassword,
  createSessionToken,
  setSessionCookie,
  clearSessionCookie,
  destroySession,
  hasValidSession,
  publicSettings,
  getWebhookSecret,
} from './auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3847;

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ——— Auth (public) ———
app.post('/api/auth/login', (req, res) => {
  const db = readDb();
  const result = verifyPassword(db, req.body?.password || '');
  if (!result.ok) return res.status(401).json({ error: result.error });
  const token = createSessionToken();
  setSessionCookie(res, token);
  res.json({ ok: true });
});

app.post('/api/auth/logout', (req, res) => {
  destroySession(req);
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/status', (req, res) => {
  res.json({ authenticated: hasValidSession(req) });
});

app.use('/api', requireAuth);

function getSettings(db) {
  return db.settings;
}

function enrichAll(db) {
  const s = getSettings(db);
  return db.sessions.map((sess) => enrichSession(sess, s));
}

// ——— Settings ———
app.get('/api/settings', (_req, res) => {
  const db = readDb();
  res.json(publicSettings(db.settings));
});

app.put('/api/settings', (req, res) => {
  const { newPassword, confirmPassword, appPassword: _ap, webhookSecret: _ws, ...rest } = req.body;
  if (newPassword) {
    if (newPassword.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters' });
    if (newPassword !== confirmPassword) return res.status(400).json({ error: 'Passwords do not match' });
  }
  const db = updateDb((d) => {
    if (newPassword) d.settings.appPassword = newPassword;
    d.settings = { ...d.settings, ...rest };
  });
  res.json(publicSettings(db.settings));
});

app.get('/api/integrations', (_req, res) => {
  const db = readDb();
  const secret = getWebhookSecret(db);
  res.json({ webhookSecret: secret });
});

// ——— Sessions ———
app.get('/api/sessions', (req, res) => {
  const db = readDb();
  let list = enrichAll(db);
  const { status, from, to } = req.query;
  if (status) list = list.filter((s) => s.status === status);
  if (from) list = list.filter((s) => s.dateLabel >= from);
  if (to) list = list.filter((s) => s.dateLabel <= to);
  list.sort((a, b) => new Date(b.start) - new Date(a.start));
  res.json(list);
});

app.post('/api/sessions', (req, res) => {
  const db = readDb();
  const s = getSettings(db);
  const body = req.body;

  let start = body.start ? parseISO(body.start) : new Date();
  if (!isValid(start)) start = new Date();

  let end;
  if (body.end) {
    end = parseISO(body.end);
  } else if (body.durationMinutes) {
    end = addMinutes(start, Number(body.durationMinutes));
  } else {
    end = addMinutes(start, 60);
  }

  const session = {
    id: uuid(),
    start: formatISO(start),
    end: formatISO(end),
    durationMinutes: body.durationMinutes ? Number(body.durationMinutes) : null,
    subject: body.subject || 'Tutoring',
    notes: body.notes || '',
    status: body.status || 'pending',
    source: body.source || 'app',
    createdAt: formatISO(new Date()),
  };

  updateDb((d) => {
    d.sessions.push(session);
  });

  res.status(201).json(enrichSession(session, s));
});

app.patch('/api/sessions/:id', (req, res) => {
  const db = readDb();
  const s = getSettings(db);
  let updated = null;
  updateDb((d) => {
    const idx = d.sessions.findIndex((x) => x.id === req.params.id);
    if (idx === -1) return;
    d.sessions[idx] = { ...d.sessions[idx], ...req.body };
    updated = d.sessions[idx];
  });
  if (!updated) return res.status(404).json({ error: 'Session not found' });
  res.json(enrichSession(updated, s));
});

app.delete('/api/sessions/:id', (req, res) => {
  let found = false;
  updateDb((d) => {
    const before = d.sessions.length;
    d.sessions = d.sessions.filter((x) => x.id !== req.params.id);
    found = d.sessions.length < before;
  });
  if (!found) return res.status(404).json({ error: 'Session not found' });
  res.json({ ok: true });
});

// ——— Timesheet summary ———
app.get('/api/timesheet', (req, res) => {
  const db = readDb();
  const s = getSettings(db);
  const { from, to, status = 'approved' } = req.query;

  let sessions = db.sessions;
  if (status && status !== 'all') {
    sessions = sessions.filter((x) => x.status === status);
  }
  if (from) sessions = sessions.filter((x) => formatISO(parseISO(x.start), { representation: 'date' }) >= from);
  if (to) sessions = sessions.filter((x) => formatISO(parseISO(x.start), { representation: 'date' }) <= to);

  const enriched = sessions.map((sess) => enrichSession(sess, s));
  const totalMinutes = enriched.reduce((sum, x) => sum + x.durationMinutes, 0);
  const totalAmount = enriched.reduce((sum, x) => sum + x.amount, 0);

  res.json({
    settings: s,
    from: from || null,
    to: to || null,
    sessionCount: enriched.length,
    totalHours: Math.round((totalMinutes / 60) * 100) / 100,
    totalMinutes,
    totalAmount: Math.round(totalAmount * 100) / 100,
    hourlyRate: s.hourlyRate,
    currency: s.currency,
    sessions: enriched.sort((a, b) => new Date(a.start) - new Date(b.start)),
  });
});

// ——— Payment report (HTML for print/PDF) ———
app.get('/api/report', (req, res) => {
  const db = readDb();
  const s = getSettings(db);
  const { from, to } = req.query;
  const status = req.query.status || 'approved';

  let sessions = db.sessions.filter((x) => (status === 'all' ? true : x.status === status));
  if (from) sessions = sessions.filter((x) => formatISO(parseISO(x.start), { representation: 'date' }) >= from);
  if (to) sessions = sessions.filter((x) => formatISO(parseISO(x.start), { representation: 'date' }) <= to);

  const enriched = sessions.map((sess) => enrichSession(sess, s)).sort((a, b) => new Date(a.start) - new Date(b.start));
  const totalMinutes = enriched.reduce((sum, x) => sum + x.durationMinutes, 0);
  const totalAmount = enriched.reduce((sum, x) => sum + x.amount, 0);
  const periodLabel = [from, to].filter(Boolean).join(' → ') || 'All time';

  const rows = enriched
    .map(
      (x) => `
    <tr>
      <td>${x.dateLabel}</td>
      <td>${x.startLabel}</td>
      <td>${x.durationMinutes} min</td>
      <td>${(x.durationMinutes / 60).toFixed(2)} h</td>
      <td>${x.subject}</td>
      <td style="text-align:right">${formatMoney(x.amount, s.currency)}</td>
    </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <title>Tutor Payment Report</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 800px; margin: 2rem auto; color: #1a1a2e; }
    h1 { font-size: 1.5rem; margin-bottom: 0.25rem; }
    .meta { color: #555; margin-bottom: 1.5rem; }
    table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    th, td { border-bottom: 1px solid #e0e0e0; padding: 0.5rem 0.4rem; text-align: left; }
    th { background: #f5f5f8; font-weight: 600; }
    .total { margin-top: 1.5rem; font-size: 1.1rem; font-weight: 700; }
    @media print { body { margin: 0.5in; } button { display: none; } }
  </style>
</head>
<body>
  <button onclick="window.print()" style="margin-bottom:1rem;padding:0.5rem 1rem;cursor:pointer">Print / Save as PDF</button>
  <h1>Tutoring Payment Report</h1>
  <p class="meta">
    Tutor: <strong>${s.tutorName}</strong> · Student: <strong>${s.studentName}</strong><br/>
    Period: ${periodLabel} · Rate: <strong>${formatMoney(s.hourlyRate, s.currency)}/hr</strong>
    (billed in ${s.roundingMinutes}-min increments)
  </p>
  <table>
    <thead>
      <tr>
        <th>Date</th><th>Time</th><th>Duration</th><th>Hours</th><th>Subject</th><th style="text-align:right">Amount</th>
      </tr>
    </thead>
    <tbody>${rows || '<tr><td colspan="6">No sessions in this period.</td></tr>'}</tbody>
  </table>
  <p class="total">
    Total: ${(totalMinutes / 60).toFixed(2)} hours · ${enriched.length} session(s) ·
    <strong>${formatMoney(totalAmount, s.currency)}</strong>
  </p>
  <p class="meta" style="margin-top:2rem;font-size:0.8rem">Generated ${new Date().toLocaleString()}</p>
</body>
</html>`;

  res.setHeader('Content-Type', 'text/html');
  res.send(html);
});

// ——— Webhook: Microsoft Forms / Power Automate / Zapier ———
// POST body examples:
// { "date": "2026-05-20", "startTime": "15:00", "durationMinutes": 60, "subject": "Math", "notes": "..." }
// Or flat: start, end, durationMinutes, subject, notes
app.post('/api/webhook/booking', (req, res) => {
  const payload = req.body;
  const db = readDb();
  const s = getSettings(db);

  let start;
  if (payload.start) {
    start = parseISO(payload.start);
  } else if (payload.date && payload.startTime) {
    start = parseISO(`${payload.date}T${payload.startTime}`);
  } else if (payload.date) {
    start = parseISO(`${payload.date}T09:00:00`);
  } else {
    start = new Date();
  }

  if (!isValid(start)) {
    return res.status(400).json({ error: 'Invalid date/time in webhook payload' });
  }

  const duration = Number(payload.durationMinutes || payload.duration || 60);
  const end = payload.end ? parseISO(payload.end) : addMinutes(start, duration);

  const session = {
    id: uuid(),
    start: formatISO(start),
    end: formatISO(isValid(end) ? end : addMinutes(start, duration)),
    durationMinutes: duration,
    subject: payload.subject || payload.Subject || 'Booked session',
    notes: payload.notes || payload.Notes || payload.comments || '',
    status: 'pending',
    source: payload.source || 'webhook',
    createdAt: formatISO(new Date()),
  };

  updateDb((d) => {
    d.sessions.push(session);
  });

  console.log('[webhook] New booking:', session.id, session.subject);
  res.status(201).json({ ok: true, session: enrichSession(session, s) });
});

// Quick-book buttons (GET for email/link triggers)
app.get('/api/quick-book/:minutes', (req, res) => {
  const minutes = Number(req.params.minutes) || 60;
  const now = new Date();
  const end = addMinutes(now, minutes);
  const db = readDb();
  const s = getSettings(db);

  const session = {
    id: uuid(),
    start: formatISO(now),
    end: formatISO(end),
    durationMinutes: minutes,
    subject: `Quick book (${minutes} min)`,
    notes: 'Created via quick-book link',
    status: 'pending',
    source: 'quick-link',
    createdAt: formatISO(new Date()),
  };

  updateDb((d) => {
    d.sessions.push(session);
  });

  res.redirect(`/?booked=1&minutes=${minutes}`);
});

// Production: serve Vite build
const distPath = path.join(__dirname, '..', 'dist');
app.use(express.static(distPath));
app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api')) return next();
  res.sendFile(path.join(distPath, 'index.html'), (err) => {
    if (err) next();
  });
});

app.listen(PORT, () => {
  console.log(`Tutor Timesheet running at http://localhost:${PORT}`);
});
