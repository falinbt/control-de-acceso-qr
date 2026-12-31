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
  getAdminCredentials,
  authenticateAdmin,
  verifyAdminPasswordLive,
  verifyAdminSessionLive,
  updateAdminCredentials,
  listManagers,
  findManagerById,
  authenticateManager,
  authenticateManagerByIdentifier,
  verifyManagerSessionLive,
  createManager,
  updateManager,
  resetManagerPassword,
  changeManagerOwnPassword,
  setManagerLogo,
  deleteManager,
  listCustomTags,
  createCustomTag,
  deleteCustomTag,
  listBlacklistEntries,
  addBlacklistEntry,
  deleteBlacklistEntry,
  listTimeWindowRules,
  upsertTimeWindowRule,
  deleteTimeWindowRule,
  setAttendeeRevoked,
  listEvents,
  getEventBySlug,
  findEventByAccessPassword,
  createEvent,
  updateEventBySlug,
  reassignEventOwner,
  deleteEventBySlug,
  listAttendees,
  getAllAttendees,
  searchAttendeesForDoor,
  importAttendees,
  createAttendee,
  validateAndCheckIn,
  getOfflineEventBundle,
  syncOfflineOperations,
  toggleAttendeeStatus,
  clearAllAttendees,
  findUserById,
  updateUserProfile,
  changeUserPassword,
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
  adminRegenerateUserPassword,
  listRegisteredUsers,
  adminVerifyUserEmail,
  bulkImportMasterUsers,
  getStandbySettings,
  updateStandbySettings,
  getUserTicketsByEmail,
  getUserSingleTicket,
  logActivity,
  getManagerActivityReport,
  getUserActivityReport,
} from './db.js';
import { renderFullTicketPng } from './ticket-image.js';
import {
  parseExcelBuffer,
  buildExcelBuffer,
  buildTemplateBuffer,
  buildMasterUsersTemplateBuffer,
  parseMasterUsersExcelBuffer,
  buildManagerReportExcelBuffer,
  buildUserReportExcelBuffer,
} from './excel.js';
import {
  createSessionToken,
  getSessionFromRequest,
  canAccessEvent,
  buildSessionCookieHeader,
  requireAdmin,
  requireOrganizer,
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

// Captura automática de errores HTTP (4xx / 5xx) para reportes de organizadores y usuarios básicos (nunca guarda contraseñas)
app.use('/api', (req, res, next) => {
  const originalJson = res.json.bind(res);
  res.json = function patchedJson(payload) {
    if (res.statusCode >= 400 && payload && typeof payload === 'object') {
      const sess = req.session || getSessionFromRequest(req);
      if (sess && (sess.role === 'manager' || sess.role === 'user')) {
        const errMsg = String(payload.error || payload.message || `Error HTTP ${res.statusCode}`).slice(
          0,
          300
        );
        const actorId = sess.role === 'manager' ? sess.managerId : sess.userId;
        const actorIdentifier =
          sess.role === 'manager'
            ? req.manager?.username || sess.managerUsername || ''
            : sess.userEmail || '';
        void logActivity({
          actorRole: sess.role,
          actorId,
          actorIdentifier,
          targetType: sess.role,
          targetId: actorId,
          targetIdentifier: actorIdentifier,
          category: 'ERROR',
          action: 'APP_ERROR',
          level: res.statusCode >= 500 ? 'ERROR' : 'WARN',
          summary: `Error (${res.statusCode}) en ${req.method} ${req.originalUrl.split('?')[0]}: ${errMsg}`,
          metadata: {
            status: res.statusCode,
            method: req.method,
            path: req.originalUrl.split('?')[0],
            code: payload.code || undefined,
            error: errMsg,
          },
        });
      }
    }
    return originalJson(payload);
  };
  next();
});

function logReqActor(req, opts) {
  const sess = req.session;
  if (!sess) return;
  const actorRole = sess.role;
  const actorId =
    actorRole === 'manager' ? sess.managerId : actorRole === 'user' ? sess.userId : null;
  const actorIdentifier =
    actorRole === 'manager'
      ? req.manager?.username || sess.managerUsername || ''
      : actorRole === 'user'
        ? sess.userEmail || ''
        : actorRole === 'admin'
          ? req.adminCreds?.username || 'admin'
          : sess.slug || '';
  void logActivity({
    actorRole,
    actorId,
    actorIdentifier,
    ...opts,
  });
}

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

function buildAdminManagerView(adminCreds) {
  return {
    id: 0,
    username: adminCreds.username,
    display_name: 'Administrador',
    email: '',
    logo_data_url: '',
    active: true,
    token_version: adminCreds.token_version ?? 1,
    must_change_password: false,
    max_events: 0,
    expires_at: '',
    is_expired: false,
    events_count: 0,
    created_at: '',
  };
}

function isSessionExempt(settings, session, liveManager = null) {
  if (!session) return false;
  // El administrador maestro NUNCA se deshabilita
  if (session.role === 'admin') return true;
  if (session.role === 'manager') {
    const uname = String(liveManager?.username || session.managerUsername || '')
      .trim()
      .toLowerCase();
    return Boolean(uname && settings.exempt_managers.includes(uname));
  }
  if (session.role === 'user') {
    const email = String(session.userEmail || '').trim().toLowerCase();
    return Boolean(email && settings.exempt_users.includes(email));
  }
  return false;
}

function buildPublicStandby(settings, isExempt = false) {
  return {
    enabled: Boolean(settings.enabled),
    message: settings.message,
    disabled_features: settings.disabled_features,
    isExempt: Boolean(isExempt),
  };
}

function requireStandbyAllowed(featureKey) {
  return async (req, res, next) => {
    try {
      const settings = await getStandbySettings();
      if (!settings.enabled || !settings.disabled_features[featureKey]) {
        next();
        return;
      }
      if (isSessionExempt(settings, req.session, req.manager)) {
        next();
        return;
      }
      res.status(503).json({
        error: settings.message,
        code: 'APP_STANDBY',
        feature: featureKey,
        standbyMessage: settings.message,
      });
    } catch (err) {
      res.status(500).json({ error: err.message || 'Error comprobando estado de mantenimiento.' });
    }
  };
}

/** Middleware de autenticación con comprobación en vivo de revocación para gestores y admin */
async function requireAuth(req, res, next) {
  try {
    const session = getSessionFromRequest(req);
    if (!session) {
      res.status(401).json({
        error: 'Acceso restringido. Inicia sesión para continuar.',
        code: 'UNAUTHORIZED',
      });
      return;
    }

    if (session.role === 'admin') {
      const liveAdmin = await verifyAdminSessionLive(session.tokenVersion);
      if (!liveAdmin) {
        res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', true));
        res.status(401).json({
          error: 'Tus credenciales de administrador cambiaron. Inicia sesión de nuevo.',
          code: 'SESSION_REVOKED',
        });
        return;
      }
      req.adminCreds = liveAdmin;
    }

    if (session.role === 'manager') {
      const liveManager = await verifyManagerSessionLive(
        session.managerId,
        session.tokenVersion
      );
      if (!liveManager) {
        res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', true));
        res.status(401).json({
          error: 'Se ha producido un error con tu sesión. Por favor, comunícate con el administrador.',
          code: 'SESSION_REVOKED',
        });
        return;
      }
      req.manager = liveManager;
    }

    req.session = session;
    next();
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al verificar sesión.' });
  }
}

async function resolveEventMiddleware(req, res, next) {
  try {
    const includePassword =
      req.session?.role === 'admin' || req.session?.role === 'manager';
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

// --- MODO STANDBY / MANTENIMIENTO ---

app.get('/api/standby/status', async (_req, res) => {
  try {
    const settings = await getStandbySettings();
    res.json({
      enabled: settings.enabled,
      message: settings.message,
      disabled_features: settings.disabled_features,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al obtener estado de standby.' });
  }
});

app.get('/api/admin/standby', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const settings = await getStandbySettings(true);
    res.json({ standby: settings });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al cargar configuración de standby.' });
  }
});

app.put('/api/admin/standby', requireAuth, requireAdmin, async (req, res) => {
  try {
    const updated = await updateStandbySettings(req.body || {});
    res.json({ ok: true, standby: updated });
  } catch (err) {
    res.status(400).json({ error: err.message || 'No se pudo guardar el modo standby.' });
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
    const [session, standbySettings] = [getSessionFromRequest(req), await getStandbySettings()];
    if (!session) {
      res.json({
        authenticated: false,
        role: null,
        allowedSlug: null,
        userEmail: null,
        emailVerified: false,
        manager: null,
        standby: buildPublicStandby(standbySettings, false),
      });
      return;
    }

    if (session.role === 'manager') {
      const liveManager = await verifyManagerSessionLive(
        session.managerId,
        session.tokenVersion
      );
      if (!liveManager) {
        res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', true));
        res.json({
          authenticated: false,
          role: null,
          allowedSlug: null,
          userEmail: null,
          emailVerified: false,
          manager: null,
          standby: buildPublicStandby(standbySettings, false),
        });
        return;
      }
      const exempt = isSessionExempt(standbySettings, session, liveManager);
      res.json({
        authenticated: true,
        role: 'manager',
        allowedSlug: null,
        userEmail: null,
        emailVerified: true,
        manager: liveManager,
        standby: buildPublicStandby(standbySettings, exempt),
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
          manager: null,
          standby: buildPublicStandby(standbySettings, false),
        });
        return;
      }
      res.json({
        authenticated: true,
        role: 'event',
        allowedSlug: ev.slug,
        userEmail: null,
        emailVerified: true,
        manager: null,
        standby: buildPublicStandby(standbySettings, false),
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
          manager: null,
          standby: buildPublicStandby(standbySettings, false),
        });
        return;
      }
      const exempt = isSessionExempt(standbySettings, { role: 'user', userEmail: user.email });
      res.json({
        authenticated: true,
        role: 'user',
        allowedSlug: null,
        userEmail: user.email,
        emailVerified: user.email_verified,
        manager: null,
        standby: buildPublicStandby(standbySettings, exempt),
      });
      return;
    }

    const liveAdmin = await verifyAdminSessionLive(session.tokenVersion);
    if (!liveAdmin) {
      res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', true));
      res.json({
        authenticated: false,
        role: null,
        allowedSlug: null,
        userEmail: null,
        emailVerified: false,
        manager: null,
        standby: buildPublicStandby(standbySettings, false),
      });
      return;
    }

    res.json({
      authenticated: true,
      role: 'admin',
      allowedSlug: null,
      userEmail: null,
      emailVerified: true,
      manager: buildAdminManagerView(liveAdmin),
      standby: buildPublicStandby(standbySettings, true),
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al verificar la sesión.' });
  }
});

// Login UNIFICADO (Usuario asistente, Organizador, Administrador maestro o Código exclusivo de puerta)
// Si la persona tiene cuenta de Organizador/Admin Y también cuenta de Usuario asistente, pregunta cómo quiere acceder
app.post('/api/auth/unified-login', authLoginLimiter, async (req, res) => {
  try {
    const identifier = String(req.body?.identifier ?? '').trim();
    const password = String(req.body?.password ?? '');
    const preferredRole = String(req.body?.preferredRole ?? '').trim().toLowerCase();

    if (!password.trim()) {
      res.status(401).json({ error: 'Introduce tu contraseña o código de acceso.' });
      return;
    }

    const standby = await getStandbySettings();

    // Caso A: solo contraseña/código de puerta (sin usuario ni correo)
    if (!identifier) {
      if (await verifyAdminPasswordLive(password)) {
        const adminCreds = await getAdminCredentials();
        const token = createSessionToken({
          role: 'admin',
          tokenVersion: adminCreds.token_version,
        });
        res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, false));
        res.json({
          ok: true,
          authenticated: true,
          role: 'admin',
          allowedSlug: null,
          userEmail: null,
          emailVerified: true,
          manager: buildAdminManagerView(adminCreds),
          standby: buildPublicStandby(standby, true),
        });
        return;
      }

      const matchedEvent = await findEventByAccessPassword(password);
      if (matchedEvent) {
        if (
          standby.enabled &&
          standby.disabled_features.door_scanner &&
          standby.disabled_features.organizer_panel
        ) {
          res.status(503).json({
            error: standby.message,
            code: 'APP_STANDBY',
            standbyMessage: standby.message,
          });
          return;
        }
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
          manager: null,
          standby: buildPublicStandby(standby, false),
        });
        return;
      }

      res.status(401).json({ error: 'Código de puerta o contraseña incorrectos.' });
      return;
    }

    // Caso B: identificador (usuario o email) + contraseña -> comprobar todas las cuentas coincidentes
    const [adminAuth, managerRes, userAccount] = await Promise.all([
      authenticateAdmin(identifier, password),
      authenticateManagerByIdentifier(identifier, password),
      authenticateUser(identifier, password),
    ]);

    const matches = [];
    if (adminAuth.ok) {
      matches.push({
        role: 'admin',
        label: `Administrador (@${adminAuth.username})`,
        subtitle: 'Panel principal, todos los eventos y configuración',
        data: adminAuth,
      });
    }
    if (managerRes.ok && managerRes.manager) {
      matches.push({
        role: 'manager',
        label: `Organizador (@${managerRes.manager.username})`,
        subtitle: `${managerRes.manager.display_name || managerRes.manager.username} · Gestionar eventos y escáner`,
        data: managerRes.manager,
      });
    }
    if (userAccount) {
      matches.push({
        role: 'user',
        label: `Usuario asistente (${userAccount.email})`,
        subtitle: 'Ver y descargar mis entradas personales',
        data: userAccount,
      });
    }

    if (matches.length === 0) {
      if (managerRes.reason === 'REVOKED' || managerRes.reason === 'EXPIRED') {
        res.status(403).json({ error: managerRes.error });
        return;
      }
      res.status(401).json({
        error: 'Usuario, correo o contraseña incorrectos. Revisa tus datos e inténtalo de nuevo.',
      });
      return;
    }

    // Si tiene más de una cuenta (ej. Organizador + Usuario básico) y aún no ha elegido, preguntarle
    let chosen = null;
    if (matches.length > 1) {
      if (preferredRole) {
        chosen = matches.find((m) => m.role === preferredRole) || null;
      }
      if (!chosen) {
        res.json({
          ok: true,
          authenticated: false,
          requiresRoleChoice: true,
          choices: matches.map((m) => ({
            role: m.role,
            label: m.label,
            subtitle: m.subtitle,
          })),
        });
        return;
      }
    } else {
      chosen = matches[0];
    }

    if (chosen.role === 'admin') {
      const a = chosen.data;
      const token = createSessionToken({
        role: 'admin',
        tokenVersion: a.token_version,
      });
      res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, false));
      res.json({
        ok: true,
        authenticated: true,
        role: 'admin',
        allowedSlug: null,
        userEmail: null,
        emailVerified: true,
        manager: buildAdminManagerView(a),
        standby: buildPublicStandby(standby, true),
      });
      return;
    }

    if (chosen.role === 'manager') {
      const m = chosen.data;
      const isExempt = standby.exempt_managers.includes(m.username.toLowerCase());
      const allOrgDisabled =
        standby.disabled_features.organizer_panel &&
        standby.disabled_features.door_scanner &&
        standby.disabled_features.ticket_printing;
      if (standby.enabled && allOrgDisabled && !isExempt) {
        res.status(503).json({
          error: standby.message,
          code: 'APP_STANDBY',
          standbyMessage: standby.message,
        });
        return;
      }
      const token = createSessionToken({
        role: 'manager',
        managerId: m.id,
        managerUsername: m.username,
        tokenVersion: m.token_version,
      });
      res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, false));
      void logActivity({
        actorRole: 'manager',
        actorId: m.id,
        actorIdentifier: m.username,
        category: 'AUTH',
        action: 'MANAGER_LOGIN',
        summary: `Inicio de sesión de organizador (@${m.username}).`,
      });
      res.json({
        ok: true,
        authenticated: true,
        role: 'manager',
        allowedSlug: null,
        userEmail: null,
        emailVerified: true,
        manager: m,
        standby: buildPublicStandby(standby, isExempt),
      });
      return;
    }

    // chosen.role === 'user'
    const u = chosen.data;
    const isExempt = standby.exempt_users.includes(u.email.toLowerCase());
    if (standby.enabled && standby.disabled_features.user_portal && !isExempt) {
      res.status(503).json({
        error: standby.message,
        code: 'APP_STANDBY',
        standbyMessage: standby.message,
      });
      return;
    }
    const token = createSessionToken({
      role: 'user',
      userId: u.id,
      userEmail: u.email,
    });
    res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, false));
    void logActivity({
      actorRole: 'user',
      actorId: u.id,
      actorIdentifier: u.email,
      category: 'AUTH',
      action: 'USER_LOGIN',
      summary: `Inicio de sesión en el portal "Mis Entradas" (${u.email}).`,
    });
    res.json({
      ok: true,
      authenticated: true,
      role: 'user',
      allowedSlug: null,
      userEmail: u.email,
      emailVerified: u.email_verified,
      manager: null,
      standby: buildPublicStandby(standby, isExempt),
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al iniciar sesión.' });
  }
});

