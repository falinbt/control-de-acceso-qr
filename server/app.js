import 'dotenv/config';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import express from 'express';
import multer from 'multer';
import QRCode from 'qrcode';
import archiver from 'archiver';
import {
  listAttendees,
  getAllAttendees,
  importAttendees,
  createAttendee,
  validateAndCheckIn,
  toggleAttendeeStatus,
  clearAllAttendees,
  getEventSettings,
  saveEventSettings,
} from './db.js';
import {
  parseExcelBuffer,
  buildExcelBuffer,
  buildTemplateBuffer,
} from './excel.js';
import {
  verifyPassword,
  createSessionToken,
  isRequestAuthenticated,
  buildSessionCookieHeader,
  requireAuth,
} from './auth.js';

export const app = express();
app.set('trust proxy', 1);
app.use(express.json());

// Almacenamiento 100% en memoria (Buffer), sin archivos temporales en disco (compatible con Vercel)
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

async function buildQrZipBuffer(attendees) {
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

          const pngBuffer = await QRCode.toBuffer(attendee.codigo_unico, {
            type: 'png',
            width: 600,
            margin: 2,
            errorCorrectionLevel: 'M',
            color: {
              dark: '#0f172a',
              light: '#ffffff',
            },
          });

          archive.append(pngBuffer, { name: filename });
        }

        await archive.finalize();
      } catch (err) {
        reject(err);
      }
    })();
  });
}

// --- RUTAS PÚBLICAS (SALUD Y AUTENTICACIÓN) ---

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    database: 'turso',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/auth/status', (req, res) => {
  res.json({
    authenticated: isRequestAuthenticated(req),
  });
});

app.post('/api/auth/login', (req, res) => {
  const password = req.body?.password;
  if (!verifyPassword(password)) {
    res.status(401).json({ error: 'Contraseña incorrecta. Inténtalo de nuevo.' });
    return;
  }

  const token = createSessionToken();
  res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, false));
  res.json({ ok: true, authenticated: true });
});

app.post('/api/auth/logout', (req, res) => {
  res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', true));
  res.json({ ok: true, authenticated: false });
});

// --- RUTAS PROTEGIDAS POR CONTRASEÑA ---

app.get('/api/attendees', requireAuth, async (req, res) => {
  try {
    const search = String(req.query.search || '');
    const status = String(req.query.status || 'all');
    const result = await listAttendees({ search, status });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al obtener asistentes.' });
  }
});

app.post('/api/attendees', requireAuth, async (req, res) => {
  try {
    const result = await createAttendee(req.body || {});
    res.status(201).json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Error al añadir el asistente.' });
  }
});

app.post('/api/attendees/upload', requireAuth, (req, res) => {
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
      const summary = await importAttendees(rows, mode);
      res.json({
        ok: true,
        ...summary,
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'No se pudo procesar el archivo Excel.' });
    }
  });
});

app.get('/api/attendees/export', requireAuth, async (_req, res) => {
  try {
    const attendees = await getAllAttendees();
    const buffer = await buildExcelBuffer(attendees);
    const dateTag = new Date().toISOString().slice(0, 10);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="control_acceso_actualizado_${dateTag}.xlsx"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al exportar Excel.' });
  }
});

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

app.delete('/api/attendees', requireAuth, async (_req, res) => {
  try {
    const result = await clearAllAttendees();
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al limpiar la lista.' });
  }
});

app.patch('/api/attendees/:id/toggle', requireAuth, async (req, res) => {
  try {
    const result = await toggleAttendeeStatus(req.params.id);
    if (!result) {
      res.status(404).json({ error: 'Asistente no encontrado.' });
      return;
    }
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al cambiar el estado.' });
  }
});

app.post('/api/scan', requireAuth, async (req, res) => {
  try {
    const code = req.body?.code;
    const result = await validateAndCheckIn(code);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al validar el código.' });
  }
});

app.get('/api/qr-zip', requireAuth, async (_req, res) => {
  try {
    const attendees = await getAllAttendees();
    if (attendees.length === 0) {
      res.status(400).json({ error: 'No hay asistentes cargados para generar códigos QR.' });
      return;
    }

    const zipBuffer = await buildQrZipBuffer(attendees);
    const dateTag = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="entradas_qr_${dateTag}.zip"`
    );
    res.send(zipBuffer);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al generar el archivo ZIP.' });
  }
});

app.get('/api/event-settings', requireAuth, async (_req, res) => {
  try {
    res.json(await getEventSettings());
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al leer configuración del evento.' });
  }
});

app.put('/api/event-settings', requireAuth, async (req, res) => {
  try {
    const saved = await saveEventSettings(req.body || {});
    res.json(saved);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al guardar configuración del evento.' });
  }
});

export default app;
