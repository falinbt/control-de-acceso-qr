import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, RefreshCw, ArrowLeft } from 'lucide-react';
import { verifyUserEmailToken } from '../api';
import type { AuthState, LegalPageId } from '../types';
import type { ThemePreference } from '../utils/theme';
import { BrandLogo } from './BrandLogo';
import { ThemeToggle } from './ThemeToggle';
import { LegalFooter } from './LegalFooter';

interface VerifyEmailScreenProps {
  token: string;
  logoUrl?: string;
  themePreference: ThemePreference;
  onThemeChange: (next: ThemePreference) => void;
  onVerifiedAuthenticated: (auth: AuthState) => void;
  onGoHome: () => void;
  onOpenLegal: (page: LegalPageId) => void;
}

export const VerifyEmailScreen: React.FC<VerifyEmailScreenProps> = ({
  token,
  logoUrl,
  themePreference,
  onThemeChange,
  onVerifiedAuthenticated,
  onGoHome,
  onOpenLegal,
}) => {
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [verifiedAuth, setVerifiedAuth] = useState<AuthState | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      setStatus('error');
      setErrorMsg('Enlace de verificación incompleto o no válido.');
      return;
    }

    verifyUserEmailToken(token)
      .then((res) => {
        if (cancelled) return;
        setVerifiedAuth({
          authenticated: true,
          role: res.role,
          allowedSlug: null,
          userEmail: res.userEmail,
          emailVerified: true,
        });
        setStatus('success');
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus('error');
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'El enlace de verificación no es válido o ha caducado.'
        );
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <div className="flex min-h-screen flex-col justify-between bg-bg text-ink">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-end px-4 pt-4 sm:px-6">
        <ThemeToggle preference={themePreference} onChange={onThemeChange} />
      </div>

      <div className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-7 text-center shadow-sm sm:p-8">
          <div className="flex flex-col items-center">
            <BrandLogo src={logoUrl} size="lg" />
            <h1 className="mt-5 text-2xl font-bold text-ink">Verificación de correo</h1>
          </div>

          {status === 'loading' && (
            <div className="mt-6 flex flex-col items-center gap-3 py-6 text-sm font-semibold text-muted">
              <RefreshCw className="h-6 w-6 animate-spin text-brand-accent" />
              Confirmando tu dirección de correo...
            </div>
          )}

          {status === 'success' && verifiedAuth && (
            <div className="mt-6 space-y-5">
              <div className="rounded-2xl border border-sem-valid/30 bg-sem-valid/10 p-5">
                <CheckCircle2 className="mx-auto h-10 w-10 text-sem-valid" />
                <h2 className="mt-3 text-lg font-bold text-ink">
                  ¡Correo verificado correctamente!
                </h2>
                <p className="mt-1 text-sm text-muted">
                  Tu cuenta <strong className="text-ink">{verifiedAuth.userEmail}</strong> ya está
                  confirmada y lista para ver y descargar tus entradas QR.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onVerifiedAuthenticated(verifiedAuth)}
                className="w-full rounded-xl bg-brand px-5 py-3.5 text-base font-bold text-on-brand transition hover:bg-brand-hover"
              >
                Ir a mis entradas
              </button>
            </div>
          )}

          {status === 'error' && (
            <div className="mt-6 space-y-5">
              <div className="rounded-2xl border border-sem-warn/35 bg-sem-warn/10 p-5">
                <AlertTriangle className="mx-auto h-10 w-10 text-sem-warn" />
                <h2 className="mt-3 text-lg font-bold text-ink">
                  Enlace no válido o caducado
                </h2>
                <p className="mt-1.5 text-sm text-muted">{errorMsg}</p>
              </div>
              <button
                type="button"
                onClick={onGoHome}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3.5 text-sm font-bold text-on-brand hover:bg-brand-hover"
              >
                <ArrowLeft className="h-4 w-4" />
                Volver al inicio
              </button>
            </div>
          )}
        </div>
      </div>

      <LegalFooter onOpenLegal={onOpenLegal} />
    </div>
  );
};
