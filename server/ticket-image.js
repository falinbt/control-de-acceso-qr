import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import QRCode from 'qrcode';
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

const FONT_FILES = resolveFontFiles();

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
    // Append any remaining words to the last line and truncate if overflow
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

function getTicketBadgeStyle(tipoRaw) {
  const norm = String(tipoRaw || '').trim().toLowerCase();
  if (norm === 'familia') {
    return { bg: '#dcfce7', border: '#86efac', text: '#166534' };
  }
  if (norm === 'jefe') {
    return { bg: '#dbeafe', border: '#93c5fd', text: '#1e40af' };
  }
  if (norm === 'jefa') {
    return { bg: '#f3e8ff', border: '#d8b4fe', text: '#6b21a8' };
  }
  if (norm === 'rover') {
    return { bg: '#fee2e2', border: '#fca5a5', text: '#991b1b' };
  }
  return { bg: '#e0e7ff', border: '#a5b4fc', text: '#3730a3' };
}

export async function renderFullTicketPng(attendee, eventSettings = {}) {
  const width = 1080;
  const height = 560;

  const titulo = String(eventSettings.titulo || '').trim() || 'ENTRADA DE ACCESO';
  const fecha = String(eventSettings.fecha || '').trim();
  const ubicacion = String(eventSettings.ubicacion || '').trim();

  const fullName = `${attendee.nombre || ''} ${attendee.apellidos || ''}`.trim() || 'Asistente';
  const tipoEntrada = String(attendee.tipo_entrada || '').trim() || 'Familia';
  const codigoUnico = String(attendee.codigo_unico || '').trim();
  const email = String(attendee.email || '').trim();

  const qrDataUrl = await QRCode.toDataURL(codigoUnico, {
    width: 340,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });

  // Auto-fit attendee name size based on length
  const nameFontSize = fullName.length > 34 ? 36 : fullName.length > 22 ? 42 : 48;
  const maxChars = fullName.length > 34 ? 26 : fullName.length > 22 ? 22 : 19;
  const nameLines = wrapText(fullName, maxChars, 3);
  const nameLineHeight = Math.round(nameFontSize * 1.18);

  const badge = getTicketBadgeStyle(tipoEntrada);
  const badgeText = tipoEntrada.toUpperCase();
  const badgeWidth = Math.max(130, Math.min(440, badgeText.length * 14 + 48));

  const titleDisplay = titulo.length > 46 ? titulo.slice(0, 45).trimEnd() + '…' : titulo;
  const fechaDisplay = fecha.length > 42 ? fecha.slice(0, 41).trimEnd() + '…' : fecha;
  const ubicacionDisplay =
    ubicacion.length > 42 ? ubicacion.slice(0, 41).trimEnd() + '…' : ubicacion;
  const emailDisplay = email.length > 44 ? email.slice(0, 43).trimEnd() + '…' : email;

  // Build SVG lines for attendee name
  const nameStartY = 252;
  const nameSvg = nameLines
    .map(
      (line, idx) =>
        `<text x="64" y="${nameStartY + idx * nameLineHeight}" font-family="Inter, sans-serif" font-size="${nameFontSize}" font-weight="800" fill="#0f172a">${escapeXml(line)}</text>`
    )
    .join('\n');

  const afterNameY = nameStartY + (nameLines.length - 1) * nameLineHeight;
  const emailSvg = emailDisplay
    ? `<text x="64" y="${Math.min(405, afterNameY + 38)}" font-family="Inter, sans-serif" font-size="20" font-weight="400" fill="#64748b">${escapeXml(emailDisplay)}</text>`
    : '';

  // Footer meta block for Fecha & Ubicación
  const metaRows = [];
  if (fechaDisplay) {
    metaRows.push({ label: 'FECHA', value: fechaDisplay });
  }
  if (ubicacionDisplay) {
    metaRows.push({ label: 'LUGAR', value: ubicacionDisplay });
  }

  let metaSvg = '';
  if (metaRows.length === 1) {
    metaSvg = `
      <rect x="64" y="438" width="580" height="72" rx="14" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1.5" />
      <text x="84" y="464" font-family="Inter, sans-serif" font-size="13" font-weight="700" letter-spacing="1.5" fill="#6366f1">${metaRows[0].label}</text>
      <text x="84" y="494" font-family="Inter, sans-serif" font-size="21" font-weight="600" fill="#1e293b">${escapeXml(metaRows[0].value)}</text>
    `;
  } else if (metaRows.length === 2) {
    const fechaText = fechaDisplay.length > 26 ? fechaDisplay.slice(0, 25) + '…' : fechaDisplay;
    const lugarText =
      ubicacionDisplay.length > 36 ? ubicacionDisplay.slice(0, 35) + '…' : ubicacionDisplay;
    const fechaSize = fechaText.length > 20 ? 15 : 17;
    const lugarSize = lugarText.length > 26 ? 15 : 17;
    metaSvg = `
      <rect x="64" y="434" width="242" height="76" rx="14" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1.5" />
      <text x="80" y="460" font-family="Inter, sans-serif" font-size="13" font-weight="700" letter-spacing="1.5" fill="#6366f1">FECHA</text>
      <text x="80" y="492" font-family="Inter, sans-serif" font-size="${fechaSize}" font-weight="600" fill="#1e293b">${escapeXml(fechaText)}</text>

      <rect x="320" y="434" width="324" height="76" rx="14" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1.5" />
      <text x="336" y="460" font-family="Inter, sans-serif" font-size="13" font-weight="700" letter-spacing="1.5" fill="#6366f1">LUGAR</text>
      <text x="336" y="492" font-family="Inter, sans-serif" font-size="${lugarSize}" font-weight="600" fill="#1e293b">${escapeXml(lugarText)}</text>
    `;
  } else {
    metaSvg = `
      <rect x="64" y="444" width="580" height="62" rx="14" fill="#f8fafc" stroke="#e2e8f0" stroke-width="1.5" />
      <text x="84" y="482" font-family="Inter, sans-serif" font-size="18" font-weight="600" fill="#475569">Presenta este código QR en el control de acceso</text>
    `;
  }

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="headerGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#1e1b4b" />
      <stop offset="100%" stop-color="#3730a3" />
    </linearGradient>
    <clipPath id="cardClip">
      <rect x="16" y="16" width="${width - 32}" height="${height - 32}" rx="28" />
    </clipPath>
  </defs>

  <!-- Fondo exterior limpio -->
  <rect width="${width}" height="${height}" fill="#e2e8f0" />

  <!-- Tarjeta principal -->
  <g clip-path="url(#cardClip)">
    <rect x="16" y="16" width="${width - 32}" height="${height - 32}" fill="#ffffff" />

    <!-- Cabecera del evento -->
    <rect x="16" y="16" width="${width - 32}" height="106" fill="url(#headerGrad)" />
    <text x="64" y="60" font-family="Inter, sans-serif" font-size="14" font-weight="700" letter-spacing="2.2" fill="#a5b4fc">CONTROL DE ACCESO QR</text>
    <text x="64" y="96" font-family="Inter, sans-serif" font-size="30" font-weight="800" fill="#ffffff">${escapeXml(titleDisplay)}</text>

    <!-- Zona derecha suave para el QR -->
    <rect x="690" y="122" width="374" height="${height - 138}" fill="#f8fafc" />

    <!-- Etiqueta Tipo de Entrada -->
    <rect x="64" y="150" width="${badgeWidth}" height="42" rx="12" fill="${badge.bg}" stroke="${badge.border}" stroke-width="2" />
    <text x="${64 + badgeWidth / 2}" y="178" text-anchor="middle" font-family="Inter, sans-serif" font-size="19" font-weight="800" letter-spacing="1" fill="${badge.text}">${escapeXml(badgeText)}</text>

    <!-- Nombre y apellidos del asistente -->
    ${nameSvg}
    ${emailSvg}

    <!-- Fecha y Ubicación -->
    ${metaSvg}

    <!-- Línea discontinua de corte -->
    <line x1="690" y1="132" x2="690" y2="${height - 24}" stroke="#cbd5e1" stroke-width="3" stroke-dasharray="10 8" />

    <!-- Marco blanco del QR -->
    <rect x="732" y="150" width="290" height="290" rx="20" fill="#ffffff" stroke="#e2e8f0" stroke-width="2" />
    <image href="${qrDataUrl}" x="747" y="165" width="260" height="260" />

    <!-- Código único debajo del QR -->
    <rect x="742" y="458" width="270" height="50" rx="12" fill="#0f172a" />
    <text x="877" y="491" text-anchor="middle" font-family="Inter, sans-serif" font-size="23" font-weight="800" letter-spacing="2" fill="#ffffff">${escapeXml(codigoUnico)}</text>
  </g>

  <!-- Borde exterior de la tarjeta -->
  <rect x="16" y="16" width="${width - 32}" height="${height - 32}" rx="28" fill="none" stroke="#cbd5e1" stroke-width="2" />

  <!-- Muescas laterales de entrada real en la línea divisoria -->
  <circle cx="690" cy="16" r="16" fill="#e2e8f0" />
  <circle cx="690" cy="${height - 16}" r="16" fill="#e2e8f0" />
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
