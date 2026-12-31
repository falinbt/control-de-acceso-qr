import 'dotenv/config';
import crypto from 'node:crypto';
import { createClient } from '@libsql/client';
import {
  getAppPassword,
  getAppUsername,
  verifyPassword,
  hashUserPassword,
  verifyUserPassword,
  encryptAtRest,
  decryptAtRest,
} from './auth.js';
import {
  getPublicSigningJwk,
  parseAndVerifyQrInput,
  signQrPayload,
} from './services/qr-crypto.js';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const APP_TIMEZONE = process.env.APP_TIMEZONE || 'Europe/Madrid';
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hora
const VERIFY_EMAIL_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas
export const CURRENT_CONSENT_VERSION = '2026-12-23';

export const DEFAULT_SYSTEM_TAGS = [
  { nombre: 'PERSONAL', tone: 'brand' },
  { nombre: 'FAMILIA', tone: 'brand' },
  { nombre: 'VIP', tone: 'warn' },
  { nombre: 'MENOR DE EDAD', tone: 'invalid' },
  { nombre: 'CON CONSUMICIÓN', tone: 'valid' },
  { nombre: 'PRENSA', tone: 'brand' },
];

const VALID_TAG_TONES = new Set(['brand', 'valid', 'warn', 'invalid']);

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

export function normalizeUsername(raw) {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
}

export function isValidEmail(raw) {
  const email = normalizeEmail(raw);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function normalizeTagsArray(raw) {
  let list = [];
  if (Array.isArray(raw)) {
    list = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch {
        list = [];
      }
    } else if (trimmed) {
      list = trimmed.split(/[,;|]/);
    }
  }

  const seen = new Set();
  const out = [];
  for (const item of list) {
    const clean = String(item ?? '').trim().slice(0, 40);
    if (!clean) continue;
    const upper = clean.toUpperCase();
    if (seen.has(upper)) continue;
    seen.add(upper);
    out.push(upper);
  }
  return out;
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

  const isoMatch = text.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  const dmyMatch = text.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (dmyMatch) {
    const [, d, m, y] = dmyMatch;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }

  const esMatch = text.match(/(\d{1,2})\s+(?:de\s+)?([a-z]+)\s+(?:de\s+|del\s+)?(\d{4})/);
  if (esMatch) {
    const [, d, monthWord, y] = esMatch;
    const monthNum = SPANISH_MONTHS[monthWord];
    if (monthNum) {
      return `${y}-${monthNum}-${d.padStart(2, '0')}`;
    }
  }

  return '';
}

async function ensureColumns(db, tableName, columnSpecs) {
  const res = await db.execute(`PRAGMA table_info(${tableName})`);
  const existing = new Set(res.rows.map((r) => String(r.name)));
  for (const [colName, colDef] of columnSpecs) {
    if (!existing.has(colName)) {
      await db.execute(`ALTER TABLE ${tableName} ADD COLUMN ${colName} ${colDef}`);
    }
  }
}

