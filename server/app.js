import 'dotenv/config';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import express from 'express';
import multer from 'multer';
import archiver from 'archiver';
import {
  getGlobalBrandLogo,
  setGlobalBrandLogo,
  setEventLogoBySlug,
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
  findUserById,
  registerUser,
  createEmailVerificationToken,
  verifyEmailWithToken,
  verifyEmailWithTicketCode,
  authenticateUser,
  deleteUserAccountAndData,
  exportUserPersonalData,
  createPasswordResetToken,
  verifyPasswordResetToken,
  consumeResetTokenAndUpdatePassword,
  getUserTicketsByEmail,
  getUserSingleTicket,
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
  requireStaff,
  requireUser,
  createRateLimiter,
  securityHeadersMiddleware,
} from './auth.js';
import {
  isMailerConfigured,
  getMailerSender,
  sendPasswordResetEmail,
  sendEmailVerificationEmail,
} from './mailer.js';

export const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(securityHeadersMiddleware);
app.use(express.json({ limit: '1mb' }));

// Limitadores contra fuerza bruta en rutas sensibles
const authLoginLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  scope: 'login',
});
const authRegisterLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  scope: 'register',
});
const authTokenLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  scope: 'token',
});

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

const ALLOWED_LOGO_MIMES = new Map([
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.svg', 'image/svg+xml'],
]);

const logoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024 }, // 2 MB máx
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_LOGO_MIMES.has(ext)) {
      cb(new Error('Formato de logo no admitido. Usa PNG, JPG, WEBP o SVG (máx. 2 MB).'));
      return;
    }
    cb(null, true);
  },
});

function convertLogoFileToDataUrl(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = ALLOWED_LOGO_MIMES.get(ext);
  if (!mime) {
    throw new Error('Formato de logo no admitido.');
  }

  let buf = file.buffer;
  if (mime === 'image/svg+xml') {
    // Sanitización básica anti-XSS para archivos SVG subidos
    const rawSvg = buf
      .toString('utf8')
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/javascript:/gi, '');
    if (!/<svg[\s>]/i.test(rawSvg)) {
      throw new Error('El archivo SVG no es válido.');
    }
    buf = Buffer.from(rawSvg, 'utf8');
  }

  return `data:${mime};base64,${buf.toString('base64')}`;
}

