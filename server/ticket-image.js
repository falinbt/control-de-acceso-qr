import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { Resvg } from '@resvg/resvg-js';

const require = createRequire(import.meta.url);

function resolveFontFiles() {
  const candidates = [
    '@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf',
    '@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf',
    '@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf',
    '@expo-google-fonts/inter/800ExtraBold/Inter_800ExtraBold.ttf',
  ];

  const resolved = [];
  for (const modPath of candidates) {
    try {
      const fullPath = require.resolve(modPath);
      if (fs.existsSync(fullPath)) {
        resolved.push(fullPath);
      }
    } catch {
      const fallback = path.resolve(process.cwd(), 'node_modules', modPath);
      if (fs.existsSync(fallback)) {
        resolved.push(fallback);
      }
    }
  }
  return resolved;
}

function loadDefaultLogoDataUrl() {
  const candidates = [
    path.resolve(process.cwd(), 'public', 'logo.png'),
    path.resolve(process.cwd(), 'dist', 'logo.png'),
  ];
  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        const buf = fs.readFileSync(p);
        return `data:image/png;base64,${buf.toString('base64')}`;
      }
    } catch {
      // ignore
    }
  }
  return '';
}

const FONT_FILES = resolveFontFiles();
const DEFAULT_LOGO_DATA_URL = loadDefaultLogoDataUrl();

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapText(text, maxCharsPerLine, maxLines = 3) {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];

  const lines = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word;
    } else if ((current + ' ' + word).length <= maxCharsPerLine) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
      if (lines.length >= maxLines - 1) break;
    }
  }

  if (current) {
    const consumedWords = lines.join(' ').split(/\s+/).filter(Boolean).length;
    const remaining = words.slice(consumedWords).join(' ');
    if (remaining.length > maxCharsPerLine + 4) {
      lines.push(remaining.slice(0, maxCharsPerLine + 1).trimEnd() + '…');
    } else {
      lines.push(remaining);
    }
  }

  return lines.slice(0, maxLines);
}

function buildCode128SvgBlock(rawCode, boxX, boxY, boxW, boxH) {
  const holder = {};
  JsBarcode(holder, rawCode, { format: 'CODE128' });
  const binary = holder.encodings?.[0]?.data || '';
  if (!binary) return '';

  const quietModules = 10;
  const totalModules = binary.length + quietModules * 2;
  const innerPadX = 16;
  const innerPadY = 24;
  const availW = boxW - innerPadX * 2;
  const availH = boxH - innerPadY * 2;
  const modW = availW / totalModules;
  const startX = boxX + innerPadX + quietModules * modW;
  const barY = boxY + innerPadY;

  const rects = [];
  let i = 0;
  while (i < binary.length) {
    if (binary[i] === '1') {
      let run = 1;
      while (i + run < binary.length && binary[i + run] === '1') run++;
      const rx = (startX + i * modW).toFixed(2);
      const rw = (run * modW).toFixed(2);
      rects.push(
        `<rect x="${rx}" y="${barY}" width="${rw}" height="${availH}" fill="#0B1F44" />`
      );
      i += run;
    } else {
      i++;
    }
  }
  return rects.join('\n');
}

/**
 * Renderiza la entrada completa en PNG (1080x560 px) con:
 * - Paleta corporativa minimalista azul institucional #003DA5 y blanco #FFFFFF
 * - Logo personalizado de la empresa/evento (o logo oficial por defecto) en cabecera y dentro del QR
 * - Soporte para Código QR (Nivel H + quiet zone) o Código de barras profesional (CODE 128)
 */