export async function ensureSchema() {
  if (!schemaInitPromise) {
    schemaInitPromise = (async () => {
      const db = getDb();

      // 0a. Credenciales personalizables del administrador principal (usuario y contraseña persistentes en Turso)
      await db.batch(
        [
          `CREATE TABLE IF NOT EXISTS admin_credentials (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            username TEXT NOT NULL DEFAULT '',
            password_hash TEXT NOT NULL DEFAULT '',
            token_version INTEGER NOT NULL DEFAULT 1,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          `INSERT OR IGNORE INTO admin_credentials (id, username, password_hash, token_version) VALUES (1, '', '', 1)`,
        ],
        'write'
      );

      // 0b. Modo Standby / Mantenimiento configurable por el administrador maestro
      await db.batch(
        [
          `CREATE TABLE IF NOT EXISTS standby_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            enabled INTEGER NOT NULL DEFAULT 0,
            message TEXT NOT NULL DEFAULT 'Estamos realizando tareas de mantenimiento y mejoras en la aplicación. Volveremos en breve.',
            disabled_features TEXT NOT NULL DEFAULT '{"user_portal":true,"user_registration":true,"organizer_panel":true,"door_scanner":true,"ticket_printing":true,"password_resets":true}',
            exempt_managers TEXT NOT NULL DEFAULT '[]',
            exempt_users TEXT NOT NULL DEFAULT '[]',
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          `INSERT OR IGNORE INTO standby_settings (id, enabled) VALUES (1, 0)`,
        ],
        'write'
      );

      // 0. Tabla de cuentas de organizadores / gestores aprobados por admin
      await db.batch(
        [
          `CREATE TABLE IF NOT EXISTS managers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            username TEXT NOT NULL UNIQUE,
            display_name TEXT NOT NULL DEFAULT '',
            email TEXT NOT NULL DEFAULT '',
            password_hash TEXT NOT NULL,
            logo_data_url TEXT NOT NULL DEFAULT '',
            active INTEGER NOT NULL DEFAULT 1,
            token_version INTEGER NOT NULL DEFAULT 1,
            must_change_password INTEGER NOT NULL DEFAULT 1,
            max_events INTEGER NOT NULL DEFAULT 0,
            expires_at TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          `CREATE INDEX IF NOT EXISTS idx_managers_username_lower ON managers (LOWER(username))`,
        ],
        'write'
      );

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
          logo_data_url TEXT NOT NULL DEFAULT '',
          owner_manager_id INTEGER,
          anti_passback_minutes INTEGER NOT NULL DEFAULT 0,
          is_template INTEGER NOT NULL DEFAULT 0,
          template_name TEXT NOT NULL DEFAULT '',
          multiday_enabled INTEGER NOT NULL DEFAULT 0,
          event_end_date TEXT NOT NULL DEFAULT '',
          total_capacity INTEGER NOT NULL DEFAULT 0,
          capacity_alert_email TEXT NOT NULL DEFAULT '',
          alerted_thresholds TEXT NOT NULL DEFAULT '[]',
          seat_map_enabled INTEGER NOT NULL DEFAULT 0,
          signing_key_version INTEGER NOT NULL DEFAULT 1,
          code_format TEXT NOT NULL DEFAULT 'qr',
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await ensureColumns(db, 'events', [
        ['access_password', "TEXT NOT NULL DEFAULT ''"],
        ['event_date', "TEXT NOT NULL DEFAULT ''"],
        ['logo_data_url', "TEXT NOT NULL DEFAULT ''"],
        ['owner_manager_id', 'INTEGER'],
        ['anti_passback_minutes', 'INTEGER NOT NULL DEFAULT 0'],
        ['is_template', 'INTEGER NOT NULL DEFAULT 0'],
        ['template_name', "TEXT NOT NULL DEFAULT ''"],
        ['multiday_enabled', 'INTEGER NOT NULL DEFAULT 0'],
        ['event_end_date', "TEXT NOT NULL DEFAULT ''"],
        ['total_capacity', 'INTEGER NOT NULL DEFAULT 0'],
        ['capacity_alert_email', "TEXT NOT NULL DEFAULT ''"],
        ['alerted_thresholds', "TEXT NOT NULL DEFAULT '[]'"],
        ['seat_map_enabled', 'INTEGER NOT NULL DEFAULT 0'],
        ['signing_key_version', 'INTEGER NOT NULL DEFAULT 1'],
        ['code_format', "TEXT NOT NULL DEFAULT 'qr'"],
      ]);
      await db.execute(`CREATE INDEX IF NOT EXISTS idx_events_owner ON events (owner_manager_id)`);

      // 1b. Tabla de marca global (white-label oficial)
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

      // 1c. Etiquetas personalizadas permanentes del organizador (y predeterminadas del sistema)
      await db.batch(
        [
          `CREATE TABLE IF NOT EXISTS custom_tags (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            owner_manager_id INTEGER,
            nombre TEXT NOT NULL,
            tone TEXT NOT NULL DEFAULT 'brand',
            is_default INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          `CREATE INDEX IF NOT EXISTS idx_custom_tags_owner ON custom_tags (owner_manager_id)`,
        ],
        'write'
      );

      // Sembrar etiquetas predeterminadas del sistema (sin Jefe/Jefa/Rover; con PERSONAL)
      const existingDefaultsRes = await db.execute(
        `SELECT UPPER(TRIM(nombre)) AS n FROM custom_tags WHERE owner_manager_id IS NULL AND is_default = 1`
      );
      const existingDefaults = new Set(existingDefaultsRes.rows.map((r) => String(r.n)));
      const seedStmts = [];
      for (const tag of DEFAULT_SYSTEM_TAGS) {
        if (!existingDefaults.has(tag.nombre)) {
          seedStmts.push({
            sql: `INSERT INTO custom_tags (owner_manager_id, nombre, tone, is_default) VALUES (NULL, ?, ?, 1)`,
            args: [tag.nombre, tag.tone],
          });
        }
      }
      if (seedStmts.length > 0) {
        await db.batch(seedStmts, 'write');
      }

      // 2. Tabla de asistentes por evento (con columnas aditivas para Fases 1-4)
      const tableCheck = await db.execute(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'attendees'`
      );

      if (tableCheck.rows.length === 0) {
        await db.batch(
          [
            `CREATE TABLE IF NOT EXISTS attendees (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              event_id INTEGER NOT NULL,
              modality_id INTEGER,
              nombre TEXT NOT NULL DEFAULT '',
              apellidos TEXT NOT NULL DEFAULT '',
              email TEXT NOT NULL DEFAULT '',
              dni TEXT NOT NULL DEFAULT '',
              telefono TEXT NOT NULL DEFAULT '',
              tipo_entrada TEXT NOT NULL DEFAULT 'Familia',
              etiquetas TEXT NOT NULL DEFAULT '[]',
              codigo_unico TEXT NOT NULL,
              qr_token TEXT NOT NULL DEFAULT '',
              ha_entrado TEXT NOT NULL DEFAULT 'NO',
              hora_entrada TEXT NOT NULL DEFAULT '',
              entered_at_ts INTEGER,
              last_scan_ts INTEGER,
              revoked INTEGER NOT NULL DEFAULT 0,
              revoked_at TEXT NOT NULL DEFAULT '',
              revoked_reason TEXT NOT NULL DEFAULT '',
              es_abono_multidia INTEGER NOT NULL DEFAULT 0,
              rrpp_id INTEGER,
              promo_code_id INTEGER,
              discount_applied_centimos INTEGER NOT NULL DEFAULT 0,
              seat_id INTEGER,
              email_sent_at TEXT NOT NULL DEFAULT '',
              updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
        await ensureColumns(db, 'attendees', [
          ['modality_id', 'INTEGER'],
          ['dni', "TEXT NOT NULL DEFAULT ''"],
          ['telefono', "TEXT NOT NULL DEFAULT ''"],
          ['etiquetas', "TEXT NOT NULL DEFAULT '[]'"],
          ['qr_token', "TEXT NOT NULL DEFAULT ''"],
          ['entered_at_ts', 'INTEGER'],
          ['last_scan_ts', 'INTEGER'],
          ['revoked', 'INTEGER NOT NULL DEFAULT 0'],
          ['revoked_at', "TEXT NOT NULL DEFAULT ''"],
          ['revoked_reason', "TEXT NOT NULL DEFAULT ''"],
          ['es_abono_multidia', 'INTEGER NOT NULL DEFAULT 0'],
          ['rrpp_id', 'INTEGER'],
          ['promo_code_id', 'INTEGER'],
          ['discount_applied_centimos', 'INTEGER NOT NULL DEFAULT 0'],
          ['seat_id', 'INTEGER'],
          ['email_sent_at', "TEXT NOT NULL DEFAULT ''"],
          ['updated_at', "TEXT NOT NULL DEFAULT ''"],
        ]);
        await db.execute(
          `CREATE INDEX IF NOT EXISTS idx_attendees_email_lower ON attendees (LOWER(TRIM(email)))`
        );
      }

      // 3. Tablas de usuarios asistentes, consentimiento y tokens
      await db.batch(
        [
          `CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            display_name TEXT NOT NULL DEFAULT '',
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

      await ensureColumns(db, 'users', [
        ['display_name', "TEXT NOT NULL DEFAULT ''"],
        ['email_verified', 'INTEGER NOT NULL DEFAULT 1'],
        ['privacy_accepted_at', "TEXT NOT NULL DEFAULT ''"],
        ['consent_version', "TEXT NOT NULL DEFAULT ''"],
        ['age_confirmed', 'INTEGER NOT NULL DEFAULT 0'],
      ]);

      // 4. Tablas completas del modelo de datos Fase 0 (soporte Fases 1-4 sin reescrituras)
      await db.batch(
        [
          `CREATE TABLE IF NOT EXISTS ticket_modalities (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            nombre TEXT NOT NULL,
            descripcion TEXT NOT NULL DEFAULT '',
            precio_centimos INTEGER NOT NULL DEFAULT 0,
            moneda TEXT NOT NULL DEFAULT 'EUR',
            cupo INTEGER NOT NULL DEFAULT 0,
            etiquetas TEXT NOT NULL DEFAULT '[]',
            hora_inicio TEXT NOT NULL DEFAULT '',
            hora_limite TEXT NOT NULL DEFAULT '',
            es_abono_multidia INTEGER NOT NULL DEFAULT 0,
            dias_validos TEXT NOT NULL DEFAULT '[]',
            extras_default TEXT NOT NULL DEFAULT '[]',
            alerted_thresholds TEXT NOT NULL DEFAULT '[]',
            activa INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          `CREATE INDEX IF NOT EXISTS idx_modalities_event ON ticket_modalities (event_id)`,

          `CREATE TABLE IF NOT EXISTS attendee_extras (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            attendee_id INTEGER NOT NULL,
            nombre TEXT NOT NULL,
            cantidad_total INTEGER NOT NULL DEFAULT 1,
            cantidad_usada INTEGER NOT NULL DEFAULT 0,
            last_redeemed_ts INTEGER,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          `CREATE INDEX IF NOT EXISTS idx_extras_attendee ON attendee_extras (attendee_id)`,

          `CREATE TABLE IF NOT EXISTS multiday_checkins (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            attendee_id INTEGER NOT NULL,
            day_iso TEXT NOT NULL,
            hora_entrada TEXT NOT NULL DEFAULT '',
            entered_at_ts INTEGER NOT NULL,
            device_id TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(attendee_id, day_iso)
          )`,
          `CREATE INDEX IF NOT EXISTS idx_multiday_event ON multiday_checkins (event_id, attendee_id)`,

          `CREATE TABLE IF NOT EXISTS scan_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            attendee_id INTEGER,
            codigo_unico TEXT NOT NULL DEFAULT '',
            client_op_id TEXT UNIQUE,
            action TEXT NOT NULL,
            extra_name TEXT NOT NULL DEFAULT '',
            offline INTEGER NOT NULL DEFAULT 0,
            device_id TEXT NOT NULL DEFAULT '',
            scanned_at_ts INTEGER NOT NULL,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          `CREATE INDEX IF NOT EXISTS idx_scan_logs_event ON scan_logs (event_id, id DESC)`,

          `CREATE TABLE IF NOT EXISTS blacklist_entries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            owner_manager_id INTEGER,
            event_id INTEGER,
            field_type TEXT NOT NULL,
            normalized_value TEXT NOT NULL,
            reason TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          `CREATE INDEX IF NOT EXISTS idx_blacklist_lookup ON blacklist_entries (field_type, normalized_value)`,

          `CREATE TABLE IF NOT EXISTS waitlist_entries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            modality_id INTEGER,
            nombre TEXT NOT NULL DEFAULT '',
            apellidos TEXT NOT NULL DEFAULT '',
            email TEXT NOT NULL,
            telefono TEXT NOT NULL DEFAULT '',
            status TEXT NOT NULL DEFAULT 'WAITING',
            notified_at TEXT NOT NULL DEFAULT '',
            claim_token_hash TEXT NOT NULL DEFAULT '',
            expires_at INTEGER,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          `CREATE INDEX IF NOT EXISTS idx_waitlist_event ON waitlist_entries (event_id, modality_id, status)`,

          `CREATE TABLE IF NOT EXISTS promo_codes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            codigo TEXT NOT NULL,
            discount_type TEXT NOT NULL DEFAULT 'PERCENT',
            discount_value INTEGER NOT NULL DEFAULT 0,
            max_uses INTEGER NOT NULL DEFAULT 0,
            uses_count INTEGER NOT NULL DEFAULT 0,
            expires_at TEXT NOT NULL DEFAULT '',
            activa INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(event_id, codigo)
          )`,
          `CREATE INDEX IF NOT EXISTS idx_promo_event ON promo_codes (event_id)`,

          `CREATE TABLE IF NOT EXISTS rrpp_promoters (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            nombre TEXT NOT NULL,
            codigo_ref TEXT NOT NULL,
            email TEXT NOT NULL DEFAULT '',
            activo INTEGER NOT NULL DEFAULT 1,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(event_id, codigo_ref)
          )`,
          `CREATE INDEX IF NOT EXISTS idx_rrpp_event ON rrpp_promoters (event_id)`,

          `CREATE TABLE IF NOT EXISTS event_seats (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            modality_id INTEGER,
            tipo TEXT NOT NULL DEFAULT 'SEAT',
            zona_etiqueta TEXT NOT NULL DEFAULT '',
            codigo_asiento TEXT NOT NULL,
            pos_x INTEGER NOT NULL DEFAULT 0,
            pos_y INTEGER NOT NULL DEFAULT 0,
            capacidad INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL DEFAULT 'FREE',
            attendee_id INTEGER,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(event_id, codigo_asiento)
          )`,
          `CREATE INDEX IF NOT EXISTS idx_seats_event ON event_seats (event_id)`,

          `CREATE TABLE IF NOT EXISTS capacity_alerts_log (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            event_id INTEGER NOT NULL,
            modality_id INTEGER,
            threshold INTEGER NOT NULL,
            current_count INTEGER NOT NULL,
            capacity INTEGER NOT NULL,
            notified_email INTEGER NOT NULL DEFAULT 0,
            dismissed INTEGER NOT NULL DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          `CREATE INDEX IF NOT EXISTS idx_capacity_alerts_event ON capacity_alerts_log (event_id)`,

          `CREATE TABLE IF NOT EXISTS activity_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            actor_role TEXT NOT NULL DEFAULT 'system',
            actor_id INTEGER,
            actor_identifier TEXT NOT NULL DEFAULT '',
            target_type TEXT NOT NULL DEFAULT '',
            target_id INTEGER,
            target_identifier TEXT NOT NULL DEFAULT '',
            category TEXT NOT NULL DEFAULT 'ACTION',
            action TEXT NOT NULL,
            level TEXT NOT NULL DEFAULT 'INFO',
            summary TEXT NOT NULL,
            metadata TEXT NOT NULL DEFAULT '{}',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          `CREATE INDEX IF NOT EXISTS idx_activity_actor ON activity_logs (actor_role, actor_id, created_at DESC)`,
          `CREATE INDEX IF NOT EXISTS idx_activity_actor_str ON activity_logs (actor_identifier, created_at DESC)`,
          `CREATE INDEX IF NOT EXISTS idx_activity_target ON activity_logs (target_type, target_id, created_at DESC)`,
          `CREATE INDEX IF NOT EXISTS idx_activity_target_str ON activity_logs (target_identifier, created_at DESC)`,
          `CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs (created_at DESC)`,
        ],
        'write'
      );
    })().catch((err) => {
      schemaInitPromise = null;
      throw err;
    });
  }
  await schemaInitPromise;
}

// --- HELPERS DE MAPEO ---

function isIsoDateExpired(isoDate) {
  const clean = String(isoDate ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return false;
  return clean < getTodayIsoDate();
}

function mapManagerRow(row) {
  if (!row) return null;
  const expiresAt = String(row.expires_at ?? '');
  return {
    id: Number(row.id),
    username: String(row.username ?? ''),
    display_name: String(row.display_name ?? ''),
    email: String(row.email ?? ''),
    logo_data_url: String(row.logo_data_url ?? ''),
    active: Number(row.active) === 1,
    token_version: Number(row.token_version ?? 1),
    must_change_password: Number(row.must_change_password) === 1,
    max_events: Number(row.max_events ?? 0),
    expires_at: expiresAt,
    is_expired: isIsoDateExpired(expiresAt),
    events_count: Number(row.events_count ?? 0),
    created_at: String(row.created_at ?? ''),
  };
}

function normalizeCodeFormat(raw) {
  return String(raw ?? '').trim().toLowerCase() === 'barcode' ? 'barcode' : 'qr';
}

function mapEventRow(row, includePassword = false, globalLogo = '', adminUsername = '') {
  if (!row) return null;
  const plainPassword = decryptAtRest(String(row.access_password ?? ''));
  const fecha = String(row.fecha ?? '');
  const eventDate = String(row.event_date ?? '');
  const resolvedDate = resolveEventIsoDate(eventDate, fecha);
  const eventLogo = String(row.logo_data_url ?? '');
  const managerLogo = String(row.manager_logo_data_url ?? '');
  const effectiveLogo = eventLogo || managerLogo || globalLogo || '';
  const ownerManagerId =
    row.owner_manager_id !== null && row.owner_manager_id !== undefined
      ? Number(row.owner_manager_id)
      : null;
  const ownerUsername = String(row.owner_username ?? '');
  const ownerDisplayName = String(row.owner_display_name ?? '').trim();
  const effectiveAdminUser = adminUsername || getAppUsername();
  const organizerUsername = ownerManagerId !== null ? ownerUsername : effectiveAdminUser;
  const organizerName =
    ownerManagerId !== null ? ownerDisplayName || ownerUsername : effectiveAdminUser;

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
    owner_manager_id: ownerManagerId,
    owner_username: ownerUsername,
    organizer_username: organizerUsername,
    organizer_name: organizerName,
    anti_passback_minutes: Number(row.anti_passback_minutes ?? 0),
    code_format: normalizeCodeFormat(row.code_format),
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
  const eventId = Number(row.event_id);
  const codigoUnico = String(row.codigo_unico ?? '');
  const storedToken = String(row.qr_token ?? '').trim();
  // Emitimos siempre el token compacto Q2 (QR básico 25x25) para lectura ultrarrápida
  const qrToken =
    eventId && codigoUnico ? signQrPayload(eventId, codigoUnico, 2) : storedToken;

  return {
    id: Number(row.id),
    event_id: eventId,
    nombre: String(row.nombre ?? ''),
    apellidos: String(row.apellidos ?? ''),
    email: String(row.email ?? ''),
    dni: String(row.dni ?? ''),
    telefono: String(row.telefono ?? ''),
    tipo_entrada: String(row.tipo_entrada ?? '') || 'Familia',
    etiquetas: normalizeTagsArray(row.etiquetas),
    codigo_unico: codigoUnico,
    qr_token: qrToken,
    ha_entrado: normalizeHaEntrado(row.ha_entrado),
    hora_entrada: String(row.hora_entrada ?? ''),
    entered_at_ts:
      row.entered_at_ts !== null && row.entered_at_ts !== undefined
        ? Number(row.entered_at_ts)
        : null,
    last_scan_ts:
      row.last_scan_ts !== null && row.last_scan_ts !== undefined
        ? Number(row.last_scan_ts)
        : null,
    revoked: Number(row.revoked ?? 0) === 1,
    revoked_reason: String(row.revoked_reason ?? ''),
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

export function getCurrentTimeHHMMSS(date = new Date()) {
  try {
    return new Intl.DateTimeFormat('es-ES', {
      timeZone: APP_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(date);
  } catch {
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    const ss = String(date.getSeconds()).padStart(2, '0');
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

function computeMinutesAgo(enteredAtTs, nowTs = Date.now()) {
  if (!Number.isFinite(enteredAtTs) || enteredAtTs <= 0) return null;
  const diffMs = Math.max(0, nowTs - enteredAtTs);
  return Math.floor(diffMs / 60000);
}

// --- CREDENCIALES DEL ADMINISTRADOR PRINCIPAL (EDITABLES DESDE EL PANEL ADMIN) ---

export async function getAdminCredentials() {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute(
    `SELECT username, password_hash, token_version, updated_at FROM admin_credentials WHERE id = 1 LIMIT 1`
  );
  const row = res.rows[0];
  const storedUser = String(row?.username ?? '').trim();
  const storedHash = String(row?.password_hash ?? '').trim();
  const tokenVersion = Number(row?.token_version ?? 1) || 1;
  return {
    username: storedUser || getAppUsername(),
    hasCustomUsername: Boolean(storedUser),
    hasCustomPassword: Boolean(storedHash),
    password_hash: storedHash,
    token_version: tokenVersion,
    updated_at: String(row?.updated_at ?? ''),
  };
}

export async function verifyAdminPasswordLive(rawPassword) {
  const candidate = String(rawPassword ?? '');
  if (!candidate) return false;
  const creds = await getAdminCredentials();
  if (creds.password_hash) {
    return verifyUserPassword(candidate, creds.password_hash);
  }
  return verifyPassword(candidate);
}

export async function authenticateAdmin(rawUsername, rawPassword) {
  const cleanUser = String(rawUsername ?? '').trim().toLowerCase();
  if (!cleanUser) return { ok: false };
  const creds = await getAdminCredentials();
  const expectedUser = creds.username.toLowerCase();
  const expectedBuf = Buffer.from(expectedUser, 'utf8');
  const providedBuf = Buffer.from(cleanUser, 'utf8');
  const userMatches =
    expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);
  if (!userMatches) return { ok: false };

  const passOk = creds.password_hash
    ? verifyUserPassword(String(rawPassword ?? ''), creds.password_hash)
    : verifyPassword(String(rawPassword ?? ''));
  if (!passOk) return { ok: false };

  return {
    ok: true,
    username: creds.username,
    token_version: creds.token_version,
  };
}

export async function verifyAdminSessionLive(tokenVersion) {
  const creds = await getAdminCredentials();
  if (tokenVersion === null || tokenVersion === undefined) {
    // Tokens legacy sin tokenVersion solo siguen siendo válidos mientras el admin no cambie sus credenciales
    if (creds.token_version > 1) return null;
  } else if (Number(tokenVersion) !== creds.token_version) {
    return null;
  }
  return {
    username: creds.username,
    token_version: creds.token_version,
  };
}

export async function updateAdminCredentials({
  currentPassword = '',
  newUsername = '',
  newPassword = '',
}) {
  await ensureSchema();
  const db = getDb();

  const passValid = await verifyAdminPasswordLive(currentPassword);
  if (!passValid) {
    throw new Error('La contraseña actual de administrador es incorrecta.');
  }

  const current = await getAdminCredentials();
  let nextUsername = current.username;
  let usernameChanged = false;

  const trimmedNewUser = String(newUsername ?? '').trim();
  if (trimmedNewUser) {
    const normalized = normalizeUsername(trimmedNewUser);
    if (normalized.length < 3 || normalized.length > 32) {
      throw new Error(
        'El nombre de usuario debe tener entre 3 y 32 caracteres (solo letras, números, puntos, guiones o guion bajo).'
      );
    }
    if (normalized !== current.username.toLowerCase()) {
      const collision = await db.execute({
        sql: `SELECT id FROM managers WHERE LOWER(username) = ? LIMIT 1`,
        args: [normalized],
      });
      if (collision.rows.length > 0) {
        throw new Error(
          `El usuario "${normalized}" ya está asignado a un organizador. Elige otro nombre de usuario.`
        );
      }
      nextUsername = normalized;
      usernameChanged = true;
    }
  }

  let nextPasswordHash = current.password_hash;
  let passwordChanged = false;
  const cleanNewPass = String(newPassword ?? '');
  if (cleanNewPass) {
    if (cleanNewPass.length < 6) {
      throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
    }
    nextPasswordHash = hashUserPassword(cleanNewPass);
    passwordChanged = true;
  }

  if (!usernameChanged && !passwordChanged) {
    throw new Error('Introduce un nuevo usuario o una nueva contraseña para guardar cambios.');
  }

  const storedUsername = usernameChanged
    ? nextUsername
    : current.hasCustomUsername
      ? current.username
      : '';

  await db.execute({
    sql: `INSERT INTO admin_credentials (id, username, password_hash, token_version, updated_at)
          VALUES (1, ?, ?, 2, CURRENT_TIMESTAMP)
          ON CONFLICT(id) DO UPDATE SET
            username = excluded.username,
            password_hash = excluded.password_hash,
            token_version = admin_credentials.token_version + 1,
            updated_at = CURRENT_TIMESTAMP`,
    args: [storedUsername, nextPasswordHash],
  });

  const updated = await getAdminCredentials();
  return {
    username: updated.username,
    token_version: updated.token_version,
    usernameChanged,
    passwordChanged,
  };
}

// --- CUENTAS DE GESTORES / ORGANIZADORES (ADMIN -> MANAGERS) ---

export async function listManagers() {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute(`
    SELECT
      m.*,
      COUNT(e.id) AS events_count
    FROM managers m
    LEFT JOIN events e ON e.owner_manager_id = m.id
    GROUP BY m.id
    ORDER BY m.id DESC
  `);
  return res.rows.map(mapManagerRow);
}

export async function findManagerById(id) {
  await ensureSchema();
  const db = getDb();
  const mid = Number(id);
  if (!Number.isInteger(mid)) return null;
  const res = await db.execute({
    sql: `
      SELECT m.*, COUNT(e.id) AS events_count
      FROM managers m
      LEFT JOIN events e ON e.owner_manager_id = m.id
      WHERE m.id = ?
      GROUP BY m.id
      LIMIT 1
    `,
    args: [mid],
  });
  return mapManagerRow(res.rows[0]);
}

export async function findManagerAuthByUsername(rawUsername) {
  await ensureSchema();
  const db = getDb();
  const username = normalizeUsername(rawUsername);
  if (!username) return null;
  const res = await db.execute({
    sql: `SELECT * FROM managers WHERE LOWER(username) = ? LIMIT 1`,
    args: [username],
  });
  const row = res.rows[0];
  if (!row) return null;
  return {
    ...mapManagerRow(row),
    password_hash: String(row.password_hash ?? ''),
  };
}

export async function authenticateManagerByIdentifier(rawIdentifier, rawPassword) {
  await ensureSchema();
  const db = getDb();
  const raw = String(rawIdentifier ?? '').trim().toLowerCase();
  if (!raw) return { ok: false, reason: 'INVALID_CREDENTIALS' };

  const normUser = normalizeUsername(raw);
  const res = await db.execute({
    sql: `SELECT m.*, COUNT(e.id) AS events_count
          FROM managers m
          LEFT JOIN events e ON e.owner_manager_id = m.id
          WHERE LOWER(m.username) = ? OR (m.email != '' AND LOWER(TRIM(m.email)) = ?)
          GROUP BY m.id`,
    args: [normUser || raw, raw],
  });

  let blockedResult = null;
  for (const row of res.rows) {
    const hash = String(row.password_hash ?? '');
    if (!verifyUserPassword(String(rawPassword ?? ''), hash)) continue;
    const mapped = mapManagerRow(row);
    if (!mapped.active) {
      blockedResult = {
        ok: false,
        reason: 'REVOKED',
        error: 'Se ha producido un error al iniciar sesión. Por favor, comunícate con el administrador.',
      };
      continue;
    }
    if (mapped.is_expired) {
      blockedResult = {
        ok: false,
        reason: 'EXPIRED',
        error: `Tu acceso de gestor caducó el ${mapped.expires_at}. Contacta con el administrador para renovarlo.`,
      };
      continue;
    }
    return { ok: true, manager: mapped };
  }

  return blockedResult || { ok: false, reason: 'INVALID_CREDENTIALS' };
}

export async function authenticateManager(rawUsername, rawPassword) {
  const manager = await findManagerAuthByUsername(rawUsername);
  if (!manager) return { ok: false, reason: 'INVALID_CREDENTIALS' };
  if (!verifyUserPassword(String(rawPassword ?? ''), manager.password_hash)) {
    return { ok: false, reason: 'INVALID_CREDENTIALS' };
  }
  if (!manager.active) {
    return {
      ok: false,
      reason: 'REVOKED',
      error: 'Se ha producido un error al iniciar sesión. Por favor, comunícate con el administrador.',
    };
  }
  if (manager.is_expired) {
    return {
      ok: false,
      reason: 'EXPIRED',
      error: `Tu acceso de gestor caducó el ${manager.expires_at}. Contacta con el administrador para renovarlo.`,
    };
  }
  const { password_hash: _ph, ...safeManager } = manager;
  return { ok: true, manager: safeManager };
}

/** Verificación en vivo de sesión de gestor (permite revocación instantánea real) */
export async function verifyManagerSessionLive(managerId, tokenVersion) {
  const manager = await findManagerById(managerId);
  if (!manager) return null;
  if (!manager.active) return null;
  if (manager.is_expired) return null;
  if (Number(manager.token_version) !== Number(tokenVersion)) return null;
  return manager;
}

export async function createManager({
  username: rawUsername = '',
  display_name = '',
  email = '',
  password = '',
  max_events = 0,
  expires_at = '',
  must_change_password = true,
}) {
  await ensureSchema();
  const db = getDb();

  const username = normalizeUsername(rawUsername);
  const cleanDisplayName = String(display_name ?? '').trim() || username;
  const cleanEmail = normalizeEmail(email);
  const cleanPass = String(password ?? '');
  const maxEventsNum = Math.max(0, Number.parseInt(String(max_events ?? '0'), 10) || 0);
  const cleanExpires = /^\d{4}-\d{2}-\d{2}$/.test(String(expires_at ?? '').trim())
    ? String(expires_at).trim()
    : '';

  if (username.length < 3 || username.length > 32) {
    throw new Error(
      'El nombre de usuario debe tener entre 3 y 32 caracteres (solo letras, números, puntos, guiones o guion bajo).'
    );
  }
  const currentAdmin = await getAdminCredentials();
  if (
    username === currentAdmin.username.toLowerCase() ||
    username === getAppUsername().toLowerCase()
  ) {
    throw new Error(
      `El nombre de usuario "${username}" está reservado para el administrador principal.`
    );
  }
  if (cleanPass.length < 6) {
    throw new Error('La contraseña inicial debe tener al menos 6 caracteres.');
  }
  if (cleanEmail && !isValidEmail(cleanEmail)) {
    throw new Error('El correo electrónico del gestor no tiene un formato válido.');
  }

  const dup = await findManagerAuthByUsername(username);
  if (dup) {
    throw new Error(`Ya existe un gestor con el usuario "${username}".`);
  }

  const hash = hashUserPassword(cleanPass);
  const res = await db.execute({
    sql: `INSERT INTO managers (username, display_name, email, password_hash, active, token_version, must_change_password, max_events, expires_at)
          VALUES (?, ?, ?, ?, 1, 1, ?, ?, ?)`,
    args: [
      username,
      cleanDisplayName,
      cleanEmail,
      hash,
      must_change_password ? 1 : 0,
      maxEventsNum,
      cleanExpires,
    ],
  });

  return findManagerById(Number(res.lastInsertRowid));
}

export async function updateManager(
  id,
  { username, active, display_name, email, max_events, expires_at }
) {
  await ensureSchema();
  const db = getDb();
  const existing = await findManagerById(id);
  if (!existing) return null;

  let nextUsername = existing.username;
  let usernameChanged = false;
  if (username !== undefined) {
    const normalized = normalizeUsername(username);
    if (normalized.length < 3 || normalized.length > 32) {
      throw new Error(
        'El nombre de usuario debe tener entre 3 y 32 caracteres (solo letras, números, puntos, guiones o guion bajo).'
      );
    }
    const currentAdmin = await getAdminCredentials();
    if (
      normalized === currentAdmin.username.toLowerCase() ||
      normalized === getAppUsername().toLowerCase()
    ) {
      throw new Error(
        `El nombre de usuario "${normalized}" está reservado para el administrador principal.`
      );
    }
    if (normalized !== existing.username.toLowerCase()) {
      const dup = await db.execute({
        sql: `SELECT id FROM managers WHERE LOWER(username) = ? AND id != ? LIMIT 1`,
        args: [normalized, existing.id],
      });
      if (dup.rows.length > 0) {
        throw new Error(`Ya existe otro gestor con el usuario "${normalized}".`);
      }
      nextUsername = normalized;
      usernameChanged = true;
    }
  }

  const nextActive = active === undefined ? existing.active : Boolean(active);
  const nextDisplay =
    display_name === undefined
      ? usernameChanged && existing.display_name === existing.username
        ? nextUsername
        : existing.display_name
      : String(display_name).trim() || nextUsername;
  const nextEmail = email === undefined ? existing.email : normalizeEmail(email);
  if (nextEmail && !isValidEmail(nextEmail)) {
    throw new Error('El correo electrónico no tiene un formato válido.');
  }
  const nextMaxEvents =
    max_events === undefined
      ? existing.max_events
      : Math.max(0, Number.parseInt(String(max_events ?? '0'), 10) || 0);
  let nextExpires = existing.expires_at;
  if (expires_at !== undefined) {
    const t = String(expires_at ?? '').trim();
    nextExpires = /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : '';
  }

  // Si se revoca o reactiva, incrementamos token_version para invalidar cookies antiguas de inmediato
  const bumpVersion = active !== undefined && nextActive !== existing.active ? 1 : 0;

  await db.execute({
    sql: `UPDATE managers
          SET username = ?,
              active = ?,
              display_name = ?,
              email = ?,
              max_events = ?,
              expires_at = ?,
              token_version = token_version + ?
          WHERE id = ?`,
    args: [
      nextUsername,
      nextActive ? 1 : 0,
      nextDisplay,
      nextEmail,
      nextMaxEvents,
      nextExpires,
      bumpVersion,
      existing.id,
    ],
  });

  // Si cambió el username del gestor, reflejarlo también en exempt_managers del Modo Standby
  if (usernameChanged) {
    try {
      const sb = await getStandbySettings();
      if (sb.exempt_managers.includes(existing.username.toLowerCase())) {
        const nextExempt = sb.exempt_managers.map((u) =>
          u === existing.username.toLowerCase() ? nextUsername.toLowerCase() : u
        );
        await db.execute({
          sql: `UPDATE standby_settings SET exempt_managers = ?, updated_at = CURRENT_TIMESTAMP WHERE id = 1`,
          args: [JSON.stringify([...new Set(nextExempt)])],
        });
        standbyCache = null;
      }
    } catch {
      // ignore
    }
  }

  return findManagerById(existing.id);
}

export async function resetManagerPassword(id, newPassword, mustChange = true) {
  await ensureSchema();
  const db = getDb();
  const existing = await findManagerById(id);
  if (!existing) return null;

  const cleanPass = String(newPassword ?? '');
  if (cleanPass.length < 6) {
    throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
  }

  const hash = hashUserPassword(cleanPass);
  await db.execute({
    sql: `UPDATE managers
          SET password_hash = ?,
              must_change_password = ?,
              token_version = token_version + 1
          WHERE id = ?`,
    args: [hash, mustChange ? 1 : 0, existing.id],
  });

  return findManagerById(existing.id);
}

export async function changeManagerOwnPassword(managerId, currentPassword, newPassword) {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute({
    sql: `SELECT * FROM managers WHERE id = ? LIMIT 1`,
    args: [Number(managerId)],
  });
  const row = res.rows[0];
  if (!row) throw new Error('Cuenta de gestor no encontrada.');

  if (!verifyUserPassword(String(currentPassword ?? ''), String(row.password_hash ?? ''))) {
    throw new Error('La contraseña actual es incorrecta.');
  }
  const cleanNew = String(newPassword ?? '');
  if (cleanNew.length < 6) {
    throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
  }
  if (cleanNew === String(currentPassword ?? '')) {
    throw new Error('La nueva contraseña debe ser diferente a la actual.');
  }

  const nextHash = hashUserPassword(cleanNew);
  await db.execute({
    sql: `UPDATE managers
          SET password_hash = ?,
              must_change_password = 0,
              token_version = token_version + 1
          WHERE id = ?`,
    args: [nextHash, Number(managerId)],
  });

  return findManagerById(managerId);
}

export async function setManagerLogo(managerId, logoDataUrl = '') {
  await ensureSchema();
  const db = getDb();
  const clean = String(logoDataUrl ?? '').trim();
  await db.execute({
    sql: `UPDATE managers SET logo_data_url = ? WHERE id = ?`,
    args: [clean, Number(managerId)],
  });
  return findManagerById(managerId);
}

export async function deleteManager(id) {
  await ensureSchema();
  const db = getDb();
  const existing = await findManagerById(id);
  if (!existing) return false;

  // Al borrar un gestor, eliminamos sus etiquetas propias y desvinculamos sus eventos (pasan a admin para no perder datos accidentalmente)
  await db.batch(
    [
      { sql: `DELETE FROM custom_tags WHERE owner_manager_id = ?`, args: [existing.id] },
      { sql: `UPDATE events SET owner_manager_id = NULL WHERE owner_manager_id = ?`, args: [existing.id] },
      { sql: `DELETE FROM managers WHERE id = ?`, args: [existing.id] },
    ],
    'write'
  );
  return true;
}

// --- ETIQUETAS PERSONALIZADAS PERMANENTES ---

export async function listCustomTags(ownerManagerId = null) {
  await ensureSchema();
  const db = getDb();
  let res;
  if (ownerManagerId === null || ownerManagerId === undefined) {
    // Admin ve etiquetas del sistema + etiquetas personalizadas globales (owner_manager_id IS NULL)
    res = await db.execute(
      `SELECT id, owner_manager_id, nombre, tone, is_default, created_at
       FROM custom_tags
       WHERE owner_manager_id IS NULL
       ORDER BY is_default DESC, id ASC`
    );
  } else {
    // Un gestor ve las predeterminadas del sistema + las suyas propias permanentes
    res = await db.execute({
      sql: `SELECT id, owner_manager_id, nombre, tone, is_default, created_at
            FROM custom_tags
            WHERE (owner_manager_id IS NULL AND is_default = 1)
               OR owner_manager_id = ?
            ORDER BY is_default DESC, id ASC`,
      args: [Number(ownerManagerId)],
    });
  }

  return res.rows.map((r) => ({
    id: Number(r.id),
    owner_manager_id:
      r.owner_manager_id !== null && r.owner_manager_id !== undefined
        ? Number(r.owner_manager_id)
        : null,
    nombre: String(r.nombre ?? ''),
    tone: VALID_TAG_TONES.has(String(r.tone)) ? String(r.tone) : 'brand',
    is_default: Number(r.is_default) === 1,
    created_at: String(r.created_at ?? ''),
  }));
}

export async function createCustomTag({ ownerManagerId = null, nombre = '', tone = 'brand' }) {
  await ensureSchema();
  const db = getDb();
  const cleanName = String(nombre ?? '').trim().toUpperCase().slice(0, 36);
  const cleanTone = VALID_TAG_TONES.has(String(tone)) ? String(tone) : 'brand';
  const ownerId =
    ownerManagerId !== null && ownerManagerId !== undefined ? Number(ownerManagerId) : null;

  if (cleanName.length < 2) {
    throw new Error('La etiqueta debe tener al menos 2 caracteres.');
  }

  const existing = await listCustomTags(ownerId);
  if (existing.some((t) => t.nombre.toUpperCase() === cleanName)) {
    throw new Error(`La etiqueta "${cleanName}" ya existe en tu catálogo.`);
  }

  const res = await db.execute({
    sql: `INSERT INTO custom_tags (owner_manager_id, nombre, tone, is_default) VALUES (?, ?, ?, 0)`,
    args: [ownerId, cleanName, cleanTone],
  });

  return {
    id: Number(res.lastInsertRowid),
    owner_manager_id: ownerId,
    nombre: cleanName,
    tone: cleanTone,
    is_default: false,
  };
}

export async function deleteCustomTag(tagId, ownerManagerId = null, isAdmin = false) {
  await ensureSchema();
  const db = getDb();
  const tid = Number(tagId);
  if (!Number.isInteger(tid)) return false;

  const res = await db.execute({
    sql: `SELECT id, owner_manager_id, is_default FROM custom_tags WHERE id = ? LIMIT 1`,
    args: [tid],
  });
  const row = res.rows[0];
  if (!row) return false;
  if (Number(row.is_default) === 1) {
    throw new Error('Las etiquetas predeterminadas del sistema no se pueden eliminar.');
  }

  const tagOwner =
    row.owner_manager_id !== null && row.owner_manager_id !== undefined
      ? Number(row.owner_manager_id)
      : null;

  if (!isAdmin && tagOwner !== Number(ownerManagerId)) {
    throw new Error('No tienes permiso para eliminar esta etiqueta.');
  }

  await db.execute({ sql: `DELETE FROM custom_tags WHERE id = ?`, args: [tid] });
  return true;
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

export async function listEvents(includePassword = false, ownerManagerId = null) {
  await ensureSchema();
  const db = getDb();
  const whereClause =
    ownerManagerId !== null && ownerManagerId !== undefined
      ? `WHERE e.owner_manager_id = ?`
      : '';
  const args =
    ownerManagerId !== null && ownerManagerId !== undefined ? [Number(ownerManagerId)] : [];

  const [globalLogo, adminCreds, res] = await Promise.all([
    getGlobalBrandLogo(),
    getAdminCredentials(),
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
          e.owner_manager_id,
          e.anti_passback_minutes,
          e.code_format,
          e.access_password,
          e.created_at,
          m.username AS owner_username,
          m.display_name AS owner_display_name,
          m.logo_data_url AS manager_logo_data_url,
          COUNT(a.id) AS total,
          COALESCE(SUM(CASE WHEN a.ha_entrado = 'SÍ' THEN 1 ELSE 0 END), 0) AS entered,
          COALESCE(SUM(CASE WHEN a.id IS NOT NULL AND a.ha_entrado != 'SÍ' THEN 1 ELSE 0 END), 0) AS pending
        FROM events e
        LEFT JOIN managers m ON m.id = e.owner_manager_id
        LEFT JOIN attendees a ON a.event_id = e.id
        ${whereClause}
        GROUP BY e.id
        ORDER BY e.id DESC
      `,
      args,
    }),
  ]);
  return res.rows.map((r) => mapEventRow(r, includePassword, globalLogo, adminCreds.username));
}

export async function getEventBySlug(slug, includePassword = false) {
  await ensureSchema();
  const db = getDb();
  const cleanSlug = String(slug || '').trim().toLowerCase();
  if (!cleanSlug) return null;

  const [globalLogo, adminCreds, res] = await Promise.all([
    getGlobalBrandLogo(),
    getAdminCredentials(),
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
          e.owner_manager_id,
          e.anti_passback_minutes,
          e.code_format,
          e.access_password,
          e.created_at,
          m.username AS owner_username,
          m.display_name AS owner_display_name,
          m.logo_data_url AS manager_logo_data_url,
          COUNT(a.id) AS total,
          COALESCE(SUM(CASE WHEN a.ha_entrado = 'SÍ' THEN 1 ELSE 0 END), 0) AS entered,
          COALESCE(SUM(CASE WHEN a.id IS NOT NULL AND a.ha_entrado != 'SÍ' THEN 1 ELSE 0 END), 0) AS pending
        FROM events e
        LEFT JOIN managers m ON m.id = e.owner_manager_id
        LEFT JOIN attendees a ON a.event_id = e.id
        WHERE e.slug = ?
        GROUP BY e.id
      `,
      args: [cleanSlug],
    }),
  ]);

  return mapEventRow(res.rows[0], includePassword, globalLogo, adminCreds.username);
}

export async function findEventByAccessPassword(rawPassword) {
  await ensureSchema();
  const db = getDb();
  const candidate = String(rawPassword ?? '').trim();
  if (!candidate) return null;

  const res = await db.execute(
    `SELECT id, slug, titulo, fecha, event_date, ubicacion, owner_manager_id, anti_passback_minutes, access_password, created_at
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

export async function createEvent(
  {
    titulo = '',
    fecha = '',
    event_date = '',
    ubicacion = '',
    access_password = '',
    anti_passback_minutes = 0,
    code_format = 'qr',
  },
  ownerManagerId = null
) {
  await ensureSchema();
  const db = getDb();

  const ownerId =
    ownerManagerId !== null && ownerManagerId !== undefined ? Number(ownerManagerId) : null;

  // Verificar cuota max_events y vigencia si lo crea un gestor
  if (ownerId !== null) {
    const manager = await findManagerById(ownerId);
    if (!manager || !manager.active || manager.is_expired) {
      throw new Error('Tu cuenta de gestor no está activa o ha caducado.');
    }
    if (manager.max_events > 0 && manager.events_count >= manager.max_events) {
      throw new Error(
        `Has alcanzado el límite máximo de ${manager.max_events} evento(s) asignado a tu cuenta. Elimina un evento antiguo o solicita ampliación al administrador.`
      );
    }
  }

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
  const cleanAntiPassback = Math.max(
    0,
    Math.min(1440, Number.parseInt(String(anti_passback_minutes ?? '0'), 10) || 0)
  );
  const cleanCodeFormat = normalizeCodeFormat(code_format);

  if (!cleanTitulo) {
    throw new Error('El nombre del evento es obligatorio.');
  }

  let storedPassword = '';
  if (cleanPassword) {
    if (await verifyAdminPasswordLive(cleanPassword)) {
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
    sql: `INSERT INTO events (slug, titulo, fecha, event_date, ubicacion, access_password, owner_manager_id, anti_passback_minutes, code_format)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      candidateSlug,
      cleanTitulo,
      cleanFecha,
      cleanEventDate,
      cleanUbicacion,
      storedPassword,
      ownerId,
      cleanAntiPassback,
      cleanCodeFormat,
    ],
  });

  return getEventBySlug(candidateSlug, true);
}

export async function updateEventBySlug(
  slug,
  {
    titulo = '',
    fecha = '',
    event_date,
    ubicacion = '',
    access_password,
    anti_passback_minutes,
    code_format,
  }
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
  const nextAntiPassback =
    anti_passback_minutes !== undefined
      ? Math.max(0, Math.min(1440, Number.parseInt(String(anti_passback_minutes), 10) || 0))
      : existing.anti_passback_minutes;
  const nextCodeFormat =
    code_format !== undefined ? normalizeCodeFormat(code_format) : existing.code_format || 'qr';

  let nextStoredPassword = existing.access_password
    ? encryptAtRest(existing.access_password)
    : '';

  if (access_password !== undefined) {
    const cleanNext = String(access_password).trim();
    if (cleanNext) {
      if (await verifyAdminPasswordLive(cleanNext)) {
        throw new Error(
          'La contraseña del evento no puede ser igual a la contraseña general de administrador.'
        );
      }
      const dup = await findEventByAccessPassword(cleanNext);
      if (dup && dup.id !== existing.id) {
        throw new Error(`Ya existe otro evento ("${dup.titulo}") con esa contraseña.`);
      }
      nextStoredPassword = encryptAtRest(cleanNext);
    } else {
      nextStoredPassword = '';
    }
  }

  await db.execute({
    sql: `UPDATE events
          SET titulo = ?, fecha = ?, event_date = ?, ubicacion = ?, access_password = ?, anti_passback_minutes = ?, code_format = ?
          WHERE id = ?`,
    args: [
      nextTitulo,
      nextFecha,
      nextEventDate,
      nextUbicacion,
      nextStoredPassword,
      nextAntiPassback,
      nextCodeFormat,
      existing.id,
    ],
  });

  return getEventBySlug(existing.slug, true);
}

export async function reassignEventOwner(slug, targetOwnerManagerId) {
  await ensureSchema();
  const db = getDb();
  const existing = await getEventBySlug(slug, false);
  if (!existing) return null;

  let nextOwnerId = null;
  if (
    targetOwnerManagerId !== null &&
    targetOwnerManagerId !== undefined &&
    String(targetOwnerManagerId).trim() !== '' &&
    Number(targetOwnerManagerId) !== 0
  ) {
    const parsed = Number(targetOwnerManagerId);
    if (!Number.isInteger(parsed) || parsed < 1) {
      throw new Error('Identificador de organizador no válido.');
    }
    const targetManager = await findManagerById(parsed);
    if (!targetManager) {
      throw new Error('El organizador seleccionado no existe.');
    }
    nextOwnerId = targetManager.id;
  }

  await db.execute({
    sql: `UPDATE events SET owner_manager_id = ? WHERE id = ?`,
    args: [nextOwnerId, existing.id],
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
      { sql: `DELETE FROM scan_logs WHERE event_id = ?`, args: [existing.id] },
      { sql: `DELETE FROM attendee_extras WHERE event_id = ?`, args: [existing.id] },
      { sql: `DELETE FROM multiday_checkins WHERE event_id = ?`, args: [existing.id] },
      { sql: `DELETE FROM event_seats WHERE event_id = ?`, args: [existing.id] },
      { sql: `DELETE FROM waitlist_entries WHERE event_id = ?`, args: [existing.id] },
      { sql: `DELETE FROM promo_codes WHERE event_id = ?`, args: [existing.id] },
      { sql: `DELETE FROM rrpp_promoters WHERE event_id = ?`, args: [existing.id] },
      { sql: `DELETE FROM ticket_modalities WHERE event_id = ?`, args: [existing.id] },
      { sql: `DELETE FROM capacity_alerts_log WHERE event_id = ?`, args: [existing.id] },
      { sql: `DELETE FROM blacklist_entries WHERE event_id = ?`, args: [existing.id] },
      { sql: `DELETE FROM attendees WHERE event_id = ?`, args: [existing.id] },
      { sql: `DELETE FROM events WHERE id = ?`, args: [existing.id] },
    ],
    'write'
  );

  return true;
}

const VALID_BLACKLIST_FIELDS = new Set(['email', 'telefono', 'dni']);

export function normalizeBlacklistValue(fieldType, raw) {
  const clean = String(raw ?? '').trim();
  if (!clean) return '';
  if (fieldType === 'email') return clean.toLowerCase();
  if (fieldType === 'telefono') return clean.replace(/[^\d]/g, '');
  if (fieldType === 'dni') return clean.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return clean.toLowerCase();
}

export function hashBlacklistEntry(fieldType, normalizedValue) {
  return crypto
    .createHash('sha256')
    .update(`bl-v1:${fieldType}:${normalizedValue}`)
    .digest('hex');
}

export function isValidHHMM(raw) {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(String(raw ?? '').trim());
}

function hhmmToMinutes(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
}

export function getCurrentHHMM(date = new Date()) {
  try {
    const formatted = new Intl.DateTimeFormat('es-ES', {
      timeZone: APP_TIMEZONE,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date);
    const match = formatted.match(/(\d{2}):(\d{2})/);
    if (match) return `${match[1]}:${match[2]}`;
  } catch {
    // fallback
  }
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/**
 * Evalúa si la hora actual (HH:MM) está dentro de la franja [horaInicio, horaLimite].
 * Soporta franjas nocturnas que cruzan medianoche (ej. 22:00 a 01:00 o "solo hasta la 01:00").
 */
export function evaluateTimeWindow(horaInicioRaw = '', horaLimiteRaw = '', currentHHMM = getCurrentHHMM()) {
  const horaInicio = isValidHHMM(horaInicioRaw) ? String(horaInicioRaw).trim() : '';
  const horaLimite = isValidHHMM(horaLimiteRaw) ? String(horaLimiteRaw).trim() : '';
  if (!horaInicio && !horaLimite) {
    return { allowed: true, hora_inicio: '', hora_limite: '', current_time: currentHHMM };
  }

  const nowMin = hhmmToMinutes(currentHHMM);
  let allowed = true;

  if (horaInicio && horaLimite) {
    const startMin = hhmmToMinutes(horaInicio);
    const endMin = hhmmToMinutes(horaLimite);
    if (startMin <= endMin) {
      allowed = nowMin >= startMin && nowMin <= endMin;
    } else {
      // Franja nocturna (ej. 22:00 -> 02:00)
      allowed = nowMin >= startMin || nowMin <= endMin;
    }
  } else if (horaInicio) {
    allowed = nowMin >= hhmmToMinutes(horaInicio);
  } else if (horaLimite) {
    const endMin = hhmmToMinutes(horaLimite);
    // Si el límite es de madrugada (< 06:00, ej. 01:00), la noche previa (18:00-23:59) también es válida
    if (endMin < 360) {
      allowed = nowMin <= endMin || nowMin >= 18 * 60;
    } else {
      allowed = nowMin <= endMin;
    }
  }

  return {
    allowed,
    hora_inicio: horaInicio,
    hora_limite: horaLimite,
    current_time: currentHHMM,
  };
}

// --- LISTA NEGRA (BLACKLIST GLOBAL Y POR EVENTO) ---

export async function listBlacklistEntries({ ownerManagerId = null, eventId = null, isAdmin = false } = {}) {
  await ensureSchema();
  const db = getDb();

  let res;
  if (eventId !== null && eventId !== undefined) {
    const evRes = await db.execute({
      sql: `SELECT owner_manager_id FROM events WHERE id = ? LIMIT 1`,
      args: [Number(eventId)],
    });
    const evOwner = evRes.rows[0]?.owner_manager_id ?? null;
    if (evOwner !== null && evOwner !== undefined) {
      res = await db.execute({
        sql: `SELECT id, owner_manager_id, event_id, field_type, normalized_value, reason, created_at
              FROM blacklist_entries
              WHERE event_id = ? OR (event_id IS NULL AND (owner_manager_id IS NULL OR owner_manager_id = ?))
              ORDER BY event_id DESC, id DESC`,
        args: [Number(eventId), Number(evOwner)],
      });
    } else {
      res = await db.execute({
        sql: `SELECT id, owner_manager_id, event_id, field_type, normalized_value, reason, created_at
              FROM blacklist_entries
              WHERE event_id = ? OR (event_id IS NULL AND owner_manager_id IS NULL)
              ORDER BY event_id DESC, id DESC`,
        args: [Number(eventId)],
      });
    }
  } else if (isAdmin) {
    res = await db.execute(
      `SELECT id, owner_manager_id, event_id, field_type, normalized_value, reason, created_at
       FROM blacklist_entries
       WHERE event_id IS NULL AND owner_manager_id IS NULL
       ORDER BY id DESC`
    );
  } else {
    res = await db.execute({
      sql: `SELECT id, owner_manager_id, event_id, field_type, normalized_value, reason, created_at
            FROM blacklist_entries
            WHERE event_id IS NULL AND owner_manager_id = ?
            ORDER BY id DESC`,
      args: [Number(ownerManagerId)],
    });
  }

  return res.rows.map((r) => ({
    id: Number(r.id),
    owner_manager_id:
      r.owner_manager_id !== null && r.owner_manager_id !== undefined
        ? Number(r.owner_manager_id)
        : null,
    event_id:
      r.event_id !== null && r.event_id !== undefined ? Number(r.event_id) : null,
    field_type: String(r.field_type ?? ''),
    normalized_value: String(r.normalized_value ?? ''),
    reason: String(r.reason ?? ''),
    created_at: String(r.created_at ?? ''),
  }));
}

export async function addBlacklistEntry({
  ownerManagerId = null,
  eventId = null,
  field_type = 'email',
  value = '',
  reason = '',
}) {
  await ensureSchema();
  const db = getDb();
  const fieldType = String(field_type ?? '').trim().toLowerCase();
  if (!VALID_BLACKLIST_FIELDS.has(fieldType)) {
    throw new Error('Tipo de campo no válido. Usa email, telefono o dni.');
  }

  const normalized = normalizeBlacklistValue(fieldType, value);
  if (!normalized) {
    throw new Error('Introduce un valor válido para añadir a la lista negra.');
  }
  if (fieldType === 'email' && !isValidEmail(normalized)) {
    throw new Error('Introduce un correo electrónico válido.');
  }
  if (fieldType === 'telefono' && normalized.length < 6) {
    throw new Error('Introduce un teléfono válido (al menos 6 dígitos).');
  }
  if (fieldType === 'dni' && normalized.length < 5) {
    throw new Error('Introduce un DNI/documento válido (al menos 5 caracteres).');
  }

  const cleanReason = String(reason ?? '').trim().slice(0, 200);
  const ownerId =
    ownerManagerId !== null && ownerManagerId !== undefined ? Number(ownerManagerId) : null;
  const evId = eventId !== null && eventId !== undefined ? Number(eventId) : null;

  const existing = await db.execute({
    sql: `SELECT id FROM blacklist_entries
          WHERE field_type = ? AND normalized_value = ?
            AND ((event_id IS NULL AND ? IS NULL) OR event_id = ?)
            AND ((owner_manager_id IS NULL AND ? IS NULL) OR owner_manager_id = ?)
          LIMIT 1`,
    args: [fieldType, normalized, evId, evId, ownerId, ownerId],
  });
  if (existing.rows.length > 0) {
    throw new Error(`Ese ${fieldType} ("${normalized}") ya está en la lista negra.`);
  }

  const res = await db.execute({
    sql: `INSERT INTO blacklist_entries (owner_manager_id, event_id, field_type, normalized_value, reason)
          VALUES (?, ?, ?, ?, ?)`,
    args: [ownerId, evId, fieldType, normalized, cleanReason],
  });

  return {
    id: Number(res.lastInsertRowid),
    owner_manager_id: ownerId,
    event_id: evId,
    field_type: fieldType,
    normalized_value: normalized,
    reason: cleanReason,
  };
}

export async function deleteBlacklistEntry(id, { ownerManagerId = null, isAdmin = false } = {}) {
  await ensureSchema();
  const db = getDb();
  const bid = Number(id);
  if (!Number.isInteger(bid)) return false;

  const res = await db.execute({
    sql: `SELECT id, owner_manager_id, event_id FROM blacklist_entries WHERE id = ? LIMIT 1`,
    args: [bid],
  });
  const row = res.rows[0];
  if (!row) return false;

  if (!isAdmin) {
    const entryOwner =
      row.owner_manager_id !== null && row.owner_manager_id !== undefined
        ? Number(row.owner_manager_id)
        : null;
    if (entryOwner !== Number(ownerManagerId)) {
      throw new Error('No tienes permiso para eliminar este bloqueo de lista negra.');
    }
  }

  await db.execute({ sql: `DELETE FROM blacklist_entries WHERE id = ?`, args: [bid] });
  return true;
}

export async function findBlacklistMatchForEvent(eventId, { email = '', telefono = '', dni = '' } = {}) {
  await ensureSchema();
  const entries = await listBlacklistEntries({ eventId: Number(eventId) });
  if (entries.length === 0) return null;

  const normEmail = normalizeBlacklistValue('email', email);
  const normTel = normalizeBlacklistValue('telefono', telefono);
  const normDni = normalizeBlacklistValue('dni', dni);

  for (const e of entries) {
    if (e.field_type === 'email' && normEmail && e.normalized_value === normEmail) {
      return {
        field_type: 'email',
        value: normEmail,
        reason: e.reason,
        scope: e.event_id ? 'event' : 'global',
      };
    }
    if (e.field_type === 'telefono' && normTel && e.normalized_value === normTel) {
      return {
        field_type: 'telefono',
        value: normTel,
        reason: e.reason,
        scope: e.event_id ? 'event' : 'global',
      };
    }
    if (e.field_type === 'dni' && normDni && e.normalized_value === normDni) {
      return {
        field_type: 'dni',
        value: normDni,
        reason: e.reason,
        scope: e.event_id ? 'event' : 'global',
      };
    }
  }
  return null;
}

// --- REGLAS DE FRANJA HORARIA POR MODALIDAD / TIPO DE ENTRADA ---

export async function listTimeWindowRules(eventId) {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute({
    sql: `SELECT id, event_id, nombre, hora_inicio, hora_limite, activa
          FROM ticket_modalities
          WHERE event_id = ?
          ORDER BY id ASC`,
    args: [Number(eventId)],
  });
  return res.rows.map((r) => ({
    id: Number(r.id),
    event_id: Number(r.event_id),
    nombre: String(r.nombre ?? ''),
    hora_inicio: String(r.hora_inicio ?? ''),
    hora_limite: String(r.hora_limite ?? ''),
    activa: Number(r.activa ?? 1) === 1,
  }));
}

export async function upsertTimeWindowRule(eventId, { nombre = '', hora_inicio = '', hora_limite = '' }) {
  await ensureSchema();
  const db = getDb();
  const eid = Number(eventId);
  const cleanNombre = String(nombre ?? '').trim();
  const cleanInicio = String(hora_inicio ?? '').trim();
  const cleanLimite = String(hora_limite ?? '').trim();

  if (!cleanNombre) {
    throw new Error('Indica el tipo de entrada (o "*" para todas las entradas del evento).');
  }
  if (!cleanInicio && !cleanLimite) {
    throw new Error('Define al menos una hora de inicio o una hora límite (formato HH:MM).');
  }
  if (cleanInicio && !isValidHHMM(cleanInicio)) {
    throw new Error('La hora de inicio debe tener formato HH:MM (ej. 18:00).');
  }
  if (cleanLimite && !isValidHHMM(cleanLimite)) {
    throw new Error('La hora límite debe tener formato HH:MM (ej. 01:00).');
  }

  const existing = await db.execute({
    sql: `SELECT id FROM ticket_modalities WHERE event_id = ? AND LOWER(TRIM(nombre)) = LOWER(TRIM(?)) LIMIT 1`,
    args: [eid, cleanNombre],
  });

  if (existing.rows.length > 0) {
    const id = Number(existing.rows[0].id);
    await db.execute({
      sql: `UPDATE ticket_modalities SET hora_inicio = ?, hora_limite = ?, activa = 1 WHERE id = ?`,
      args: [cleanInicio, cleanLimite, id],
    });
    return { id, event_id: eid, nombre: cleanNombre, hora_inicio: cleanInicio, hora_limite: cleanLimite, activa: true };
  }

  const ins = await db.execute({
    sql: `INSERT INTO ticket_modalities (event_id, nombre, hora_inicio, hora_limite, activa)
          VALUES (?, ?, ?, ?, 1)`,
    args: [eid, cleanNombre, cleanInicio, cleanLimite],
  });
  return {
    id: Number(ins.lastInsertRowid),
    event_id: eid,
    nombre: cleanNombre,
    hora_inicio: cleanInicio,
    hora_limite: cleanLimite,
    activa: true,
  };
}

export async function deleteTimeWindowRule(eventId, ruleId) {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute({
    sql: `DELETE FROM ticket_modalities WHERE id = ? AND event_id = ?`,
    args: [Number(ruleId), Number(eventId)],
  });
  return res.rowsAffected > 0;
}

export function resolveTimeWindowRuleForAttendee(rules, tipoEntrada) {
  if (!Array.isArray(rules) || rules.length === 0) return null;
  const activeRules = rules.filter((r) => r.activa !== false && (r.hora_inicio || r.hora_limite));
  const target = String(tipoEntrada ?? '').trim().toLowerCase();
  const exact = activeRules.find((r) => r.nombre.trim().toLowerCase() === target);
  if (exact) return exact;
  const wildcard = activeRules.find((r) => r.nombre.trim() === '*' || r.nombre.trim().toLowerCase() === 'todas');
  return wildcard || null;
}

// --- ASISTENTES POR EVENTO ---

const ATTENDEE_SELECT_COLS = `
  id, event_id, nombre, apellidos, email, dni, telefono, tipo_entrada, etiquetas,
  codigo_unico, qr_token, ha_entrado, hora_entrada, entered_at_ts, last_scan_ts,
  revoked, revoked_reason
`;

export async function getStats(eventId) {
  await ensureSchema();
  const db = getDb();
  const result = await db.execute({
    sql: `SELECT
      COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN ha_entrado = 'SÍ' THEN 1 ELSE 0 END), 0) AS entered,
      COALESCE(SUM(CASE WHEN ha_entrado != 'SÍ' AND COALESCE(revoked, 0) = 0 THEN 1 ELSE 0 END), 0) AS pending,
      COALESCE(SUM(CASE WHEN COALESCE(revoked, 0) = 1 THEN 1 ELSE 0 END), 0) AS revoked
    FROM attendees
    WHERE event_id = ?`,
    args: [Number(eventId)],
  });
  const row = result.rows[0];
  return {
    total: Number(row?.total || 0),
    entered: Number(row?.entered || 0),
    pending: Number(row?.pending || 0),
    revoked: Number(row?.revoked || 0),
  };
}

export async function getAllAttendees(eventId) {
  await ensureSchema();
  const db = getDb();
  const result = await db.execute({
    sql: `SELECT ${ATTENDEE_SELECT_COLS}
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
      `(nombre LIKE ? OR apellidos LIKE ? OR (nombre || ' ' || apellidos) LIKE ? OR codigo_unico LIKE ? OR email LIKE ? OR dni LIKE ? OR tipo_entrada LIKE ? OR etiquetas LIKE ?)`
    );
    args.push(like, like, like, like, like, like, like, like);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const [listResult, stats] = await Promise.all([
    db.execute({
      sql: `SELECT ${ATTENDEE_SELECT_COLS}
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

export async function searchAttendeesForDoor(eventId, query = '') {
  await ensureSchema();
  const db = getDb();
  const trimmed = String(query || '').trim();
  if (!trimmed) return [];

  const like = `%${trimmed}%`;
  const res = await db.execute({
    sql: `SELECT ${ATTENDEE_SELECT_COLS}
          FROM attendees
          WHERE event_id = ?
            AND (
              nombre LIKE ?
              OR apellidos LIKE ?
              OR (nombre || ' ' || apellidos) LIKE ?
              OR email LIKE ?
              OR dni LIKE ?
              OR codigo_unico LIKE ?
            )
          ORDER BY ha_entrado ASC, nombre ASC
          LIMIT 25`,
    args: [Number(eventId), like, like, like, like, like, like],
  });
  return res.rows.map(mapAttendeeRow);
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
  const blockedBlacklist = [];

  const statements = [];
  if (replaceAll) {
    statements.push({ sql: 'DELETE FROM attendees WHERE event_id = ?', args: [eid] });
  }

  for (const row of rows) {
    const nombre = String(row.nombre ?? '').trim();
    const apellidos = String(row.apellidos ?? '').trim();
    const email = String(row.email ?? '').trim();
    const dni = String(row.dni ?? '').trim().toUpperCase();
    const telefono = String(row.telefono ?? '').trim();

    const blMatch = await findBlacklistMatchForEvent(eid, { email, telefono, dni });
    if (blMatch) {
      blockedBlacklist.push({
        nombre,
        apellidos,
        email,
        field_type: blMatch.field_type,
        reason: blMatch.reason,
      });
      continue;
    }

    const tipoEntrada = String(row.tipo_entrada ?? '').trim() || 'Familia';
    const etiquetasJson = JSON.stringify(normalizeTagsArray(row.etiquetas));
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

    const qrToken = signQrPayload(eid, codigoUnico, 1);

    statements.push({
      sql: `INSERT INTO attendees (event_id, nombre, apellidos, email, dni, telefono, tipo_entrada, etiquetas, codigo_unico, qr_token, ha_entrado, hora_entrada)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(event_id, codigo_unico) DO UPDATE SET
              nombre = excluded.nombre,
              apellidos = excluded.apellidos,
              email = excluded.email,
              dni = CASE WHEN excluded.dni != '' THEN excluded.dni ELSE attendees.dni END,
              telefono = CASE WHEN excluded.telefono != '' THEN excluded.telefono ELSE attendees.telefono END,
              tipo_entrada = excluded.tipo_entrada,
              etiquetas = CASE WHEN excluded.etiquetas != '[]' THEN excluded.etiquetas ELSE attendees.etiquetas END,
              qr_token = excluded.qr_token,
              ha_entrado = excluded.ha_entrado,
              hora_entrada = excluded.hora_entrada`,
      args: [
        eid,
        nombre,
        apellidos,
        email,
        dni,
        telefono,
        tipoEntrada,
        etiquetasJson,
        codigoUnico,
        qrToken,
        haEntrado,
        horaEntrada,
      ],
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
    processed: rows.length - blockedBlacklist.length,
    generatedCodes,
    inserted: replaceAll ? rows.length - blockedBlacklist.length : inserted,
    updated: replaceAll ? 0 : updated,
    blockedBlacklist,
    stats: await getStats(eid),
  };
}

export async function createAttendee(
  eventId,
  {
    nombre = '',
    apellidos = '',
    email = '',
    dni = '',
    telefono = '',
    tipo_entrada = '',
    etiquetas = [],
    codigo_unico = '',
    cantidad = 1,
  }
) {
  await ensureSchema();
  const db = getDb();
  const eid = Number(eventId);

  const cleanNombre = String(nombre).trim();
  const cleanApellidos = String(apellidos).trim();
  const cleanEmail = String(email).trim();
  const cleanDni = String(dni).trim().toUpperCase();
  const cleanTelefono = String(telefono).trim();
  const cleanTipo = String(tipo_entrada).trim() || 'Familia';
  const cleanTagsJson = JSON.stringify(normalizeTagsArray(etiquetas));
  const baseCode = String(codigo_unico).trim();
  const parsedQty = Number.parseInt(String(cantidad ?? '1'), 10);
  const qty = Number.isFinite(parsedQty) ? parsedQty : 1;

  if (!cleanNombre) {
    throw new Error('El campo Nombre es obligatorio.');
  }
  if (qty < 1 || qty > 200) {
    throw new Error('La cantidad de entradas debe estar entre 1 y 200.');
  }

  // Comprobar lista negra global y del evento antes de emitir entrada(s)
  const blMatch = await findBlacklistMatchForEvent(eid, {
    email: cleanEmail,
    telefono: cleanTelefono,
    dni: cleanDni,
  });
  if (blMatch) {
    throw new Error(
      `No se puede emitir entrada: ${blMatch.field_type.toUpperCase()} "${blMatch.value}" está en la lista negra` +
        (blMatch.reason ? ` (${blMatch.reason}).` : '.')
    );
  }

  const existingRes = await db.execute({
    sql: `SELECT UPPER(TRIM(codigo_unico)) AS code, nombre, apellidos FROM attendees WHERE event_id = ?`,
    args: [eid],
  });
  const usedCodes = new Set(existingRes.rows.map((r) => String(r.code || '')));
  const existingByUpper = new Map(
    existingRes.rows.map((r) => [String(r.code || ''), `${r.nombre || ''} ${r.apellidos || ''}`.trim()])
  );

  const codesToCreate = [];
  for (let i = 0; i < qty; i++) {
    let candidate;
    if (baseCode) {
      candidate = qty === 1 ? baseCode : `${baseCode}-${i + 1}`;
      const upper = candidate.toUpperCase();
      if (usedCodes.has(upper)) {
        const owner = existingByUpper.get(upper) || 'otro asistente';
        throw new Error(
          `Ya existe un asistente en este evento con el código "${candidate}" (${owner}).`
        );
      }
      usedCodes.add(upper);
    } else {
      candidate = generateUniqueCode(usedCodes);
    }
    codesToCreate.push(candidate);
  }

  const statements = codesToCreate.map((code) => ({
    sql: `INSERT INTO attendees (event_id, nombre, apellidos, email, dni, telefono, tipo_entrada, etiquetas, codigo_unico, qr_token, ha_entrado, hora_entrada)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'NO', '')`,
    args: [
      eid,
      cleanNombre,
      cleanApellidos,
      cleanEmail,
      cleanDni,
      cleanTelefono,
      cleanTipo,
      cleanTagsJson,
      code,
      signQrPayload(eid, code, 1),
    ],
  }));

  await db.batch(statements, 'write');

  const placeholders = codesToCreate.map(() => '?').join(', ');
  const [createdRes, stats] = await Promise.all([
    db.execute({
      sql: `SELECT ${ATTENDEE_SELECT_COLS}
            FROM attendees
            WHERE event_id = ? AND codigo_unico IN (${placeholders})
            ORDER BY id ASC`,
      args: [eid, ...codesToCreate],
    }),
    getStats(eid),
  ]);

  const createdAttendees = createdRes.rows.map(mapAttendeeRow);

  return {
    attendee: createdAttendees[0],
    attendees: createdAttendees,
    createdCount: createdAttendees.length,
    stats,
  };
}

async function logScanEvent(db, {
  eventId,
  attendeeId = null,
  codigoUnico = '',
  clientOpId = null,
  action,
  extraName = '',
  offline = false,
  deviceId = '',
  scannedAtTs = Date.now(),
}) {
  try {
    await db.execute({
      sql: `INSERT OR IGNORE INTO scan_logs (event_id, attendee_id, codigo_unico, client_op_id, action, extra_name, offline, device_id, scanned_at_ts)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        Number(eventId),
        attendeeId !== null ? Number(attendeeId) : null,
        String(codigoUnico || ''),
        clientOpId ? String(clientOpId) : null,
        String(action),
        String(extraName || ''),
        offline ? 1 : 0,
        String(deviceId || ''),
        Number(scannedAtTs || Date.now()),
      ],
    });
  } catch {
    // Non-blocking audit log
  }
}

export async function validateAndCheckIn(
  eventId,
  rawInput,
  {
    inspectOnly = false,
    deviceId = '',
    clientOpId = null,
    scannedAtTs = null,
    offline = false,
    antiPassbackMinutes = 0,
  } = {}
) {
  await ensureSchema();
  const db = getDb();
  const eid = Number(eventId);
  const nowTs = Number.isFinite(scannedAtTs) && scannedAtTs > 0 ? Number(scannedAtTs) : Date.now();

  const parsed = parseAndVerifyQrInput(rawInput, eid);

  if (!parsed.valid) {
    const status = parsed.signed ? 'INVALID_SIGNATURE' : 'NOT_FOUND';
    const [, stats] = await Promise.all([
      logScanEvent(db, {
        eventId: eid,
        codigoUnico: parsed.code || String(rawInput || '').slice(0, 40),
        clientOpId,
        action: status === 'INVALID_SIGNATURE' ? 'DENIED_INVALID_SIG' : 'DENIED_NOT_FOUND',
        offline,
        deviceId,
        scannedAtTs: nowTs,
      }),
      getStats(eid),
    ]);
    return {
      status,
      reason: parsed.reason,
      signed: parsed.signed,
      code: parsed.code || String(rawInput || '').trim(),
      stats,
    };
  }

  // Consultamos asistente, lista negra, franjas horarias y estadísticas EN PARALELO (1 solo viaje de red)
  const [foundRes, blacklistEntries, timeRules, currentStats] = await Promise.all([
    db.execute({
      sql: `SELECT ${ATTENDEE_SELECT_COLS}
            FROM attendees
            WHERE event_id = ? AND UPPER(TRIM(codigo_unico)) = UPPER(TRIM(?))`,
      args: [eid, parsed.code],
    }),
    listBlacklistEntries({ eventId: eid }),
    listTimeWindowRules(eid),
    getStats(eid),
  ]);

  if (foundRes.rows.length === 0) {
    await logScanEvent(db, {
      eventId: eid,
      codigoUnico: parsed.code,
      clientOpId,
      action: 'DENIED_NOT_FOUND',
      offline,
      deviceId,
      scannedAtTs: nowTs,
    });
    return {
      status: 'NOT_FOUND',
      signed: parsed.signed,
      code: parsed.code,
      stats: currentStats,
    };
  }

  const attendee = mapAttendeeRow(foundRes.rows[0]);

  // Modo consulta sin quemar la entrada
  if (inspectOnly) {
    await logScanEvent(db, {
      eventId: eid,
      attendeeId: attendee.id,
      codigoUnico: attendee.codigo_unico,
      clientOpId,
      action: 'INSPECT',
      offline,
      deviceId,
      scannedAtTs: nowTs,
    });
    return {
      status: 'INSPECT',
      signed: parsed.signed,
      code: attendee.codigo_unico,
      attendee,
      minutes_ago: computeMinutesAgo(attendee.entered_at_ts, nowTs),
      stats: currentStats,
    };
  }

  // Entrada anulada / revocada
  if (attendee.revoked) {
    await logScanEvent(db, {
      eventId: eid,
      attendeeId: attendee.id,
      codigoUnico: attendee.codigo_unico,
      clientOpId,
      action: 'DENIED_REVOKED',
      offline,
      deviceId,
      scannedAtTs: nowTs,
    });
    return {
      status: 'REVOKED',
      signed: parsed.signed,
      code: attendee.codigo_unico,
      attendee,
      stats: currentStats,
    };
  }

  // Verificación en memoria contra Lista Negra ya cargada en paralelo
  let blMatch = null;
  if (blacklistEntries.length > 0) {
    const normEmail = normalizeBlacklistValue('email', attendee.email);
    const normTel = normalizeBlacklistValue('telefono', attendee.telefono);
    const normDni = normalizeBlacklistValue('dni', attendee.dni);
    for (const entry of blacklistEntries) {
      if (
        (entry.field_type === 'email' && normEmail && entry.normalized_value === normEmail) ||
        (entry.field_type === 'telefono' && normTel && entry.normalized_value === normTel) ||
        (entry.field_type === 'dni' && normDni && entry.normalized_value === normDni)
      ) {
        blMatch = {
          id: entry.id,
          field_type: entry.field_type,
          value: entry.normalized_value,
          reason: entry.reason,
          scope: entry.event_id ? 'event' : 'global',
        };
        break;
      }
    }
  }
  if (blMatch) {
    await logScanEvent(db, {
      eventId: eid,
      attendeeId: attendee.id,
      codigoUnico: attendee.codigo_unico,
      clientOpId,
      action: 'DENIED_BLACKLIST',
      offline,
      deviceId,
      scannedAtTs: nowTs,
    });
    return {
      status: 'BLACKLISTED',
      signed: parsed.signed,
      code: attendee.codigo_unico,
      attendee,
      blacklist_match: blMatch,
      stats: currentStats,
    };
  }

  // Restricción por franja horaria según modalidad / tipo de entrada
  const matchedRule = resolveTimeWindowRuleForAttendee(timeRules, attendee.tipo_entrada);
  if (matchedRule) {
    const twCheck = evaluateTimeWindow(
      matchedRule.hora_inicio,
      matchedRule.hora_limite,
      getCurrentHHMM(new Date(nowTs))
    );
    if (!twCheck.allowed) {
      await logScanEvent(db, {
        eventId: eid,
        attendeeId: attendee.id,
        codigoUnico: attendee.codigo_unico,
        clientOpId,
        action: 'DENIED_TIME_WINDOW',
        offline,
        deviceId,
        scannedAtTs: nowTs,
      });
      return {
        status: 'OUT_OF_TIME_WINDOW',
        signed: parsed.signed,
        code: attendee.codigo_unico,
        attendee,
        time_window: twCheck,
        stats: currentStats,
      };
    }
  }

  // Control Anti-passback configurable (en minutos)
  const apMinutes = Number(antiPassbackMinutes || 0);
  if (apMinutes > 0 && attendee.last_scan_ts) {
    const windowMs = apMinutes * 60 * 1000;
    const elapsedMs = nowTs - attendee.last_scan_ts;
    if (elapsedMs >= 0 && elapsedMs < windowMs) {
      const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - elapsedMs) / 1000));
      await logScanEvent(db, {
        eventId: eid,
        attendeeId: attendee.id,
        codigoUnico: attendee.codigo_unico,
        clientOpId,
        action: 'DENIED_ANTIPASSBACK',
        offline,
        deviceId,
        scannedAtTs: nowTs,
      });
      return {
        status: 'ANTI_PASSBACK',
        signed: parsed.signed,
        code: attendee.codigo_unico,
        attendee,
        minutes_ago: computeMinutesAgo(attendee.entered_at_ts || attendee.last_scan_ts, nowTs),
        retry_after_seconds: retryAfterSeconds,
        anti_passback_minutes: apMinutes,
        stats: currentStats,
      };
    }
  }

  // Ya usada anteriormente (trazabilidad con hora exacta + hace X minutos)
  if (attendee.ha_entrado === 'SÍ') {
    await db.batch(
      [
        {
          sql: `UPDATE attendees SET last_scan_ts = ? WHERE id = ?`,
          args: [nowTs, attendee.id],
        },
        {
          sql: `INSERT OR IGNORE INTO scan_logs (event_id, attendee_id, codigo_unico, client_op_id, action, extra_name, offline, device_id, scanned_at_ts)
                VALUES (?, ?, ?, ?, 'DENIED_DUPLICATE', '', ?, ?, ?)`,
          args: [
            eid,
            attendee.id,
            attendee.codigo_unico,
            clientOpId ? String(clientOpId) : null,
            offline ? 1 : 0,
            String(deviceId || ''),
            nowTs,
          ],
        },
      ],
      'write'
    );
    return {
      status: 'ALREADY_USED',
      signed: parsed.signed,
      code: attendee.codigo_unico,
      attendee,
      minutes_ago: computeMinutesAgo(attendee.entered_at_ts, nowTs),
      stats: currentStats,
    };
  }

  // Marcar entrada válida + registrar log en UN solo batch atómico (1 solo viaje de red)
  const horaEntrada = getCurrentTimeHHMMSS(new Date(nowTs));
  const batchRes = await db.batch(
    [
      {
        sql: `UPDATE attendees
              SET ha_entrado = 'SÍ', hora_entrada = ?, entered_at_ts = ?, last_scan_ts = ?
              WHERE id = ? AND event_id = ? AND ha_entrado != 'SÍ'`,
        args: [horaEntrada, nowTs, nowTs, attendee.id, eid],
      },
      {
        sql: `INSERT OR IGNORE INTO scan_logs (event_id, attendee_id, codigo_unico, client_op_id, action, extra_name, offline, device_id, scanned_at_ts)
              VALUES (?, ?, ?, ?, 'ENTRY', '', ?, ?, ?)`,
        args: [
          eid,
          attendee.id,
          attendee.codigo_unico,
          clientOpId ? String(clientOpId) : null,
          offline ? 1 : 0,
          String(deviceId || ''),
          nowTs,
        ],
      },
    ],
    'write'
  );

  const updateRes = batchRes[0];

  if (updateRes.rowsAffected === 0) {
    // Condición de carrera: otro escáner acaba de validar exactamente en el mismo milisegundo
    const [latestRes, freshStats] = await Promise.all([
      db.execute({
        sql: `SELECT ${ATTENDEE_SELECT_COLS} FROM attendees WHERE id = ?`,
        args: [attendee.id],
      }),
      getStats(eid),
    ]);
    const latest = mapAttendeeRow(latestRes.rows[0]);
    return {
      status: 'ALREADY_USED',
      signed: parsed.signed,
      code: latest.codigo_unico,
      attendee: latest,
      minutes_ago: computeMinutesAgo(latest.entered_at_ts, nowTs),
      stats: freshStats,
    };
  }

  const updatedAttendee = {
    ...attendee,
    ha_entrado: 'SÍ',
    hora_entrada: horaEntrada,
    entered_at_ts: nowTs,
    last_scan_ts: nowTs,
  };

  const updatedStats = {
    total: currentStats.total,
    entered: currentStats.entered + 1,
    pending: Math.max(0, currentStats.pending - 1),
    revoked: currentStats.revoked,
  };

  return {
    status: 'ALLOWED',
    signed: parsed.signed,
    code: updatedAttendee.codigo_unico,
    attendee: updatedAttendee,
    minutes_ago: 0,
    stats: updatedStats,
  };
}

/** Anulación o restauración instantánea de una entrada concreta */
export async function setAttendeeRevoked(eventId, id, revoked = true, reason = '') {
  await ensureSchema();
  const db = getDb();
  const eid = Number(eventId);
  const attendeeId = Number(id);
  if (!Number.isInteger(attendeeId)) return null;

  const existingRes = await db.execute({
    sql: `SELECT id FROM attendees WHERE id = ? AND event_id = ? LIMIT 1`,
    args: [attendeeId, eid],
  });
  if (existingRes.rows.length === 0) return null;

  const isRevoked = Boolean(revoked);
  const revokedAt = isRevoked ? new Date().toISOString() : '';
  const cleanReason = isRevoked ? String(reason ?? '').trim().slice(0, 200) : '';

  await db.execute({
    sql: `UPDATE attendees
          SET revoked = ?, revoked_at = ?, revoked_reason = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ? AND event_id = ?`,
    args: [isRevoked ? 1 : 0, revokedAt, cleanReason, attendeeId, eid],
  });

  const [updatedRes, stats] = await Promise.all([
    db.execute({
      sql: `SELECT ${ATTENDEE_SELECT_COLS} FROM attendees WHERE id = ?`,
      args: [attendeeId],
    }),
    getStats(eid),
  ]);

  return {
    attendee: mapAttendeeRow(updatedRes.rows[0]),
    stats,
  };
}

/** Paquete completo para caché offline cifrada en el dispositivo de puerta */
export async function getOfflineEventBundle(event) {
  await ensureSchema();
  const [attendees, stats, blacklistEntries, timeWindowRules] = await Promise.all([
    getAllAttendees(event.id),
    getStats(event.id),
    listBlacklistEntries({ eventId: event.id }),
    listTimeWindowRules(event.id),
  ]);

  // Enviamos hashes SHA-256 de la lista negra para validar offline sin exponer PII en claro
  const blacklistHashes = blacklistEntries.map((e) => ({
    hash: hashBlacklistEntry(e.field_type, e.normalized_value),
    field_type: e.field_type,
    reason: e.reason,
  }));

  return {
    event: {
      id: event.id,
      slug: event.slug,
      titulo: event.titulo,
      fecha: event.fecha,
      ubicacion: event.ubicacion,
      anti_passback_minutes: event.anti_passback_minutes || 0,
    },
    publicKeyJwk: getPublicSigningJwk(),
    downloadedAt: Date.now(),
    stats,
    attendees,
    blacklistHashes,
    timeWindowRules,
  };
}

/** Sincronización idempotente de escaneos realizados en modo offline */
export async function syncOfflineOperations(event, operations = []) {
  await ensureSchema();
  const db = getDb();
  const eid = Number(event.id);

  const summary = {
    processed: 0,
    applied: 0,
    skippedDuplicates: 0,
    conflicts: [],
  };

  const sorted = [...operations].sort(
    (a, b) => Number(a.scanned_at_ts || 0) - Number(b.scanned_at_ts || 0)
  );

  for (const op of sorted) {
    summary.processed++;
    const clientOpId = String(op.client_op_id || '').trim();
    const codigoUnico = String(op.codigo_unico || '').trim().toUpperCase();
    const scannedAtTs = Number(op.scanned_at_ts) || Date.now();
    const deviceId = String(op.device_id || 'offline-device');

    if (!codigoUnico) continue;

    // Idempotencia por client_op_id
    if (clientOpId) {
      const seen = await db.execute({
        sql: `SELECT id FROM scan_logs WHERE client_op_id = ? LIMIT 1`,
        args: [clientOpId],
      });
      if (seen.rows.length > 0) {
        summary.skippedDuplicates++;
        continue;
      }
    }

    const foundRes = await db.execute({
      sql: `SELECT ${ATTENDEE_SELECT_COLS}
            FROM attendees
            WHERE event_id = ? AND UPPER(TRIM(codigo_unico)) = ?`,
      args: [eid, codigoUnico],
    });

    if (foundRes.rows.length === 0) {
      summary.conflicts.push({
        codigo_unico: codigoUnico,
        reason: 'NOT_FOUND',
        message: `El código ${codigoUnico} ya no existe en la lista del servidor.`,
      });
      continue;
    }

    const att = mapAttendeeRow(foundRes.rows[0]);

    if (att.revoked) {
      await logScanEvent(db, {
        eventId: eid,
        attendeeId: att.id,
        codigoUnico: att.codigo_unico,
        clientOpId,
        action: 'DENIED_REVOKED',
        offline: true,
        deviceId,
        scannedAtTs,
      });
      summary.conflicts.push({
        codigo_unico: att.codigo_unico,
        attendee: `${att.nombre} ${att.apellidos}`.trim(),
        reason: 'REVOKED',
        message: 'La entrada fue anulada en el servidor mientras el lector estaba offline.',
      });
      continue;
    }

    const blMatch = await findBlacklistMatchForEvent(eid, {
      email: att.email,
      telefono: att.telefono,
      dni: att.dni,
    });
    if (blMatch) {
      await logScanEvent(db, {
        eventId: eid,
        attendeeId: att.id,
        codigoUnico: att.codigo_unico,
        clientOpId,
        action: 'DENIED_BLACKLIST',
        offline: true,
        deviceId,
        scannedAtTs,
      });
      summary.conflicts.push({
        codigo_unico: att.codigo_unico,
        attendee: `${att.nombre} ${att.apellidos}`.trim(),
        reason: 'BLACKLISTED',
        message: `El asistente fue bloqueado en lista negra (${blMatch.field_type}) mientras el lector estaba offline.`,
      });
      continue;
    }

    const horaOffline = getCurrentTimeHHMMSS(new Date(scannedAtTs));

    if (att.ha_entrado === 'SÍ') {
      // Conflicto de doble entrada entre dispositivos: gana la primera hora cronológica
      if (att.entered_at_ts && scannedAtTs < att.entered_at_ts) {
        await db.execute({
          sql: `UPDATE attendees SET hora_entrada = ?, entered_at_ts = ?, last_scan_ts = MAX(COALESCE(last_scan_ts, 0), ?) WHERE id = ?`,
          args: [horaOffline, scannedAtTs, scannedAtTs, att.id],
        });
      }
      await logScanEvent(db, {
        eventId: eid,
        attendeeId: att.id,
        codigoUnico: att.codigo_unico,
        clientOpId,
        action: 'DENIED_DUPLICATE',
        offline: true,
        deviceId,
        scannedAtTs,
      });
      summary.conflicts.push({
        codigo_unico: att.codigo_unico,
        attendee: `${att.nombre} ${att.apellidos}`.trim(),
        reason: 'DUPLICATE_CONFLICT',
        message: `Entrada validada en otro dispositivo a las ${att.hora_entrada} y también offline a las ${horaOffline}.`,
      });
      continue;
    }

    await db.execute({
      sql: `UPDATE attendees
            SET ha_entrado = 'SÍ', hora_entrada = ?, entered_at_ts = ?, last_scan_ts = ?
            WHERE id = ? AND event_id = ?`,
      args: [horaOffline, scannedAtTs, scannedAtTs, att.id, eid],
    });

    await logScanEvent(db, {
      eventId: eid,
      attendeeId: att.id,
      codigoUnico: att.codigo_unico,
      clientOpId,
      action: 'ENTRY',
      offline: true,
      deviceId,
      scannedAtTs,
    });

    summary.applied++;
  }

  return {
    ok: true,
    summary,
    stats: await getStats(eid),
  };
}

export async function toggleAttendeeStatus(eventId, id, forceStatus = null) {
  await ensureSchema();
  const db = getDb();
  const eid = Number(eventId);
  const attendeeId = Number(id);

  if (!Number.isInteger(attendeeId)) {
    return null;
  }

  const existingRes = await db.execute({
    sql: `SELECT ${ATTENDEE_SELECT_COLS} FROM attendees WHERE id = ? AND event_id = ?`,
    args: [attendeeId, eid],
  });

  if (existingRes.rows.length === 0) {
    return null;
  }

  const existing = mapAttendeeRow(existingRes.rows[0]);
  const normalizedForce =
    forceStatus === 'NO' || forceStatus === 'SÍ' ? forceStatus : null;
  const currentlyEntered = existing.ha_entrado === 'SÍ';
  const nextStatus = normalizedForce || (currentlyEntered ? 'NO' : 'SÍ');
  const markAsEntered = nextStatus === 'SÍ';
  const nowTs = Date.now();
  const nextHora = markAsEntered
    ? existing.hora_entrada || getCurrentTimeHHMMSS(new Date(nowTs))
    : '';
  const nextTs = markAsEntered ? existing.entered_at_ts || nowTs : null;

  await db.execute({
    sql: `UPDATE attendees
          SET ha_entrado = ?, hora_entrada = ?, entered_at_ts = ?, last_scan_ts = ?
          WHERE id = ? AND event_id = ?`,
    args: [nextStatus, nextHora, nextTs, nextTs, attendeeId, eid],
  });

  const [updatedRes, stats] = await Promise.all([
    db.execute({
      sql: `SELECT ${ATTENDEE_SELECT_COLS} FROM attendees WHERE id = ?`,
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
  await db.batch(
    [
      { sql: 'DELETE FROM scan_logs WHERE event_id = ?', args: [eid] },
      { sql: 'DELETE FROM attendee_extras WHERE event_id = ?', args: [eid] },
      { sql: 'DELETE FROM multiday_checkins WHERE event_id = ?', args: [eid] },
      { sql: 'DELETE FROM attendees WHERE event_id = ?', args: [eid] },
    ],
    'write'
  );
  return { stats: await getStats(eid) };
}

// --- USUARIOS ASISTENTES, PORTAL DE ENTRADAS, RGPD Y RESTABLECIMIENTO DE CONTRASEÑA ---

export async function findUserByEmail(rawEmail) {
  await ensureSchema();
  const db = getDb();
  const email = normalizeEmail(rawEmail);
  if (!email) return null;

  const res = await db.execute({
    sql: `SELECT id, email, password_hash, display_name, email_verified, privacy_accepted_at, consent_version, age_confirmed, created_at
          FROM users WHERE LOWER(email) = ? LIMIT 1`,
    args: [email],
  });
  const row = res.rows[0];
  if (!row) return null;
  return {
    id: Number(row.id),
    email: String(row.email),
    password_hash: String(row.password_hash),
    display_name: String(row.display_name ?? ''),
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
    sql: `SELECT id, email, display_name, email_verified, privacy_accepted_at, consent_version, age_confirmed, created_at
          FROM users WHERE id = ? LIMIT 1`,
    args: [uid],
  });
  const row = res.rows[0];
  if (!row) return null;
  return {
    id: Number(row.id),
    email: String(row.email),
    display_name: String(row.display_name ?? ''),
    email_verified: Number(row.email_verified) === 1,
    privacy_accepted_at: String(row.privacy_accepted_at ?? ''),
    consent_version: String(row.consent_version ?? ''),
    age_confirmed: Number(row.age_confirmed) === 1,
    created_at: String(row.created_at ?? ''),
  };
}

export async function updateUserProfile(userId, { displayName = '' } = {}) {
  await ensureSchema();
  const db = getDb();
  const uid = Number(userId);
  if (!Number.isInteger(uid)) {
    throw new Error('Usuario no válido.');
  }
  const cleanName = String(displayName ?? '').trim().slice(0, 80);
  await db.execute({
    sql: `UPDATE users SET display_name = ? WHERE id = ?`,
    args: [cleanName, uid],
  });
  return findUserById(uid);
}

export async function changeUserPassword(userId, currentPassword, newPassword) {
  await ensureSchema();
  const db = getDb();
  const uid = Number(userId);
  if (!Number.isInteger(uid)) {
    throw new Error('Usuario no válido.');
  }
  const curr = String(currentPassword ?? '');
  const next = String(newPassword ?? '');
  if (!curr) {
    throw new Error('Debes introducir tu contraseña actual.');
  }
  if (next.length < 6) {
    throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
  }
  if (curr === next) {
    throw new Error('La nueva contraseña debe ser diferente a la actual.');
  }

  const res = await db.execute({
    sql: `SELECT id, email, password_hash FROM users WHERE id = ? LIMIT 1`,
    args: [uid],
  });
  const row = res.rows[0];
  if (!row) {
    throw new Error('Cuenta de usuario no encontrada.');
  }
  if (!verifyUserPassword(curr, String(row.password_hash ?? ''))) {
    throw new Error('La contraseña actual no es correcta.');
  }

  const newHash = hashUserPassword(next);
  await db.execute({
    sql: `UPDATE users SET password_hash = ? WHERE id = ?`,
    args: [newHash, uid],
  });
  return { ok: true, email: String(row.email) };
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
      sql: `DELETE FROM waitlist_entries WHERE LOWER(TRIM(email)) = ?`,
      args: [email],
    });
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
      nombre_visible: user.display_name || null,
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

export async function adminRegenerateUserPassword(rawEmail, rawCustomPassword = '') {
  await ensureSchema();
  const db = getDb();
  const email = normalizeEmail(rawEmail);

  if (!isValidEmail(email)) {
    throw new Error('Introduce un correo electrónico válido.');
  }

  const user = await findUserByEmail(email);
  if (!user) {
    throw new Error(
      `El correo "${email}" todavía no tiene cuenta creada en la web. Puede registrarse directamente con su correo y elegir su contraseña.`
    );
  }

  const custom = String(rawCustomPassword ?? '').trim();
  let newPassword = custom;
  if (custom) {
    if (custom.length < 6) {
      throw new Error('La nueva contraseña debe tener al menos 6 caracteres.');
    }
  } else {
    const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = crypto.randomBytes(8);
    let suffix = '';
    for (let i = 0; i < 8; i++) {
      suffix += alphabet[bytes[i] % alphabet.length];
    }
    newPassword = `Qr-${suffix}`;
  }

  const newHash = hashUserPassword(newPassword);
  await db.batch(
    [
      {
        sql: `UPDATE users SET password_hash = ? WHERE id = ?`,
        args: [newHash, user.id],
      },
      {
        sql: `UPDATE password_reset_tokens SET used = 1 WHERE user_id = ? AND used = 0`,
        args: [user.id],
      },
    ],
    'write'
  );

  return {
    id: user.id,
    email: user.email,
    newPassword,
  };
}

export async function listRegisteredUsers(search = '') {
  await ensureSchema();
  const db = getDb();
  const q = String(search ?? '').trim().toLowerCase();

  let res;
  if (q) {
    res = await db.execute({
      sql: `
        SELECT
          u.id,
          u.email,
          u.email_verified,
          u.created_at,
          (SELECT COUNT(*) FROM attendees a WHERE LOWER(TRIM(a.email)) = LOWER(u.email)) AS tickets_count
        FROM users u
        WHERE LOWER(u.email) LIKE ?
        ORDER BY u.id DESC
        LIMIT 200
      `,
      args: [`%${q}%`],
    });
  } else {
    res = await db.execute(`
      SELECT
        u.id,
        u.email,
        u.email_verified,
        u.created_at,
        (SELECT COUNT(*) FROM attendees a WHERE LOWER(TRIM(a.email)) = LOWER(u.email)) AS tickets_count
      FROM users u
      ORDER BY u.id DESC
      LIMIT 200
    `);
  }

  return res.rows.map((r) => ({
    id: Number(r.id),
    email: String(r.email ?? ''),
    email_verified: Number(r.email_verified) === 1,
    created_at: String(r.created_at ?? ''),
    tickets_count: Number(r.tickets_count ?? 0),
  }));
}

export async function adminVerifyUserEmail(userId) {
  await ensureSchema();
  const db = getDb();
  const uid = Number(userId);
  if (!Number.isInteger(uid) || uid < 1) return null;

  const user = await findUserById(uid);
  if (!user) return null;

  await db.batch(
    [
      { sql: `UPDATE users SET email_verified = 1 WHERE id = ?`, args: [uid] },
      { sql: `UPDATE email_verification_tokens SET used = 1 WHERE user_id = ? AND used = 0`, args: [uid] },
    ],
    'write'
  );

  const countRes = await db.execute({
    sql: `SELECT COUNT(*) AS cnt FROM attendees WHERE LOWER(TRIM(email)) = LOWER(?)`,
    args: [user.email],
  });

  return {
    id: user.id,
    email: user.email,
    email_verified: true,
    created_at: user.created_at,
    tickets_count: Number(countRes.rows[0]?.cnt ?? 0),
  };
}

function generateAutoBulkPassword(prefix = 'Qr-') {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let suffix = '';
  for (let i = 0; i < 8; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `${prefix}${suffix}`;
}

export async function bulkImportMasterUsers(
  rows,
  { updateExistingPassword = false, allowManagers = true } = {}
) {
  await ensureSchema();
  const db = getDb();
  const adminCreds = await getAdminCredentials();
  const reservedAdminLower = adminCreds.username.toLowerCase();
  const acceptedAt = new Date().toISOString();
  // Por seguridad, solo el administrador principal puede sobreescribir contraseñas de usuarios ya existentes
  const canUpdateExisting = Boolean(allowManagers && updateExistingPassword);

  const summary = {
    processed: 0,
    createdUsers: 0,
    createdManagers: 0,
    updated: 0,
    skipped: [],
    errors: [],
    credentials: [],
  };

  for (const row of rows) {
    summary.processed++;
    const rawId = String(row.identifier ?? '').trim();
    const rawTipo = String(row.tipo ?? '')
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    if (!rawId) {
      summary.errors.push({ row: row.rowNumber, identifier: '', reason: 'Falta Usuario_o_Email.' });
      continue;
    }

    const isExplicitManager = ['organizador', 'gestor', 'manager', 'puerta', 'admin_org'].includes(
      rawTipo
    );
    const isExplicitUser = ['usuario', 'asistente', 'basico', 'user', 'cliente'].includes(rawTipo);

    if (!allowManagers && isExplicitManager) {
      summary.errors.push({
        row: row.rowNumber,
        identifier: rawId,
        reason:
          'Solo el administrador principal puede crear cuentas de organizador. Usa esta plantilla para crear usuarios asistentes con correo electrónico.',
      });
      continue;
    }

    const targetKind = !allowManagers
      ? 'user'
      : isExplicitManager
        ? 'manager'
        : isExplicitUser
          ? 'user'
          : rawId.includes('@')
            ? 'user'
            : 'manager';

    let finalPass = String(row.password ?? '').trim();
    let autoGenerated = false;
    if (!finalPass) {
      finalPass = generateAutoBulkPassword(targetKind === 'manager' ? 'Org-' : 'Qr-');
      autoGenerated = true;
    } else if (finalPass.length < 6) {
      summary.errors.push({
        row: row.rowNumber,
        identifier: rawId,
        reason: 'La contraseña debe tener al menos 6 caracteres.',
      });
      continue;
    }

    if (targetKind === 'user') {
      const email = normalizeEmail(rawId);
      if (!isValidEmail(email)) {
        summary.errors.push({
          row: row.rowNumber,
          identifier: rawId,
          reason: 'Para crear un Usuario asistente debes indicar un correo electrónico válido.',
        });
        continue;
      }

      const displayName = String(row.nombre ?? '').trim().slice(0, 80);
      const existing = await findUserByEmail(email);
      if (existing) {
        if (canUpdateExisting) {
          const newHash = hashUserPassword(finalPass);
          if (displayName) {
            await db.execute({
              sql: `UPDATE users SET password_hash = ?, display_name = ?, email_verified = 1 WHERE id = ?`,
              args: [newHash, displayName, existing.id],
            });
          } else {
            await db.execute({
              sql: `UPDATE users SET password_hash = ?, email_verified = 1 WHERE id = ?`,
              args: [newHash, existing.id],
            });
          }
          summary.updated++;
          summary.credentials.push({
            tipo: 'Usuario',
            identifier: email,
            password: finalPass,
            displayName: displayName || existing.display_name || undefined,
            action: 'updated',
            autoGenerated,
          });
        } else {
          summary.skipped.push({
            row: row.rowNumber,
            identifier: email,
            reason: 'Ya existe una cuenta de usuario con este correo.',
          });
        }
        continue;
      }

      const hash = hashUserPassword(finalPass);
      await db.execute({
        sql: `INSERT INTO users (email, password_hash, display_name, email_verified, privacy_accepted_at, consent_version, age_confirmed)
              VALUES (?, ?, ?, 1, ?, ?, 1)`,
        args: [email, hash, displayName, acceptedAt, CURRENT_CONSENT_VERSION],
      });
      summary.createdUsers++;
      summary.credentials.push({
        tipo: 'Usuario',
        identifier: email,
        password: finalPass,
        displayName: displayName || undefined,
        action: 'created',
        autoGenerated,
      });
    } else {
      const username = normalizeUsername(rawId);
      if (username.length < 3 || username.length > 32) {
        summary.errors.push({
          row: row.rowNumber,
          identifier: rawId,
          reason: 'El usuario de organizador debe tener entre 3 y 32 caracteres válidos.',
        });
        continue;
      }
      if (username === reservedAdminLower || username === getAppUsername().toLowerCase()) {
        summary.errors.push({
          row: row.rowNumber,
          identifier: rawId,
          reason: `El usuario "${username}" está reservado para el administrador maestro.`,
        });
        continue;
      }

      const contactEmail = normalizeEmail(row.email_contacto || '');
      if (contactEmail && !isValidEmail(contactEmail)) {
        summary.errors.push({
          row: row.rowNumber,
          identifier: rawId,
          reason: `Email_Contacto "${row.email_contacto}" no tiene formato válido.`,
        });
        continue;
      }

      const existingMgr = await findManagerAuthByUsername(username);
      if (existingMgr) {
        if (updateExistingPassword) {
          const newHash = hashUserPassword(finalPass);
          await db.execute({
            sql: `UPDATE managers SET password_hash = ?, token_version = token_version + 1 WHERE id = ?`,
            args: [newHash, existingMgr.id],
          });
          summary.updated++;
          summary.credentials.push({
            tipo: 'Organizador',
            identifier: username,
            password: finalPass,
            action: 'updated',
            autoGenerated,
          });
        } else {
          summary.skipped.push({
            row: row.rowNumber,
            identifier: username,
            reason: 'Ya existe un organizador con este usuario.',
          });
        }
        continue;
      }

      const displayName = String(row.nombre ?? '').trim() || username;
      const maxEvents = Math.max(0, Number.parseInt(String(row.limite_eventos ?? '0'), 10) || 0);
      const rawCad = String(row.caducidad ?? '').trim();
      const expiresAt = /^\d{4}-\d{2}-\d{2}$/.test(rawCad) ? rawCad : '';
      const hash = hashUserPassword(finalPass);

      await db.execute({
        sql: `INSERT INTO managers (username, display_name, email, password_hash, active, token_version, must_change_password, max_events, expires_at)
              VALUES (?, ?, ?, ?, 1, 1, 0, ?, ?)`,
        args: [username, displayName, contactEmail, hash, maxEvents, expiresAt],
      });
      summary.createdManagers++;
      summary.credentials.push({
        tipo: 'Organizador',
        identifier: username,
        password: finalPass,
        action: 'created',
        autoGenerated,
      });
    }
  }

  return summary;
}

// --- MODO STANDBY / MANTENIMIENTO TEMPORAL (ADMIN MAESTRO SIEMPRE EXENTO) ---

export const DEFAULT_STANDBY_MESSAGE =
  'Estamos realizando tareas de mantenimiento y mejoras en la aplicación. Volveremos en breve.';

export const DEFAULT_STANDBY_FEATURES = {
  user_portal: true,
  user_registration: true,
  organizer_panel: true,
  door_scanner: true,
  ticket_printing: true,
  password_resets: true,
};

let standbyCache = null;
let standbyCacheAt = 0;
const STANDBY_CACHE_TTL_MS = 2000;

function normalizeStandbyFeatures(raw) {
  let obj = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      obj = {};
    }
  }
  const source = obj && typeof obj === 'object' ? obj : {};
  const result = {};
  for (const key of Object.keys(DEFAULT_STANDBY_FEATURES)) {
    result[key] =
      source[key] === undefined ? DEFAULT_STANDBY_FEATURES[key] : Boolean(source[key]);
  }
  return result;
}

function normalizeStringList(raw, mode = 'lower') {
  let list = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      list = [];
    }
  }
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const clean =
      mode === 'username'
        ? normalizeUsername(item)
        : mode === 'email'
          ? normalizeEmail(item)
          : String(item ?? '').trim().toLowerCase();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

export async function getStandbySettings(forceFresh = false) {
  if (!forceFresh && standbyCache && Date.now() - standbyCacheAt < STANDBY_CACHE_TTL_MS) {
    return standbyCache;
  }
  await ensureSchema();
  const db = getDb();
  const res = await db.execute(
    `SELECT enabled, message, disabled_features, exempt_managers, exempt_users, updated_at
     FROM standby_settings WHERE id = 1 LIMIT 1`
  );
  const row = res.rows[0];
  const parsed = {
    enabled: Number(row?.enabled ?? 0) === 1,
    message: String(row?.message ?? '').trim() || DEFAULT_STANDBY_MESSAGE,
    disabled_features: normalizeStandbyFeatures(row?.disabled_features),
    exempt_managers: normalizeStringList(row?.exempt_managers, 'username'),
    exempt_users: normalizeStringList(row?.exempt_users, 'email'),
    updated_at: String(row?.updated_at ?? ''),
  };
  standbyCache = parsed;
  standbyCacheAt = Date.now();
  return parsed;
}

export async function updateStandbySettings({
  enabled,
  message,
  disabled_features,
  exempt_managers,
  exempt_users,
} = {}) {
  await ensureSchema();
  const db = getDb();
  const current = await getStandbySettings(true);

  const nextEnabled = enabled === undefined ? current.enabled : Boolean(enabled);
  const nextMessage =
    message === undefined
      ? current.message
      : String(message ?? '').trim() || DEFAULT_STANDBY_MESSAGE;
  const nextFeatures =
    disabled_features === undefined
      ? current.disabled_features
      : normalizeStandbyFeatures({ ...current.disabled_features, ...disabled_features });
  const nextExemptManagers =
    exempt_managers === undefined
      ? current.exempt_managers
      : normalizeStringList(exempt_managers, 'username');
  const nextExemptUsers =
    exempt_users === undefined
      ? current.exempt_users
      : normalizeStringList(exempt_users, 'email');

  await db.execute({
    sql: `INSERT INTO standby_settings (id, enabled, message, disabled_features, exempt_managers, exempt_users, updated_at)
          VALUES (1, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(id) DO UPDATE SET
            enabled = excluded.enabled,
            message = excluded.message,
            disabled_features = excluded.disabled_features,
            exempt_managers = excluded.exempt_managers,
            exempt_users = excluded.exempt_users,
            updated_at = CURRENT_TIMESTAMP`,
    args: [
      nextEnabled ? 1 : 0,
      nextMessage,
      JSON.stringify(nextFeatures),
      JSON.stringify(nextExemptManagers),
      JSON.stringify(nextExemptUsers),
    ],
  });

  standbyCache = null;
  return getStandbySettings(true);
}

export async function getUserTicketsByEmail(rawEmail, isVerified = true) {
  await ensureSchema();
  const db = getDb();
  const email = normalizeEmail(rawEmail);
  const today = getTodayIsoDate();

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

  const [globalLogo, adminCreds, res] = await Promise.all([
    getGlobalBrandLogo(),
    getAdminCredentials(),
    db.execute({
      sql: `
        SELECT
          a.id,
          a.event_id,
          a.nombre,
          a.apellidos,
          a.email,
          a.dni,
          a.telefono,
          a.tipo_entrada,
          a.etiquetas,
          a.codigo_unico,
          a.qr_token,
          a.ha_entrado,
          a.hora_entrada,
          a.revoked,
          a.revoked_reason,
          e.slug AS event_slug,
          e.titulo AS event_titulo,
          e.fecha AS event_fecha,
          e.event_date AS event_date,
          e.ubicacion AS event_ubicacion,
          e.code_format AS event_code_format,
          e.logo_data_url AS event_logo_data_url,
          e.owner_manager_id AS event_owner_manager_id,
          m.username AS owner_username,
          m.display_name AS owner_display_name,
          m.logo_data_url AS manager_logo_data_url
        FROM attendees a
        INNER JOIN events e ON e.id = a.event_id
        LEFT JOIN managers m ON m.id = e.owner_manager_id
        WHERE LOWER(TRIM(a.email)) = ?
        ORDER BY a.id ASC
      `,
      args: [email],
    }),
  ]);

  const upcoming = [];
  const expired = [];
  let enteredCount = 0;
  let pureExpiredCount = 0;

  // Cargar franjas horarias para los eventos presentes en las entradas del usuario
  const eventIds = [...new Set(res.rows.map((r) => Number(r.event_id)))];
  const rulesByEvent = new Map();
  for (const eid of eventIds) {
    rulesByEvent.set(eid, await listTimeWindowRules(eid));
  }

  for (const row of res.rows) {
    const haEntrado = normalizeHaEntrado(row.ha_entrado);
    const isRevoked = Number(row.revoked ?? 0) === 1;
    const resolvedDate = resolveEventIsoDate(row.event_date, row.event_fecha);
    const isExpired = Boolean(resolvedDate && resolvedDate < today);
    const isToday = Boolean(resolvedDate && resolvedDate === today);

    if (haEntrado === 'SÍ') {
      enteredCount++;
    } else if (isExpired) {
      pureExpiredCount++;
    }

    const lifecycleStatus = isRevoked
      ? 'REVOKED'
      : haEntrado === 'SÍ'
        ? 'USED'
        : isExpired
          ? 'EXPIRED'
          : 'ACTIVE';

    const eventId = Number(row.event_id);
    const codigoUnico = String(row.codigo_unico ?? '');
    const qrToken = signQrPayload(eventId, codigoUnico, 2);
    const tipoEntrada = String(row.tipo_entrada ?? '') || 'Familia';
    const matchedTw = resolveTimeWindowRuleForAttendee(rulesByEvent.get(eventId) || [], tipoEntrada);

    const ticket = {
      id: Number(row.id),
      event_id: eventId,
      nombre: String(row.nombre ?? ''),
      apellidos: String(row.apellidos ?? ''),
      email: String(row.email ?? ''),
      dni: String(row.dni ?? ''),
      telefono: String(row.telefono ?? ''),
      tipo_entrada: tipoEntrada,
      etiquetas: normalizeTagsArray(row.etiquetas),
      codigo_unico: codigoUnico,
      qr_token: qrToken,
      ha_entrado: haEntrado,
      hora_entrada: String(row.hora_entrada ?? ''),
      revoked: isRevoked,
      revoked_reason: String(row.revoked_reason ?? ''),
      time_window: matchedTw
        ? { hora_inicio: matchedTw.hora_inicio, hora_limite: matchedTw.hora_limite }
        : null,
      is_expired: isExpired,
      is_today: isToday,
      lifecycle_status: lifecycleStatus,
      event: {
        id: eventId,
        slug: String(row.event_slug ?? ''),
        titulo: String(row.event_titulo ?? ''),
        fecha: String(row.event_fecha ?? ''),
        event_date: String(row.event_date ?? ''),
        resolved_date: resolvedDate,
        ubicacion: String(row.event_ubicacion ?? ''),
        code_format: normalizeCodeFormat(row.event_code_format),
        organizer_username:
          row.event_owner_manager_id !== null && row.event_owner_manager_id !== undefined
            ? String(row.owner_username ?? '')
            : adminCreds.username,
        organizer_name:
          row.event_owner_manager_id !== null && row.event_owner_manager_id !== undefined
            ? String(row.owner_display_name ?? '').trim() || String(row.owner_username ?? '')
            : adminCreds.username,
        logo_url:
          String(row.event_logo_data_url ?? '') ||
          String(row.manager_logo_data_url ?? '') ||
          globalLogo ||
          '',
      },
    };

    // Las entradas usadas, expiradas o anuladas pasan automáticamente al final (sección archivo)
    if (lifecycleStatus === 'ACTIVE') {
      upcoming.push(ticket);
    } else {
      expired.push(ticket);
    }
  }

  upcoming.sort((a, b) => {
    const da = a.event.resolved_date || '9999-12-31';
    const dbDate = b.event.resolved_date || '9999-12-31';
    if (da !== dbDate) return da.localeCompare(dbDate);
    return a.id - b.id;
  });

  expired.sort((a, b) => {
    // Primero las usadas recientemente, luego expiradas y anuladas, ordenadas de más reciente a más antigua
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
      expired: pureExpiredCount,
      entered: enteredCount,
      archived: expired.length,
    },
  };
}

export async function getUserSingleTicket(rawEmail, attendeeId) {
  await ensureSchema();
  const db = getDb();
  const email = normalizeEmail(rawEmail);
  const aid = Number(attendeeId);
  if (!Number.isInteger(aid)) return null;

  const [globalLogo, adminCreds, res] = await Promise.all([
    getGlobalBrandLogo(),
    getAdminCredentials(),
    db.execute({
      sql: `
        SELECT
          a.id,
          a.event_id,
          a.nombre,
          a.apellidos,
          a.email,
          a.tipo_entrada,
          a.etiquetas,
          a.codigo_unico,
          a.qr_token,
          a.ha_entrado,
          a.hora_entrada,
          a.revoked,
          a.revoked_reason,
          e.slug AS event_slug,
          e.titulo AS event_titulo,
          e.fecha AS event_fecha,
          e.event_date AS event_date,
          e.ubicacion AS event_ubicacion,
          e.code_format AS event_code_format,
          e.logo_data_url AS event_logo_data_url,
          e.owner_manager_id AS event_owner_manager_id,
          m.username AS owner_username,
          m.display_name AS owner_display_name,
          m.logo_data_url AS manager_logo_data_url
        FROM attendees a
        INNER JOIN events e ON e.id = a.event_id
        LEFT JOIN managers m ON m.id = e.owner_manager_id
        WHERE a.id = ? AND LOWER(TRIM(a.email)) = ?
        LIMIT 1
      `,
      args: [aid, email],
    }),
  ]);

  const row = res.rows[0];
  if (!row) return null;

  const eventId = Number(row.event_id);
  const codigoUnico = String(row.codigo_unico ?? '');
  const qrToken = signQrPayload(eventId, codigoUnico, 2);
  const tipoEntrada = String(row.tipo_entrada ?? '') || 'Familia';
  const today = getTodayIsoDate();
  const resolvedDate = resolveEventIsoDate(row.event_date, row.event_fecha);
  const isExpired = Boolean(resolvedDate && resolvedDate < today);
  const isToday = Boolean(resolvedDate && resolvedDate === today);
  const rules = await listTimeWindowRules(eventId);
  const matchedTw = resolveTimeWindowRuleForAttendee(rules, tipoEntrada);

  return {
    id: Number(row.id),
    event_id: eventId,
    nombre: String(row.nombre ?? ''),
    apellidos: String(row.apellidos ?? ''),
    email: String(row.email ?? ''),
    tipo_entrada: tipoEntrada,
    etiquetas: normalizeTagsArray(row.etiquetas),
    codigo_unico: codigoUnico,
    qr_token: qrToken,
    ha_entrado: normalizeHaEntrado(row.ha_entrado),
    hora_entrada: String(row.hora_entrada ?? ''),
    revoked: Number(row.revoked ?? 0) === 1,
    revoked_reason: String(row.revoked_reason ?? ''),
    is_expired: isExpired,
    is_today: isToday,
    time_window: matchedTw
      ? { hora_inicio: matchedTw.hora_inicio, hora_limite: matchedTw.hora_limite }
      : null,
    event: {
      id: eventId,
      slug: String(row.event_slug ?? ''),
      titulo: String(row.event_titulo ?? ''),
      fecha: String(row.event_fecha ?? ''),
      event_date: String(row.event_date ?? ''),
      resolved_date: resolvedDate,
      ubicacion: String(row.event_ubicacion ?? ''),
      code_format: normalizeCodeFormat(row.event_code_format),
      organizer_username:
        row.event_owner_manager_id !== null && row.event_owner_manager_id !== undefined
          ? String(row.owner_username ?? '')
          : adminCreds.username,
      organizer_name:
        row.event_owner_manager_id !== null && row.event_owner_manager_id !== undefined
          ? String(row.owner_display_name ?? '').trim() || String(row.owner_username ?? '')
          : adminCreds.username,
      logo_url:
        String(row.event_logo_data_url ?? '') ||
        String(row.manager_logo_data_url ?? '') ||
        globalLogo ||
        '',
    },
  };
}

// --- REGISTRO DE ACTIVIDAD, ERRORES Y REPORTES (ORGANIZADORES Y USUARIOS BÁSICOS) ---

const SENSITIVE_META_KEY_RE = /pass|pwd|clave|secret|token|hash|cookie|auth|credential/i;

function sanitizeActivityMetadata(raw, depth = 0) {
  if (depth > 3 || raw === null || raw === undefined) return undefined;
  if (typeof raw === 'string') return raw.slice(0, 300);
  if (typeof raw === 'number' || typeof raw === 'boolean') return raw;
  if (Array.isArray(raw)) {
    return raw.slice(0, 40).map((item) => sanitizeActivityMetadata(item, depth + 1));
  }
  if (typeof raw === 'object') {
    const clean = {};
    for (const [k, v] of Object.entries(raw)) {
      if (SENSITIVE_META_KEY_RE.test(k)) continue;
      const sanitizedVal = sanitizeActivityMetadata(v, depth + 1);
      if (sanitizedVal !== undefined) clean[k] = sanitizedVal;
    }
    return clean;
  }
  return undefined;
}

export async function logActivity({
  actorRole = 'system',
  actorId = null,
  actorIdentifier = '',
  targetType = '',
  targetId = null,
  targetIdentifier = '',
  category = 'ACTION',
  action = 'UNKNOWN',
  level = 'INFO',
  summary = '',
  metadata = {},
} = {}) {
  try {
    await ensureSchema();
    const db = getDb();
    const cleanMeta = sanitizeActivityMetadata(metadata) || {};
    const cleanSummary = String(summary || action).slice(0, 500);
    const normActorId = Number.isInteger(Number(actorId)) && actorId !== null ? Number(actorId) : null;
    const normTargetId =
      Number.isInteger(Number(targetId)) && targetId !== null ? Number(targetId) : null;

    await db.execute({
      sql: `INSERT INTO activity_logs (
              actor_role, actor_id, actor_identifier,
              target_type, target_id, target_identifier,
              category, action, level, summary, metadata
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        String(actorRole || 'system').slice(0, 32),
        normActorId,
        String(actorIdentifier || '').trim().toLowerCase().slice(0, 160),
        String(targetType || '').slice(0, 32),
        normTargetId,
        String(targetIdentifier || '').trim().toLowerCase().slice(0, 160),
        String(category || 'ACTION').toUpperCase().slice(0, 32),
        String(action || 'UNKNOWN').toUpperCase().slice(0, 64),
        ['INFO', 'WARN', 'ERROR'].includes(String(level || '').toUpperCase())
          ? String(level).toUpperCase()
          : 'INFO',
        cleanSummary,
        JSON.stringify(cleanMeta),
      ],
    });
  } catch {
    // El registro de auditoría nunca debe interrumpir la operación principal
  }
}

function mapActivityLogRow(row) {
  let metadata = {};
  try {
    metadata = JSON.parse(String(row.metadata ?? '{}')) || {};
  } catch {
    metadata = {};
  }
  return {
    id: Number(row.id),
    actor_role: String(row.actor_role ?? ''),
    actor_id: row.actor_id !== null && row.actor_id !== undefined ? Number(row.actor_id) : null,
    actor_identifier: String(row.actor_identifier ?? ''),
    target_type: String(row.target_type ?? ''),
    target_id: row.target_id !== null && row.target_id !== undefined ? Number(row.target_id) : null,
    target_identifier: String(row.target_identifier ?? ''),
    category: String(row.category ?? 'ACTION'),
    action: String(row.action ?? ''),
    level: String(row.level ?? 'INFO'),
    summary: String(row.summary ?? ''),
    metadata,
    created_at: String(row.created_at ?? ''),
  };
}

export async function getManagerActivityReport(managerId) {
  await ensureSchema();
  const db = getDb();
  const mid = Number(managerId);
  if (!Number.isInteger(mid)) return null;

  const manager = await findManagerById(mid);
  if (!manager) return null;

  const unameLower = String(manager.username || '').trim().toLowerCase();

  const [eventsRes, logsRes] = await Promise.all([
    db.execute({
      sql: `
        SELECT
          e.id, e.slug, e.titulo, e.fecha, e.event_date, e.ubicacion, e.code_format, e.created_at,
          COUNT(a.id) AS total_attendees,
          SUM(CASE WHEN UPPER(TRIM(COALESCE(a.ha_entrado, ''))) IN ('SÍ','SI') THEN 1 ELSE 0 END) AS entered_count,
          SUM(CASE WHEN COALESCE(a.revoked, 0) = 1 THEN 1 ELSE 0 END) AS revoked_count
        FROM events e
        LEFT JOIN attendees a ON a.event_id = e.id
        WHERE e.owner_manager_id = ?
        GROUP BY e.id
        ORDER BY e.created_at DESC, e.id DESC
      `,
      args: [mid],
    }),
    db.execute({
      sql: `
        SELECT *
        FROM activity_logs
        WHERE (actor_role = 'manager' AND (actor_id = ? OR LOWER(actor_identifier) = ?))
           OR (target_type = 'manager' AND (target_id = ? OR LOWER(target_identifier) = ?))
        ORDER BY id DESC
        LIMIT 800
      `,
      args: [mid, unameLower, mid, unameLower],
    }),
  ]);

  const events = eventsRes.rows.map((r) => ({
    id: Number(r.id),
    slug: String(r.slug ?? ''),
    titulo: String(r.titulo ?? ''),
    fecha: String(r.fecha ?? ''),
    event_date: String(r.event_date ?? ''),
    ubicacion: String(r.ubicacion ?? ''),
    code_format: normalizeCodeFormat(r.code_format),
    created_at: String(r.created_at ?? ''),
    total_attendees: Number(r.total_attendees ?? 0),
    entered_count: Number(r.entered_count ?? 0),
    revoked_count: Number(r.revoked_count ?? 0),
  }));

  const timeline = logsRes.rows.map(mapActivityLogRow);
  const adminChanges = timeline.filter((item) => item.category === 'ADMIN_CHANGE');
  const errors = timeline.filter((item) => item.category === 'ERROR' || item.level === 'ERROR');
  const bulkUsersLogs = timeline.filter((item) => item.category === 'USER_BULK');
  const bulkUsersCreatedCount = bulkUsersLogs.reduce(
    (acc, item) => acc + Number(item.metadata?.createdUsers || 0),
    0
  );

  const totalAttendeesAcrossEvents = events.reduce((acc, e) => acc + e.total_attendees, 0);
  const totalEnteredAcrossEvents = events.reduce((acc, e) => acc + e.entered_count, 0);

  return {
    kind: 'manager',
    generatedAt: new Date().toISOString(),
    subject: {
      id: manager.id,
      username: manager.username,
      display_name: manager.display_name,
      email: manager.email,
      active: manager.active,
      is_expired: manager.is_expired,
      max_events: manager.max_events,
      expires_at: manager.expires_at,
      must_change_password: manager.must_change_password,
      created_at: manager.created_at,
    },
    summary: {
      eventsCount: events.length,
      totalAttendeesAcrossEvents,
      totalEnteredAcrossEvents,
      totalActivities: timeline.length,
      adminChangesCount: adminChanges.length,
      errorsCount: errors.length,
      bulkUsersCreatedCount,
    },
    events,
    adminChanges,
    errors,
    timeline,
  };
}

export async function getUserActivityReport(userId) {
  await ensureSchema();
  const db = getDb();
  const uid = Number(userId);
  if (!Number.isInteger(uid)) return null;

  const user = await findUserById(uid);
  if (!user) return null;

  const emailLower = normalizeEmail(user.email);

  const [ticketsData, logsRes, scansRes] = await Promise.all([
    getUserTicketsByEmail(user.email, true),
    db.execute({
      sql: `
        SELECT *
        FROM activity_logs
        WHERE (actor_role = 'user' AND (actor_id = ? OR LOWER(actor_identifier) = ?))
           OR (target_type = 'user' AND (target_id = ? OR LOWER(target_identifier) = ?))
        ORDER BY id DESC
        LIMIT 600
      `,
      args: [uid, emailLower, uid, emailLower],
    }),
    db.execute({
      sql: `
        SELECT
          s.id, s.event_id, s.codigo_unico, s.action, s.extra_name, s.offline, s.scanned_at_ts, s.created_at,
          e.titulo AS event_titulo, e.slug AS event_slug,
          a.nombre AS att_nombre, a.apellidos AS att_apellidos, a.tipo_entrada AS att_tipo
        FROM scan_logs s
        INNER JOIN attendees a ON a.id = s.attendee_id
        INNER JOIN events e ON e.id = s.event_id
        WHERE LOWER(TRIM(a.email)) = ?
        ORDER BY s.id DESC
        LIMIT 200
      `,
      args: [emailLower],
    }),
  ]);

  const allTickets = [...ticketsData.upcoming, ...ticketsData.expired].map((t) => ({
    id: t.id,
    event_titulo: t.event.titulo,
    event_slug: t.event.slug,
    event_fecha: t.event.fecha || t.event.resolved_date || '',
    event_ubicacion: t.event.ubicacion || '',
    organizer_username: t.event.organizer_username || '',
    nombre: `${t.nombre} ${t.apellidos}`.trim(),
    tipo_entrada: t.tipo_entrada,
    codigo_unico: t.codigo_unico,
    ha_entrado: t.ha_entrado,
    hora_entrada: t.hora_entrada,
    revoked: Boolean(t.revoked),
    revoked_reason: t.revoked_reason || '',
    lifecycle_status:
      t.lifecycle_status ||
      (t.revoked ? 'REVOKED' : t.ha_entrado === 'SÍ' ? 'USED' : t.is_expired ? 'EXPIRED' : 'ACTIVE'),
  }));

  const activityItems = logsRes.rows.map(mapActivityLogRow);

  const scanActionLabels = {
    ALLOWED: 'Acceso validado en puerta',
    DUPLICATE: 'Intento de acceso duplicado en puerta',
    ANTI_PASSBACK: 'Intento bloqueado por anti-passback',
    DENIED_REVOKED: 'Intento de acceso con entrada anulada',
    DENIED_BLACKLIST: 'Intento de acceso bloqueado por lista negra',
    DENIED_TIME_WINDOW: 'Intento de acceso fuera de horario permitido',
    INSPECT: 'Entrada consultada en puerta sin quemar',
  };

  const scanItems = scansRes.rows.map((r) => {
    const act = String(r.action || 'SCAN');
    const isDenied =
      act.startsWith('DENIED_') || act === 'DUPLICATE' || act === 'ANTI_PASSBACK';
    const tsIso = r.scanned_at_ts
      ? new Date(Number(r.scanned_at_ts)).toISOString()
      : String(r.created_at || '');
    return {
      id: -Number(r.id),
      actor_role: 'event',
      actor_id: null,
      actor_identifier: String(r.event_slug || ''),
      target_type: 'user',
      target_id: uid,
      target_identifier: emailLower,
      category: 'SCAN',
      action: `DOOR_${act}`,
      level: isDenied ? 'WARN' : 'INFO',
      summary: `${scanActionLabels[act] || act}: "${String(r.event_titulo || '')}" · ${String(
        r.codigo_unico || ''
      )}${r.extra_name ? ` (${String(r.extra_name)})` : ''}${
        Number(r.offline) === 1 ? ' [offline]' : ''
      }`,
      metadata: {
        event_titulo: String(r.event_titulo || ''),
        event_slug: String(r.event_slug || ''),
        codigo_unico: String(r.codigo_unico || ''),
        tipo_entrada: String(r.att_tipo || ''),
      },
      created_at: tsIso,
    };
  });

  const timeline = [...activityItems, ...scanItems].sort((a, b) =>
    String(b.created_at || '').localeCompare(String(a.created_at || ''))
  );
  const adminChanges = activityItems.filter((item) => item.category === 'ADMIN_CHANGE');
  const errors = activityItems.filter(
    (item) => item.category === 'ERROR' || item.level === 'ERROR'
  );

  const activeTickets = allTickets.filter((t) => t.lifecycle_status === 'ACTIVE').length;
  const usedTickets = allTickets.filter((t) => t.lifecycle_status === 'USED').length;
  const expiredTickets = allTickets.filter((t) => t.lifecycle_status === 'EXPIRED').length;
  const revokedTickets = allTickets.filter((t) => t.lifecycle_status === 'REVOKED').length;

  return {
    kind: 'user',
    generatedAt: new Date().toISOString(),
    subject: {
      id: user.id,
      email: user.email,
      display_name: user.display_name,
      email_verified: user.email_verified,
      privacy_accepted_at: user.privacy_accepted_at,
      consent_version: user.consent_version,
      age_confirmed: user.age_confirmed,
      created_at: user.created_at,
    },
    summary: {
      totalTickets: allTickets.length,
      activeTickets,
      usedTickets,
      expiredTickets,
      revokedTickets,
      totalActivities: timeline.length,
      adminChangesCount: adminChanges.length,
      errorsCount: errors.length,
      doorScansCount: scanItems.length,
    },
    tickets: allTickets,
    adminChanges,
    errors,
    timeline,
  };
}