// Login de Organizador (Admin / Gestor con usuario+clave) o Contraseña Exclusiva de Evento
app.post('/api/auth/login', authLoginLimiter, async (req, res) => {
  try {
    const username = String(req.body?.username ?? '').trim();
    const password = String(req.body?.password ?? '');
    if (!password.trim()) {
      res.status(401).json({ error: 'Introduce una contraseña.' });
      return;
    }

    // Modo Usuario + Contraseña (Admin o Gestor aprobado)
    if (username) {
      const adminAuth = await authenticateAdmin(username, password);
      if (adminAuth.ok) {
        const token = createSessionToken({
          role: 'admin',
          tokenVersion: adminAuth.token_version,
        });
        res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, false));
        res.json({
          ok: true,
          authenticated: true,
          role: 'admin',
          allowedSlug: null,
          userEmail: null,
          emailVerified: true,
          manager: buildAdminManagerView(adminAuth),
        });
        return;
      }

      const managerResult = await authenticateManager(username, password);
      if (managerResult.ok && managerResult.manager) {
        const m = managerResult.manager;
        const standby = await getStandbySettings();
        const isExempt = standby.exempt_managers.includes(m.username.toLowerCase());
        const allOrgDisabled =
          standby.disabled_features.organizer_panel &&
          standby.disabled_features.door_scanner &&
          standby.disabled_features.ticket_printing;
        if (standby.enabled && allOrgDisabled && !isExempt) {
          res.status(503).json({
            error: standby.message,
            code: 'APP_STANDBY',
            standbyMessage: standby.message,
          });
          return;
        }
        const token = createSessionToken({
          role: 'manager',
          managerId: m.id,
          managerUsername: m.username,
          tokenVersion: m.token_version,
        });
        res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, false));
        res.json({
          ok: true,
          authenticated: true,
          role: 'manager',
          allowedSlug: null,
          userEmail: null,
          emailVerified: true,
          manager: m,
          standby: buildPublicStandby(standby, isExempt),
        });
        return;
      }

      if (managerResult.reason === 'REVOKED' || managerResult.reason === 'EXPIRED') {
        res.status(403).json({ error: managerResult.error });
        return;
      }

      res.status(401).json({ error: 'Usuario o contraseña incorrectos.' });
      return;
    }

    // Modo Código / Contraseña exclusiva de evento (o retrocompatibilidad admin solo con password)
    if (await verifyAdminPasswordLive(password)) {
      const adminCreds = await getAdminCredentials();
      const token = createSessionToken({
        role: 'admin',
        tokenVersion: adminCreds.token_version,
      });
      res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, false));
      res.json({
        ok: true,
        authenticated: true,
        role: 'admin',
        allowedSlug: null,
        userEmail: null,
        emailVerified: true,
        manager: buildAdminManagerView(adminCreds),
      });
      return;
    }

    const matchedEvent = await findEventByAccessPassword(password);
    if (matchedEvent) {
      const standby = await getStandbySettings();
      if (
        standby.enabled &&
        standby.disabled_features.door_scanner &&
        standby.disabled_features.organizer_panel
      ) {
        res.status(503).json({
          error: standby.message,
          code: 'APP_STANDBY',
          standbyMessage: standby.message,
        });
        return;
      }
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
        manager: null,
        standby: buildPublicStandby(standby, false),
      });
      return;
    }

    res.status(401).json({ error: 'Código o contraseña incorrectos. Inténtalo de nuevo.' });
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
    const standby = await getStandbySettings();
    const normEmail = String(email ?? '').trim().toLowerCase();
    const isExempt = Boolean(normEmail && standby.exempt_users.includes(normEmail));
    if (standby.enabled && standby.disabled_features.user_registration && !isExempt) {
      res.status(503).json({
        error: standby.message,
        code: 'APP_STANDBY',
        standbyMessage: standby.message,
      });
      return;
    }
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

    const standby = await getStandbySettings();
    const isExempt = standby.exempt_users.includes(user.email.toLowerCase());
    if (standby.enabled && standby.disabled_features.user_portal && !isExempt) {
      res.status(503).json({
        error: standby.message,
        code: 'APP_STANDBY',
        standbyMessage: standby.message,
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
      standby: buildPublicStandby(standby, isExempt),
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
    void logActivity({
      actorRole: 'user',
      actorId: verified.id,
      actorIdentifier: verified.email,
      category: 'AUTH',
      action: 'USER_EMAIL_VERIFIED',
      summary: `El usuario verificó su correo electrónico (${verified.email}) mediante enlace.`,
    });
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
    const standby = await getStandbySettings();
    if (standby.enabled && standby.disabled_features.password_resets) {
      res.status(503).json({
        error: standby.message,
        code: 'APP_STANDBY',
        standbyMessage: standby.message,
      });
      return;
    }
    const { token, password } = req.body || {};
    const user = await consumeResetTokenAndUpdatePassword(token, password);

    const sessionToken = createSessionToken({
      role: 'user',
      userId: user.id,
      userEmail: user.email,
    });
    res.setHeader('Set-Cookie', buildSessionCookieHeader(req, sessionToken, false));
    void logActivity({
      actorRole: 'user',
      actorId: verified.id,
      actorIdentifier: verified.email,
      category: 'AUTH',
      action: 'USER_EMAIL_VERIFIED',
      summary: `El usuario verificó su correo electrónico (${verified.email}) mediante enlace.`,
    });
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

app.get(
  '/api/user/tickets',
  requireAuth,
  requireUser,
  requireStandbyAllowed('user_portal'),
  async (req, res) => {
  try {
    const user = await findUserById(req.session.userId);
    if (!user) {
      res.status(401).json({ error: 'Sesión no válida.' });
      return;
    }
    const data = await getUserTicketsByEmail(user.email, user.email_verified);
    res.json({
      ...data,
      displayName: user.display_name || '',
      memberSince: user.created_at || '',
      smtpConfigured: isMailerConfigured(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al cargar tus entradas.' });
  }
});

app.get(
  '/api/user/tickets/:id/png',
  requireAuth,
  requireUser,
  requireStandbyAllowed('user_portal'),
  async (req, res) => {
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
    if (ticket.revoked) {
      res.status(403).json({
        error: ticket.revoked_reason
          ? `Esta entrada ha sido anulada por el organizador (${ticket.revoked_reason}).`
          : 'Esta entrada ha sido anulada por el organizador y no se puede descargar.',
      });
      return;
    }

    const pngBuffer = await renderFullTicketPng(ticket, {
      titulo: ticket.event.titulo,
      fecha: ticket.event.fecha,
      ubicacion: ticket.event.ubicacion,
      logoUrl: ticket.event.logo_url,
      organizerUsername: ticket.event.organizer_username,
      codeFormat: ticket.event.code_format,
    });

    const namePart =
      sanitizeFilenamePart(`${ticket.event.titulo}_${ticket.nombre}_${ticket.apellidos}`) ||
      sanitizeFilenamePart(ticket.codigo_unico) ||
      `entrada_${ticket.id}`;

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `attachment; filename="${namePart}.png"`);
    logReqActor(req, {
      category: 'TICKET',
      action: 'USER_TICKET_PNG_DOWNLOADED',
      summary: `Descargó la entrada PNG de "${ticket.event.titulo}" (${ticket.codigo_unico}).`,
      metadata: { event_slug: ticket.event.slug, codigo_unico: ticket.codigo_unico },
    });
    res.send(pngBuffer);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al descargar la entrada.' });
  }
});

app.patch(
  '/api/user/profile',
  requireAuth,
  requireUser,
  requireStandbyAllowed('user_portal'),
  async (req, res) => {
    try {
      const updated = await updateUserProfile(req.session.userId, {
        displayName: req.body?.displayName ?? '',
      });
      logReqActor(req, {
        category: 'PROFILE',
        action: 'USER_PROFILE_UPDATED',
        summary: `Actualizó su nombre visible a "${updated?.display_name || '(vacío)'}".`,
        metadata: { displayName: updated?.display_name || '' },
      });
      res.json({
        ok: true,
        displayName: updated?.display_name || '',
        message: 'Nombre actualizado correctamente.',
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'No se pudo actualizar tu perfil.' });
    }
  }
);

app.post(
  '/api/user/change-password',
  requireAuth,
  requireUser,
  requireStandbyAllowed('user_portal'),
  async (req, res) => {
    try {
      await changeUserPassword(
        req.session.userId,
        req.body?.currentPassword,
        req.body?.newPassword
      );
      logReqActor(req, {
        category: 'AUTH',
        action: 'USER_PASSWORD_CHANGED',
        summary: 'El usuario cambió su propia contraseña desde "Mi cuenta y seguridad".',
      });
      res.json({
        ok: true,
        message: 'Tu contraseña se ha actualizado correctamente.',
      });
    } catch (err) {
      res.status(400).json({ error: err.message || 'No se pudo cambiar tu contraseña.' });
    }
  }
);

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
    logReqActor(req, {
      category: 'PROFILE',
      action: 'USER_DATA_EXPORTED',
      summary: 'Exportó una copia de sus datos personales (RGPD Art. 15/20).',
    });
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

app.get(
  '/api/admin/users/master-template',
  requireAuth,
  requireOrganizer,
  requireStandbyAllowed('organizer_panel'),
  async (req, res) => {
    try {
      const isAdminRole = req.session?.role === 'admin';
      const buffer = await buildMasterUsersTemplateBuffer({ allowManagers: isAdminRole });
      const filename = isAdminRole
        ? 'plantilla_usuarios_maestra.xlsx'
        : 'plantilla_usuarios_asistentes.xlsx';
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(buffer);
    } catch (err) {
      res.status(500).json({ error: err.message || 'Error al generar la plantilla de usuarios.' });
    }
  }
);

app.post(
  '/api/admin/users/bulk-upload',
  requireAuth,
  requireOrganizer,
  requireStandbyAllowed('organizer_panel'),
  (req, res) => {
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
        const isAdminRole = req.session?.role === 'admin';
        const updateExistingPassword =
          isAdminRole && String(req.body?.updateExistingPassword || '') === 'true';
        const rows = await parseMasterUsersExcelBuffer(req.file.buffer);
        const summary = await bulkImportMasterUsers(rows, {
          updateExistingPassword,
          allowManagers: isAdminRole,
        });
        const createdUserEmails = summary.credentials
          .filter((c) => c.tipo === 'Usuario' && c.action === 'created')
          .map((c) => c.identifier);
        const createdManagerNames = summary.credentials
          .filter((c) => c.tipo === 'Organizador' && c.action === 'created')
          .map((c) => c.identifier);
        logReqActor(req, {
          category: 'USER_BULK',
          action: 'USERS_BULK_IMPORTED',
          summary: `Alta masiva por Excel: ${summary.createdUsers} usuario(s) y ${summary.createdManagers} organizador(es) creados, ${summary.updated} actualizado(s), ${summary.skipped.length} omitido(s), ${summary.errors.length} error(es).`,
          metadata: {
            processed: summary.processed,
            createdUsers: summary.createdUsers,
            createdManagers: summary.createdManagers,
            updated: summary.updated,
            skipped: summary.skipped.length,
            errors: summary.errors.length,
            createdUserEmails: createdUserEmails.slice(0, 30),
            createdManagerNames: createdManagerNames.slice(0, 20),
          },
        });
        for (const c of summary.credentials) {
          if (c.tipo === 'Usuario') {
            void logActivity({
              actorRole: req.session.role,
              actorId: req.session.role === 'manager' ? req.session.managerId : null,
              actorIdentifier:
                req.session.role === 'manager'
                  ? req.manager?.username || req.session.managerUsername || ''
                  : req.adminCreds?.username || 'admin',
              targetType: 'user',
              targetIdentifier: c.identifier,
              category: isAdminRole ? 'ADMIN_CHANGE' : 'USER_BULK',
              action: c.action === 'updated' ? 'USER_UPDATED_BY_BULK_EXCEL' : 'USER_CREATED_BY_BULK_EXCEL',
              summary:
                c.action === 'updated'
                  ? 'Cuenta de usuario actualizada mediante carga masiva Excel (sin incluir contraseña).'
                  : `Cuenta de usuario creada y verificada mediante Excel por ${
                      req.session.role === 'manager'
                        ? `organizador @${req.manager?.username || req.session.managerUsername}`
                        : 'el administrador'
                    }.`,
            });
          } else if (c.tipo === 'Organizador') {
            void logActivity({
              actorRole: 'admin',
              actorIdentifier: req.adminCreds?.username || 'admin',
              targetType: 'manager',
              targetIdentifier: c.identifier,
              category: 'ADMIN_CHANGE',
              action:
                c.action === 'updated'
                  ? 'MANAGER_UPDATED_BY_BULK_EXCEL'
                  : 'MANAGER_CREATED_BY_BULK_EXCEL',
              summary:
                c.action === 'updated'
                  ? 'El administrador actualizó esta cuenta de organizador mediante Excel maestro.'
                  : 'El administrador creó esta cuenta de organizador mediante Excel maestro.',
            });
          }
        }
        res.json({ ok: true, ...summary });
      } catch (err) {
        res.status(400).json({
          error: err.message || 'No se pudo procesar el archivo Excel de usuarios.',
        });
      }
    });
  }
);

app.get('/api/admin/users', requireAuth, requireAdmin, async (req, res) => {
  try {
    const search = String(req.query.search || '');
    const users = await listRegisteredUsers(search);
    res.json({ users });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al cargar los usuarios registrados.' });
  }
});

app.post('/api/admin/users/:id/verify', requireAuth, requireAdmin, async (req, res) => {
  try {
    const verified = await adminVerifyUserEmail(req.params.id);
    if (!verified) {
      res.status(404).json({ error: 'Usuario asistente no encontrado.' });
      return;
    }
    logReqActor(req, {
      targetType: 'user',
      targetId: verified.id,
      targetIdentifier: verified.email,
      category: 'ADMIN_CHANGE',
      action: 'USER_VERIFIED_BY_ADMIN',
      summary: `El administrador verificó manualmente el correo de ${verified.email}.`,
    });
    res.json({
      ok: true,
      user: verified,
      message: `Cuenta ${verified.email} verificada manualmente. Ya puede ver y descargar sus entradas.`,
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'No se pudo verificar la cuenta.' });
  }
});

app.post('/api/admin/regenerate-user-password', requireAuth, requireAdmin, async (req, res) => {
  try {
    const email = req.body?.email;
    const customPassword = req.body?.password ?? '';
    const updated = await adminRegenerateUserPassword(email, customPassword);
    logReqActor(req, {
      targetType: 'user',
      targetIdentifier: updated.email,
      category: 'ADMIN_CHANGE',
      action: 'USER_PASSWORD_REGENERATED_BY_ADMIN',
      summary: `El administrador regeneró la contraseña de ${updated.email} directamente en pantalla (sin enviar correo).`,
    });
    const origin = getAppOrigin(req);
    const shareMessage = [
      'Hola,',
      '',
      'Tu contraseña para consultar tus entradas en Control de Acceso QR se ha actualizado:',
      `• Acceso web: ${origin}`,
      `• Correo: ${updated.email}`,
      `• Nueva contraseña: ${updated.newPassword}`,
    ].join('\n');

    res.json({
      ok: true,
      email: updated.email,
      newPassword: updated.newPassword,
      shareMessage,
      message: `Contraseña regenerada correctamente para ${updated.email}. No se ha enviado ningún correo electrónico.`,
    });
  } catch (err) {
    res.status(400).json({
      error: err.message || 'No se pudo regenerar la contraseña del usuario.',
    });
  }
});

app.post('/api/admin/send-password-reset', requireAuth, requireAdmin, async (req, res) => {
  try {
    const email = req.body?.email;
    const { user, rawToken } = await createPasswordResetToken(email);
    logReqActor(req, {
      targetType: 'user',
      targetId: user.id,
      targetIdentifier: user.email,
      category: 'ADMIN_CHANGE',
      action: 'USER_PASSWORD_RESET_SENT_BY_ADMIN',
      summary: `El administrador generó un enlace de restablecimiento de contraseña para ${user.email}.`,
    });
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

// --- CREDENCIALES PROPIAS DEL ADMINISTRADOR (SOLO ADMIN) ---

app.post('/api/admin/credentials', requireAuth, requireAdmin, async (req, res) => {
  try {
    const updated = await updateAdminCredentials({
      currentPassword: req.body?.currentPassword,
      newUsername: req.body?.newUsername,
      newPassword: req.body?.newPassword,
    });
    const newToken = createSessionToken({
      role: 'admin',
      tokenVersion: updated.token_version,
    });
    res.setHeader('Set-Cookie', buildSessionCookieHeader(req, newToken, false));
    res.json({
      ok: true,
      username: updated.username,
      usernameChanged: updated.usernameChanged,
      passwordChanged: updated.passwordChanged,
      manager: buildAdminManagerView(updated),
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'No se pudieron actualizar las credenciales.' });
  }
});

// --- ADMINISTRACIÓN DE CUENTAS DE GESTORES (SOLO ADMIN) ---

app.get('/api/admin/managers', requireAuth, requireAdmin, async (_req, res) => {
  try {
    const managers = await listManagers();
    res.json({ managers });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al cargar los gestores.' });
  }
});

app.post('/api/admin/managers', requireAuth, requireAdmin, async (req, res) => {
  try {
    const manager = await createManager(req.body || {});
    logReqActor(req, {
      targetType: 'manager',
      targetId: manager.id,
      targetIdentifier: manager.username,
      category: 'ADMIN_CHANGE',
      action: 'MANAGER_CREATED_BY_ADMIN',
      summary: `El administrador creó la cuenta de organizador @${manager.username} (${
        manager.max_events > 0 ? `límite ${manager.max_events} eventos` : 'eventos ilimitados'
      }${manager.expires_at ? `, caduca ${manager.expires_at}` : ''}).`,
      metadata: {
        display_name: manager.display_name,
        email: manager.email,
        max_events: manager.max_events,
        expires_at: manager.expires_at,
        must_change_password: manager.must_change_password,
      },
    });
    const origin = getAppOrigin(req);
    const initialPass = String(req.body?.password ?? '');
    const welcomeMessage = [
      `Hola ${manager.display_name || manager.username},`,
      '',
      'Tu cuenta de Organizador / Gestor de Entradas QR ya está activa.',
      '',
      `• Acceso web: ${origin}`,
      `• Pestaña: "Organizador / Puerta" → "Usuario y contraseña"`,
      `• Usuario: ${manager.username}`,
      `• Contraseña inicial: ${initialPass}`,
      manager.max_events > 0 ? `• Límite de eventos: ${manager.max_events}` : null,
      manager.expires_at ? `• Acceso válido hasta: ${manager.expires_at}` : null,
      '',
      manager.must_change_password
        ? 'Al iniciar sesión por primera vez, la app te pedirá cambiar esta contraseña por una privada tuya.'
        : 'Puedes cambiar tu contraseña en cualquier momento desde tu panel.',
    ]
      .filter((line) => line !== null)
      .join('\n');

    res.status(201).json({ ok: true, manager, welcomeMessage });
  } catch (err) {
    res.status(400).json({ error: err.message || 'No se pudo crear el gestor.' });
  }
});

app.patch('/api/admin/managers/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const previous = await findManagerById(req.params.id);
    if (!previous) {
      res.status(404).json({ error: 'Gestor no encontrado.' });
      return;
    }
    const updated = await updateManager(req.params.id, req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'Gestor no encontrado.' });
      return;
    }
    const usernameChanged = updated.username !== previous.username;
    const changes = [];
    if (usernameChanged) changes.push(`usuario: @${previous.username} → @${updated.username}`);
    if (updated.display_name !== previous.display_name)
      changes.push(`nombre: "${previous.display_name || '—'}" → "${updated.display_name || '—'}"`);
    if (updated.email !== previous.email)
      changes.push(`correo: "${previous.email || '—'}" → "${updated.email || '—'}"`);
    if (updated.max_events !== previous.max_events)
      changes.push(
        `límite de eventos: ${previous.max_events || 'ilimitado'} → ${updated.max_events || 'ilimitado'}`
      );
    if (updated.expires_at !== previous.expires_at)
      changes.push(
        `caducidad: ${previous.expires_at || 'ninguna'} → ${updated.expires_at || 'ninguna'}`
      );
    if (updated.active !== previous.active)
      changes.push(updated.active ? 'estado: Reactivado' : 'estado: Acceso suspendido/revocado');

    if (changes.length > 0) {
      logReqActor(req, {
        targetType: 'manager',
        targetId: updated.id,
        targetIdentifier: updated.username,
        category: 'ADMIN_CHANGE',
        action:
          updated.active !== previous.active
            ? updated.active
              ? 'MANAGER_REACTIVATED_BY_ADMIN'
              : 'MANAGER_REVOKED_BY_ADMIN'
            : 'MANAGER_UPDATED_BY_ADMIN',
        level: updated.active !== previous.active && !updated.active ? 'WARN' : 'INFO',
        summary: `El administrador modificó la cuenta @${updated.username}: ${changes.join(' · ')}.`,
        metadata: { changes },
      });
    }
    const origin = getAppOrigin(req);
    const noticeMessage = usernameChanged
      ? [
          `Hola ${updated.display_name || updated.username},`,
          '',
          'El administrador ha actualizado tu nombre de usuario en Control de Acceso QR:',
          `• Acceso web: ${origin}`,
          `• Nuevo usuario: ${updated.username}`,
          '• Contraseña: tu contraseña actual se mantiene igual.',
        ].join('\n')
      : undefined;

    res.json({ ok: true, manager: updated, usernameChanged, noticeMessage });
  } catch (err) {
    res.status(400).json({ error: err.message || 'No se pudo actualizar el gestor.' });
  }
});

