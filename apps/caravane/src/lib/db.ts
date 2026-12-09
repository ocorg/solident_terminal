import 'server-only'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

// One SQLite file on the laptop (Node's built-in driver: nothing to install or compile).
// Location: CARAVANE_DATA_DIR (set by the launcher) or ./data in development.
// Writes are serialised by SQLite itself, so two phones can never get the same patient number.

export const DATA_DIR = process.env.CARAVANE_DATA_DIR || path.join(process.cwd(), 'data')
export const DB_FILE = path.join(DATA_DIR, 'caravane.db')

const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- The caravan day (one row, id = 1). PINs are stored as salted scrypt hashes.
CREATE TABLE IF NOT EXISTS caravan (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL,
  day_date TEXT NOT NULL,              -- YYYY-MM-DD
  place TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'preparation' CHECK (status IN ('preparation','en_cours','cloturee')),
  day_pin_hash TEXT NOT NULL,
  coord_pin_hash TEXT NOT NULL,
  wifi_ssid TEXT NOT NULL DEFAULT '',
  wifi_password TEXT NOT NULL DEFAULT '',
  auto_wipe_at TEXT NOT NULL,          -- ISO date-time: day + 48 h
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS specialty (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  room TEXT NOT NULL DEFAULT '',
  form_type TEXT NOT NULL DEFAULT 'simple' CHECK (form_type IN ('simple','dentiste','opticien')),
  always_last INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS reading_def (
  id INTEGER PRIMARY KEY,
  label TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'number' CHECK (kind IN ('number','text','pair')),
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0
);

-- A phone after the PIN: which station it works as. Token = httpOnly cookie.
CREATE TABLE IF NOT EXISTS session (
  token TEXT PRIMARY KEY,
  coord INTEGER NOT NULL DEFAULT 0,    -- logged in with the coordinator PIN
  station TEXT,                        -- inscription | zone_a | specialite | orientation | sortie | eligibilite | coordination | preparation
  specialty_id INTEGER REFERENCES specialty(id) ON DELETE SET NULL,
  label TEXT NOT NULL DEFAULT '',      -- optional name shown to colleagues ("Dr Amal", "Poste 2")
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_seen TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Patients (phase 2+). number = handwritten on the card; given by the server in a transaction.
CREATE TABLE IF NOT EXISTS patient (
  id INTEGER PRIMARY KEY,
  number INTEGER NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  name_norm TEXT NOT NULL,
  name_key TEXT NOT NULL,              -- spelling-tolerant "skeleton" for matching
  age INTEGER,
  sex TEXT CHECK (sex IN ('F','M')),
  cin TEXT,
  status TEXT NOT NULL DEFAULT 'attente_a' CHECK (status IN ('attente_a','zone_a','zone_b','termine','parti')),
  claimed_by TEXT,                     -- session token of the Zone A phone that called the patient
  client_key TEXT UNIQUE,              -- one-time key from the registering phone: a retried request never creates a 2nd number
  registered_by TEXT NOT NULL DEFAULT '',
  left_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS patient_status ON patient(status, number);
CREATE INDEX IF NOT EXISTS patient_cin ON patient(cin);
CREATE INDEX IF NOT EXISTS patient_key ON patient(name_key);

CREATE TABLE IF NOT EXISTS area_a_visit (
  patient_id INTEGER PRIMARY KEY REFERENCES patient(id) ON DELETE CASCADE,
  readings TEXT NOT NULL DEFAULT '{}', -- JSON keyed by reading_def.id
  complaint TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  doctor TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- One row per specialty to see. Only ONE referral per patient is 'en_file' at a time
-- (the room the patient was sent to); the others wait as 'a_faire'.
CREATE TABLE IF NOT EXISTS referral (
  id INTEGER PRIMARY KEY,
  patient_id INTEGER NOT NULL REFERENCES patient(id) ON DELETE CASCADE,
  specialty_id INTEGER NOT NULL REFERENCES specialty(id),
  status TEXT NOT NULL DEFAULT 'a_faire' CHECK (status IN ('a_faire','en_file','en_consultation','fait','annule')),
  claimed_by TEXT,
  absences INTEGER NOT NULL DEFAULT 0,
  queued_at TEXT,
  called_at TEXT,
  done_at TEXT,
  UNIQUE (patient_id, specialty_id)
);
CREATE INDEX IF NOT EXISTS referral_queue ON referral(specialty_id, status, queued_at);

CREATE TABLE IF NOT EXISTS specialist_note (
  referral_id INTEGER PRIMARY KEY REFERENCES referral(id) ON DELETE CASCADE,
  form TEXT NOT NULL DEFAULT '{}',     -- JSON, shape depends on specialty.form_type
  note TEXT NOT NULL DEFAULT '',
  doctor TEXT NOT NULL DEFAULT ''
);

-- Eligibility list for the food basket (typed the day before from several phones).
CREATE TABLE IF NOT EXISTS eligibility (
  id INTEGER PRIMARY KEY,
  full_name TEXT NOT NULL,
  name_norm TEXT NOT NULL,
  name_key TEXT NOT NULL,
  cin TEXT,
  page INTEGER,                        -- page and line on the paper list, to tick it off
  line INTEGER,
  client_key TEXT UNIQUE,              -- one-time key from the typing phone: a retry never adds the row twice
  basket_given INTEGER NOT NULL DEFAULT 0,
  given_at TEXT,
  given_by TEXT,
  given_reason TEXT,                   -- set when the route was incomplete, or 'panier seul'
  given_key TEXT,                      -- one-time key of the "Bon remis" tap: a retry after a Wi-Fi cut is not an error
  patient_id INTEGER REFERENCES patient(id) ON DELETE SET NULL,
  entered_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS eligibility_cin ON eligibility(cin);
CREATE INDEX IF NOT EXISTS eligibility_key ON eligibility(name_key);
`

type G = { caravaneDb?: DatabaseSync; wipeCheckedAt?: number }
const g = globalThis as unknown as G

function open(): DatabaseSync {
  fs.mkdirSync(DATA_DIR, { recursive: true })
  const db = new DatabaseSync(DB_FILE)
  // WAL + synchronous NORMAL (SQLite's advice for WAL): never corrupts, an app crash loses nothing,
  // only a power cut can lose the last instant; FULL would flush the disk on every write.
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;')
  db.exec(SCHEMA)
  // Columns added after phase 1 (databases created before keep working).
  const cols = (db.prepare('PRAGMA table_info(patient)').all() as { name: string }[]).map((c) => c.name)
  if (!cols.includes('client_key')) {
    db.exec('ALTER TABLE patient ADD COLUMN client_key TEXT')
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS patient_client_key ON patient(client_key)')
  }
  if (!cols.includes('registered_by')) db.exec("ALTER TABLE patient ADD COLUMN registered_by TEXT NOT NULL DEFAULT ''")
  const ecols = (db.prepare('PRAGMA table_info(eligibility)').all() as { name: string }[]).map((c) => c.name)
  if (!ecols.includes('page')) db.exec('ALTER TABLE eligibility ADD COLUMN page INTEGER; ALTER TABLE eligibility ADD COLUMN line INTEGER')
  if (!ecols.includes('given_key')) db.exec('ALTER TABLE eligibility ADD COLUMN given_key TEXT')
  if (!ecols.includes('client_key')) {
    db.exec('ALTER TABLE eligibility ADD COLUMN client_key TEXT')
    db.exec('CREATE UNIQUE INDEX IF NOT EXISTS eligibility_client_key ON eligibility(client_key)')
  }
  db.exec("INSERT OR IGNORE INTO meta (key, value) VALUES ('rev', '0')")
  // day_id changes at every wipe: phones compare it and erase their saved drafts when it changes.
  const row = db.prepare("SELECT value FROM meta WHERE key = 'day_id'").get() as { value: string } | undefined
  if (!row) db.prepare("INSERT INTO meta (key, value) VALUES ('day_id', ?)").run(randomBytes(8).toString('hex'))
  return db
}

export function db(): DatabaseSync {
  if (!g.caravaneDb) g.caravaneDb = open()
  // Safety net: 48 h after the caravan day everything is erased, even if nobody did it.
  // Checked at most every 15 s on use, and every 10 min by instrumentation.ts when idle.
  const now = Date.now()
  if (now - (g.wipeCheckedAt ?? 0) > 15_000) {
    g.wipeCheckedAt = now
    const c = g.caravaneDb.prepare('SELECT auto_wipe_at FROM caravan WHERE id = 1').get() as { auto_wipe_at: string } | undefined
    if (c && new Date(c.auto_wipe_at).getTime() <= now) {
      console.log(`[caravane] Effacement automatique (prévu le ${c.auto_wipe_at}).`)
      wipeDatabase()
    }
  }
  return g.caravaneDb!
}

/** The auto-wipe date for a caravan day: the day at 23:59 (laptop time) + 48 h. */
export const autoWipeAt = (dayDate: string) => new Date(new Date(`${dayDate}T23:59:00`).getTime() + 48 * 3600_000).toISOString()

/**
 * Runs fn inside one write transaction (BEGIN IMMEDIATE: other writers wait) and bumps the
 * change counter, so polling phones know they must reload their queue.
 */
export function tx<T>(fn: (d: DatabaseSync) => T): T {
  const d = db()
  d.exec('BEGIN IMMEDIATE')
  try {
    const out = fn(d)
    d.exec("UPDATE meta SET value = CAST(value AS INTEGER) + 1 WHERE key = 'rev'")
    d.exec('COMMIT')
    return out
  } catch (e) {
    d.exec('ROLLBACK')
    throw e
  }
}

/** Change counter (bumped by every tx): phones reload data only when it moved. */
export function rev(): number {
  return Number((db().prepare("SELECT value FROM meta WHERE key = 'rev'").get() as { value: string }).value)
}

export const nowIso = () => new Date().toISOString()

export function dayId(): string {
  return (db().prepare("SELECT value FROM meta WHERE key = 'day_id'").get() as { value: string }).value
}

/** Deletes the whole day (file and its WAL companions) and recreates an empty database. */
export function wipeDatabase() {
  g.caravaneDb?.close()
  g.caravaneDb = undefined
  for (const f of [DB_FILE, `${DB_FILE}-wal`, `${DB_FILE}-shm`]) fs.rmSync(f, { force: true })
  db()
}

// ───────── small typed helpers ─────────
export type Caravan = {
  id: 1
  name: string
  day_date: string
  place: string
  status: 'preparation' | 'en_cours' | 'cloturee'
  day_pin_hash: string
  coord_pin_hash: string
  wifi_ssid: string
  wifi_password: string
  auto_wipe_at: string
}
export type Specialty = { id: number; name: string; room: string; form_type: 'simple' | 'dentiste' | 'opticien'; always_last: number; active: number; sort: number }
export type ReadingDef = { id: number; label: string; unit: string; kind: 'number' | 'text' | 'pair'; active: number; sort: number }

// node:sqlite returns rows without a prototype; React cannot pass those to client components,
// so every row leaves this module as a plain object.
type Param = string | number | bigint | null | Uint8Array
export function all<T>(sql: string, ...params: Param[]): T[] {
  return (db().prepare(sql).all(...params) as object[]).map((r) => ({ ...r }) as T)
}
export function get<T>(sql: string, ...params: Param[]): T | undefined {
  const r = db().prepare(sql).get(...params) as object | undefined
  return r ? ({ ...r } as T) : undefined
}

export const getCaravan = () => get<Caravan>('SELECT * FROM caravan WHERE id = 1') ?? null
export const listSpecialties = () => all<Specialty>('SELECT * FROM specialty ORDER BY sort, id')
export const listReadings = () => all<ReadingDef>('SELECT * FROM reading_def ORDER BY sort, id')
