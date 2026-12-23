import React, { useEffect, useRef, useState } from 'react';
import {
  Image as ImageIcon,
  Upload,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { BrandLogo, DEFAULT_LOGO_URL } from './BrandLogo';
import { generateBrandedQrDataUrl } from '../utils/qr';

interface BrandingSectionProps {
  title?: string;
  description?: string;
  currentLogoUrl: string;
  hasCustomLogo: boolean;
  onUploadLogo: (file: File) => Promise<void>;
  onResetLogo: () => Promise<void>;
}

const MAX_SIZE_BYTES = 2 * 1024 * 1024;
const ALLOWED_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.svg'];

export const BrandingSection: React.FC<BrandingSectionProps> = ({
  title = 'Personalización de marca (Logo de empresa)',
  description = 'Sube el logo de tu empresa o evento para aplicarlo en la cabecera, la vista del escáner, las entradas digitales y centrado dentro de cada código QR.',
  currentLogoUrl,
  hasCustomLogo,
  onUploadLogo,
  onResetLogo,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewQr, setPreviewQr] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const effectiveLogo = currentLogoUrl || DEFAULT_LOGO_URL;

  useEffect(() => {
    let cancelled = false;
    generateBrandedQrDataUrl('EVT-DEMO26', effectiveLogo, 360)
      .then((url) => {
        if (!cancelled) setPreviewQr(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [effectiveLogo]);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    const validExt = ALLOWED_EXTS.some((ext) => lower.endsWith(ext));
    if (!validExt) {
      setFeedback({
        type: 'error',
        message: 'Formato no permitido. Usa PNG, JPG, WEBP o SVG.',
      });
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    if (file.size > MAX_SIZE_BYTES) {
      setFeedback({
        type: 'error',
        message: 'El archivo supera el máximo permitido de 2 MB.',
      });
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      await onUploadLogo(file);
      setFeedback({
        type: 'success',
        message:
          'Logo actualizado correctamente. Ya se aplica en la interfaz y en los códigos QR (corrección Nivel H).',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo subir el logo.',
      });
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  async function handleReset() {
    setBusy(true);
    setFeedback(null);
    try {
      await onResetLogo();
      setFeedback({
        type: 'success',
        message: 'Se ha restaurado el logo por defecto correctamente.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo restaurar el logo.',
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1 space-y-3">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-ink sm:text-lg">
              <ImageIcon className="h-5 w-5 text-brand-accent" />
              {title}
            </h3>
            <p className="mt-1 text-sm text-muted">{description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={inputRef}
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleFileSelect}
              className="hidden"
            />

            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand transition hover:bg-brand-hover active:scale-[0.99] disabled:opacity-60"
            >
              {busy ? (
                <RefreshCw className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {busy ? 'Guardando...' : 'Subir logo personalizado'}
            </button>

            <button
              type="button"
              disabled={busy || !hasCustomLogo}
              onClick={() => void handleReset()}
              className="inline-flex items-center gap-2 rounded-xl border border-line bg-bg px-4 py-2.5 text-sm font-semibold text-ink transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-45"
            >
              <RotateCcw className="h-4 w-4" />
              Restaurar logo por defecto
            </button>
          </div>

          <p className="text-xs text-muted">
            Formatos admitidos: PNG, JPG, WEBP o SVG (máx. 2 MB). Se incrusta en los QR con
            corrección de errores <strong>Nivel H (30%)</strong> sobre fondo blanco de alto
            contraste.
          </p>

          {feedback && (
            <div
              className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium ${
                feedback.type === 'success'
                  ? 'border-sem-valid/30 bg-sem-valid/10 text-ink'
                  : 'border-sem-invalid/30 bg-sem-invalid/10 text-sem-invalid'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sem-valid" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-sem-invalid" />
              )}
              <span>{feedback.message}</span>
            </div>
          )}
        </div>

        {/* Vista previa en tiempo real: Cabecera + QR con logo */}
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-4 rounded-2xl border border-line bg-bg p-4">
          <div className="flex flex-col items-center gap-2">
            <span className="text-[11px] font-bold tracking-wider text-muted uppercase">
              En cabecera
            </span>
            <div className="flex items-center gap-2.5 rounded-xl border border-line bg-surface px-3 py-2">
              <BrandLogo src={effectiveLogo} size="sm" />
              <div className="text-left">
                <p className="text-xs font-bold text-ink">Tu Evento</p>
                <p className="text-[10px] text-muted">Acceso QR</p>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center gap-2">
            <span className="text-[11px] font-bold tracking-wider text-muted uppercase">
              Dentro del QR
            </span>
            <div className="rounded-xl border border-line bg-white p-1.5">
              {previewQr ? (
                <img
                  src={previewQr}
                  alt="Vista previa QR con logo"
                  className="h-24 w-24 object-contain"
                />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center text-[10px] text-slate-400">
                  QR...
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