app.post('/api/admin/managers/:id/reset-password', requireAuth, requireAdmin, async (req, res) => {
  try {
    const newPass = String(req.body?.password ?? '');
    const mustChange = req.body?.must_change_password !== false;
    const updated = await resetManagerPassword(req.params.id, newPass, mustChange);
    if (!updated) {
      res.status(404).json({ error: 'Gestor no encontrado.' });
      return;
    }
    logReqActor(req, {
      targetType: 'manager',
      targetId: updated.id,
      targetIdentifier: updated.username,
      category: 'ADMIN_CHANGE',
      action: 'MANAGER_PASSWORD_RESET_BY_ADMIN',
      summary: `El administrador restableció la contraseña de @${updated.username} (${
        mustChange ? 'con cambio obligatorio al entrar' : 'sin cambio obligatorio'
      }).`,
      metadata: { must_change_password: mustChange },
    });
    const origin = getAppOrigin(req);
    const welcomeMessage = [
      `Hola ${updated.display_name || updated.username},`,
      '',
      'Se ha restablecido la contraseña de tu cuenta de Gestor de Entradas QR:',
      `• Acceso web: ${origin}`,
      `• Usuario: ${updated.username}`,
      `• Nueva contraseña temporal: ${newPass}`,
      mustChange ? 'Al entrar deberás elegir una contraseña personal nueva.' : '',
    ]
      .filter(Boolean)
      .join('\n');

    res.json({ ok: true, manager: updated, welcomeMessage });
  } catch (err) {
    res.status(400).json({ error: err.message || 'No se pudo restablecer la contraseña.' });
  }
});

