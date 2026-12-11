import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'acceso_qr_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 días

export function getAppPassword() {
  const envPass = process.env.APP_PASSWORD?.trim();
  return envPass || 'admin';
}

function getSigningSecret() {
  const password = getAppPassword();
  const salt = process.env.TURSO_AUTH_TOKEN?.slice(0, 24) || 'control-acceso-qr-local-salt';
  return crypto.createHash('sha256').update(`${password}::${salt}`).digest();
}

export function verifyPassword(candidate) {
  const expected = Buffer.from(getAppPassword(), 'utf8');
  const provided = Buffer.from(String(candidate ?? ''), 'utf8');
  if (expected.length !== provided.length) {
    return false;
  }
  return crypto.timingSafeEqual(expected, provided);
}

/**
 * Crea un token firmado sin estado compatible con entornos serverless.
 * - Admin: { role: 'admin' }
 * - Solo un evento: { role: 'event', eventId: number, eventSlug: string }
 */
export function createSessionToken(claims = { role: 'admin' }) {
  const payloadObj = {
    v: 2,
    role: claims.role === 'event' ? 'event' : 'admin',
    eventId: claims.role === 'event' ? Number(claims.eventId) : null,
    eventSlug: claims.role === 'event' ? String(claims.eventSlug || '') : null,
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
    if (!parsed || parsed.v !== 2) return null;
    if (!Number.isFinite(parsed.exp) || Date.now() > parsed.exp) return null;

    if (parsed.role === 'admin') {
      return { role: 'admin', eventId: null, eventSlug: null };
    }
    if (parsed.role === 'event' && Number.isInteger(parsed.eventId) && parsed.eventSlug) {
      return {
        role: 'event',
        eventId: parsed.eventId,
        eventSlug: String(parsed.eventSlug),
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

export function requireAuth(req, res, next) {
  const session = getSessionFromRequest(req);
  if (session) {
    req.session = session;
    next();
    return;
  }
  res.status(401).json({
    error: 'Acceso restringido. Introduce la contraseña para continuar.',
    code: 'UNAUTHORIZED',
  });
}

export function requireAdmin(req, res, next) {
  if (req.session?.role === 'admin') {
    next();
    return;
  }
  res.status(403).json({
    error: 'Solo el administrador puede acceder a todos los eventos.',
    code: 'FORBIDDEN',
  });
}
