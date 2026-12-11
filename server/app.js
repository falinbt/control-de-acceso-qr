import 'dotenv/config';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import express from 'express';
import multer from 'multer';
import archiver from 'archiver';
import {
  listEvents,
  getEventBySlug,
  findEventByAccessPassword,
  createEvent,
  updateEventBySlug,
  deleteEventBySlug,
  listAttendees,
  getAllAttendees,
  importAttendees,
  createAttendee,
  validateAndCheckIn,
  toggleAttendeeStatus,
  clearAllAttendees,
} from './db.js';
import { renderFullTicketPng } from './ticket-image.js';
import {
  parseExcelBuffer,
  buildExcelBuffer,
  buildTemplateBuffer,
} from './excel.js';
import {
  verifyPassword,
  createSessionToken,
  getSessionFromRequest,
  canAccessEvent,
  buildSessionCookieHeader,
  requireAuth,
  requireAdmin,
} from './auth.js';

export const app = express();
app.set('trust proxy', 1);
app.use(express.json());

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext !== '.xlsx') {
      cb(new Error('Solo se admiten archivos Excel con extensión .xlsx'));
      return;
    }
    cb(null, true);
  },
});

function sanitizeFilenamePart(str) {
  return String(str || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

async function buildQrZipBuffer(attendees, eventSettings) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    const output = new PassThrough();

    output.on('data', (chunk) => chunks.push(chunk));
    output.on('end', () => resolve(Buffer.concat(chunks)));
    output.on('error', reject);

    const archive = archiver('zip', { zlib: { level: 9 } });
    archive.on('error', reject);
    archive.pipe(output);

    (async () => {
      try {
        const usedFilenames = new Set();
        for (const attendee of attendees) {
          const fullNamePart = sanitizeFilenamePart(
            `${attendee.nombre}_${attendee.apellidos}`
          );
          const baseName =
            fullNamePart ||
            sanitizeFilenamePart(attendee.codigo_unico) ||
            `asistente_${attendee.id}`;
          let filename = `${baseName}.png`;

          if (usedFilenames.has(filename.toLowerCase())) {
            filename = `${baseName}_${sanitizeFilenamePart(attendee.codigo_unico)}.png`;
          }
          usedFilenames.add(filename.toLowerCase());

          const pngBuffer = await renderFullTicketPng(attendee, eventSettings);
          archive.append(pngBuffer, { name: filename });
        }

        await archive.finalize();
      } catch (err) {
        reject(err);
      }
    })();
  });
}

async function resolveEventMiddleware(req, res, next) {
  try {
    const includePassword = req.session?.role === 'admin';
    const event = await getEventBySlug(req.params.slug, includePassword);
    if (!event) {
      res.status(404).json({ error: 'Evento no encontrado.' });
      return;
    }
    if (!canAccessEvent(req.session, event)) {
      res.status(403).json({
        error: 'No tienes permiso para acceder a este evento.',
        code: 'FORBIDDEN',
      });
      return;
    }
    req.event = event;
    next();
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al cargar el evento.' });
  }
}

// --- RUTAS PÚBLICAS (SALUD Y AUTENTICACIÓN) ---

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    database: 'turso',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/auth/status', async (req, res) => {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      res.json({ authenticated: false, role: null, allowedSlug: null });
      return;
    }
    if (session.role === 'event') {
      const ev = await getEventBySlug(session.eventSlug, false);
      if (!ev || ev.id !== session.eventId) {
        res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', true));
        res.json({ authenticated: false, role: null, allowedSlug: null });
        return;
      }
      res.json({
        authenticated: true,
        role: 'event',
        allowedSlug: ev.slug,
      });
      return;
    }

    res.json({
      authenticated: true,
      role: 'admin',
      allowedSlug: null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al verificar la sesión.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const password = String(req.body?.password ?? '');
    if (!password.trim()) {
      res.status(401).json({ error: 'Introduce una contraseña.' });
      return;
    }

    if (verifyPassword(password)) {
      const token = createSessionToken({ role: 'admin' });
      res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, false));
      res.json({
        ok: true,
        authenticated: true,
        role: 'admin',
        allowedSlug: null,
      });
      return;
    }

    const matchedEvent = await findEventByAccessPassword(password);
    if (matchedEvent) {
      const token = createSessionToken({
        role: 'event',
        eventId: matchedEvent.id,
        eventSlug: matchedEvent.slug,
      });
      res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, false));
      res.json({
        ok: true,
        authenticated: true,
        role: 'event',
        allowedSlug: matchedEvent.slug,
      });
      return;
    }

    res.status(401).json({ error: 'Contraseña incorrecta. Inténtalo de nuevo.' });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al iniciar sesión.' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', true));
  res.json({ ok: true, authenticated: false, role: null, allowedSlug: null });
});

// --- PLANTILLA GLOBAL EXCEL ---

app.get('/api/attendees/template', requireAuth, async (_req, res) => {
  try {
    const buffer = await buildTemplateBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="plantilla_control_acceso.xlsx"'
    );
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al generar plantilla.' });
  }
});

