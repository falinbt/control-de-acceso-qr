import 'dotenv/config';
import crypto from 'node:crypto';
import { createClient } from '@libsql/client';
import {
  getAppPassword,
  hashUserPassword,
  verifyUserPassword,
  encryptAtRest,
  decryptAtRest,
} from './auth.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const APP_TIMEZONE = process.env.APP_TIMEZONE || 'Europe/Madrid';
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hora
const VERIFY_EMAIL_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas
export const CURRENT_CONSENT_VERSION = '2026-12-23';

const SPANISH_MONTHS = {
  enero: '01',
  ene: '01',
  febrero: '02',
  feb: '02',
  marzo: '03',
  mar: '03',
  abril: '04',
  abr: '04',
  mayo: '05',
  may: '05',
  junio: '06',
  jun: '06',
  julio: '07',
  jul: '07',
  agosto: '08',
  ago: '08',
  septiembre: '09',
  setiembre: '09',
  sep: '09',
  sept: '09',
  octubre: '10',
  oct: '10',
  noviembre: '11',
  nov: '11',
  diciembre: '12',
  dic: '12',
};

let clientInstance = null;
let schemaInitPromise = null;

export function getDb() {
  if (!clientInstance) {
    const url = process.env.TURSO_DATABASE_URL?.trim();
    const authToken = process.env.TURSO_AUTH_TOKEN?.trim();

    if (!url) {
      throw new Error(
        'Falta la variable de entorno TURSO_DATABASE_URL. Configúrala en .env (local) o en las variables de entorno de Vercel.'
      );
    }

    clientInstance = createClient({
      url,
      authToken,
    });
  }
  return clientInstance;
}

export function slugifyEventName(text) {
  const base = String(text || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || `evento-${crypto.randomBytes(3).toString('hex')}`;
}

export function normalizeEmail(raw) {
  return String(raw ?? '').trim().toLowerCase();
}

export function isValidEmail(raw) {
  const email = normalizeEmail(raw);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function getTodayIsoDate() {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: APP_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // fallback
  }
  return new Date().toISOString().slice(0, 10);
}

export function formatIsoDateSpanish(isoDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(isoDate || ''))) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  try {
    return new Intl.DateTimeFormat('es-ES', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(y, m - 1, d)));
  } catch {
    return isoDate;
  }
}

/**
 * Resuelve una fecha YYYY-MM-DD fiable a partir de event_date o del texto libre fecha
 * (ej. "19 diciembre 2026, 13:00h" -> "2026-12-19").
 */
