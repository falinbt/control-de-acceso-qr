import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { PassThrough } from 'node:stream';
import archiver from 'archiver';
import { Resvg } from '@resvg/resvg-js';

function isMockForced() {
  return String(process.env.WALLET_MODE || '').trim().toLowerCase() === 'mock';
}

export function isAppleWalletConfigured() {
  if (isMockForced()) return false;
  return Boolean(
    process.env.APPLE_PASS_TYPE_ID &&
      process.env.APPLE_TEAM_ID &&
      process.env.APPLE_PASS_CERT_BASE64 &&
      process.env.APPLE_WWDR_CERT_BASE64
  );
}

function parseGoogleServiceAccount() {
  const raw = String(process.env.GOOGLE_WALLET_SERVICE_ACCOUNT_JSON || '').trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    try {
      const decoded = Buffer.from(raw, 'base64').toString('utf8');
      return JSON.parse(decoded);
    } catch {
      return null;
    }
  }
}

export function isGoogleWalletConfigured() {
  if (isMockForced()) return false;
  const issuerId = String(process.env.GOOGLE_WALLET_ISSUER_ID || '').trim();
  const sa = parseGoogleServiceAccount();
  return Boolean(issuerId && sa && sa.client_email && sa.private_key);
}

export function getWalletCapabilities() {
  return {
    appleConfigured: isAppleWalletConfigured(),
    googleConfigured: isGoogleWalletConfigured(),
    mode: isAppleWalletConfigured() || isGoogleWalletConfigured() ? 'live' : 'preview',
  };
}

/**
 * Calcula la fecha de expiración automática para Apple Wallet y Google Wallet:
 * al día siguiente del evento (06:00 UTC) para que eventos nocturnos funcionen
 * durante la madrugada y queden expirados/archivados al día siguiente.
 */
