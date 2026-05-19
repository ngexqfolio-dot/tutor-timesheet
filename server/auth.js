import { randomBytes } from 'crypto';
import { readDb, updateDb } from './store.js';

const COOKIE_NAME = 'tutor_session';
const SESSION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

const sessions = new Map();

export function getCookie(req, name) {
  const header = req.headers.cookie || '';
  const match = header.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

export function getEffectivePassword(db) {
  if (process.env.APP_PASSWORD) return process.env.APP_PASSWORD;
  if (db.settings?.appPassword) return db.settings.appPassword;
  return 'tutor2024';
}

export function ensureWebhookSecret(db) {
  if (db.settings?.webhookSecret) return db.settings.webhookSecret;
  const secret = randomBytes(24).toString('hex');
  updateDb((d) => {
    d.settings.webhookSecret = secret;
  });
  return secret;
}

export function getWebhookSecret(db) {
  if (process.env.WEBHOOK_SECRET) return process.env.WEBHOOK_SECRET;
  return ensureWebhookSecret(db);
}

function checkSecret(req, secret) {
  if (!secret) return false;
  const header = req.headers['x-webhook-secret'];
  const query = req.query?.key || req.query?.secret;
  const bearer = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  return header === secret || query === secret || bearer === secret;
}

export function checkWebhookAuth(req, db) {
  return checkSecret(req, getWebhookSecret(db));
}

export function createSessionToken() {
  const token = randomBytes(32).toString('hex');
  sessions.set(token, { createdAt: Date.now() });
  return token;
}

export function hasValidSession(req) {
  const token = getCookie(req, COOKIE_NAME);
  if (!token) return false;
  const entry = sessions.get(token);
  if (!entry) return false;
  if (Date.now() - entry.createdAt > SESSION_MS) {
    sessions.delete(token);
    return false;
  }
  return true;
}

export function destroySession(req) {
  const token = getCookie(req, COOKIE_NAME);
  if (token) sessions.delete(token);
}

export function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === 'production';
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(SESSION_MS / 1000)}`,
  ];
  if (secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === 'production';
  const parts = [`${COOKIE_NAME}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function verifyPassword(db, password) {
  const expected = getEffectivePassword(db);
  if (password !== expected) {
    return { ok: false, error: 'Incorrect password' };
  }
  return { ok: true };
}

export function publicSettings(settings) {
  const { appPassword, webhookSecret, ...safe } = settings;
  return {
    ...safe,
    hasPassword: Boolean(appPassword || process.env.APP_PASSWORD),
  };
}

export function requireAuth(req, res, next) {
  const path = req.path;

  if (path === '/auth/login' && req.method === 'POST') return next();
  if (path === '/auth/status' && req.method === 'GET') return next();
  if (path === '/auth/logout' && req.method === 'POST') return next();

  const db = readDb();

  if (path === '/webhook/booking' && req.method === 'POST') {
    if (checkWebhookAuth(req, db)) return next();
    return res.status(401).json({ error: 'Invalid webhook secret' });
  }

  if (/^\/quick-book\/\d+$/.test(path) && req.method === 'GET') {
    if (checkWebhookAuth(req, db) || hasValidSession(req)) return next();
    return res.redirect('/?login=required');
  }

  if (!hasValidSession(req)) {
    return res.status(401).json({ error: 'Login required' });
  }
  next();
}
