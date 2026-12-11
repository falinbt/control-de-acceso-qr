import crypto from 'node:crypto';

export const SESSION_COOKIE_NAME = 'acceso_qr_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 días

export function getAppPassword() {
  const envPass = process.env.APP_PASSWORD?.trim();
  return envPass || 'evento2026';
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

export function createSessionToken() {
  const exp = Date.now() + SESSION_TTL_MS;
  const payload = `v1.${exp}`;
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;

  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;

  const payload = `${parts[0]}.${parts[1]}`;
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('base64url');

  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const providedBuf = Buffer.from(parts[2], 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;

  return crypto.timingSafeEqual(expectedBuf, providedBuf);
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

export function isRequestAuthenticated(req) {
  const cookies = parseCookies(req.headers.cookie || '');
  if (verifySessionToken(cookies[SESSION_COOKIE_NAME])) {
    return true;
  }

  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (verifySessionToken(token)) {
      return true;
    }
  }

  return false;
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
  if (isRequestAuthenticated(req)) {
    next();
    return;
  }
  res.status(401).json({
    error: 'Acceso restringido. Introduce la contraseña para continuar.',
    code: 'UNAUTHORIZED',
  });
}