export async function renderFullTicketPng(attendee, eventSettings = {}) {
  const width = 1080;
  const height = 560;

  const titulo = String(eventSettings.titulo || '').trim() || 'ENTRADA DE ACCESO';
  const fecha = String(eventSettings.fecha || '').trim();
  const ubicacion = String(eventSettings.ubicacion || '').trim();
  const codeFormat = String(eventSettings.codeFormat || 'qr').toLowerCase() === 'barcode' ? 'barcode' : 'qr';
  const organizerUsername = String(eventSettings.organizerUsername || '').trim();
  const headerSubtitle = organizerUsername
    ? `ENTRADA ${codeFormat === 'barcode' ? 'CÓDIGO DE BARRAS' : 'QR'} · ORGANIZA @${organizerUsername.toUpperCase()}`
    : `ENTRADA · CONTROL DE ACCESO ${codeFormat === 'barcode' ? 'BARRAS' : 'QR'}`;
  const logoDataUrl =
    (typeof eventSettings.logoUrl === 'string' && eventSettings.logoUrl.startsWith('data:image/')
      ? eventSettings.logoUrl
      : '') || DEFAULT_LOGO_DATA_URL;

  const fullName = `${attendee.nombre || ''} ${attendee.apellidos || ''}`.trim() || 'Asistente';
  const tipoEntrada = String(attendee.tipo_entrada || '').trim() || 'Familia';
  const codigoUnico = String(attendee.codigo_unico || '').trim();
  const qrPayload = String(attendee.qr_token || '').trim() || codigoUnico;
  const email = String(attendee.email || '').trim();

  // QR compacto Nivel H con quiet zone estándar (margin: 4) solo si el evento usa QR
  const qrDataUrl =
    codeFormat === 'qr'
      ? await QRCode.toDataURL(qrPayload, {
          width: 380,
          margin: 4,
          errorCorrectionLevel: 'H',
          color: {
            dark: '#0B1F44',
            light: '#FFFFFF',
          },
        })
      : '';

  const nameFontSize = fullName.length > 34 ? 36 : fullName.length > 22 ? 42 : 48;
  const maxChars = fullName.length > 34 ? 26 : fullName.length > 22 ? 22 : 19;
  const nameLines = wrapText(fullName, maxChars, 3);
  const nameLineHeight = Math.round(nameFontSize * 1.18);

  const badgeText = tipoEntrada.toUpperCase();
  const badgeWidth = Math.max(130, Math.min(440, badgeText.length * 14 + 48));

  const titleDisplay = titulo.length > 42 ? titulo.slice(0, 41).trimEnd() + '…' : titulo;
  const fechaDisplay = fecha.length > 42 ? fecha.slice(0, 41).trimEnd() + '…' : fecha;
  const ubicacionDisplay =
    ubicacion.length > 42 ? ubicacion.slice(0, 41).trimEnd() + '…' : ubicacion;
  const emailDisplay = email.length > 44 ? email.slice(0, 43).trimEnd() + '…' : email;

  const nameStartY = 252;
  const nameSvg = nameLines
    .map(
      (line, idx) =>
        `<text x="64" y="${nameStartY + idx * nameLineHeight}" font-family="Inter, sans-serif" font-size="${nameFontSize}" font-weight="800" fill="#0B1F44">${escapeXml(line)}</text>`
    )
    .join('\n');

  const afterNameY = nameStartY + (nameLines.length - 1) * nameLineHeight;
  const emailSvg = emailDisplay
    ? `<text x="64" y="${Math.min(405, afterNameY + 38)}" font-family="Inter, sans-serif" font-size="20" font-weight="400" fill="#526480">${escapeXml(emailDisplay)}</text>`
    : '';

  const metaRows = [];
  if (fechaDisplay) metaRows.push({ label: 'FECHA', value: fechaDisplay });
  if (ubicacionDisplay) metaRows.push({ label: 'LUGAR', value: ubicacionDisplay });

  let metaSvg = '';
  if (metaRows.length === 1) {
    metaSvg = `
      <rect x="64" y="438" width="580" height="72" rx="14" fill="#F7F9FC" stroke="#DCE4F2" stroke-width="1.5" />
      <text x="84" y="464" font-family="Inter, sans-serif" font-size="13" font-weight="700" letter-spacing="1.5" fill="#003DA5">${metaRows[0].label}</text>
      <text x="84" y="494" font-family="Inter, sans-serif" font-size="21" font-weight="600" fill="#0B1F44">${escapeXml(metaRows[0].value)}</text>
    `;
  } else if (metaRows.length === 2) {
    const fechaText = fechaDisplay.length > 26 ? fechaDisplay.slice(0, 25) + '…' : fechaDisplay;
    const lugarText =
      ubicacionDisplay.length > 36 ? ubicacionDisplay.slice(0, 35) + '…' : ubicacionDisplay;
    const fechaSize = fechaText.length > 20 ? 15 : 17;
    const lugarSize = lugarText.length > 26 ? 15 : 17;
    metaSvg = `
      <rect x="64" y="434" width="242" height="76" rx="14" fill="#F7F9FC" stroke="#DCE4F2" stroke-width="1.5" />
      <text x="80" y="460" font-family="Inter, sans-serif" font-size="13" font-weight="700" letter-spacing="1.5" fill="#003DA5">FECHA</text>
      <text x="80" y="492" font-family="Inter, sans-serif" font-size="${fechaSize}" font-weight="600" fill="#0B1F44">${escapeXml(fechaText)}</text>

      <rect x="320" y="434" width="324" height="76" rx="14" fill="#F7F9FC" stroke="#DCE4F2" stroke-width="1.5" />
      <text x="336" y="460" font-family="Inter, sans-serif" font-size="13" font-weight="700" letter-spacing="1.5" fill="#003DA5">LUGAR</text>
      <text x="336" y="492" font-family="Inter, sans-serif" font-size="${lugarSize}" font-weight="600" fill="#0B1F44">${escapeXml(lugarText)}</text>
    `;
  } else {
    metaSvg = `
      <rect x="64" y="444" width="580" height="62" rx="14" fill="#F7F9FC" stroke="#DCE4F2" stroke-width="1.5" />
      <text x="84" y="482" font-family="Inter, sans-serif" font-size="18" font-weight="600" fill="#526480">Presenta este código QR en el control de acceso</text>
    `;
  }

  // Logo en cabecera (soporte blanco limpio)
  const headerLogoSvg = logoDataUrl
    ? `
      <rect x="932" y="34" width="106" height="68" rx="12" fill="#FFFFFF" />
      <image href="${logoDataUrl}" x="940" y="40" width="90" height="56" preserveAspectRatio="xMidYMid meet" />
    `
    : '';

  // Logo centrado dentro del QR (260x260 -> placa blanca 44x44 ≈ 17%, logo 36x36 ≈ 14%)
  const qrCenterLogoSvg = logoDataUrl
    ? `
      <rect x="855" y="273" width="44" height="44" rx="8" fill="#FFFFFF" />
      <image href="${logoDataUrl}" x="859" y="277" width="36" height="36" preserveAspectRatio="xMidYMid meet" />
    `
    : '';

  // Bloque visual de código: QR Nivel H o Código de barras CODE 128 sobre blanco puro
  const codeBlockSvg =
    codeFormat === 'barcode'
      ? `
    <!-- Marco blanco puro de Código de Barras Code 128 (lectura láser/2D profesional) -->
    <rect x="708" y="182" width="338" height="224" rx="20" fill="#FFFFFF" stroke="#DCE4F2" stroke-width="2" />
    ${buildCode128SvgBlock(codigoUnico, 708, 182, 338, 200)}
    <text x="877" y="392" text-anchor="middle" font-family="Inter, sans-serif" font-size="13" font-weight="700" letter-spacing="1.4" fill="#526480">CODE 128 · PISTOLA / CÁMARA</text>
      `
      : `
    <!-- Marco blanco puro del QR (alto contraste garantizado) -->
    <rect x="732" y="150" width="290" height="290" rx="20" fill="#FFFFFF" stroke="#DCE4F2" stroke-width="2" />
    <image href="${qrDataUrl}" x="747" y="165" width="260" height="260" />
    ${qrCenterLogoSvg}
      `;

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <clipPath id="cardClip">
      <rect x="16" y="16" width="${width - 32}" height="${height - 32}" rx="28" />
    </clipPath>
  </defs>

  <rect width="${width}" height="${height}" fill="#EAF1FB" />

  <g clip-path="url(#cardClip)">
    <rect x="16" y="16" width="${width - 32}" height="${height - 32}" fill="#FFFFFF" />

    <!-- Cabecera azul institucional sólido (#003DA5) -->
    <rect x="16" y="16" width="${width - 32}" height="106" fill="#003DA5" />
    <text x="64" y="58" font-family="Inter, sans-serif" font-size="13" font-weight="700" letter-spacing="2.2" fill="#EAF1FB">${escapeXml(headerSubtitle)}</text>
    <text x="64" y="96" font-family="Inter, sans-serif" font-size="30" font-weight="800" fill="#FFFFFF">${escapeXml(titleDisplay)}</text>
    ${headerLogoSvg}

    <!-- Zona derecha limpia para el código -->
    <rect x="690" y="122" width="374" height="${height - 138}" fill="#F7F9FC" />

    <!-- Etiqueta Tipo de Entrada en azul suave institucional -->
    <rect x="64" y="150" width="${badgeWidth}" height="42" rx="12" fill="#EAF1FB" stroke="#DCE4F2" stroke-width="2" />
    <text x="${64 + badgeWidth / 2}" y="178" text-anchor="middle" font-family="Inter, sans-serif" font-size="18" font-weight="800" letter-spacing="1" fill="#003DA5">${escapeXml(badgeText)}</text>

    <!-- Nombre y apellidos del asistente -->
    ${nameSvg}
    ${emailSvg}

    <!-- Fecha y Ubicación -->
    ${metaSvg}

    <!-- Línea discontinua de corte -->
    <line x1="690" y1="132" x2="690" y2="${height - 24}" stroke="#DCE4F2" stroke-width="3" stroke-dasharray="10 8" />

    ${codeBlockSvg}

    <!-- Código único debajo del QR / código de barras -->
    <rect x="742" y="458" width="270" height="50" rx="12" fill="#0B1F44" />
    <text x="877" y="491" text-anchor="middle" font-family="Inter, sans-serif" font-size="23" font-weight="800" letter-spacing="2" fill="#FFFFFF">${escapeXml(codigoUnico)}</text>
  </g>

  <rect x="16" y="16" width="${width - 32}" height="${height - 32}" rx="28" fill="none" stroke="#DCE4F2" stroke-width="2" />

  <circle cx="690" cy="16" r="16" fill="#EAF1FB" />
  <circle cx="690" cy="${height - 16}" r="16" fill="#EAF1FB" />
</svg>
`.trim();

  const resvg = new Resvg(svg, {
    fitTo: {
      mode: 'width',
      value: width,
    },
    font: {
      fontFiles: FONT_FILES,
      loadSystemFonts: FONT_FILES.length === 0,
      defaultFontFamily: 'Inter',
    },
  });

  const rendered = resvg.render();
  return Buffer.from(rendered.asPng());
}
