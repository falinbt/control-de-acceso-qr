import 'dotenv/config';
import crypto from 'node:crypto';
import { createClient } from '@libsql/client';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const APP_TIMEZONE = process.env.APP_TIMEZONE || 'Europe/Madrid';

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

export async function ensureSchema() {
  if (!schemaInitPromise) {
    schemaInitPromise = (async () => {
      const db = getDb();
      await db.batch(
        [
          `CREATE TABLE IF NOT EXISTS attendees (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT NOT NULL DEFAULT '',
            apellidos TEXT NOT NULL DEFAULT '',
            email TEXT NOT NULL DEFAULT '',
            tipo_entrada TEXT NOT NULL DEFAULT '',
            codigo_unico TEXT NOT NULL UNIQUE,
            ha_entrado TEXT NOT NULL DEFAULT 'NO',
            hora_entrada TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
          )`,
          `CREATE INDEX IF NOT EXISTS idx_attendees_codigo_upper
            ON attendees (UPPER(codigo_unico))`,
          `CREATE TABLE IF NOT EXISTS event_settings (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            titulo TEXT NOT NULL DEFAULT '',
            fecha TEXT NOT NULL DEFAULT '',
            ubicacion TEXT NOT NULL DEFAULT ''
          )`,
          `INSERT OR IGNORE INTO event_settings (id, titulo, fecha, ubicacion)
            VALUES (1, '', '', '')`,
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

function mapAttendeeRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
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

export async function getStats() {
  await ensureSchema();
  const db = getDb();
  const result = await db.execute(
    `SELECT
      COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN ha_entrado = 'SÍ' THEN 1 ELSE 0 END), 0) AS entered,
      COALESCE(SUM(CASE WHEN ha_entrado != 'SÍ' THEN 1 ELSE 0 END), 0) AS pending
    FROM attendees`
  );
  const row = result.rows[0];
  return {
    total: Number(row?.total || 0),
    entered: Number(row?.entered || 0),
    pending: Number(row?.pending || 0),
  };
}

export async function getAllAttendees() {
  await ensureSchema();
  const db = getDb();
  const result = await db.execute(
    `SELECT id, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada
     FROM attendees
     ORDER BY id ASC`
  );
  return result.rows.map(mapAttendeeRow);
}

export async function listAttendees({ search = '', status = 'all' } = {}) {
  await ensureSchema();
  const db = getDb();

  const conditions = [];
  const args = [];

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

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const [listResult, stats] = await Promise.all([
    db.execute({
      sql: `SELECT id, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada
            FROM attendees
            ${whereClause}
            ORDER BY id ASC`,
      args,
    }),
    getStats(),
  ]);

  return {
    attendees: listResult.rows.map(mapAttendeeRow),
    stats,
  };
}

export async function importAttendees(rows, mode = 'merge') {
  await ensureSchema();
  const db = getDb();
  const replaceAll = mode === 'replace';

  // Map UPPER(codigo_unico) -> canonical codigo_unico currently in DB
  const existingCodeMap = new Map();
  if (!replaceAll) {
    const existingRes = await db.execute(`SELECT codigo_unico FROM attendees`);
    for (const r of existingRes.rows) {
      const code = String(r.codigo_unico || '');
      if (code) existingCodeMap.set(code.toUpperCase(), code);
    }
  }

  // Reserve explicitly provided codes first so auto-generated ones never collide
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
    statements.push({ sql: 'DELETE FROM attendees', args: [] });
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
      sql: `INSERT INTO attendees (nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(codigo_unico) DO UPDATE SET
              nombre = excluded.nombre,
              apellidos = excluded.apellidos,
              email = excluded.email,
              tipo_entrada = excluded.tipo_entrada,
              ha_entrado = excluded.ha_entrado,
              hora_entrada = excluded.hora_entrada`,
      args: [nombre, apellidos, email, tipoEntrada, codigoUnico, haEntrado, horaEntrada],
    });
  }

  // Execute in atomic write batch (chunked if very large Excel > 500 rows)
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
    stats: await getStats(),
  };
}

export async function createAttendee({
  nombre = '',
  apellidos = '',
  email = '',
  tipo_entrada = '',
  codigo_unico = '',
}) {
  await ensureSchema();
  const db = getDb();

  const cleanNombre = String(nombre).trim();
  const cleanApellidos = String(apellidos).trim();
  const cleanEmail = String(email).trim();
  const cleanTipo = String(tipo_entrada).trim() || 'General';
  let cleanCode = String(codigo_unico).trim();

  if (!cleanNombre) {
    throw new Error('El campo Nombre es obligatorio.');
  }

  if (cleanCode) {
    const dup = await db.execute({
      sql: `SELECT id, nombre, apellidos FROM attendees WHERE UPPER(TRIM(codigo_unico)) = UPPER(TRIM(?))`,
      args: [cleanCode],
    });
    if (dup.rows.length > 0) {
      const existing = dup.rows[0];
      throw new Error(
        `Ya existe un asistente con el código "${cleanCode}" (${existing.nombre} ${existing.apellidos}).`
      );
    }
  } else {
    const existingRes = await db.execute(`SELECT UPPER(codigo_unico) AS code FROM attendees`);
    const usedCodes = new Set(existingRes.rows.map((r) => String(r.code || '')));
    cleanCode = generateUniqueCode(usedCodes);
  }

  const insertRes = await db.execute({
    sql: `INSERT INTO attendees (nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada)
          VALUES (?, ?, ?, ?, ?, 'NO', '')`,
    args: [cleanNombre, cleanApellidos, cleanEmail, cleanTipo, cleanCode],
  });

  const newId = Number(insertRes.lastInsertRowid);
  const [attendeeRes, stats] = await Promise.all([
    db.execute({
      sql: `SELECT id, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada
            FROM attendees
            WHERE id = ?`,
      args: [newId],
    }),
    getStats(),
  ]);

  return {
    attendee: mapAttendeeRow(attendeeRes.rows[0]),
    stats,
  };
}

export async function validateAndCheckIn(rawCode) {
  await ensureSchema();
  const db = getDb();

  const code = String(rawCode ?? '').trim();
  if (!code) {
    return {
      status: 'NOT_FOUND',
      code: '',
      stats: await getStats(),
    };
  }

  const foundRes = await db.execute({
    sql: `SELECT id, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada
          FROM attendees
          WHERE UPPER(TRIM(codigo_unico)) = UPPER(TRIM(?))`,
    args: [code],
  });

  if (foundRes.rows.length === 0) {
    return {
      status: 'NOT_FOUND',
      code,
      stats: await getStats(),
    };
  }

  const attendee = mapAttendeeRow(foundRes.rows[0]);

  if (attendee.ha_entrado === 'SÍ') {
    return {
      status: 'ALREADY_USED',
      code: attendee.codigo_unico,
      attendee,
      stats: await getStats(),
    };
  }

  // Conditional atomic UPDATE ensures two concurrent scans cannot both succeed
  const horaEntrada = getCurrentTimeHHMMSS();
  const updateRes = await db.execute({
    sql: `UPDATE attendees
          SET ha_entrado = 'SÍ', hora_entrada = ?
          WHERE id = ? AND ha_entrado != 'SÍ'`,
    args: [horaEntrada, attendee.id],
  });

  const [latestRes, stats] = await Promise.all([
    db.execute({
      sql: `SELECT id, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada
            FROM attendees
            WHERE id = ?`,
      args: [attendee.id],
    }),
    getStats(),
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

export async function toggleAttendeeStatus(id) {
  await ensureSchema();
  const db = getDb();

  const attendeeId = Number(id);
  if (!Number.isInteger(attendeeId)) {
    return null;
  }

  const existingRes = await db.execute({
    sql: `SELECT id, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada
          FROM attendees
          WHERE id = ?`,
    args: [attendeeId],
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
          WHERE id = ?`,
    args: [nextStatus, nextHora, attendeeId],
  });

  const [updatedRes, stats] = await Promise.all([
    db.execute({
      sql: `SELECT id, nombre, apellidos, email, tipo_entrada, codigo_unico, ha_entrado, hora_entrada
            FROM attendees
            WHERE id = ?`,
      args: [attendeeId],
    }),
    getStats(),
  ]);

  return {
    attendee: mapAttendeeRow(updatedRes.rows[0]),
    stats,
  };
}

export async function clearAllAttendees() {
  await ensureSchema();
  const db = getDb();
  await db.execute('DELETE FROM attendees');
  return { stats: await getStats() };
}

export async function deleteAttendeeById(id) {
  await ensureSchema();
  const db = getDb();
  await db.execute({ sql: 'DELETE FROM attendees WHERE id = ?', args: [Number(id)] });
}

export async function getEventSettings() {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute(
    `SELECT titulo, fecha, ubicacion FROM event_settings WHERE id = 1`
  );
  const row = res.rows[0];
  return {
    titulo: String(row?.titulo ?? ''),
    fecha: String(row?.fecha ?? ''),
    ubicacion: String(row?.ubicacion ?? ''),
  };
}

export async function saveEventSettings({ titulo = '', fecha = '', ubicacion = '' }) {
  await ensureSchema();
  const db = getDb();
  await db.execute({
    sql: `INSERT INTO event_settings (id, titulo, fecha, ubicacion)
          VALUES (1, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            titulo = excluded.titulo,
            fecha = excluded.fecha,
            ubicacion = excluded.ubicacion`,
    args: [String(titulo).trim(), String(fecha).trim(), String(ubicacion).trim()],
  });
  return getEventSettings();
}