function sanitizeFilenamePart(str) {
  return String(str || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

function getAppOrigin(req) {
  const configured = process.env.APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const proto =
    req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http');
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3001';
  return `${proto}://${host}`;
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

// --- MARCA PERSONALIZADA (WHITE-LABEL) ---

app.get('/api/brand', async (_req, res) => {
  try {
    const customLogo = await getGlobalBrandLogo();
    res.json({
      logoUrl: customLogo || '/logo.png',
      hasCustomLogo: Boolean(customLogo),
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al obtener la configuración de marca.' });
  }
});

app.post('/api/brand/logo', requireAuth, requireAdmin, (req, res) => {
  logoUpload.single('logo')(req, res, async (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({ error: uploadErr.message || 'Error al subir el logo (máx. 2 MB).' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Debes seleccionar una imagen de logo (PNG, JPG, WEBP o SVG).' });
      return;
    }
    try {
      const dataUrl = convertLogoFileToDataUrl(req.file);
      await setGlobalBrandLogo(dataUrl);
      res.json({ ok: true, logoUrl: dataUrl, hasCustomLogo: true });
    } catch (err) {
      res.status(400).json({ error: err.message || 'No se pudo guardar el logo.' });
    }
  });
});

app.delete('/api/brand/logo', requireAuth, requireAdmin, async (_req, res) => {
  try {
    await setGlobalBrandLogo('');
    res.json({ ok: true, logoUrl: '/logo.png', hasCustomLogo: false });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al restaurar el logo por defecto.' });
  }
});

// --- RUTAS PÚBLICAS (SALUD Y AUTENTICACIÓN) ---

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/auth/status', async (req, res) => {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      res.json({
        authenticated: false,
        role: null,
        allowedSlug: null,
        userEmail: null,
        emailVerified: false,
      });
      return;
    }

    if (session.role === 'event') {
      const ev = await getEventBySlug(session.eventSlug, false);
      if (!ev || ev.id !== session.eventId) {
        res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', true));
        res.json({
          authenticated: false,
          role: null,
          allowedSlug: null,
          userEmail: null,
          emailVerified: false,
        });
        return;
      }
      res.json({
        authenticated: true,
        role: 'event',
        allowedSlug: ev.slug,
        userEmail: null,
        emailVerified: true,
      });
      return;
    }

    if (session.role === 'user') {
      const user = await findUserById(session.userId);
      if (!user) {
        res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', true));
        res.json({
          authenticated: false,
          role: null,
          allowedSlug: null,
          userEmail: null,
          emailVerified: false,
        });
        return;
      }
      res.json({
        authenticated: true,
        role: 'user',
        allowedSlug: null,
        userEmail: user.email,
        emailVerified: user.email_verified,
      });
      return;
    }

    res.json({
      authenticated: true,
      role: 'admin',
      allowedSlug: null,
      userEmail: null,
      emailVerified: true,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al verificar la sesión.' });
  }
});

// Login de Organizador (Admin) o Contraseña Exclusiva de Evento
app.post('/api/auth/login', authLoginLimiter, async (req, res) => {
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
        userEmail: null,
        emailVerified: true,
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
        userEmail: null,
        emailVerified: true,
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
  res.json({
    ok: true,
    authenticated: false,
    role: null,
    allowedSlug: null,
    userEmail: null,
    emailVerified: false,
  });
});

// --- AUTENTICACIÓN DE USUARIOS ASISTENTES (REGISTRO CON RGPD + VERIFICACIÓN + LOGIN + RESTABLECER) ---

app.post('/api/user-auth/register', authRegisterLimiter, async (req, res) => {
  try {
    const { email, password, acceptPrivacy, acceptTerms, confirmAge } = req.body || {};
    const user = await registerUser({
      email,
      password,
      acceptPrivacy,
      acceptTerms,
      confirmAge,
    });

    let verificationEmailSent = false;
    if (isMailerConfigured()) {
      try {
        const origin = getAppOrigin(req);
        const verifyUrl = `${origin}/verificar-correo?token=${encodeURIComponent(user.verificationToken)}`;
        await sendEmailVerificationEmail({ to: user.email, verifyUrl });
        verificationEmailSent = true;
      } catch {
        verificationEmailSent = false;
      }
    }

    const token = createSessionToken({
      role: 'user',
      userId: user.id,
      userEmail: user.email,
    });
    res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, false));
    res.status(201).json({
      ok: true,
      authenticated: true,
      role: 'user',
      allowedSlug: null,
      userEmail: user.email,
      emailVerified: false,
      verificationEmailSent,
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'No se pudo crear la cuenta.' });
  }
});

app.post('/api/user-auth/login', authLoginLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    const user = await authenticateUser(email, password);
    if (!user) {
      res.status(401).json({
        error:
          'Correo o contraseña incorrectos. Si olvidaste tu clave, pídele al organizador que te envíe un correo de restablecimiento.',
      });
      return;
    }

    const token = createSessionToken({
      role: 'user',
      userId: user.id,
      userEmail: user.email,
    });
    res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, false));
    res.json({
      ok: true,
      authenticated: true,
      role: 'user',
      allowedSlug: null,
      userEmail: user.email,
      emailVerified: user.email_verified,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al iniciar sesión.' });
  }
});

