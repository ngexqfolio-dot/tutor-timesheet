import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'db.json');

const defaultDb = () => ({
  settings: {
    tutorName: 'Tutor',
    studentName: 'Student',
    hourlyRate: 150,
    currency: 'AED',
    roundingMinutes: 15,
    appPassword: 'tutor2024',
  },
  sessions: [],
});

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function readDb() {
  ensureDataDir();
  if (!fs.existsSync(DATA_FILE)) {
    const db = defaultDb();
    writeDb(db);
    return db;
  }
  const raw = fs.readFileSync(DATA_FILE, 'utf8');
  return JSON.parse(raw);
}

export function writeDb(db) {
  ensureDataDir();
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2), 'utf8');
}

export function updateDb(mutator) {
  const db = readDb();
  mutator(db);
  writeDb(db);
  return db;
}
