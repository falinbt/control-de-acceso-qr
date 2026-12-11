import 'dotenv/config';
import crypto from 'node:crypto';
import { createClient } from '@libsql/client';
import { getAppPassword } from './auth.js';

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
          ubicacion TEXT NOT NULL DEFAULT '',
          access_password TEXT NOT NULL DEFAULT '',
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Asegurar columna access_password en bases existentes
      const eventColsRes = await db.execute(`PRAGMA table_info(events)`);
      const hasAccessPassword = eventColsRes.rows.some(
        (r) => String(r.name) === 'access_password'
      );
      if (!hasAccessPassword) {
        await db.execute(
          `ALTER TABLE events ADD COLUMN access_password TEXT NOT NULL DEFAULT ''`
        );
      }

      // 2. Comprobar si attendees existe y si ya tiene event_id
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
          ],
          'write'
        );
      } else {
        const colsRes = await db.execute(`PRAGMA table_info(attendees)`);
        const hasEventId = colsRes.rows.some((r) => String(r.name) === 'event_id');

        if (!hasEventId) {
          // Migración automática sin pérdida de datos desde el esquema de evento único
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
              sql: `INSERT OR IGNORE INTO events (slug, titulo, fecha, ubicacion) VALUES (?, ?, ?, ?)`,
              args: [slug, titulo, legacySettings.fecha, legacySettings.ubicacion],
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
            ],
            'write'
          );
        }
      }
    })().catch((err) => {
      schemaInitPromise = null;
      throw err;
    });
  }
  await schemaInitPromise;
}

function mapEventRow(row, includePassword = false) {
  if (!row) return null;
  const accessPassword = String(row.access_password ?? '');
  const base = {
    id: Number(row.id),
    slug: String(row.slug ?? ''),
    titulo: String(row.titulo ?? ''),
    fecha: String(row.fecha ?? ''),
    ubicacion: String(row.ubicacion ?? ''),
    created_at: String(row.created_at ?? ''),
    has_password: Boolean(accessPassword),
    stats: {
      total: Number(row.total ?? 0),
      entered: Number(row.entered ?? 0),
      pending: Number(row.pending ?? 0),
    },
  };
  if (includePassword) {
    base.access_password = accessPassword;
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

// --- EVENTOS ---

export async function listEvents(includePassword = false) {
  await ensureSchema();
  const db = getDb();
  const res = await db.execute(`
    SELECT
      e.id,
      e.slug,
      e.titulo,
      e.fecha,
      e.ubicacion,
      e.access_password,
      e.created_at,
      COUNT(a.id) AS total,
      COALESCE(SUM(CASE WHEN a.ha_entrado = 'SÍ' THEN 1 ELSE 0 END), 0) AS entered,
      COALESCE(SUM(CASE WHEN a.id IS NOT NULL AND a.ha_entrado != 'SÍ' THEN 1 ELSE 0 END), 0) AS pending
    FROM events e
    LEFT JOIN attendees a ON a.event_id = e.id
    GROUP BY e.id
    ORDER BY e.id DESC
  `);
  return res.rows.map((r) => mapEventRow(r, includePassword));
}

export async function getEventBySlug(slug, includePassword = false) {
  await ensureSchema();
  const db = getDb();
  const cleanSlug = String(slug || '').trim().toLowerCase();
  if (!cleanSlug) return null;

  const res = await db.execute({
    sql: `
      SELECT
        e.id,
        e.slug,
        e.titulo,
        e.fecha,
        e.ubicacion,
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
  });

  return mapEventRow(res.rows[0], includePassword);
}

export async function findEventByAccessPassword(rawPassword) {
  await ensureSchema();
  const db = getDb();
  const candidate = String(rawPassword ?? '').trim();
  if (!candidate) return null;

  const res = await db.execute({
    sql: `SELECT id, slug, titulo, fecha, ubicacion, access_password, created_at
          FROM events
          WHERE access_password != '' AND access_password = ?
          LIMIT 1`,
    args: [candidate],
  });

  return mapEventRow(res.rows[0], false);
}

export async function createEvent({
  titulo = '',
  fecha = '',
  ubicacion = '',
  access_password = '',
}) {
  await ensureSchema();
  const db = getDb();

  const cleanTitulo = String(titulo).trim();
  const cleanFecha = String(fecha).trim();
  const cleanUbicacion = String(ubicacion).trim();
  const cleanPassword = String(access_password ?? '').trim();

  if (!cleanTitulo) {
    throw new Error('El nombre del evento es obligatorio.');
  }

  if (cleanPassword) {
    if (cleanPassword === getAppPassword()) {
      throw new Error(
        'La contraseña del evento no puede ser igual a la contraseña general de administrador.'
      );
    }
    const existingWithPass = await db.execute({
      sql: `SELECT titulo FROM events WHERE access_password = ? LIMIT 1`,
      args: [cleanPassword],
    });
    if (existingWithPass.rows.length > 0) {
      throw new Error(
        `Ya existe otro evento ("${existingWithPass.rows[0].titulo}") con esa misma contraseña. Usa una clave única para cada evento.`
      );
    }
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
    sql: `INSERT INTO events (slug, titulo, fecha, ubicacion, access_password) VALUES (?, ?, ?, ?, ?)`,
    args: [candidateSlug, cleanTitulo, cleanFecha, cleanUbicacion, cleanPassword],
  });

  return getEventBySlug(candidateSlug, true);
}

export async function updateEventBySlug(
  slug,
  { titulo = '', fecha = '', ubicacion = '', access_password }
) {
  await ensureSchema();
  const db = getDb();
  const existing = await getEventBySlug(slug, true);
  if (!existing) return null;

  const nextTitulo = String(titulo).trim() || existing.titulo;
  const nextFecha = String(fecha).trim();
  const nextUbicacion = String(ubicacion).trim();
  let nextPassword = existing.access_password || '';

  if (access_password !== undefined) {
    nextPassword = String(access_password).trim();
    if (nextPassword) {
      if (nextPassword === getAppPassword()) {
        throw new Error(
          'La contraseña del evento no puede ser igual a la contraseña general de administrador.'
        );
      }
      const dup = await db.execute({
        sql: `SELECT titulo FROM events WHERE access_password = ? AND id != ? LIMIT 1`,
        args: [nextPassword, existing.id],
      });
      if (dup.rows.length > 0) {
        throw new Error(
          `Ya existe otro evento ("${dup.rows[0].titulo}") con esa contraseña.`
        );
      }
    }
  }

  await db.execute({
    sql: `UPDATE events SET titulo = ?, fecha = ?, ubicacion = ?, access_password = ? WHERE id = ?`,
    args: [nextTitulo, nextFecha, nextUbicacion, nextPassword, existing.id],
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