app.post('/api/user-auth/verify-email', authTokenLimiter, async (req, res) => {
  try {
    const rawToken = String(req.body?.token ?? '');
    const verified = await verifyEmailWithToken(rawToken);
    if (!verified) {
      res.status(400).json({
        error: 'El enlace de verificación no es válido o ha caducado.',
      });
      return;
    }

    const sessionToken = createSessionToken({
      role: 'user',
      userId: verified.id,
      userEmail: verified.email,
    });
    res.setHeader('Set-Cookie', buildSessionCookieHeader(req, sessionToken, false));
    res.json({
      ok: true,
      authenticated: true,
      role: 'user',
      allowedSlug: null,
      userEmail: verified.email,
      emailVerified: true,
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Error al verificar el correo.' });
  }
});

app.post(
  '/api/user-auth/resend-verification',
  requireAuth,
  requireUser,
  authTokenLimiter,
  async (req, res) => {
    try {
      const user = await findUserById(req.session.userId);
      if (!user) {
        res.status(404).json({ error: 'Usuario no encontrado.' });
        return;
      }
      if (user.email_verified) {
        res.json({ ok: true, alreadyVerified: true, message: 'Tu correo ya está verificado.' });
        return;
      }
      if (!isMailerConfigured()) {
        res.status(400).json({
          error:
            'El envío automático de correos aún no está activado en el servidor. Puedes verificar tu cuenta introduciendo uno de tus códigos de entrada (ej. EVT-XXXXXX).',
        });
        return;
      }
      const { rawToken } = await createEmailVerificationToken(user.id);
      const origin = getAppOrigin(req);
      const verifyUrl = `${origin}/verificar-correo?token=${encodeURIComponent(rawToken)}`;
      await sendEmailVerificationEmail({ to: user.email, verifyUrl });
      res.json({
        ok: true,
        sent: true,
        message: `Hemos reenviado el enlace de verificación a ${user.email}.`,
      });
    } catch (err) {
      res.status(500).json({ error: err.message || 'No se pudo reenviar el correo.' });
    }
  }
);

app.post(
  '/api/user-auth/verify-with-code',
  requireAuth,
  requireUser,
  authTokenLimiter,
  async (req, res) => {
    try {
      const code = req.body?.code;
      const verified = await verifyEmailWithTicketCode(
        req.session.userId,
        req.session.userEmail,
        code
      );
      res.json({
        ok: true,
        emailVerified: true,
        userEmail: verified.email,
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'No se pudo verificar con ese código.' });
    }
  }
);

app.get('/api/user-auth/reset-token', authTokenLimiter, async (req, res) => {
  try {
    const token = String(req.query.token || '');
    const verified = await verifyPasswordResetToken(token);
    if (!verified) {
      res.json({ valid: false });
      return;
    }
    res.json({ valid: true, email: verified.email });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al validar el enlace.' });
  }
});

app.post('/api/user-auth/reset-password', authTokenLimiter, async (req, res) => {
  try {
    const { token, password } = req.body || {};
    const user = await consumeResetTokenAndUpdatePassword(token, password);

    const sessionToken = createSessionToken({
      role: 'user',
      userId: user.id,
      userEmail: user.email,
    });
    res.setHeader('Set-Cookie', buildSessionCookieHeader(req, sessionToken, false));
    res.json({
      ok: true,
      authenticated: true,
      role: 'user',
      allowedSlug: null,
      userEmail: user.email,
      emailVerified: true,
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'No se pudo restablecer la contraseña.' });
  }
});

// --- PORTAL DE ENTRADAS Y DERECHOS RGPD DEL USUARIO ---

app.get('/api/user/tickets', requireAuth, requireUser, async (req, res) => {
  try {
    const user = await findUserById(req.session.userId);
    if (!user) {
      res.status(401).json({ error: 'Sesión no válida.' });
      return;
    }
    const data = await getUserTicketsByEmail(user.email, user.email_verified);
    res.json({
      ...data,
      smtpConfigured: isMailerConfigured(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al cargar tus entradas.' });
  }
});

app.get('/api/user/tickets/:id/png', requireAuth, requireUser, async (req, res) => {
  try {
    const user = await findUserById(req.session.userId);
    if (!user || !user.email_verified) {
      res.status(403).json({
        error: 'Debes verificar tu correo electrónico antes de descargar entradas.',
      });
      return;
    }

    const ticket = await getUserSingleTicket(user.email, req.params.id);
    if (!ticket) {
      res.status(404).json({ error: 'Entrada no encontrada para tu cuenta.' });
      return;
    }

    const pngBuffer = await renderFullTicketPng(ticket, {
      titulo: ticket.event.titulo,
      fecha: ticket.event.fecha,
      ubicacion: ticket.event.ubicacion,
      logoUrl: ticket.event.logo_url,
    });

    const namePart =
      sanitizeFilenamePart(`${ticket.event.titulo}_${ticket.nombre}_${ticket.apellidos}`) ||
      sanitizeFilenamePart(ticket.codigo_unico) ||
      `entrada_${ticket.id}`;

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `attachment; filename="${namePart}.png"`);
    res.send(pngBuffer);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al descargar la entrada.' });
  }
});

app.get('/api/user/export-data', requireAuth, requireUser, async (req, res) => {
  try {
    const payload = await exportUserPersonalData(
      req.session.userId,
      req.session.userEmail
    );
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="mis_datos_control_acceso_qr.json"`
    );
    res.send(JSON.stringify(payload, null, 2));
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al exportar tus datos.' });
  }
});

app.delete('/api/user/account', requireAuth, requireUser, async (req, res) => {
  try {
    const password = req.body?.password;
    const result = await deleteUserAccountAndData(
      req.session.userId,
      req.session.userEmail,
      password
    );
    res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', true));
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: err.message || 'No se pudo eliminar la cuenta.',
    });
  }
});

// --- ADMINISTRACIÓN DE RESTABLECIMIENTO DE CONTRASEÑAS (SOLO ADMIN) ---

app.get('/api/admin/smtp-status', requireAuth, requireAdmin, (_req, res) => {
  res.json({
    configured: isMailerConfigured(),
    sender: getMailerSender(),
  });
});

app.post('/api/admin/send-password-reset', requireAuth, requireAdmin, async (req, res) => {
  try {
    const email = req.body?.email;
    const { user, rawToken } = await createPasswordResetToken(email);
    const origin = getAppOrigin(req);
    const resetUrl = `${origin}/restablecer?token=${encodeURIComponent(rawToken)}`;

    if (isMailerConfigured()) {
      await sendPasswordResetEmail({ to: user.email, resetUrl });
      res.json({
        ok: true,
        sent: true,
        email: user.email,
        message: `Correo de restablecimiento enviado correctamente a ${user.email} (caduca en 1 hora).`,
      });
      return;
    }

    res.json({
      ok: true,
      sent: false,
      email: user.email,
      resetUrl,
      message: `Enlace de restablecimiento creado para ${user.email}, pero todavía no está configurada la cuenta de Gmail (SMTP_USER y SMTP_PASS). Puedes copiar y enviarle el enlace manualmente o configurar Gmail en .env / Vercel.`,
    });
  } catch (err) {
    res.status(400).json({
      error: err.message || 'No se pudo enviar el correo de restablecimiento.',
    });
  }
});

// --- PLANTILLA GLOBAL EXCEL (SOLO ORGANIZADORES / PUERTA) ---

app.get('/api/attendees/template', requireAuth, requireStaff, async (_req, res) => {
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
      event_date: req.body?.event_date,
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

app.post('/api/events/:slug/logo', requireAuth, resolveEventMiddleware, (req, res) => {
  logoUpload.single('logo')(req, res, async (uploadErr) => {
    if (uploadErr) {
      res.status(400).json({ error: uploadErr.message || 'Error al subir el logo (máx. 2 MB).' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Debes seleccionar una imagen de logo (PNG, JPG, WEBP o SVG).' });
      return;
    }
    try {
      const dataUrl = convertLogoFileToDataUrl(req.file);
      const updated = await setEventLogoBySlug(req.event.slug, dataUrl);
      res.json({ ok: true, event: updated });
    } catch (err) {
      res.status(400).json({ error: err.message || 'No se pudo guardar el logo del evento.' });
    }
  });
});

app.delete('/api/events/:slug/logo', requireAuth, resolveEventMiddleware, async (req, res) => {
  try {
    const updated = await setEventLogoBySlug(req.event.slug, '');
    res.json({ ok: true, event: updated });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al restaurar el logo del evento.' });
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
      logoUrl: req.event.effective_logo_url,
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