app.delete('/api/admin/managers/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    const existing = await findManagerById(req.params.id);
    const deleted = await deleteManager(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Gestor no encontrado.' });
      return;
    }
    if (existing) {
      logReqActor(req, {
        targetType: 'manager',
        targetId: existing.id,
        targetIdentifier: existing.username,
        category: 'ADMIN_CHANGE',
        action: 'MANAGER_DELETED_BY_ADMIN',
        level: 'WARN',
        summary: `El administrador eliminó la cuenta de organizador @${existing.username}.`,
      });
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message || 'No se pudo eliminar el gestor.' });
  }
});

// --- REPORTES DE ACTIVIDAD PARA ADMINISTRADOR MAESTRO (ORGANIZADORES Y USUARIOS BÁSICOS) ---

app.get('/api/admin/managers/:id/report', requireAuth, requireAdmin, async (req, res) => {
  try {
    const report = await getManagerActivityReport(req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Organizador no encontrado.' });
      return;
    }
    res.json({ ok: true, report });
  } catch (err) {
    res.status(500).json({ error: err.message || 'No se pudo generar el reporte del organizador.' });
  }
});

app.get('/api/admin/managers/:id/report/export', requireAuth, requireAdmin, async (req, res) => {
  try {
    const report = await getManagerActivityReport(req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Organizador no encontrado.' });
      return;
    }
    const buffer = await buildManagerReportExcelBuffer(report);
    const safeUser = sanitizeFilenamePart(report.subject.username) || `organizador_${report.subject.id}`;
    const dateTag = new Date().toISOString().slice(0, 10);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="reporte_organizador_${safeUser}_${dateTag}.xlsx"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err.message || 'No se pudo exportar el reporte en Excel.' });
  }
});

