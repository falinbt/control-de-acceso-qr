import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'acceso_qr_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 días

export function getAppUsername() {
  return process.env.APP_USERNAME?.trim() || 'admin';
}

export function getAppPassword() {
  const envPass = process.env.APP_PASSWORD?.trim();
  if (envPass) return envPass;
  if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
    throw new Error(
      'Configuración insegura: debes definir la variable de entorno APP_PASSWORD en producción.'
    );
  }
  return 'admin';
}

function getLegacySigningSecret() {
  const password = getAppPassword();
  const salt = process.env.TURSO_AUTH_TOKEN?.trim() || 'dev-local-only-salt';
  return crypto.createHash('sha256').update(`${password}::${salt}`).digest();
}

function getSigningSecret() {
  const dedicated = process.env.SESSION_SECRET?.trim();
  if (dedicated) {
    return crypto.createHash('sha256').update(`session-v2::${dedicated}`).digest();
  }
  return getLegacySigningSecret();
}

function deriveEncryptionKey(secretBuf) {
  return crypto
    .createHash('sha256')
    .update(Buffer.concat([Buffer.from('event-pass-enc-v1::'), secretBuf]))
    .digest();
}

function getEncryptionKey() {
  return deriveEncryptionKey(getSigningSecret());
}

/** Cifra contraseñas de puerta en reposo con AES-256-GCM */
export function encryptAtRest(plainText) {
  const clean = String(plainText ?? '').trim();
  if (!clean) return '';
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

function decryptWithKey(ivB64, tagB64, dataB64, keyBuf) {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    keyBuf,
    Buffer.from(ivB64, 'base64url')
  );
  decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataB64, 'base64url')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function decryptAtRest(storedValue) {
  const raw = String(storedValue ?? '').trim();
  if (!raw) return '';
  if (!raw.startsWith('enc:v1:')) {
    return raw;
  }
  const body = raw.slice('enc:v1:'.length);
  const [ivB64, tagB64, dataB64] = body.split('.');
  if (!ivB64 || !tagB64 || !dataB64) return '';

  try {
    return decryptWithKey(ivB64, tagB64, dataB64, getEncryptionKey());
  } catch {
    // Retrocompatibilidad al activar SESSION_SECRET por primera vez sobre contraseñas cifradas antes
    if (process.env.SESSION_SECRET?.trim()) {
      try {
        return decryptWithKey(
          ivB64,
          tagB64,
          dataB64,
          deriveEncryptionKey(getLegacySigningSecret())
        );
      } catch {
        return '';
      }
    }
    return '';
  }
}

function timingSafeStringEqual(a, b) {
  const expected = Buffer.from(String(a ?? ''), 'utf8');
  const provided = Buffer.from(String(b ?? ''), 'utf8');
  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(expected, provided);
}

export function verifyPassword(candidate) {
  return timingSafeStringEqual(getAppPassword(), candidate);
}

export function verifyAdminCredentials(username, password) {
  const cleanUser = String(username ?? '').trim().toLowerCase();
  const expectedUser = getAppUsername().toLowerCase();
  if (!cleanUser) return false;
  return timingSafeStringEqual(expectedUser, cleanUser) && verifyPassword(password);
}

/** Hash seguro con scrypt y salt aleatoria para contraseñas de usuarios y gestores */
export function hashUserPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plainPassword), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyUserPassword(plainPassword, storedHash) {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;

  const expectedBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(String(plainPassword ?? ''), salt, 64);
  if (expectedBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, derivedBuf);
}

/**
 * Crea un token firmado sin estado compatible con entornos serverless.
 * - Admin: { role: 'admin' }
 * - Gestor autorizado: { role: 'manager', managerId, managerUsername, tokenVersion }
 * - Solo un evento: { role: 'event', eventId: number, eventSlug: string }
 * - Usuario asistente: { role: 'user', userId: number, userEmail: string }
 */