export function computeNextDayExpiration(resolvedDate) {
  const clean = String(resolvedDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    const [y, m, d] = clean.split('-').map(Number);
    const startUtc = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
    const nextDayUtc = new Date(Date.UTC(y, m - 1, d + 1, 6, 0, 0));
    const dd = String(nextDayUtc.getUTCDate()).padStart(2, '0');
    const mm = String(nextDayUtc.getUTCMonth() + 1).padStart(2, '0');
    const yyyy = nextDayUtc.getUTCFullYear();
    return {
      hasExplicitDate: true,
      relevantDate: startUtc.toISOString(),
      expirationDate: nextDayUtc.toISOString(),
      expiresDateIso: `${yyyy}-${mm}-${dd}`,
      expiresLabel: `${dd}/${mm}/${yyyy}`,
    };
  }

  const now = new Date();
  const fallback = new Date(now.getTime() + 30 * 86_400_000);
  const dd = String(fallback.getUTCDate()).padStart(2, '0');
  const mm = String(fallback.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = fallback.getUTCFullYear();
  return {
    hasExplicitDate: false,
    relevantDate: now.toISOString(),
    expirationDate: fallback.toISOString(),
    expiresDateIso: `${yyyy}-${mm}-${dd}`,
    expiresLabel: `${dd}/${mm}/${yyyy}`,
  };
}

function getTicketLifecycleState(ticket) {
  if (ticket.revoked) return 'REVOKED';
  if (ticket.ha_entrado === 'SÍ') return 'USED';
  if (ticket.is_expired) return 'EXPIRED';
  return 'ACTIVE';
}

function formatTimeWindowLabel(tw) {
  if (!tw || (!tw.hora_inicio && !tw.hora_limite)) return '';
  if (tw.hora_inicio && tw.hora_limite) return `${tw.hora_inicio} – ${tw.hora_limite}`;
  if (tw.hora_limite) return `Hasta las ${tw.hora_limite}`;
  return `Desde las ${tw.hora_inicio}`;
}

/**
 * Construye el payload oficial Apple PassKit (pass.json) para eventTicket.
 */
export function buildAppleWalletPassData(ticket, origin = '') {
  const exp = computeNextDayExpiration(ticket.event.resolved_date || ticket.event.event_date);
  const isBarcode = ticket.event.code_format === 'barcode';
  const lifecycle = getTicketLifecycleState(ticket);
  const barcodeMessage = isBarcode
    ? ticket.codigo_unico
    : ticket.qr_token || ticket.codigo_unico;
  const barcodeFormat = isBarcode ? 'PKBarcodeFormatCode128' : 'PKBarcodeFormatQR';
  const holderName = `${ticket.nombre || ''} ${ticket.apellidos || ''}`.trim() || ticket.email;
  const organizer = ticket.event.organizer_name || ticket.event.organizer_username || 'Control de Acceso QR';
  const dateDisplay = ticket.event.fecha || ticket.event.resolved_date || 'Fecha por confirmar';
  const locationDisplay = ticket.event.ubicacion || 'Recinto del evento';
  const twLabel = formatTimeWindowLabel(ticket.time_window);

  const serialNumber = `evt-${ticket.event.id || '0'}-tkt-${ticket.id}-${ticket.codigo_unico}`;
  const passTypeIdentifier =
    String(process.env.APPLE_PASS_TYPE_ID || '').trim() || 'pass.com.controlaccesoqr.entrada';
  const teamIdentifier = String(process.env.APPLE_TEAM_ID || '').trim() || 'DEMO000000';

  const barcodeObj = {
    format: barcodeFormat,
    message: barcodeMessage,
    messageEncoding: 'iso-8859-1',
    altText: ticket.codigo_unico,
  };

  const passJson = {
    formatVersion: 1,
    passTypeIdentifier,
    serialNumber,
    teamIdentifier,
    organizationName: organizer,
    description: `Entrada · ${ticket.event.titulo}`,
    logoText: ticket.event.titulo,
    backgroundColor: 'rgb(0, 61, 165)',
    foregroundColor: 'rgb(255, 255, 255)',
    labelColor: 'rgb(234, 241, 251)',
    relevantDate: exp.relevantDate,
    expirationDate: exp.expirationDate,
    voided: lifecycle !== 'ACTIVE',
    barcodes: [barcodeObj],
    barcode: barcodeObj,
    eventTicket: {
      headerFields: [
        {
          key: 'ticketType',
          label: 'MODALIDAD',
          value: ticket.tipo_entrada || 'Entrada',
        },
      ],
      primaryFields: [
        {
          key: 'eventName',
          label: 'EVENTO',
          value: ticket.event.titulo,
        },
      ],
      secondaryFields: [
        {
          key: 'holder',
          label: 'ASISTENTE',
          value: holderName,
        },
        {
          key: 'eventDate',
          label: 'FECHA',
          value: dateDisplay,
        },
      ],
      auxiliaryFields: [
        {
          key: 'location',
          label: 'UBICACIÓN',
          value: locationDisplay,
        },
        {
          key: 'code',
          label: 'CÓDIGO',
          value: ticket.codigo_unico,
        },
      ],
      backFields: [
        {
          key: 'organizer',
          label: 'ORGANIZA',
          value: ticket.event.organizer_username
            ? `${organizer} (@${ticket.event.organizer_username})`
            : organizer,
        },
        ...(twLabel
          ? [
              {
                key: 'timeWindow',
                label: 'HORARIO PERMITIDO',
                value: twLabel,
              },
            ]
          : []),
        {
          key: 'expirationInfo',
          label: 'CADUCIDAD AUTOMÁTICA',
          value: exp.hasExplicitDate
            ? `Este pase caduca y se archiva automáticamente en Cartera el día siguiente al evento (${exp.expiresLabel}).`
            : `Este pase caduca automáticamente el ${exp.expiresLabel}.`,
        },
        {
          key: 'statusInfo',
          label: 'ESTADO DEL PASE',
          value:
            lifecycle === 'USED'
              ? `Usada (${ticket.hora_entrada || 'ya escaneada'})`
              : lifecycle === 'EXPIRED'
                ? 'Expirada'
                : lifecycle === 'REVOKED'
                  ? 'Anulada por el organizador'
                  : 'Válida · Pendiente de acceso',
        },
        ...(origin
          ? [
              {
                key: 'portalUrl',
                label: 'PORTAL DE ENTRADAS',
                value: origin,
              },
            ]
          : []),
      ],
    },
  };

  return {
    platform: 'apple',
    mode: isAppleWalletConfigured() ? 'live' : 'preview',
    configured: isAppleWalletConfigured(),
    serialNumber,
    lifecycle,
    expiresAt: exp.expirationDate,
    expiresLabel: exp.expiresLabel,
    hasExplicitDate: exp.hasExplicitDate,
    barcodeFormat: isBarcode ? 'barcode' : 'qr',
    barcodeValue: barcodeMessage,
    passJson,
  };
}

function renderPassIconPng(size) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 120 120">
    <rect width="120" height="120" rx="24" fill="#003DA5"/>
    <rect x="24" y="24" width="26" height="26" rx="5" fill="none" stroke="#FFFFFF" stroke-width="6"/>
    <rect x="33" y="33" width="8" height="8" rx="1.5" fill="#FFFFFF"/>
    <rect x="24" y="70" width="26" height="26" rx="5" fill="none" stroke="#FFFFFF" stroke-width="6"/>
    <rect x="33" y="79" width="8" height="8" rx="1.5" fill="#FFFFFF"/>
    <path d="M58 56 L78 36 C82 32 88 32 92 36 L96 40 C100 44 100 50 96 54 L66 84 L54 84 L54 72 Z" fill="none" stroke="#FFFFFF" stroke-width="6" stroke-linejoin="round"/>
    <path d="M68 62 L73 67 L84 56" fill="none" stroke="#FFFFFF" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: size } });
  return Buffer.from(resvg.render().asPng());
}