app.get('/api/admin/users/:id/report', requireAuth, requireAdmin, async (req, res) => {
  try {
    const report = await getUserActivityReport(req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Usuario asistente no encontrado.' });
      return;
    }
    res.json({ ok: true, report });
  } catch (err) {
    res.status(500).json({ error: err.message || 'No se pudo generar el reporte del usuario.' });
  }
});

app.get('/api/admin/users/:id/report/export', requireAuth, requireAdmin, async (req, res) => {
  try {
    const report = await getUserActivityReport(req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Usuario asistente no encontrado.' });
      return;
    }
    const buffer = await buildUserReportExcelBuffer(report);
    const safeEmail = sanitizeFilenamePart(report.subject.email) || `usuario_${report.subject.id}`;
    const dateTag = new Date().toISOString().slice(0, 10);
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="reporte_usuario_${safeEmail}_${dateTag}.xlsx"`
    );
    res.send(buffer);
  } catch (err) {
    res.status(500).json({ error: err.message || 'No se pudo exportar el reporte del usuario.' });
  }
});

// --- AJUSTES PROPIOS DEL GESTOR (CONTRASEÑA Y MARCA PROPIA) ---

app.post('/api/manager/change-password', requireAuth, async (req, res) => {
  try {
    if (req.session.role !== 'manager') {
      res.status(403).json({ error: 'Esta acción solo aplica a cuentas de gestor.' });
      return;
    }
    const updated = await changeManagerOwnPassword(
      req.session.managerId,
      req.body?.currentPassword,
      req.body?.newPassword
    );
    const newToken = createSessionToken({
      role: 'manager',
      managerId: updated.id,
      managerUsername: updated.username,
      tokenVersion: updated.token_version,
    });
    res.setHeader('Set-Cookie', buildSessionCookieHeader(req, newToken, false));
    logReqActor(req, {
      category: 'AUTH',
      action: 'MANAGER_PASSWORD_CHANGED',
      summary: `El organizador @${updated.username} cambió su propia contraseña.`,
    });
    res.json({ ok: true, manager: updated });
  } catch (err) {
    res.status(400).json({ error: err.message || 'No se pudo cambiar la contraseña.' });
  }
});

app.post('/api/manager/logo', requireAuth, (req, res) => {
  if (req.session.role !== 'manager') {
    res.status(403).json({ error: 'Solo disponible para cuentas de gestor.' });
    return;
  }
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
      const updated = await setManagerLogo(req.session.managerId, dataUrl);
      logReqActor(req, {
        category: 'PROFILE',
        action: 'MANAGER_LOGO_UPDATED',
        summary: 'Actualizó su logotipo de marca blanca.',
      });
      res.json({ ok: true, logoUrl: dataUrl, hasCustomLogo: true, manager: updated });
    } catch (err) {
      res.status(400).json({ error: err.message || 'No se pudo guardar el logo.' });
    }
  });
});

app.delete('/api/manager/logo', requireAuth, async (req, res) => {
  try {
    if (req.session.role !== 'manager') {
      res.status(403).json({ error: 'Solo disponible para cuentas de gestor.' });
      return;
    }
    const updated = await setManagerLogo(req.session.managerId, '');
    logReqActor(req, {
      category: 'PROFILE',
      action: 'MANAGER_LOGO_RESET',
      summary: 'Restauró el logotipo oficial por defecto.',
    });
    const globalLogo = await getGlobalBrandLogo();
    res.json({
      ok: true,
      logoUrl: globalLogo || '/logo.png',
      hasCustomLogo: false,
      manager: updated,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al restaurar el logo.' });
  }
});

// --- ETIQUETAS PERSONALIZADAS PERMANENTES ---

app.get('/api/tags', requireAuth, requireStaff, async (req, res) => {
  try {
    const ownerId = req.session.role === 'manager' ? req.session.managerId : null;
    const tags = await listCustomTags(ownerId);
    res.json({ tags });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al cargar etiquetas.' });
  }
});

app.post('/api/tags', requireAuth, requireOrganizer, async (req, res) => {
  try {
    const ownerId = req.session.role === 'manager' ? req.session.managerId : null;
    const tag = await createCustomTag({
      ownerManagerId: ownerId,
      nombre: req.body?.nombre,
      tone: req.body?.tone,
    });
    res.status(201).json({ ok: true, tag });
  } catch (err) {
    res.status(400).json({ error: err.message || 'No se pudo crear la etiqueta.' });
  }
});

app.delete('/api/tags/:id', requireAuth, requireOrganizer, async (req, res) => {
  try {
    const ownerId = req.session.role === 'manager' ? req.session.managerId : null;
    const isAdmin = req.session.role === 'admin';
    const deleted = await deleteCustomTag(req.params.id, ownerId, isAdmin);
    if (!deleted) {
      res.status(404).json({ error: 'Etiqueta no encontrada.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message || 'No se pudo eliminar la etiqueta.' });
  }
});

// --- LISTA NEGRA GLOBAL (ADMIN / GESTOR) ---

app.get('/api/blacklist', requireAuth, requireOrganizer, async (req, res) => {
  try {
    const isAdmin = req.session.role === 'admin';
    const ownerManagerId = req.session.role === 'manager' ? req.session.managerId : null;
    const entries = await listBlacklistEntries({ ownerManagerId, isAdmin });
    res.json({ entries });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al cargar la lista negra.' });
  }
});

app.post('/api/blacklist', requireAuth, requireOrganizer, async (req, res) => {
  try {
    const ownerManagerId = req.session.role === 'manager' ? req.session.managerId : null;
    const entry = await addBlacklistEntry({
      ownerManagerId,
      eventId: null,
      field_type: req.body?.field_type,
      value: req.body?.value,
      reason: req.body?.reason,
    });
    res.status(201).json({ ok: true, entry });
  } catch (err) {
    res.status(400).json({ error: err.message || 'No se pudo añadir a la lista negra.' });
  }
});

app.delete('/api/blacklist/:id', requireAuth, requireOrganizer, async (req, res) => {
  try {
    const isAdmin = req.session.role === 'admin';
    const ownerManagerId = req.session.role === 'manager' ? req.session.managerId : null;
    const deleted = await deleteBlacklistEntry(req.params.id, { ownerManagerId, isAdmin });
    if (!deleted) {
      res.status(404).json({ error: 'Registro no encontrado en la lista negra.' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: err.message || 'No se pudo eliminar el registro.' });
  }
});

// --- GESTIÓN DE EVENTOS (ADMIN Y GESTORES AUTORIZADOS) ---

app.get('/api/events', requireAuth, requireOrganizer, async (req, res) => {
  try {
    const ownerId = req.session.role === 'manager' ? req.session.managerId : null;
    const events = await listEvents(true, ownerId);
    res.json({ events });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al cargar los eventos.' });
  }
});

app.post(
  '/api/events',
  requireAuth,
  requireOrganizer,
  requireStandbyAllowed('organizer_panel'),
  async (req, res) => {
  try {
    const ownerId = req.session.role === 'manager' ? req.session.managerId : null;
    const event = await createEvent(req.body || {}, ownerId);
    logReqActor(req, {
      targetType: 'event',
      targetId: event.id,
      targetIdentifier: event.slug,
      category: 'EVENT',
      action: 'EVENT_CREATED',
      summary: `Creó el evento "${event.titulo}" (${
        event.code_format === 'barcode' ? 'Código de barras' : 'Código QR'
      }${event.fecha ? ` · ${event.fecha}` : ''}).`,
      metadata: {
        slug: event.slug,
        titulo: event.titulo,
        code_format: event.code_format,
        fecha: event.fecha,
        ubicacion: event.ubicacion,
      },
    });
    res.status(201).json({ ok: true, event });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Error al crear el evento.' });
  }
});

app.get('/api/events/:slug', requireAuth, resolveEventMiddleware, (req, res) => {
  res.json({ event: req.event });
});

app.put(
  '/api/events/:slug',
  requireAuth,
  requireStandbyAllowed('organizer_panel'),
  resolveEventMiddleware,
  async (req, res) => {
  try {
    const payload = {
      titulo: req.body?.titulo,
      fecha: req.body?.fecha,
      event_date: req.body?.event_date,
      ubicacion: req.body?.ubicacion,
      anti_passback_minutes: req.body?.anti_passback_minutes,
      code_format: req.body?.code_format,
    };
    if (
      (req.session.role === 'admin' || req.session.role === 'manager') &&
      req.body?.access_password !== undefined
    ) {
      payload.access_password = req.body.access_password;
    }
    const updated = await updateEventBySlug(req.event.slug, payload);
    logReqActor(req, {
      targetType: 'event',
      targetId: updated.id,
      targetIdentifier: updated.slug,
      category: 'EVENT',
      action: 'EVENT_SETTINGS_UPDATED',
      summary: `Actualizó la configuración del evento "${updated.titulo}".`,
      metadata: {
        slug: updated.slug,
        code_format: updated.code_format,
        anti_passback_minutes: updated.anti_passback_minutes,
      },
    });
    res.json({ ok: true, event: updated });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Error al actualizar el evento.' });
  }
});

app.patch(
  '/api/events/:slug/owner',
  requireAuth,
  requireAdmin,
  resolveEventMiddleware,
  async (req, res) => {
    try {
      const previousOwnerId = req.event.owner_manager_id ?? null;
      const newOwnerId = req.body?.owner_manager_id ?? null;
      const updated = await reassignEventOwner(req.event.slug, newOwnerId);
      if (!updated) {
        res.status(404).json({ error: 'Evento no encontrado.' });
        return;
      }
      if (previousOwnerId && previousOwnerId !== updated.owner_manager_id) {
        logReqActor(req, {
          targetType: 'manager',
          targetId: previousOwnerId,
          category: 'ADMIN_CHANGE',
          action: 'EVENT_REASSIGNED_BY_ADMIN',
          summary: `El administrador transfirió el evento "${updated.titulo}" fuera de esta cuenta hacia @${updated.organizer_username}.`,
          metadata: { slug: updated.slug, new_owner: updated.organizer_username },
        });
      }
      if (updated.owner_manager_id && updated.owner_manager_id !== previousOwnerId) {
        logReqActor(req, {
          targetType: 'manager',
          targetId: updated.owner_manager_id,
          targetIdentifier: updated.organizer_username,
          category: 'ADMIN_CHANGE',
          action: 'EVENT_REASSIGNED_BY_ADMIN',
          summary: `El administrador asignó el evento "${updated.titulo}" a esta cuenta (@${updated.organizer_username}).`,
          metadata: { slug: updated.slug },
        });
      }
      res.json({ ok: true, event: updated });
    } catch (err) {
      res.status(400).json({ error: err.message || 'No se pudo reasignar el evento.' });
    }
  }
);

app.delete(
  '/api/events/:slug',
  requireAuth,
  requireOrganizer,
  requireStandbyAllowed('organizer_panel'),
  resolveEventMiddleware,
  async (req, res) => {
    try {
      await deleteEventBySlug(req.event.slug);
      logReqActor(req, {
        targetType: 'event',
        targetId: req.event.id,
        targetIdentifier: req.event.slug,
        category: 'EVENT',
        action: 'EVENT_DELETED',
        level: 'WARN',
        summary: `Eliminó el evento "${req.event.titulo}" (${req.event.slug}).`,
        metadata: { slug: req.event.slug, titulo: req.event.titulo },
      });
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

app.post(
  '/api/events/:slug/attendees',
  requireAuth,
  requireStandbyAllowed('organizer_panel'),
  resolveEventMiddleware,
  async (req, res) => {
  try {
    const result = await createAttendee(req.event.id, req.body || {});
    logReqActor(req, {
      targetType: 'event',
      targetId: req.event.id,
      targetIdentifier: req.event.slug,
      category: 'ATTENDEE',
      action: 'ATTENDEE_CREATED',
      summary: `Creó ${result.createdCount || 1} entrada(s) manual(es) para "${result.attendee.nombre} ${result.attendee.apellidos}" en "${req.event.titulo}".`,
      metadata: {
        slug: req.event.slug,
        createdCount: result.createdCount || 1,
        tipo_entrada: result.attendee.tipo_entrada,
      },
    });
    res.status(201).json({ ok: true, ...result });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Error al añadir el asistente.' });
  }
});

app.post(
  '/api/events/:slug/attendees/upload',
  requireAuth,
  requireStandbyAllowed('organizer_panel'),
  resolveEventMiddleware,
  (req, res) => {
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
      logReqActor(req, {
        targetType: 'event',
        targetId: req.event.id,
        targetIdentifier: req.event.slug,
        category: 'ATTENDEE',
        action: 'ATTENDEES_EXCEL_IMPORTED',
        summary: `Importó Excel de asistentes en "${req.event.titulo}" (modo ${mode}): ${summary.inserted} nueva(s), ${summary.updated} actualizada(s).`,
        metadata: {
          slug: req.event.slug,
          mode,
          inserted: summary.inserted,
          updated: summary.updated,
        },
      });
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

app.delete(
  '/api/events/:slug/attendees',
  requireAuth,
  requireStandbyAllowed('organizer_panel'),
  resolveEventMiddleware,
  async (req, res) => {
  try {
    const result = await clearAllAttendees(req.event.id);
    logReqActor(req, {
      targetType: 'event',
      targetId: req.event.id,
      targetIdentifier: req.event.slug,
      category: 'ATTENDEE',
      action: 'ATTENDEES_CLEARED',
      level: 'WARN',
      summary: `Limpió toda la lista de asistentes del evento "${req.event.titulo}".`,
      metadata: { slug: req.event.slug },
    });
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
      const requestedStatus =
        req.body?.status === 'NO' || req.body?.status === 'SÍ' ? req.body.status : null;
      const standbyFeature =
        req.session?.role === 'event' || requestedStatus === 'NO'
          ? 'door_scanner'
          : 'organizer_panel';
      const settings = await getStandbySettings();
      if (
        settings.enabled &&
        settings.disabled_features[standbyFeature] &&
        !isSessionExempt(settings, req.session, req.manager)
      ) {
        res.status(503).json({
          error: settings.message,
          code: 'APP_STANDBY',
          feature: standbyFeature,
          standbyMessage: settings.message,
        });
        return;
      }

      const result = await toggleAttendeeStatus(req.event.id, req.params.id, requestedStatus);
      if (!result) {
        res.status(404).json({ error: 'Asistente no encontrado.' });
        return;
      }
      logReqActor(req, {
        targetType: 'event',
        targetId: req.event.id,
        targetIdentifier: req.event.slug,
        category: 'SCAN',
        action: result.attendee.ha_entrado === 'NO' ? 'ATTENDEE_CHECKIN_UNDONE' : 'ATTENDEE_MANUAL_CHECKIN',
        summary: `${
          result.attendee.ha_entrado === 'NO' ? 'Deshizo el acceso' : 'Marcó acceso manual'
        } de ${result.attendee.nombre} ${result.attendee.apellidos} (${result.attendee.codigo_unico}) en "${req.event.titulo}".`,
        metadata: {
          slug: req.event.slug,
          codigo_unico: result.attendee.codigo_unico,
          ha_entrado: result.attendee.ha_entrado,
        },
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(500).json({ error: err.message || 'Error al cambiar el estado.' });
    }
  }
);

app.patch(
  '/api/events/:slug/attendees/:id/revoke',
  requireAuth,
  requireStandbyAllowed('organizer_panel'),
  resolveEventMiddleware,
  async (req, res) => {
    try {
      const revoked = req.body?.revoked !== false;
      const reason = req.body?.reason ?? '';
      const result = await setAttendeeRevoked(req.event.id, req.params.id, revoked, reason);
      if (!result) {
        res.status(404).json({ error: 'Asistente no encontrado.' });
        return;
      }
      logReqActor(req, {
        targetType: 'event',
        targetId: req.event.id,
        targetIdentifier: req.event.slug,
        category: 'SECURITY',
        action: revoked ? 'ATTENDEE_REVOKED' : 'ATTENDEE_RESTORED',
        level: revoked ? 'WARN' : 'INFO',
        summary: `${revoked ? 'Anuló' : 'Restauró'} la entrada ${result.attendee.codigo_unico} (${result.attendee.nombre} ${result.attendee.apellidos}) en "${req.event.titulo}"${reason ? ` · Motivo: ${reason}` : ''}.`,
        metadata: { slug: req.event.slug, codigo_unico: result.attendee.codigo_unico },
      });
      res.json({ ok: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message || 'No se pudo actualizar la anulación.' });
    }
  }
);

// --- LISTA NEGRA POR EVENTO ---

app.get(
  '/api/events/:slug/blacklist',
  requireAuth,
  resolveEventMiddleware,
  async (req, res) => {
    try {
      const entries = await listBlacklistEntries({ eventId: req.event.id });
      res.json({ entries });
    } catch (err) {
      res.status(500).json({ error: err.message || 'Error al cargar lista negra del evento.' });
    }
  }
);

app.post(
  '/api/events/:slug/blacklist',
  requireAuth,
  resolveEventMiddleware,
  async (req, res) => {
    try {
      const ownerManagerId =
        req.session.role === 'manager'
          ? req.session.managerId
          : req.event.owner_manager_id ?? null;
      const entry = await addBlacklistEntry({
        ownerManagerId,
        eventId: req.event.id,
        field_type: req.body?.field_type,
        value: req.body?.value,
        reason: req.body?.reason,
      });
      res.status(201).json({ ok: true, entry });
    } catch (err) {
      res.status(400).json({ error: err.message || 'No se pudo añadir a la lista negra.' });
    }
  }
);

app.delete(
  '/api/events/:slug/blacklist/:id',
  requireAuth,
  resolveEventMiddleware,
  async (req, res) => {
    try {
      const isAdmin = req.session.role === 'admin';
      const ownerManagerId = req.session.role === 'manager' ? req.session.managerId : null;
      const deleted = await deleteBlacklistEntry(req.params.id, { ownerManagerId, isAdmin });
      if (!deleted) {
        res.status(404).json({ error: 'Registro no encontrado.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err.message || 'No se pudo eliminar el registro.' });
    }
  }
);

// --- RESTRICCIONES POR FRANJA HORARIA ---

app.get(
  '/api/events/:slug/time-windows',
  requireAuth,
  resolveEventMiddleware,
  async (req, res) => {
    try {
      const rules = await listTimeWindowRules(req.event.id);
      res.json({ rules });
    } catch (err) {
      res.status(500).json({ error: err.message || 'Error al cargar franjas horarias.' });
    }
  }
);

app.post(
  '/api/events/:slug/time-windows',
  requireAuth,
  resolveEventMiddleware,
  async (req, res) => {
    try {
      const rule = await upsertTimeWindowRule(req.event.id, {
        nombre: req.body?.nombre,
        hora_inicio: req.body?.hora_inicio,
        hora_limite: req.body?.hora_limite,
      });
      res.status(201).json({ ok: true, rule });
    } catch (err) {
      res.status(400).json({ error: err.message || 'No se pudo guardar la franja horaria.' });
    }
  }
);

app.delete(
  '/api/events/:slug/time-windows/:id',
  requireAuth,
  resolveEventMiddleware,
  async (req, res) => {
    try {
      const deleted = await deleteTimeWindowRule(req.event.id, req.params.id);
      if (!deleted) {
        res.status(404).json({ error: 'Regla horaria no encontrada.' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err.message || 'No se pudo eliminar la regla.' });
    }
  }
);

app.post(
  '/api/events/:slug/scan',
  requireAuth,
  requireStandbyAllowed('door_scanner'),
  resolveEventMiddleware,
  async (req, res) => {
  try {
    const code = req.body?.code;
    const inspectOnly = Boolean(req.body?.inspectOnly);
    const deviceId = String(req.body?.deviceId ?? '');
    const clientOpId = req.body?.clientOpId ? String(req.body.clientOpId) : null;
    const result = await validateAndCheckIn(req.event.id, code, {
      inspectOnly,
      deviceId,
      clientOpId,
      antiPassbackMinutes: req.event.anti_passback_minutes || 0,
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error al validar el código.' });
  }
});

app.get(
  '/api/events/:slug/door-search',
  requireAuth,
  requireStandbyAllowed('door_scanner'),
  resolveEventMiddleware,
  async (req, res) => {
  try {
    const q = String(req.query.q || '');
    const results = await searchAttendeesForDoor(req.event.id, q);
    res.json({ attendees: results });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Error en la búsqueda de puerta.' });
  }
});

app.get(
  '/api/events/:slug/offline-bundle',
  requireAuth,
  requireStandbyAllowed('door_scanner'),
  resolveEventMiddleware,
  async (req, res) => {
    try {
      const bundle = await getOfflineEventBundle(req.event);
      res.json(bundle);
    } catch (err) {
      res.status(500).json({ error: err.message || 'Error al preparar caché offline.' });
    }
  }
);

app.post(
  '/api/events/:slug/offline-sync',
  requireAuth,
  requireStandbyAllowed('door_scanner'),
  resolveEventMiddleware,
  async (req, res) => {
    try {
      const operations = Array.isArray(req.body?.operations) ? req.body.operations : [];
      const result = await syncOfflineOperations(req.event, operations);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err.message || 'Error al sincronizar lecturas offline.' });
    }
  }
);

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

app.get(
  '/api/events/:slug/qr-zip',
  requireAuth,
  requireStandbyAllowed('ticket_printing'),
  resolveEventMiddleware,
  async (req, res) => {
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
      organizerUsername: req.event.organizer_username,
      codeFormat: req.event.code_format,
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