// --- GESTIÓN DE EVENTOS (SOLO ADMIN) ---

app.get('/api/events', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const events = await listEvents(true);
    res.json({ events });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al cargar los eventos.' });
  }
});

app.post('/api/events', requireAuth, requireAdmin, async (req, res) => {
  try {
    const event = await createEvent(req.body || {});
    res.status(201).json({ ok: true, event });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Error al crear el evento.' });
  }
});

app.get('/api/events/:slug', requireAuth, resolveEventMiddleware, (req, res) => {
  res.json({ event: req.event });
});

app.put('/api/events/:slug', requireAuth, resolveEventMiddleware, async (req, res) => {
  try {
    const payload = {
      titulo: req.body?.titulo,
      fecha: req.body?.fecha,
      ubicacion: req.body?.ubicacion,
    };
    if (req.session.role === 'admin' && req.body?.access_password !== undefined) {
      payload.access_password = req.body.access_password;
    }
    const updated = await updateEventBySlug(req.event.slug, payload);
    res.json({ ok: true, event: updated });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Error al actualizar el evento.' });
  }
});

app.delete(
  '/api/events/:slug',
  requireAuth,
  requireAdmin,
  resolveEventMiddleware,
  async (req, res) => {
    try {
      await deleteEventBySlug(req.event.slug);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err.message || 'Error al eliminar el evento.' });
    }
  }
);

// --- OPERACIONES POR EVENTO (/api/events/:slug/...) ---

app.get('/api/events/:slug/attendees', requireAuth, resolveEventMiddleware, async (req, res) => {
  try {
    const search = String(req.query.search || '');
    const status = String(req.query.status || 'all');
    const result = await listAttendees(req.event.id, { search, status });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al obtener asistentes.' });
  }
});

app.post('/api/events/:slug/attendees', requireAuth, resolveEventMiddleware, async (req, res) => {
  try {
    const result = await createAttendee(req.event.id, req.body || {});
    res.status(201).json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Error al añadir el asistente.' });
  }
});

app.post('/api/events/:slug/attendees/upload', requireAuth, resolveEventMiddleware, (req, res) => {
  upload.single('file')(req, res, async (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({ error: uploadErr.message || 'Error al recibir el archivo.' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'Debes seleccionar un archivo Excel (.xlsx).' });
      return;
    }

    try {
      const mode = req.body?.mode === 'replace' ? 'replace' : 'merge';
      const rows = await parseExcelBuffer(req.file.buffer);
      const summary = await importAttendees(req.event.id, rows, mode);
      res.json({
        ok: true,
        ...summary,
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'No se pudo procesar el archivo Excel.' });
    }
  });
});

app.get(
  '/api/events/:slug/attendees/export',
  requireAuth,
  resolveEventMiddleware,
  async (req, res) => {
    try {
      const attendees = await getAllAttendees(req.event.id);
      const buffer = await buildExcelBuffer(attendees);
      const dateTag = new Date().toISOString().slice(0, 10);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="control_acceso_${req.event.slug}_${dateTag}.xlsx"`
      );
      res.send(buffer);
    } catch (err) {
      res.status(500).json({ error: err.message || 'Error al exportar Excel.' });
    }
  }
);

app.delete('/api/events/:slug/attendees', requireAuth, resolveEventMiddleware, async (req, res) => {
  try {
    const result = await clearAllAttendees(req.event.id);
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al limpiar la lista.' });
  }
});

app.patch(
  '/api/events/:slug/attendees/:id/toggle',
  requireAuth,
  resolveEventMiddleware,
  async (req, res) => {
    try {
      const result = await toggleAttendeeStatus(req.event.id, req.params.id);
      if (!result) {
        res.status(404).json({ error: 'Asistente no encontrado.' });
        return;
      }
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(500).json({ error: err.message || 'Error al cambiar el estado.' });
    }
  }
);

app.post('/api/events/:slug/scan', requireAuth, resolveEventMiddleware, async (req, res) => {
  try {
    const code = req.body?.code;
    const result = await validateAndCheckIn(req.event.id, code);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al validar el código.' });
  }
});

app.get('/api/events/:slug/qr-zip', requireAuth, resolveEventMiddleware, async (req, res) => {
  try {
    const attendees = await getAllAttendees(req.event.id);
    if (attendees.length === 0) {
      res.status(400).json({ error: 'No hay asistentes cargados para generar las entradas.' });
      return;
    }

    const eventSettings = {
      titulo:
        typeof req.query.titulo === 'string' && req.query.titulo.trim()
          ? req.query.titulo
          : req.event.titulo,
      fecha:
        typeof req.query.fecha === 'string' ? req.query.fecha : req.event.fecha,
      ubicacion:
        typeof req.query.ubicacion === 'string'
          ? req.query.ubicacion
          : req.event.ubicacion,
    };

    const zipBuffer = await buildQrZipBuffer(attendees, eventSettings);
    const dateTag = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="entradas_${req.event.slug}_${dateTag}.zip"`
    );
    res.send(zipBuffer);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al generar el archivo ZIP.' });
  }
});

export default app;