export function resolveEventIsoDate(eventDateRaw, fechaTextRaw) {
  const direct = String(eventDateRaw ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(direct)) {
    return direct;
  }

  const text = String(fechaTextRaw ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (!text) return '';

  // YYYY-MM-DD en el texto
  const isoMatch = text.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // DD/MM/YYYY o DD-MM-YYYY
  const dmyMatch = text.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  // "19 diciembre 2026" o "18 de mayo de 2026"
  const esMatch = text.match(
    /(\d{1,2})\s+(?:de\s+)?([a-z]+)\s+(?:de\s+|del\s+)?(\d{4})/
  );
  if (esMatch) {
    const [, d, monthWord, y] = esMatch;
    const monthNum = SPANISH_MONTHS[monthWord];
    if (monthNum) {
      return `${y}-${monthNum}-${d.padStart(2, '0')}`;
    }
  }

  return '';
}

export async function ensureSchema() {
  if (!schemaInitPromise) {
    schemaInitPromise = (async () => {
      const db = getDb();

      // 1. Tabla principal de eventos
      await db.execute(`
        CREATE TABLE IF NOT EXISTS events (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          slug TEXT NOT NULL UNIQUE,
          titulo TEXT NOT NULL,
          fecha TEXT NOT NULL DEFAULT '',
          event_date TEXT NOT NULL DEFAULT '',
          ubicacion TEXT NOT NULL DEFAULT '',
          access_password TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
      `);

      const eventColsRes = await db.execute(`PRAGMA table_info(events)`);
      const eventColNames = new Set(eventColsRes.rows.map((r) => String(r.name)));

      if (!eventColNames.has('access_password')) {
        await db.execute(
          `ALTER TABLE events ADD COLUMN access_password TEXT NOT NULL DEFAULT ''`
        );
      }
      if (!eventColNames.has('event_date')) {
        await db.execute(
          `ALTER TABLE events ADD COLUMN event_date TEXT NOT NULL DEFAULT ''`
        );
      }
      if (!eventColNames.has('logo_data_url')) {
        await db.execute(
          `ALTER TABLE events ADD COLUMN logo_data_url TEXT NOT NULL DEFAULT ''`
        );
      }

      // 1b. Tabla de marca global (white-label)
      await db.batch(
        [
          `CREATE TABLE IF NOT EXISTS brand_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            logo_data_url TEXT NOT NULL DEFAULT '',
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          `INSERT OR IGNORE INTO brand_settings (id, logo_data_url) VALUES (1, '')`,
        ],
        'write'
      );

      // 2. Tabla de asistentes por evento
      const tableCheck = await db.execute(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'attendees'`
      );

      if (tableCheck.rows.length === 0) {
        await db.batch(
          [
            `CREATE TABLE IF NOT EXISTS attendees (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              event_id INTEGER NOT NULL,
              nombre TEXT NOT NULL DEFAULT '',
              apellidos TEXT NOT NULL DEFAULT '',
              email TEXT NOT NULL DEFAULT '',
              tipo_entrada TEXT NOT NULL DEFAULT '',
              codigo_unico TEXT NOT NULL,
              ha_entrado TEXT NOT NULL DEFAULT 'NO',
              hora_entrada TEXT NOT NULL DEFAULT '',
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              UNIQUE(event_id, codigo_unico)
            )`,
            `CREATE INDEX IF NOT EXISTS idx_attendees_event_id ON attendees (event_id)`,
            `CREATE INDEX IF NOT EXISTS idx_attendees_event_code ON attendees (event_id, UPPER(codigo_unico))`,
            `CREATE INDEX IF NOT EXISTS idx_attendees_email_lower ON attendees (LOWER(TRIM(email)))`,
          ],
          'write'
        );
      } else {
        const colsRes = await db.execute(`PRAGMA table_info(attendees)`);
        const hasEventId = colsRes.rows.some((r) => String(r.name) === 'event_id');

        if (!hasEventId) {
          const existingCountRes = await db.execute(`SELECT COUNT(*) AS cnt FROM attendees`);
          const existingCount = Number(existingCountRes.rows[0]?.cnt || 0);

          let legacySettings = { titulo: '', fecha: '', ubicacion: '' };
          const settingsTableCheck = await db.execute(
            `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'event_settings'`
          );
          if (settingsTableCheck.rows.length > 0) {
            const sRes = await db.execute(
              `SELECT titulo, fecha, ubicacion FROM event_settings WHERE id = 1`
            );
            if (sRes.rows[0]) {
              legacySettings = {
                titulo: String(sRes.rows[0].titulo ?? '').trim(),
                fecha: String(sRes.rows[0].fecha ?? '').trim(),
                ubicacion: String(sRes.rows[0].ubicacion ?? '').trim(),
              };
            }
          }

          let defaultEventId = null;
          if (existingCount > 0 || legacySettings.titulo) {
            const titulo = legacySettings.titulo || 'Evento Principal';
            const slug = slugifyEventName(titulo);
            const evInsert = await db.execute({
              sql: `INSERT OR IGNORE INTO events (slug, titulo, fecha, event_date, ubicacion) VALUES (?, ?, ?, ?, ?)`,
              args: [
                slug,
                titulo,
                legacySettings.fecha,
                resolveEventIsoDate('', legacySettings.fecha),
                legacySettings.ubicacion,
              ],
            });
            if (evInsert.lastInsertRowid) {
              defaultEventId = Number(evInsert.lastInsertRowid);
            } else {
              const evFound = await db.execute({
                sql: `SELECT id FROM events WHERE slug = ?`,
                args: [slug],
              });
              defaultEventId = Number(evFound.rows[0]?.id || 1);
            }
          }

          await db.execute(`
            CREATE TABLE IF NOT EXISTS attendees_v2 (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              event_id INTEGER NOT NULL,
              nombre TEXT NOT NULL DEFAULT '',
              apellidos TEXT NOT NULL DEFAULT '',
              email TEXT NOT NULL DEFAULT '',
              tipo_entrada TEXT NOT NULL DEFAULT '',
              codigo_unico TEXT NOT NULL,
              ha_entrado TEXT NOT NULL DEFAULT 'NO',
              hora_entrada TEXT NOT NULL DEFAULT '',
              created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
              UNIQUE(event_id, codigo_unico)
            )
          `);

          if (existingCount > 0 && defaultEventId !== null) {
            await db.execute({
              sql: `INSERT INTO attendees_v2 (id, event_id, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada, created_at)
                    SELECT id, ?, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada, created_at
                    FROM attendees`,
              args: [defaultEventId],
            });
          }

          await db.batch(
            [
              `DROP TABLE attendees`,
              `ALTER TABLE attendees_v2 RENAME TO attendees`,
              `CREATE INDEX IF NOT EXISTS idx_attendees_event_id ON attendees (event_id)`,
              `CREATE INDEX IF NOT EXISTS idx_attendees_event_code ON attendees (event_id, UPPER(codigo_unico))`,
              `CREATE INDEX IF NOT EXISTS idx_attendees_email_lower ON attendees (LOWER(TRIM(email)))`,
            ],
            'write'
          );
        } else {
          await db.execute(
            `CREATE INDEX IF NOT EXISTS idx_attendees_email_lower ON attendees (LOWER(TRIM(email)))`
          );
        }
      }

      // 3. Tablas de usuarios asistentes, consentimiento y tokens de verificación/restablecimiento
      await db.batch(
        [
          `CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            email_verified INTEGER NOT NULL DEFAULT 0,
            privacy_accepted_at TEXT NOT NULL DEFAULT '',
            consent_version TEXT NOT NULL DEFAULT '',
            age_confirmed INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          `CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email))`,
          `CREATE TABLE IF NOT EXISTS password_reset_tokens (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            token_hash TEXT NOT NULL UNIQUE,
            expires_at INTEGER NOT NULL,
            used INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          `CREATE INDEX IF NOT EXISTS idx_reset_tokens_hash ON password_reset_tokens (token_hash)`,
          `CREATE TABLE IF NOT EXISTS email_verification_tokens (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            token_hash TEXT NOT NULL UNIQUE,
            expires_at INTEGER NOT NULL,
            used INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          `CREATE INDEX IF NOT EXISTS idx_verify_tokens_hash ON email_verification_tokens (token_hash)`,
        ],
        'write'
      );

      const userColsRes = await db.execute(`PRAGMA table_info(users)`);
      const userColNames = new Set(userColsRes.rows.map((r) => String(r.name)));
      if (!userColNames.has('email_verified')) {
        await db.execute(`ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1`);
      }
      if (!userColNames.has('privacy_accepted_at')) {
        await db.execute(`ALTER TABLE users ADD COLUMN privacy_accepted_at TEXT NOT NULL DEFAULT ''`);
      }
      if (!userColNames.has('consent_version')) {
        await db.execute(`ALTER TABLE users ADD COLUMN consent_version TEXT NOT NULL DEFAULT ''`);
      }
      if (!userColNames.has('age_confirmed')) {
        await db.execute(`ALTER TABLE users ADD COLUMN age_confirmed INTEGER NOT NULL DEFAULT 0`);
      }
    })().catch((err) => {
      schemaInitPromise = null;
      throw err;
    });
  }
  await schemaInitPromise;
}

function mapEventRow(row, includePassword = false, globalLogo = '') {
  if (!row) return null;
  const plainPassword = decryptAtRest(String(row.access_password ?? ''));
  const fecha = String(row.fecha ?? '');
  const eventDate = String(row.event_date ?? '');
  const resolvedDate = resolveEventIsoDate(eventDate, fecha);
  const eventLogo = String(row.logo_data_url ?? '');
  const effectiveLogo = eventLogo || globalLogo || '';

  const base = {
    id: Number(row.id),
    slug: String(row.slug ?? ''),
    titulo: String(row.titulo ?? ''),
    fecha,
    event_date: eventDate,
    resolved_date: resolvedDate,
    ubicacion: String(row.ubicacion ?? ''),
    logo_data_url: eventLogo,
    effective_logo_url: effectiveLogo,
    created_at: String(row.created_at ?? ''),
    has_password: Boolean(plainPassword),
    stats: {
      total: Number(row.total ?? 0),
      entered: Number(row.entered ?? 0),
      pending: Number(row.pending ?? 0),
    },
  };
  if (includePassword) {
    base.access_password = plainPassword;
  }
  return base;
}

function mapAttendeeRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    event_id: Number(row.event_id),
    nombre: String(row.nombre ?? ''),
    apellidos: String(row.apellidos ?? ''),
    email: String(row.email ?? ''),
    tipo_entrada: String(row.tipo_entrada ?? ''),
    codigo_unico: String(row.codigo_unico ?? ''),
    ha_entrado: normalizeHaEntrado(row.ha_entrado),
    hora_entrada: String(row.hora_entrada ?? ''),
  };
}

export function generateUniqueCode(usedUpperCodes) {
  for (let attempt = 0; attempt < 500; attempt++) {
    const bytes = crypto.randomBytes(6);
    let suffix = '';
    for (let i = 0; i < 6; i++) {
      suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    const candidate = `EVT-${suffix}`;
    if (!usedUpperCodes.has(candidate)) {
      usedUpperCodes.add(candidate);
      return candidate;
    }
  }
  const fallback = `EVT-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  usedUpperCodes.add(fallback);
  return fallback;
}

export function getCurrentTimeHHMMSS() {
  try {
    return new Intl.DateTimeFormat('es-ES', {
      timeZone: APP_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    return `${hh}:${mm}:${ss}`;
  }
}

export function normalizeHaEntrado(value) {
  const raw = String(value ?? '').trim().toUpperCase();
  if (raw === 'SÍ' || raw === 'SI' || raw === 'YES' || raw === 'TRUE' || raw === '1') {
    return 'SÍ';
  }
  return 'NO';
}

// --- MARCA GLOBAL Y PERSONALIZACIÓN WHITE-LABEL ---

export async function getGlobalBrandLogo() {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute(`SELECT logo_data_url FROM brand_settings WHERE id = 1 LIMIT 1`);
  return String(res.rows[0]?.logo_data_url ?? '');
}

export async function setGlobalBrandLogo(logoDataUrl = '') {
  await ensureSchema();
  const db = getDb();
  const clean = String(logoDataUrl ?? '').trim();
  await db.execute({
    sql: `INSERT INTO brand_settings (id, logo_data_url, updated_at)
          VALUES (1, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(id) DO UPDATE SET
            logo_data_url = excluded.logo_data_url,
            updated_at = CURRENT_TIMESTAMP`,
    args: [clean],
  });
  return clean;
}

export async function setEventLogoBySlug(slug, logoDataUrl = '') {
  await ensureSchema();
  const db = getDb();
  const existing = await getEventBySlug(slug, false);
  if (!existing) return null;
  const clean = String(logoDataUrl ?? '').trim();
  await db.execute({
    sql: `UPDATE events SET logo_data_url = ? WHERE id = ?`,
    args: [clean, existing.id],
  });
  return getEventBySlug(existing.slug, false);
}

// --- EVENTOS ---

export async function listEvents(includePassword = false) {
  await ensureSchema();
  const db = getDb();
  const [globalLogo, res] = await Promise.all([
    getGlobalBrandLogo(),
    db.execute(`
      SELECT
        e.id,
        e.slug,
        e.titulo,
        e.fecha,
        e.event_date,
        e.ubicacion,
        e.logo_data_url,
        e.access_password,
        e.created_at,
        COUNT(a.id) AS total,
        COALESCE(SUM(CASE WHEN a.ha_entrado = 'SÍ' THEN 1 ELSE 0 END), 0) AS entered,
        COALESCE(SUM(CASE WHEN a.id IS NOT NULL AND a.ha_entrado != 'SÍ' THEN 1 ELSE 0 END), 0) AS pending
      FROM events e
      LEFT JOIN attendees a ON a.event_id = e.id
      GROUP BY e.id
      ORDER BY e.id DESC
    `),
  ]);
  return res.rows.map((r) => mapEventRow(r, includePassword, globalLogo));
}

export async function getEventBySlug(slug, includePassword = false) {
  await ensureSchema();
  const db = getDb();
  const cleanSlug = String(slug || '').trim().toLowerCase();
  if (!cleanSlug) return null;

  const [globalLogo, res] = await Promise.all([
    getGlobalBrandLogo(),
    db.execute({
      sql: `
        SELECT
          e.id,
          e.slug,
          e.titulo,
          e.fecha,
          e.event_date,
          e.ubicacion,
          e.logo_data_url,
          e.access_password,
          e.created_at,
          COUNT(a.id) AS total,
          COALESCE(SUM(CASE WHEN a.ha_entrado = 'SÍ' THEN 1 ELSE 0 END), 0) AS entered,
          COALESCE(SUM(CASE WHEN a.id IS NOT NULL AND a.ha_entrado != 'SÍ' THEN 1 ELSE 0 END), 0) AS pending
        FROM events e
        LEFT JOIN attendees a ON a.event_id = e.id
        WHERE e.slug = ?
        GROUP BY e.id
      `,
      args: [cleanSlug],
    }),
  ]);

  return mapEventRow(res.rows[0], includePassword, globalLogo);
}

export async function findEventByAccessPassword(rawPassword) {
  await ensureSchema();
  const db = getDb();
  const candidate = String(rawPassword ?? '').trim();
  if (!candidate) return null;

  const res = await db.execute(
    `SELECT id, slug, titulo, fecha, event_date, ubicacion, access_password, created_at
     FROM events
     WHERE access_password != ''`
  );

  for (const row of res.rows) {
    const plain = decryptAtRest(String(row.access_password ?? ''));
    if (!plain) continue;
    const expectedBuf = Buffer.from(plain, 'utf8');
    const candidateBuf = Buffer.from(candidate, 'utf8');
    if (
      expectedBuf.length === candidateBuf.length &&
      crypto.timingSafeEqual(expectedBuf, candidateBuf)
    ) {
      return mapEventRow(row, false);
    }
  }

  return null;
}

export async function createEvent({
  titulo = '',
  fecha = '',
  event_date = '',
  ubicacion = '',
  access_password = '',
}) {
  await ensureSchema();
  const db = getDb();

  const cleanTitulo = String(titulo).trim();
  const cleanEventDate = /^\d{4}-\d{2}-\d{2}$/.test(String(event_date ?? '').trim())
    ? String(event_date).trim()
    : '';
  let cleanFecha = String(fecha).trim();
  if (!cleanFecha && cleanEventDate) {
    cleanFecha = formatIsoDateSpanish(cleanEventDate);
  }
  const cleanUbicacion = String(ubicacion).trim();
  const cleanPassword = String(access_password ?? '').trim();

  if (!cleanTitulo) {
    throw new Error('El nombre del evento es obligatorio.');
  }

  let storedPassword = '';
  if (cleanPassword) {
    if (cleanPassword === getAppPassword()) {
      throw new Error(
        'La contraseña del evento no puede ser igual a la contraseña general de administrador.'
      );
    }
    const duplicate = await findEventByAccessPassword(cleanPassword);
    if (duplicate) {
      throw new Error(
        `Ya existe otro evento ("${duplicate.titulo}") con esa misma contraseña. Usa una clave única para cada evento.`
      );
    }
    storedPassword = encryptAtRest(cleanPassword);
  }

  const baseSlug = slugifyEventName(cleanTitulo);
  let candidateSlug = baseSlug;

  for (let suffix = 2; suffix < 200; suffix++) {
    const exists = await db.execute({
      sql: `SELECT id FROM events WHERE slug = ?`,
      args: [candidateSlug],
    });
    if (exists.rows.length === 0) break;
    candidateSlug = `${baseSlug}-${suffix}`;
  }

  await db.execute({
    sql: `INSERT INTO events (slug, titulo, fecha, event_date, ubicacion, access_password) VALUES (?, ?, ?, ?, ?, ?)`,
    args: [
      candidateSlug,
      cleanTitulo,
      cleanFecha,
      cleanEventDate,
      cleanUbicacion,
      storedPassword,
    ],
  });

  return getEventBySlug(candidateSlug, true);
}

export async function updateEventBySlug(
  slug,
  { titulo = '', fecha = '', event_date, ubicacion = '', access_password }
) {
  await ensureSchema();
  const db = getDb();
  const existing = await getEventBySlug(slug, true);
  if (!existing) return null;

  const nextTitulo = String(titulo).trim() || existing.titulo;
  let nextEventDate = existing.event_date || '';
  if (event_date !== undefined) {
    const trimmedDate = String(event_date ?? '').trim();
    nextEventDate = /^\d{4}-\d{2}-\d{2}$/.test(trimmedDate) ? trimmedDate : '';
  }
  let nextFecha = String(fecha).trim();
  if (!nextFecha && nextEventDate) {
    nextFecha = formatIsoDateSpanish(nextEventDate);
  }
  const nextUbicacion = String(ubicacion).trim();
  let nextStoredPassword = existing.access_password
    ? encryptAtRest(existing.access_password)
    : '';

  if (access_password !== undefined) {
    const cleanNext = String(access_password).trim();
    if (cleanNext) {
      if (cleanNext === getAppPassword()) {
        throw new Error(
          'La contraseña del evento no puede ser igual a la contraseña general de administrador.'
        );
      }
      const dup = await findEventByAccessPassword(cleanNext);
      if (dup && dup.id !== existing.id) {
        throw new Error(
          `Ya existe otro evento ("${dup.titulo}") con esa contraseña.`
        );
      }
      nextStoredPassword = encryptAtRest(cleanNext);
    } else {
      nextStoredPassword = '';
    }
  }

  await db.execute({
    sql: `UPDATE events SET titulo = ?, fecha = ?, event_date = ?, ubicacion = ?, access_password = ? WHERE id = ?`,
    args: [
      nextTitulo,
      nextFecha,
      nextEventDate,
      nextUbicacion,
      nextStoredPassword,
      existing.id,
    ],
  });

  return getEventBySlug(existing.slug, true);
}

export async function deleteEventBySlug(slug) {
  await ensureSchema();
  const db = getDb();
  const existing = await getEventBySlug(slug);
  if (!existing) return false;

  await db.batch(
    [
      { sql: `DELETE FROM attendees WHERE event_id = ?`, args: [existing.id] },
      { sql: `DELETE FROM events WHERE id = ?`, args: [existing.id] },
    ],
    'write'
  );

  return true;
}

// --- ASISTENTES POR EVENTO ---

export async function getStats(eventId) {
  await ensureSchema();
  const db = getDb();
  const result = await db.execute({
    sql: `SELECT
      COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN ha_entrado = 'SÍ' THEN 1 ELSE 0 END), 0) AS entered,
      COALESCE(SUM(CASE WHEN ha_entrado != 'SÍ' THEN 1 ELSE 0 END), 0) AS pending
    FROM attendees
    WHERE event_id = ?`,
    args: [Number(eventId)],
  });
  const row = result.rows[0];
  return {
    total: Number(row?.total || 0),
    entered: Number(row?.entered || 0),
    pending: Number(row?.pending || 0),
  };
}

export async function getAllAttendees(eventId) {
  await ensureSchema();
  const db = getDb();
  const result = await db.execute({
    sql: `SELECT id, event_id, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada
          FROM attendees
          WHERE event_id = ?
          ORDER BY id ASC`,
    args: [Number(eventId)],
  });
  return result.rows.map(mapAttendeeRow);
}

export async function listAttendees(eventId, { search = '', status = 'all' } = {}) {
  await ensureSchema();
  const db = getDb();

  const conditions = ['event_id = ?'];
  const args = [Number(eventId)];

  if (status === 'entered') {
    conditions.push(`ha_entrado = 'SÍ'`);
  } else if (status === 'pending') {
    conditions.push(`ha_entrado != 'SÍ'`);
  }

  const trimmed = String(search || '').trim();
  if (trimmed) {
    const like = `%${trimmed}%`;
    conditions.push(
      `(nombre LIKE ? OR apellidos LIKE ? OR (nombre || ' ' || apellidos) LIKE ? OR codigo_unico LIKE ? OR email LIKE ? OR tipo_entrada LIKE ?)`
    );
    args.push(like, like, like, like, like, like);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const [listResult, stats] = await Promise.all([
    db.execute({
      sql: `SELECT id, event_id, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada
            FROM attendees
            ${whereClause}
            ORDER BY id ASC`,
      args,
    }),
    getStats(eventId),
  ]);

  return {
    attendees: listResult.rows.map(mapAttendeeRow),
    stats,
  };
}

export async function importAttendees(eventId, rows, mode = 'merge') {
  await ensureSchema();
  const db = getDb();
  const eid = Number(eventId);
  const replaceAll = mode === 'replace';

  const existingCodeMap = new Map();
  if (!replaceAll) {
    const existingRes = await db.execute({
      sql: `SELECT codigo_unico FROM attendees WHERE event_id = ?`,
      args: [eid],
    });
    for (const r of existingRes.rows) {
      const code = String(r.codigo_unico || '');
      if (code) existingCodeMap.set(code.toUpperCase(), code);
    }
  }

  const reservedCodes = new Set(existingCodeMap.keys());
  for (const row of rows) {
    const code = String(row.codigo_unico || '').trim();
    if (code) {
      reservedCodes.add(code.toUpperCase());
    }
  }

  let generatedCodes = 0;
  let inserted = 0;
  let updated = 0;

  const statements = [];
  if (replaceAll) {
    statements.push({ sql: 'DELETE FROM attendees WHERE event_id = ?', args: [eid] });
  }

  for (const row of rows) {
    const nombre = String(row.nombre ?? '').trim();
    const apellidos = String(row.apellidos ?? '').trim();
    const email = String(row.email ?? '').trim();
    const tipoEntrada = String(row.tipo_entrada ?? '').trim();
    let codigoUnico = String(row.codigo_unico ?? '').trim();
    const haEntrado = normalizeHaEntrado(row.ha_entrado);
    const horaEntrada = haEntrado === 'SÍ' ? String(row.hora_entrada ?? '').trim() : '';

    if (!codigoUnico) {
      codigoUnico = generateUniqueCode(reservedCodes);
      generatedCodes++;
      inserted++;
    } else if (!replaceAll) {
      const canonical = existingCodeMap.get(codigoUnico.toUpperCase());
      if (canonical) {
        codigoUnico = canonical;
        updated++;
      } else {
        existingCodeMap.set(codigoUnico.toUpperCase(), codigoUnico);
        inserted++;
      }
    } else {
      inserted++;
    }

    statements.push({
      sql: `INSERT INTO attendees (event_id, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(event_id, codigo_unico) DO UPDATE SET
              nombre = excluded.nombre,
              apellidos = excluded.apellidos,
              email = excluded.email,
              tipo_entrada = excluded.tipo_entrada,
              ha_entrado = excluded.ha_entrado,
              hora_entrada = excluded.hora_entrada`,
      args: [eid, nombre, apellidos, email, tipoEntrada, codigoUnico, haEntrado, horaEntrada],
    });
  }

  const CHUNK_SIZE = 200;
  if (statements.length <= CHUNK_SIZE) {
    await db.batch(statements, 'write');
  } else {
    for (let i = 0; i < statements.length; i += CHUNK_SIZE) {
      await db.batch(statements.slice(i, i + CHUNK_SIZE), 'write');
    }
  }

  return {
    processed: rows.length,
    generatedCodes,
    inserted: replaceAll ? rows.length : inserted,
    updated: replaceAll ? 0 : updated,
    stats: await getStats(eid),
  };
}

export async function createAttendee(
  eventId,
  { nombre = '', apellidos = '', email = '', tipo_entrada = '', codigo_unico = '' }
) {
  await ensureSchema();
  const db = getDb();
  const eid = Number(eventId);

  const cleanNombre = String(nombre).trim();
  const cleanApellidos = String(apellidos).trim();
  const cleanEmail = String(email).trim();
  const cleanTipo = String(tipo_entrada).trim() || 'Familia';
  let cleanCode = String(codigo_unico).trim();

  if (!cleanNombre) {
    throw new Error('El campo Nombre es obligatorio.');
  }

  if (cleanCode) {
    const dup = await db.execute({
      sql: `SELECT id, nombre, apellidos FROM attendees WHERE event_id = ? AND UPPER(TRIM(codigo_unico)) = UPPER(TRIM(?))`,
      args: [eid, cleanCode],
    });
    if (dup.rows.length > 0) {
      const existing = dup.rows[0];
      throw new Error(
        `Ya existe un asistente en este evento con el código "${cleanCode}" (${existing.nombre} ${existing.apellidos}).`
      );
    }
  } else {
    const existingRes = await db.execute({
      sql: `SELECT UPPER(codigo_unico) AS code FROM attendees WHERE event_id = ?`,
      args: [eid],
    });
    const usedCodes = new Set(existingRes.rows.map((r) => String(r.code || '')));
    cleanCode = generateUniqueCode(usedCodes);
  }

  const insertRes = await db.execute({
    sql: `INSERT INTO attendees (event_id, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada)
          VALUES (?, ?, ?, ?, ?, ?, 'NO', '')`,
    args: [eid, cleanNombre, cleanApellidos, cleanEmail, cleanTipo, cleanCode],
  });

  const newId = Number(insertRes.lastInsertRowid);
  const [attendeeRes, stats] = await Promise.all([
    db.execute({
      sql: `SELECT id, event_id, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada
            FROM attendees
            WHERE id = ?`,
      args: [newId],
    }),
    getStats(eid),
  ]);

  return {
    attendee: mapAttendeeRow(attendeeRes.rows[0]),
    stats,
  };
}

export async function validateAndCheckIn(eventId, rawCode) {
  await ensureSchema();
  const db = getDb();
  const eid = Number(eventId);

  const code = String(rawCode ?? '').trim();
  if (!code) {
    return {
      status: 'NOT_FOUND',
      code: '',
      stats: await getStats(eid),
    };
  }

  const foundRes = await db.execute({
    sql: `SELECT id, event_id, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada
          FROM attendees
          WHERE event_id = ? AND UPPER(TRIM(codigo_unico)) = UPPER(TRIM(?))`,
    args: [eid, code],
  });

  if (foundRes.rows.length === 0) {
    return {
      status: 'NOT_FOUND',
      code,
      stats: await getStats(eid),
    };
  }

  const attendee = mapAttendeeRow(foundRes.rows[0]);

  if (attendee.ha_entrado === 'SÍ') {
    return {
      status: 'ALREADY_USED',
      code: attendee.codigo_unico,
      attendee,
      stats: await getStats(eid),
    };
  }

  const horaEntrada = getCurrentTimeHHMMSS();
  const updateRes = await db.execute({
    sql: `UPDATE attendees
          SET ha_entrado = 'SÍ', hora_entrada = ?
          WHERE id = ? AND event_id = ? AND ha_entrado != 'SÍ'`,
    args: [horaEntrada, attendee.id, eid],
  });

  const [latestRes, stats] = await Promise.all([
    db.execute({
      sql: `SELECT id, event_id, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada
            FROM attendees
            WHERE id = ?`,
      args: [attendee.id],
    }),
    getStats(eid),
  ]);

  const latest = mapAttendeeRow(latestRes.rows[0]);

  if (updateRes.rowsAffected === 0) {
    return {
      status: 'ALREADY_USED',
      code: latest.codigo_unico,
      attendee: latest,
      stats,
    };
  }

  return {
    status: 'ALLOWED',
    code: latest.codigo_unico,
    attendee: latest,
    stats,
  };
}

export async function toggleAttendeeStatus(eventId, id) {
  await ensureSchema();
  const db = getDb();
  const eid = Number(eventId);
  const attendeeId = Number(id);

  if (!Number.isInteger(attendeeId)) {
    return null;
  }

  const existingRes = await db.execute({
    sql: `SELECT id, event_id, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada
          FROM attendees
          WHERE id = ? AND event_id = ?`,
    args: [attendeeId, eid],
  });

  if (existingRes.rows.length === 0) {
    return null;
  }

  const existing = mapAttendeeRow(existingRes.rows[0]);
  const currentlyEntered = existing.ha_entrado === 'SÍ';
  const nextStatus = currentlyEntered ? 'NO' : 'SÍ';
  const nextHora = currentlyEntered ? '' : getCurrentTimeHHMMSS();

  await db.execute({
    sql: `UPDATE attendees
          SET ha_entrado = ?, hora_entrada = ?
          WHERE id = ? AND event_id = ?`,
    args: [nextStatus, nextHora, attendeeId, eid],
  });

  const [updatedRes, stats] = await Promise.all([
    db.execute({
      sql: `SELECT id, event_id, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada
            FROM attendees
            WHERE id = ?`,
      args: [attendeeId],
    }),
    getStats(eid),
  ]);

  return {
    attendee: mapAttendeeRow(updatedRes.rows[0]),
    stats,
  };
}

export async function clearAllAttendees(eventId) {
  await ensureSchema();
  const db = getDb();
  const eid = Number(eventId);
  await db.execute({ sql: 'DELETE FROM attendees WHERE event_id = ?', args: [eid] });
  return { stats: await getStats(eid) };
}

// --- USUARIOS ASISTENTES, PORTAL DE ENTRADAS, RGPD Y RESTABLECIMIENTO DE CONTRASEÑA ---

export async function findUserByEmail(rawEmail) {
  await ensureSchema();
  const db = getDb();
  const email = normalizeEmail(rawEmail);
  if (!email) return null;

  const res = await db.execute({
    sql: `SELECT id, email, password_hash, email_verified, privacy_accepted_at, consent_version, age_confirmed, created_at
          FROM users WHERE LOWER(email) = ? LIMIT 1`,
    args: [email],
  });
  const row = res.rows[0];
  if (!row) return null;
  return {
    id: Number(row.id),
    email: String(row.email),
    password_hash: String(row.password_hash),
    email_verified: Number(row.email_verified) === 1,
    privacy_accepted_at: String(row.privacy_accepted_at ?? ''),
    consent_version: String(row.consent_version ?? ''),
    age_confirmed: Number(row.age_confirmed) === 1,
    created_at: String(row.created_at ?? ''),
  };
}

export async function findUserById(id) {
  await ensureSchema();
  const db = getDb();
  const uid = Number(id);
  if (!Number.isInteger(uid)) return null;

  const res = await db.execute({
    sql: `SELECT id, email, email_verified, privacy_accepted_at, consent_version, age_confirmed, created_at
          FROM users WHERE id = ? LIMIT 1`,
    args: [uid],
  });
  const row = res.rows[0];
  if (!row) return null;
  return {
    id: Number(row.id),
    email: String(row.email),
    email_verified: Number(row.email_verified) === 1,
    privacy_accepted_at: String(row.privacy_accepted_at ?? ''),
    consent_version: String(row.consent_version ?? ''),
    age_confirmed: Number(row.age_confirmed) === 1,
    created_at: String(row.created_at ?? ''),
  };
}

export async function createEmailVerificationToken(userId) {
  await ensureSchema();
  const db = getDb();
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = Date.now() + VERIFY_EMAIL_TTL_MS;

  await db.execute({
    sql: `INSERT INTO email_verification_tokens (user_id, token_hash, expires_at, used)
          VALUES (?, ?, ?, 0)`,
    args: [Number(userId), tokenHash, expiresAt],
  });

  return { rawToken, expiresAt };
}

export async function registerUser({
  email: rawEmail,
  password: rawPassword,
  acceptPrivacy,
  acceptTerms,
  confirmAge,
}) {
  await ensureSchema();
  const db = getDb();

  const email = normalizeEmail(rawEmail);
  const password = String(rawPassword ?? '');

  if (!isValidEmail(email)) {
    throw new Error('Introduce un correo electrónico válido.');
  }
  if (password.length < 6) {
    throw new Error('La contraseña debe tener al menos 6 caracteres.');
  }
  if (acceptPrivacy !== true || acceptTerms !== true) {
    throw new Error(
      'Debes aceptar expresamente la Política de Privacidad y los Términos de Uso para crear una cuenta.'
    );
  }
  if (confirmAge !== true) {
    throw new Error(
      'Debes confirmar que tienes 14 años o más (o autorización de tu madre, padre o tutor legal).'
    );
  }

  const existing = await findUserByEmail(email);
  if (existing) {
    throw new Error(
      'No se pudo completar el registro con este correo. Si ya tienes cuenta, utiliza "Iniciar sesión".'
    );
  }

  const passwordHash = hashUserPassword(password);
  const acceptedAt = new Date().toISOString();

  const res = await db.execute({
    sql: `INSERT INTO users (email, password_hash, email_verified, privacy_accepted_at, consent_version, age_confirmed)
          VALUES (?, ?, 0, ?, ?, 1)`,
    args: [email, passwordHash, acceptedAt, CURRENT_CONSENT_VERSION],
  });

  const userId = Number(res.lastInsertRowid);
  const { rawToken } = await createEmailVerificationToken(userId);

  return {
    id: userId,
    email,
    email_verified: false,
    verificationToken: rawToken,
  };
}

export async function verifyEmailWithToken(rawToken) {
  await ensureSchema();
  const db = getDb();
  const cleanToken = String(rawToken ?? '').trim();
  if (!cleanToken) return null;

  const tokenHash = crypto.createHash('sha256').update(cleanToken).digest('hex');
  const res = await db.execute({
    sql: `
      SELECT t.id AS token_id, t.user_id, t.expires_at, t.used, u.email
      FROM email_verification_tokens t
      INNER JOIN users u ON u.id = t.user_id
      WHERE t.token_hash = ?
      LIMIT 1
    `,
    args: [tokenHash],
  });

  const row = res.rows[0];
  if (!row) return null;
  if (Number(row.used) !== 0) return null;
  if (Date.now() > Number(row.expires_at)) return null;

  const userId = Number(row.user_id);
  await db.batch(
    [
      { sql: `UPDATE users SET email_verified = 1 WHERE id = ?`, args: [userId] },
      {
        sql: `UPDATE email_verification_tokens SET used = 1 WHERE user_id = ? AND used = 0`,
        args: [userId],
      },
    ],
    'write'
  );

  return {
    id: userId,
    email: String(row.email),
    email_verified: true,
  };
}

/** Alternativa segura de verificación: demostrar posesión de un Código Único asignado a ese correo */
export async function verifyEmailWithTicketCode(userId, rawEmail, rawCode) {
  await ensureSchema();
  const db = getDb();
  const email = normalizeEmail(rawEmail);
  const code = String(rawCode ?? '').trim();
  if (!code) {
    throw new Error('Introduce uno de tus códigos de entrada (ej. EVT-8F3K9A).');
  }

  const match = await db.execute({
    sql: `SELECT id FROM attendees WHERE LOWER(TRIM(email)) = ? AND UPPER(TRIM(codigo_unico)) = UPPER(TRIM(?)) LIMIT 1`,
    args: [email, code],
  });

  if (match.rows.length === 0) {
    throw new Error(
      'Ese código no coincide con ninguna entrada asignada a tu correo electrónico.'
    );
  }

  await db.batch(
    [
      { sql: `UPDATE users SET email_verified = 1 WHERE id = ?`, args: [Number(userId)] },
      {
        sql: `UPDATE email_verification_tokens SET used = 1 WHERE user_id = ? AND used = 0`,
        args: [Number(userId)],
      },
    ],
    'write'
  );

  return { id: Number(userId), email, email_verified: true };
}

export async function authenticateUser(rawEmail, rawPassword) {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) return null;

  const user = await findUserByEmail(email);
  if (!user) return null;

  if (!verifyUserPassword(String(rawPassword ?? ''), user.password_hash)) {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    email_verified: user.email_verified,
  };
}

export async function deleteUserByEmail(rawEmail) {
  await ensureSchema();
  const db = getDb();
  const user = await findUserByEmail(rawEmail);
  if (!user) return false;
  await db.batch(
    [
      { sql: `DELETE FROM password_reset_tokens WHERE user_id = ?`, args: [user.id] },
      { sql: `DELETE FROM email_verification_tokens WHERE user_id = ?`, args: [user.id] },
      { sql: `DELETE FROM users WHERE id = ?`, args: [user.id] },
    ],
    'write'
  );
  return true;
}

/** Derecho de supresión (Art. 17 RGPD): borra cuenta, tokens y entradas asociadas al usuario */
export async function deleteUserAccountAndData(userId, rawEmail, currentPassword) {
  await ensureSchema();
  const db = getDb();
  const email = normalizeEmail(rawEmail);

  const user = await findUserByEmail(email);
  if (!user || user.id !== Number(userId)) {
    throw new Error('Cuenta de usuario no encontrada.');
  }

  if (!verifyUserPassword(String(currentPassword ?? ''), user.password_hash)) {
    throw new Error('La contraseña actual es incorrecta. No se ha eliminado la cuenta.');
  }

  let deletedTickets = 0;
  // Solo borrar filas de attendees si el usuario verificó la propiedad del correo
  // (evita que un atacante sin verificar correo borre entradas ajenas)
  const statements = [
    { sql: `DELETE FROM password_reset_tokens WHERE user_id = ?`, args: [user.id] },
    { sql: `DELETE FROM email_verification_tokens WHERE user_id = ?`, args: [user.id] },
    { sql: `DELETE FROM users WHERE id = ?`, args: [user.id] },
  ];

  if (user.email_verified) {
    const countRes = await db.execute({
      sql: `SELECT COUNT(*) AS cnt FROM attendees WHERE LOWER(TRIM(email)) = ?`,
      args: [email],
    });
    deletedTickets = Number(countRes.rows[0]?.cnt || 0);
    statements.push({
      sql: `DELETE FROM attendees WHERE LOWER(TRIM(email)) = ?`,
      args: [email],
    });
  }

  await db.batch(statements, 'write');

  return {
    ok: true,
    email,
    deletedTickets,
  };
}

/** Derecho de acceso y portabilidad (Arts. 15 y 20 RGPD): exporta copia JSON de datos del usuario */
export async function exportUserPersonalData(userId, rawEmail) {
  await ensureSchema();
  const user = await findUserById(userId);
  if (!user || normalizeEmail(user.email) !== normalizeEmail(rawEmail)) {
    throw new Error('Usuario no encontrado.');
  }

  const ticketsData = user.email_verified
    ? await getUserTicketsByEmail(user.email, true)
    : { upcoming: [], expired: [], counts: { total: 0, upcoming: 0, expired: 0, entered: 0 } };

  return {
    exportado_en: new Date().toISOString(),
    cuenta: {
      email: user.email,
      correo_verificado: user.email_verified,
      fecha_registro: user.created_at,
      consentimiento_privacidad_aceptado_en: user.privacy_accepted_at || null,
      version_textos_legales: user.consent_version || null,
      mayor_de_14_o_autorizado: user.age_confirmed,
    },
    entradas_proximas: ticketsData.upcoming,
    entradas_caducadas: ticketsData.expired,
  };
}

export async function createPasswordResetToken(rawEmail) {
  await ensureSchema();
  const db = getDb();
  const email = normalizeEmail(rawEmail);

  if (!isValidEmail(email)) {
    throw new Error('Introduce un correo electrónico válido.');
  }

  const user = await findUserByEmail(email);
  if (!user) {
    throw new Error(
      `El correo "${email}" todavía no tiene cuenta creada en la web. Puede entrar directamente con su correo y elegir su primera contraseña.`
    );
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiresAt = Date.now() + RESET_TOKEN_TTL_MS;

  await db.execute({
    sql: `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, used) VALUES (?, ?, ?, 0)`,
    args: [user.id, tokenHash, expiresAt],
  });

  return {
    user: { id: user.id, email: user.email },
    rawToken,
    expiresAt,
  };
}

export async function verifyPasswordResetToken(rawToken) {
  await ensureSchema();
  const db = getDb();
  const cleanToken = String(rawToken ?? '').trim();
  if (!cleanToken) return null;

  const tokenHash = crypto.createHash('sha256').update(cleanToken).digest('hex');
  const res = await db.execute({
    sql: `
      SELECT t.id AS token_id, t.user_id, t.expires_at, t.used, u.email
      FROM password_reset_tokens t
      INNER JOIN users u ON u.id = t.user_id
      WHERE t.token_hash = ?
      LIMIT 1
    `,
    args: [tokenHash],
  });

  const row = res.rows[0];
  if (!row) return null;
  if (Number(row.used) !== 0) return null;
  if (Date.now() > Number(row.expires_at)) return null;

  return {
    tokenId: Number(row.token_id),
    userId: Number(row.user_id),
    email: String(row.email),
  };
}

export async function consumeResetTokenAndUpdatePassword(rawToken, newPassword) {
  await ensureSchema();
  const db = getDb();
  const pass = String(newPassword ?? '');
  if (pass.length < 6) {
    throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
  }

  const verified = await verifyPasswordResetToken(rawToken);
  if (!verified) {
    throw new Error(
      'El enlace de restablecimiento no es válido o ha caducado. Pide uno nuevo al organizador.'
    );
  }

  const newHash = hashUserPassword(pass);
  await db.batch(
    [
      {
        sql: `UPDATE users SET password_hash = ?, email_verified = 1 WHERE id = ?`,
        args: [newHash, verified.userId],
      },
      {
        sql: `UPDATE password_reset_tokens SET used = 1 WHERE user_id = ? AND used = 0`,
        args: [verified.userId],
      },
    ],
    'write'
  );

  return {
    id: verified.userId,
    email: verified.email,
  };
}

export async function getUserTicketsByEmail(rawEmail, isVerified = true) {
  await ensureSchema();
  const db = getDb();
  const email = normalizeEmail(rawEmail);
  const today = getTodayIsoDate();

  // Seguridad anti-suplantación: nunca devolver datos personales ni QR si el correo no está verificado
  if (!isVerified) {
    return {
      email,
      emailVerified: false,
      today,
      upcoming: [],
      expired: [],
      counts: {
        total: 0,
        upcoming: 0,
        expired: 0,
        entered: 0,
      },
    };
  }

  const [globalLogo, res] = await Promise.all([
    getGlobalBrandLogo(),
    db.execute({
      sql: `
        SELECT
          a.id,
          a.event_id,
          a.nombre,
          a.apellidos,
          a.email,
          a.tipo_entrada,
          a.codigo_unico,
          a.ha_entrado,
          a.hora_entrada,
          e.slug AS event_slug,
          e.titulo AS event_titulo,
          e.fecha AS event_fecha,
          e.event_date AS event_date,
          e.ubicacion AS event_ubicacion,
          e.logo_data_url AS event_logo_data_url
        FROM attendees a
        INNER JOIN events e ON e.id = a.event_id
        WHERE LOWER(TRIM(a.email)) = ?
        ORDER BY a.id ASC
      `,
      args: [email],
    }),
  ]);

  const upcoming = [];
  const expired = [];
  let enteredCount = 0;

  for (const row of res.rows) {
    const haEntrado = normalizeHaEntrado(row.ha_entrado);
    if (haEntrado === 'SÍ') enteredCount++;

    const resolvedDate = resolveEventIsoDate(row.event_date, row.event_fecha);
    const isExpired = Boolean(resolvedDate && resolvedDate < today);
    const isToday = Boolean(resolvedDate && resolvedDate === today);

    const ticket = {
      id: Number(row.id),
      event_id: Number(row.event_id),
      nombre: String(row.nombre ?? ''),
      apellidos: String(row.apellidos ?? ''),
      email: String(row.email ?? ''),
      tipo_entrada: String(row.tipo_entrada ?? '') || 'Familia',
      codigo_unico: String(row.codigo_unico ?? ''),
      ha_entrado: haEntrado,
      hora_entrada: String(row.hora_entrada ?? ''),
      is_expired: isExpired,
      is_today: isToday,
      event: {
        id: Number(row.event_id),
        slug: String(row.event_slug ?? ''),
        titulo: String(row.event_titulo ?? ''),
        fecha: String(row.event_fecha ?? ''),
        event_date: String(row.event_date ?? ''),
        resolved_date: resolvedDate,
        ubicacion: String(row.event_ubicacion ?? ''),
        logo_url: String(row.event_logo_data_url ?? '') || globalLogo || '',
      },
    };

    if (isExpired) {
      expired.push(ticket);
    } else {
      upcoming.push(ticket);
    }
  }

  // Próximas ordenadas por fecha ascendente (las más cercanas primero; sin fecha al final)
  upcoming.sort((a, b) => {
    const da = a.event.resolved_date || '9999-12-31';
    const dbDate = b.event.resolved_date || '9999-12-31';
    if (da !== dbDate) return da.localeCompare(dbDate);
    return a.id - b.id;
  });

  // Caducadas ordenadas por fecha descendente (las más recientes primero)
  expired.sort((a, b) => {
    const da = a.event.resolved_date || '0000-01-01';
    const dbDate = b.event.resolved_date || '0000-01-01';
    if (da !== dbDate) return dbDate.localeCompare(da);
    return b.id - a.id;
  });

  return {
    email,
    emailVerified: true,
    today,
    upcoming,
    expired,
    counts: {
      total: upcoming.length + expired.length,
      upcoming: upcoming.length,
      expired: expired.length,
      entered: enteredCount,
    },
  };
}

export async function getUserSingleTicket(rawEmail, attendeeId) {
  await ensureSchema();
  const db = getDb();
  const email = normalizeEmail(rawEmail);
  const aid = Number(attendeeId);
  if (!Number.isInteger(aid)) return null;

  const [globalLogo, res] = await Promise.all([
    getGlobalBrandLogo(),
    db.execute({
      sql: `
        SELECT
          a.id,
          a.event_id,
          a.nombre,
          a.apellidos,
          a.email,
          a.tipo_entrada,
          a.codigo_unico,
          a.ha_entrado,
          a.hora_entrada,
          e.slug AS event_slug,
          e.titulo AS event_titulo,
          e.fecha AS event_fecha,
          e.event_date AS event_date,
          e.ubicacion AS event_ubicacion,
          e.logo_data_url AS event_logo_data_url
        FROM attendees a
        INNER JOIN events e ON e.id = a.event_id
        WHERE a.id = ? AND LOWER(TRIM(a.email)) = ?
        LIMIT 1
      `,
      args: [aid, email],
    }),
  ]);

  const row = res.rows[0];
  if (!row) return null;

  return {
    id: Number(row.id),
    nombre: String(row.nombre ?? ''),
    apellidos: String(row.apellidos ?? ''),
    email: String(row.email ?? ''),
    tipo_entrada: String(row.tipo_entrada ?? '') || 'Familia',
    codigo_unico: String(row.codigo_unico ?? ''),
    ha_entrado: normalizeHaEntrado(row.ha_entrado),
    hora_entrada: String(row.hora_entrada ?? ''),
    event: {
      slug: String(row.event_slug ?? ''),
      titulo: String(row.event_titulo ?? ''),
      fecha: String(row.event_fecha ?? ''),
      event_date: String(row.event_date ?? ''),
      ubicacion: String(row.event_ubicacion ?? ''),
      logo_url: String(row.event_logo_data_url ?? '') || globalLogo || '',
    },
  };
}
