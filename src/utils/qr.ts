import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import type { CodeFormat } from '../types';

export const DEFAULT_LOGO_URL = '/logo.png';

const imageCache = new Map<string, Promise<HTMLImageElement | null>>();

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  const cached = imageCache.get(src);
  if (cached) return cached;

  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

  imageCache.set(src, promise);
  return promise;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Genera un código QR en Data URL (PNG) con:
 * - Nivel de corrección de errores H (30%) obligatorio
 * - Fondo blanco puro (#FFFFFF) + módulos oscuros (#0B1F44) + quiet zone blanca
 * - Logo centrado (<= 20% del tamaño) sobre placa blanca redondeada de alto contraste
 */
export async function generateBrandedQrDataUrl(
  text: string,
  logoSrc?: string | null,
  size = 520
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;

  await QRCode.toCanvas(canvas, text, {
    width: size,
    margin: 4,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#0B1F44',
      light: '#FFFFFF',
    },
  });

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return canvas.toDataURL('image/png');
  }

  let img = await loadImage(logoSrc || DEFAULT_LOGO_URL);
  if (!img && logoSrc && logoSrc !== DEFAULT_LOGO_URL) {
    img = await loadImage(DEFAULT_LOGO_URL);
  }

  if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
    // Placa blanca compacta (17% del QR) para lectura ultrarrápida manteniendo logo visible con Nivel H
    const plateSize = Math.round(size * 0.17);
    const plateX = Math.round((size - plateSize) / 2);
    const plateY = Math.round((size - plateSize) / 2);
    const plateRadius = Math.round(plateSize * 0.16);

    ctx.save();
    drawRoundedRect(ctx, plateX, plateY, plateSize, plateSize, plateRadius);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();

    // Logo ajustado con object-fit: contain dentro del ~14% del tamaño total
    const pad = Math.round(plateSize * 0.1);
    const maxLogoW = plateSize - pad * 2;
    const maxLogoH = plateSize - pad * 2;
    const ratio = Math.min(maxLogoW / img.naturalWidth, maxLogoH / img.naturalHeight);
    const drawW = Math.round(img.naturalWidth * ratio);
    const drawH = Math.round(img.naturalHeight * ratio);
    const drawX = Math.round((size - drawW) / 2);
    const drawY = Math.round((size - drawH) / 2);

    ctx.drawImage(img, drawX, drawY, drawW, drawH);
    ctx.restore();
  }

  return canvas.toDataURL('image/png');
}

/**
 * Genera un Código de Barras profesional (CODE 128) en Data URL (PNG)
 * sobre fondo blanco puro (#FFFFFF) con quiet zone generosa para lectores láser/2D USB/Bluetooth.
 */
export function generateBarcodeDataUrl(code: string): string {
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) return '';
  const canvas = document.createElement('canvas');
  JsBarcode(canvas, clean, {
    format: 'CODE128',
    displayValue: false,
    background: '#FFFFFF',
    lineColor: '#0B1F44',
    width: 3,
    height: 115,
    margin: 18,
  });
  return canvas.toDataURL('image/png');
}

/** Genera QR o Código de barras CODE 128 según el formato del evento */
export async function generateTicketCodeDataUrl(
  format: CodeFormat | undefined,
  qrPayload: string,
  codigoUnico: string,
  logoSrc?: string | null,
  size = 520
): Promise<string> {
  if (format === 'barcode') {
    return generateBarcodeDataUrl(codigoUnico);
  }
  return generateBrandedQrDataUrl(qrPayload || codigoUnico, logoSrc, size);
}
