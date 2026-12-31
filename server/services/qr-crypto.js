import crypto from 'node:crypto';
import { getAppPassword } from '../auth.js';

// P-256 curve order n (secp256r1 / prime256v1)
const P256_ORDER = BigInt('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');

let cachedKeyPair = null;
let cachedLegacyKeyPair = null;

function deriveP256KeyPairFromSeed(seedMaterial) {
  const hash = crypto
    .createHash('sha256')
    .update(`qr-es256-private-key-v1::${seedMaterial}`)
    .digest();

  // Asegurar escalar válido d en [1, n - 1]
  const dBig = (BigInt(`0x${hash.toString('hex')}`) % (P256_ORDER - 1n)) + 1n;
  const dBuf = Buffer.from(dBig.toString(16).padStart(64, '0'), 'hex');

  const ecdh = crypto.createECDH('prime256v1');
  ecdh.setPrivateKey(dBuf);
  const pubUncompressed = ecdh.getPublicKey(); // 0x04 || X(32) || Y(32)
  const xBuf = pubUncompressed.subarray(1, 33);
  const yBuf = pubUncompressed.subarray(33, 65);

  const privateJwk = {
    kty: 'EC',
    crv: 'P-256',
    x: xBuf.toString('base64url'),
    y: yBuf.toString('base64url'),
    d: dBuf.toString('base64url'),
  };

  const privateKey = crypto.createPrivateKey({ key: privateJwk, format: 'jwk' });
  const publicKey = crypto.createPublicKey(privateKey);
  const publicJwk = {
    kty: 'EC',
    crv: 'P-256',
    x: privateJwk.x,
    y: privateJwk.y,
    ext: true,
    key_ops: ['verify'],
  };

  return { privateKey, publicKey, publicJwk };
}

function getLegacySigningKeyPair() {
  if (cachedLegacyKeyPair) return cachedLegacyKeyPair;
  const legacySeed = `${getAppPassword()}::${process.env.TURSO_AUTH_TOKEN?.trim() || 'dev-qr-es256-salt'}`;
  cachedLegacyKeyPair = deriveP256KeyPairFromSeed(legacySeed);
  return cachedLegacyKeyPair;
}

/**
 * Construye o carga el par de claves ECDSA P-256 (ES256):
 * - Si QR_SIGNING_PRIVATE_KEY (PEM PKCS8 o SEC1) está definida en .env, la usa directamente.
 * - Si no está definida, deriva una clave privada P-256 determinista a partir de SESSION_SECRET
 *   para que todas las instancias serverless (Vercel) compartan exactamente la misma clave.
 */
function getSigningKeyPair() {
  if (cachedKeyPair) return cachedKeyPair;

  const envPem = process.env.QR_SIGNING_PRIVATE_KEY?.trim();
  if (envPem) {
    const normalizedPem = envPem.replace(/\\n/g, '\n');
    const privateKey = crypto.createPrivateKey(normalizedPem);
    const publicKey = crypto.createPublicKey(privateKey);
    const publicJwk = publicKey.export({ format: 'jwk' });
    cachedKeyPair = { privateKey, publicKey, publicJwk };
    return cachedKeyPair;
  }

  // Derivación determinista segura para desarrollo / despliegue sin clave PEM explícita
  const seedMaterial =
    process.env.SESSION_SECRET?.trim() ||
    `${getAppPassword()}::${process.env.TURSO_AUTH_TOKEN?.trim() || 'dev-qr-es256-salt'}`;

  cachedKeyPair = deriveP256KeyPairFromSeed(seedMaterial);
  return cachedKeyPair;
}

export function getPublicSigningJwk() {
  return getSigningKeyPair().publicJwk;
}

/**
 * Firma una entrada en formato compacto verificable offline con Web Crypto (ES256 / IEEE-P1363):
 *   QR1.<base64url({"e":eventId,"c":"EVT-XXXXXX","v":1})>.<base64url(64B-sig)>
 */
export function signQrPayload(eventId, codigoUnico, version = 1) {
  const cleanCode = String(codigoUnico || '').trim().toUpperCase();
  const numericEventId = Number(eventId);
  if (!cleanCode || !Number.isInteger(numericEventId) || numericEventId <= 0) {
    return cleanCode;
  }

  const payloadObj = {
    e: numericEventId,
    c: cleanCode,
    v: Number(version) || 1,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const signingInput = `QR1.${payloadB64}`;

  const { privateKey } = getSigningKeyPair();
  const sigBuf = crypto.sign('sha256', Buffer.from(signingInput, 'utf8'), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });

  return `${signingInput}.${sigBuf.toString('base64url')}`;
}

/**
 * Verifica un código leído del escáner:
 * - Si empieza por "QR1.": valida la firma criptográfica ES256 y extrae { eventId, code }.
 *   Si la firma no coincide o el token está manipulado, devuelve { signed: true, valid: false }.
 * - Si es un código corto heredado / introducido manualmente (ej. "EVT-8F3K9A"),
 *   devuelve { signed: false, valid: true, code }.
 */
export function parseAndVerifyQrInput(rawInput, expectedEventId = null) {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) {
    return { signed: false, valid: false, code: '', reason: 'EMPTY' };
  }

  if (!trimmed.startsWith('QR1.')) {
    return {
      signed: false,
      valid: true,
      code: trimmed.toUpperCase(),
      eventId: expectedEventId !== null ? Number(expectedEventId) : null,
      version: 0,
    };
  }

  const parts = trimmed.split('.');
  if (parts.length !== 3) {
    return { signed: true, valid: false, code: trimmed, reason: 'MALFORMED_TOKEN' };
  }

  const [, payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) {
    return { signed: true, valid: false, code: trimmed, reason: 'MALFORMED_TOKEN' };
  }

  try {
    const { publicKey } = getSigningKeyPair();
    const signingInput = `QR1.${payloadB64}`;
    const sigBuf = Buffer.from(sigB64, 'base64url');
    let isValidSig = crypto.verify(
      'sha256',
      Buffer.from(signingInput, 'utf8'),
      { key: publicKey, dsaEncoding: 'ieee-p1363' },
      sigBuf
    );

    // Retrocompatibilidad para QR impresos antes de definir SESSION_SECRET
    if (!isValidSig && process.env.SESSION_SECRET?.trim() && !process.env.QR_SIGNING_PRIVATE_KEY?.trim()) {
      const legacy = getLegacySigningKeyPair();
      isValidSig = crypto.verify(
        'sha256',
        Buffer.from(signingInput, 'utf8'),
        { key: legacy.publicKey, dsaEncoding: 'ieee-p1363' },
        sigBuf
      );
    }

    if (!isValidSig) {
      return { signed: true, valid: false, code: trimmed, reason: 'INVALID_SIGNATURE' };
    }

    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    const code = String(parsed?.c || '').trim().toUpperCase();
    const eventId = Number(parsed?.e);
    const version = Number(parsed?.v || 1);

    if (!code || !Number.isInteger(eventId)) {
      return { signed: true, valid: false, code: trimmed, reason: 'INVALID_PAYLOAD' };
    }

    if (expectedEventId !== null && Number(expectedEventId) !== eventId) {
      return {
        signed: true,
        valid: false,
        code,
        eventId,
        version,
        reason: 'WRONG_EVENT',
      };
    }

    return {
      signed: true,
      valid: true,
      code,
      eventId,
      version,
    };
  } catch {
    return { signed: true, valid: false, code: trimmed, reason: 'CORRUPT_TOKEN' };
  }
}