function decodeLogoToPngBuffer(logoUrl, targetWidth) {
  const raw = String(logoUrl || '').trim();
  const dataMatch = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (dataMatch) {
    const mime = dataMatch[1].toLowerCase();
    const buf = Buffer.from(dataMatch[2].replace(/\s+/g, ''), 'base64');
    if (mime === 'image/png') return buf;
    if (mime === 'image/svg+xml') {
      try {
        const resvg = new Resvg(buf.toString('utf8'), {
          fitTo: { mode: 'width', value: targetWidth },
        });
        return Buffer.from(resvg.render().asPng());
      } catch {
        // fallback below
      }
    }
  }
  return renderPassIconPng(targetWidth);
}

function sha1Hex(buffer) {
  return crypto.createHash('sha1').update(buffer).digest('hex');
}

function signManifestWithOpenSsl(manifestBuffer) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pkpass-sign-'));
  try {
    const p12Path = path.join(tmpDir, 'signer.p12');
    const wwdrPath = path.join(tmpDir, 'wwdr.pem');
    const certPemPath = path.join(tmpDir, 'signerCert.pem');
    const keyPemPath = path.join(tmpDir, 'signerKey.pem');
    const manifestPath = path.join(tmpDir, 'manifest.json');
    const sigPath = path.join(tmpDir, 'signature');

    const passCertRaw = Buffer.from(
      String(process.env.APPLE_PASS_CERT_BASE64 || '').trim(),
      'base64'
    );
    const wwdrRaw = Buffer.from(
      String(process.env.APPLE_WWDR_CERT_BASE64 || '').trim(),
      'base64'
    );
    const certPass = String(process.env.APPLE_PASS_CERT_PASS || '');

    fs.writeFileSync(manifestPath, manifestBuffer);
    fs.writeFileSync(wwdrPath, wwdrRaw);

    const isPemDirect = passCertRaw.toString('utf8').includes('-----BEGIN');
    if (isPemDirect) {
      fs.writeFileSync(certPemPath, passCertRaw);
      fs.writeFileSync(keyPemPath, passCertRaw);
    } else {
      fs.writeFileSync(p12Path, passCertRaw);
      execFileSync('openssl', [
        'pkcs12',
        '-in',
        p12Path,
        '-clcerts',
        '-nokeys',
        '-out',
        certPemPath,
        '-passin',
        `pass:${certPass}`,
      ]);
      execFileSync('openssl', [
        'pkcs12',
        '-in',
        p12Path,
        '-nocerts',
        '-nodes',
        '-out',
        keyPemPath,
        '-passin',
        `pass:${certPass}`,
      ]);
    }

    execFileSync('openssl', [
      'smime',
      '-binary',
      '-sign',
      '-certfile',
      wwdrPath,
      '-signer',
      certPemPath,
      '-inkey',
      keyPemPath,
      '-in',
      manifestPath,
      '-out',
      sigPath,
      '-outform',
      'DER',
    ]);

    return fs.readFileSync(sigPath);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Empaqueta el archivo .pkpass en memoria.
 * Si están configurados los certificados oficiales de Apple Developer, lo firma
 * criptográficamente (PKCS#7) listo para instalar en iPhone / Apple Wallet.
 */
export async function buildApplePkpassBuffer(ticket, origin = '') {
  const data = buildAppleWalletPassData(ticket, origin);
  const passJsonBuffer = Buffer.from(JSON.stringify(data.passJson, null, 2), 'utf8');
  const icon1x = renderPassIconPng(29);
  const icon2x = renderPassIconPng(58);
  const logo1x = decodeLogoToPngBuffer(ticket.event.logo_url, 50);
  const logo2x = decodeLogoToPngBuffer(ticket.event.logo_url, 100);

  const files = {
    'pass.json': passJsonBuffer,
    'icon.png': icon1x,
    'icon@2x.png': icon2x,
    'logo.png': logo1x,
    'logo@2x.png': logo2x,
  };

  const manifestObj = {};
  for (const [name, buf] of Object.entries(files)) {
    manifestObj[name] = sha1Hex(buf);
  }
  const manifestBuffer = Buffer.from(JSON.stringify(manifestObj, null, 2), 'utf8');

  let signatureBuffer = null;
  let signed = false;
  if (isAppleWalletConfigured()) {
    signatureBuffer = signManifestWithOpenSsl(manifestBuffer);
    signed = true;
  }

  const zipBuffer = await new Promise((resolve, reject) => {
    const chunks = [];
    const out = new PassThrough();
    out.on('data', (chunk) => chunks.push(chunk));
    out.on('end', () => resolve(Buffer.concat(chunks)));
    out.on('error', reject);

    const archive = archiver('zip', { zlib: { level: 9 } });
    archive.on('error', reject);
    archive.pipe(out);

    for (const [name, buf] of Object.entries(files)) {
      archive.append(buf, { name });
    }
    archive.append(manifestBuffer, { name: 'manifest.json' });
    if (signatureBuffer) {
      archive.append(signatureBuffer, { name: 'signature' });
    }

    void archive.finalize();
  });

  return {
    buffer: zipBuffer,
    signed,
    filename: `${ticket.event.slug || 'entrada'}_${ticket.codigo_unico}.pkpass`,
    data,
  };
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), 'utf8');
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function signGoogleWalletJwt(claims, privateKey) {
  const header = { alg: 'RS256', typ: 'JWT' };
  const encodedHeader = base64UrlEncode(JSON.stringify(header));
  const encodedPayload = base64UrlEncode(JSON.stringify(claims));
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();
  const signature = signer.sign(privateKey);
  return `${signingInput}.${base64UrlEncode(signature)}`;
}

/**
 * Construye el pase oficial de Google Wallet (EventTicketClass + EventTicketObject)
 * con validTimeInterval que expira al día siguiente del evento y genera el enlace
 * firmado https://pay.google.com/gp/v/save/<JWT> cuando están configuradas las claves.
 */
export function buildGoogleWalletPassData(ticket, origin = '') {
  const exp = computeNextDayExpiration(ticket.event.resolved_date || ticket.event.event_date);
  const isBarcode = ticket.event.code_format === 'barcode';
  const lifecycle = getTicketLifecycleState(ticket);
  const issuerId = String(process.env.GOOGLE_WALLET_ISSUER_ID || '').trim() || '3388000000000000000';
  const safeSlug = String(ticket.event.slug || 'evento').replace(/[^a-zA-Z0-9._-]/g, '_');
  const safeCode = String(ticket.codigo_unico || 'code').replace(/[^a-zA-Z0-9._-]/g, '_');

  const classId = `${issuerId}.event_${safeSlug}`;
  const objectId = `${issuerId}.ticket_${ticket.event.id || '0'}_${ticket.id}_${safeCode}`;

  const googleState =
    lifecycle === 'REVOKED'
      ? 'INACTIVE'
      : lifecycle === 'USED'
        ? 'COMPLETED'
        : lifecycle === 'EXPIRED'
          ? 'EXPIRED'
          : 'ACTIVE';

  const barcodeValue = isBarcode
    ? ticket.codigo_unico
    : ticket.qr_token || ticket.codigo_unico;
  const holderName = `${ticket.nombre || ''} ${ticket.apellidos || ''}`.trim() || ticket.email;
  const organizer = ticket.event.organizer_name || ticket.event.organizer_username || 'Control de Acceso QR';
  const twLabel = formatTimeWindowLabel(ticket.time_window);

  const classPayload = {
    id: classId,
    issuerName: organizer,
    reviewStatus: 'UNDER_REVIEW',
    hexBackgroundColor: '#003DA5',
    eventName: {
      defaultValue: { language: 'es', value: ticket.event.titulo },
    },
    ...(ticket.event.ubicacion
      ? {
          venue: {
            name: {
              defaultValue: { language: 'es', value: ticket.event.ubicacion },
            },
            address: {
              defaultValue: { language: 'es', value: ticket.event.ubicacion },
            },
          },
        }
      : {}),
    dateTime: {
      start: exp.relevantDate,
      end: exp.expirationDate,
    },
    ...(origin
      ? {
          logo: {
            sourceUri: { uri: `${origin}/logo.png` },
            contentDescription: {
              defaultValue: { language: 'es', value: organizer },
            },
          },
        }
      : {}),
  };

  const objectPayload = {
    id: objectId,
    classId,
    state: googleState,
    hexBackgroundColor: '#003DA5',
    ticketHolderName: holderName,
    ticketNumber: ticket.codigo_unico,
    ticketType: {
      defaultValue: { language: 'es', value: ticket.tipo_entrada || 'Entrada' },
    },
    validTimeInterval: {
      start: { date: exp.relevantDate },
      end: { date: exp.expirationDate },
    },
    barcode: {
      type: isBarcode ? 'CODE_128' : 'QR_CODE',
      value: barcodeValue,
      alternateText: ticket.codigo_unico,
    },
    textModulesData: [
      {
        id: 'expiration',
        header: 'CADUCIDAD AUTOMÁTICA',
        body: exp.hasExplicitDate
          ? `Se archiva automáticamente el día siguiente al evento (${exp.expiresLabel}).`
          : `Válido hasta ${exp.expiresLabel}.`,
      },
      ...(twLabel
        ? [
            {
              id: 'time_window',
              header: 'HORARIO PERMITIDO',
              body: twLabel,
            },
          ]
        : []),
    ],
  };

  let saveUrl = null;
  const configured = isGoogleWalletConfigured();
  if (configured) {
    const sa = parseGoogleServiceAccount();
    const claims = {
      iss: sa.client_email,
      aud: 'google',
      origins: origin ? [origin] : [],
      typ: 'savetowallet',
      payload: {
        eventTicketClasses: [classPayload],
        eventTicketObjects: [objectPayload],
      },
    };
    const jwt = signGoogleWalletJwt(claims, sa.private_key);
    saveUrl = `https://pay.google.com/gp/v/save/${jwt}`;
  }

  return {
    platform: 'google',
    mode: configured ? 'live' : 'preview',
    configured,
    saveUrl,
    objectId,
    classId,
    state: googleState,
    lifecycle,
    expiresAt: exp.expirationDate,
    expiresLabel: exp.expiresLabel,
    hasExplicitDate: exp.hasExplicitDate,
    barcodeFormat: isBarcode ? 'barcode' : 'qr',
    barcodeValue,
    classPayload,
    objectPayload,
  };
}
