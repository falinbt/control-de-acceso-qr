import React, { useEffect, useState } from 'react';
import { QrCode, CheckCircle2, AlertTriangle, RefreshCw, ArrowLeft } from 'lucide-react';
import { verifyUserEmailToken } from '../api';
import type { AuthState, LegalPageId } from '../types';
import { LegalFooter } from './LegalFooter';

interface VerifyEmailScreenProps {
  token: string;
  onVerifiedAuthenticated: (auth: AuthState) => void;
  onGoHome: () => void;
  onOpenLegal: (page: LegalPageId) => void;
}

export const VerifyEmailScreen: React.FC<VerifyEmailScreenProps> = ({
  token,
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
    <div className="flex min-h-screen flex-col justify-between bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-4">
      <div className="flex flex-1 items-center justify-center">
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white p-7 text-center shadow-2xl sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg">
            <QrCode className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-2xl font-black text-slate-900">
            Verificación de correo
          </h1>

          {status === 'loading' && (
            <div className="mt-6 flex flex-col items-center gap-3 py-6 text-sm font-semibold text-slate-500">
              <RefreshCw className="h-6 w-6 animate-spin text-indigo-600" />
              Confirmando tu dirección de correo...
            </div>
          )}

          {status === 'success' && verifiedAuth && (
            <div className="mt-6 space-y-5">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
                <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
                <h2 className="mt-3 text-lg font-extrabold text-emerald-950">
                  ¡Correo verificado correctamente!
                </h2>
                <p className="mt-1 text-sm text-emerald-800">
                  Tu cuenta <strong>{verifiedAuth.userEmail}</strong> ya está confirmada y lista
                  para ver y descargar tus entradas QR.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onVerifiedAuthenticated(verifiedAuth)}
                className="w-full rounded-xl bg-indigo-600 px-5 py-3.5 text-base font-extrabold text-white shadow-md hover:bg-indigo-700"
              >
                Ir a mis entradas
              </button>
            </div>
          )}

          {status === 'error' && (
            <div className="mt-6 space-y-5">
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
                <AlertTriangle className="mx-auto h-10 w-10 text-amber-600" />
                <h2 className="mt-3 text-lg font-extrabold text-amber-950">
                  Enlace no válido o caducado
                </h2>
                <p className="mt-1.5 text-sm text-amber-900">{errorMsg}</p>
              </div>
              <button
                type="button"
                onClick={onGoHome}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3.5 text-sm font-extrabold text-white hover:bg-slate-800"
              >
                <ArrowLeft className="h-4 w-4" />
                Volver al inicio
              </button>
            </div>
          )}
        </div>
      </div>

      <LegalFooter dark onOpenLegal={onOpenLegal} />
    </div>
  );
};