export function createSessionToken(claims = { role: 'admin' }) {
  const role =
    claims.role === 'event'
      ? 'event'
      : claims.role === 'user'
        ? 'user'
        : claims.role === 'manager'
          ? 'manager'
          : 'admin';

  const payloadObj = {
    v: 3,
    role,
    eventId: role === 'event' ? Number(claims.eventId) : null,
    eventSlug: role === 'event' ? String(claims.eventSlug || '') : null,
    userId: role === 'user' ? Number(claims.userId) : null,
    userEmail: role === 'user' ? String(claims.userEmail || '').toLowerCase() : null,
    managerId: role === 'manager' ? Number(claims.managerId) : null,
    managerUsername: role === 'manager' ? String(claims.managerUsername || '').toLowerCase() : null,
    tokenVersion:
      role === 'manager' || role === 'admin' ? Number(claims.tokenVersion ?? 1) : null,
    exp: Date.now() + SESSION_TTL_MS,
  };

  const payload = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');

  return `${payload}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');

  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const providedBuf = Buffer.from(sig, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return null;
  if (!crypto.timingSafeEqual(expectedBuf, providedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed || (parsed.v !== 2 && parsed.v !== 3)) return null;
    if (!Number.isFinite(parsed.exp) || Date.now() > parsed.exp) return null;

    if (parsed.role === 'admin') {
      return {
        role: 'admin',
        eventId: null,
        eventSlug: null,
        userId: null,
        userEmail: null,
        managerId: null,
        managerUsername: getAppUsername(),
        tokenVersion:
          parsed.tokenVersion !== null && parsed.tokenVersion !== undefined
            ? Number(parsed.tokenVersion)
            : null,
      };
    }
    if (
      parsed.role === 'manager' &&
      Number.isInteger(parsed.managerId) &&
      parsed.managerUsername
    ) {
      return {
        role: 'manager',
        eventId: null,
        eventSlug: null,
        userId: null,
        userEmail: null,
        managerId: parsed.managerId,
        managerUsername: String(parsed.managerUsername).toLowerCase(),
        tokenVersion: Number(parsed.tokenVersion ?? 1),
      };
    }
    if (parsed.role === 'event' && Number.isInteger(parsed.eventId) && parsed.eventSlug) {
      return {
        role: 'event',
        eventId: parsed.eventId,
        eventSlug: String(parsed.eventSlug),
        userId: null,
        userEmail: null,
        managerId: null,
        managerUsername: null,
        tokenVersion: null,
      };
    }
    if (parsed.role === 'user' && Number.isInteger(parsed.userId) && parsed.userEmail) {
      return {
        role: 'user',
        eventId: null,
        eventSlug: null,
        userId: parsed.userId,
        userEmail: String(parsed.userEmail).toLowerCase(),
        managerId: null,
        managerUsername: null,
        tokenVersion: null,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader = '') {
  const cookies = {};
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

export function getSessionFromRequest(req) {
  const cookies = parseCookies(req.headers.cookie || '');
  const cookieSession = verifySessionToken(cookies[SESSION_COOKIE_NAME]);
  if (cookieSession) {
    return cookieSession;
  }

  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const bearerSession = verifySessionToken(token);
    if (bearerSession) {
      return bearerSession;
    }
  }

  return null;
}

export function canAccessEvent(session, event) {
  if (!session || !event) return false;
  if (session.role === 'admin') return true;
  if (session.role === 'manager') {
    return (
      Number.isInteger(session.managerId) &&
      Number(event.owner_manager_id) === Number(session.managerId)
    );
  }
  return (
    session.role === 'event' &&
    Number(session.eventId) === Number(event.id) &&
    session.eventSlug === event.slug
  );
}

export function buildSessionCookieHeader(req, token, clear = false) {
  const isHttps =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    Boolean(process.env.VERCEL);

  const attrs = [
    `${SESSION_COOKIE_NAME}=${clear ? '' : encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    clear ? 'Max-Age=0' : `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];

  if (isHttps) {
    attrs.push('Secure');
  }

  return attrs.join('; ');
}

export function requireAdmin(req, res, next) {
  if (req.session?.role === 'admin') {
    next();
    return;
  }
  res.status(403).json({
    error: 'Solo el administrador principal puede realizar esta acción.',
    code: 'FORBIDDEN',
  });
}

export function requireOrganizer(req, res, next) {
  if (req.session?.role === 'admin' || req.session?.role === 'manager') {
    next();
    return;
  }
  res.status(403).json({
    error: 'Solo administradores o gestores autorizados pueden realizar esta acción.',
    code: 'FORBIDDEN',
  });
}

export function requireStaff(req, res, next) {
  if (
    req.session?.role === 'admin' ||
    req.session?.role === 'manager' ||
    req.session?.role === 'event'
  ) {
    next();
    return;
  }
  res.status(403).json({
    error: 'Solo organizadores o personal de puerta pueden acceder a este recurso.',
    code: 'FORBIDDEN',
  });
}

export function requireUser(req, res, next) {
  if (req.session?.role === 'user' && req.session.userEmail) {
    next();
    return;
  }
  res.status(403).json({
    error: 'Inicia sesión con tu correo de asistente para ver tus entradas.',
    code: 'FORBIDDEN',
  });
}

/** Rate limiter ligero por IP + ruta (ventana deslizante en memoria) */
const rateBuckets = new Map();

export function createRateLimiter({ windowMs = 15 * 60 * 1000, max = 15, scope = 'auth' } = {}) {
  return (req, res, next) => {
    const ip =
      String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.ip ||
      req.socket?.remoteAddress ||
      'unknown';
    const key = `${scope}:${ip}`;
    const now = Date.now();
    const cutoff = now - windowMs;

    let timestamps = rateBuckets.get(key) || [];
    timestamps = timestamps.filter((t) => t > cutoff);

    if (timestamps.length >= max) {
      const retryAfterSec = Math.max(1, Math.ceil((timestamps[0] + windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: `Demasiados intentos seguidos. Espera ${retryAfterSec} segundos antes de intentarlo de nuevo.`,
        code: 'RATE_LIMITED',
      });
      return;
    }

    timestamps.push(now);
    rateBuckets.set(key, timestamps);

    if (rateBuckets.size > 2000) {
      for (const [k, list] of rateBuckets.entries()) {
        if (list.every((t) => t <= cutoff)) {
          rateBuckets.delete(k);
        }
      }
    }

    next();
  };
}

/** Middleware de cabeceras HTTP de seguridad */
export function securityHeadersMiddleware(_req, res, next) {
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  next();
}
