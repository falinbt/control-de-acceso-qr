import React, { useEffect, useState } from 'react';
import {
  QrCode,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  ArrowLeft,
} from 'lucide-react';
import { resetUserPassword, verifyResetToken } from '../api';
import type { AuthState, LegalPageId } from '../types';
import { LegalFooter } from './LegalFooter';

interface ResetPasswordScreenProps {
  token: string;
  onSuccessAuthenticated: (auth: AuthState) => void;
  onGoHome: () => void;
  onOpenLegal: (page: LegalPageId) => void;
}

export const ResetPasswordScreen: React.FC<ResetPasswordScreenProps> = ({
  token,
  onSuccessAuthenticated,
  onGoHome,
  onOpenLegal,
}) => {
  const [checking, setChecking] = useState(true);
  const [valid, setValid] = useState(false);
  const [email, setEmail] = useState('');

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneAuth, setDoneAuth] = useState<AuthState | null>(null);

  useEffect(() => {
    let cancelled = false;
    setChecking(true);

    if (!token) {
      setValid(false);
      setChecking(false);
      return;
    }

    verifyResetToken(token)
      .then((res) => {
        if (cancelled) return;
        setValid(Boolean(res.valid));
        setEmail(res.email || '');
      })
      .catch(() => {
        if (!cancelled) setValid(false);
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) {
      setError('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await resetUserPassword(token, password);
      setDoneAuth({
        authenticated: true,
        role: res.role,
        allowedSlug: null,
        userEmail: res.userEmail,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo actualizar la contraseña.'
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-between bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-4">
      <div className="flex flex-1 items-center justify-center">
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white p-7 shadow-2xl sm:p-8">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/30">
            <QrCode className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-2xl font-black tracking-tight text-slate-900">
            Restablecer contraseña
          </h1>
        </div>

        {checking ? (
          <div className="mt-8 flex flex-col items-center justify-center gap-3 py-6 text-sm font-semibold text-slate-500">
            <RefreshCw className="h-6 w-6 animate-spin text-indigo-600" />
            Comprobando enlace de restablecimiento...
          </div>
        ) : doneAuth ? (
          <div className="mt-6 space-y-5 text-center">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
              <h2 className="mt-3 text-lg font-extrabold text-emerald-950">
                ¡Contraseña actualizada!
              </h2>
              <p className="mt-1 text-sm text-emerald-800">
                Tu nueva contraseña para <strong>{email}</strong> se ha guardado correctamente.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onSuccessAuthenticated(doneAuth)}
              className="w-full rounded-xl bg-indigo-600 px-5 py-3.5 text-base font-extrabold text-white shadow-md transition hover:bg-indigo-700"
            >
              Ver mis entradas ahora
            </button>
          </div>
        ) : !valid ? (
          <div className="mt-6 space-y-5 text-center">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
              <AlertTriangle className="mx-auto h-10 w-10 text-amber-600" />
              <h2 className="mt-3 text-lg font-extrabold text-amber-950">
                Enlace caducado o no válido
              </h2>
              <p className="mt-1.5 text-sm text-amber-900">
                Este enlace ya se ha utilizado o ha pasado más de 1 hora desde su envío. Pide al
                administrador del evento que te envíe un nuevo correo.
              </p>
            </div>

            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3.5 text-sm font-extrabold text-white hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
              Volver a la pantalla de acceso
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2.5 text-center text-xs">
              <p className="font-semibold text-indigo-700">Cuenta a restablecer</p>
              <p className="mt-0.5 font-mono text-sm font-bold text-indigo-950">{email}</p>
            </div>

            <div>
              <label
                htmlFor="reset-new-pass"
                className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-slate-700"
              >
                <Lock className="h-4 w-4 text-indigo-600" />
                Nueva contraseña
              </label>
              <div className="relative">
                <input
                  id="reset-new-pass"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres..."
                  autoFocus
                  autoComplete="new-password"
                  className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 py-3.5 pr-12 pl-4 text-base font-semibold text-slate-900 transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="reset-confirm-pass"
                className="mb-1.5 block text-sm font-bold text-slate-700"
              >
                Confirmar nueva contraseña
              </label>
              <input
                id="reset-confirm-pass"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Repite la nueva contraseña..."
                autoComplete="new-password"
                className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-4 py-3.5 text-base font-semibold text-slate-900 transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-200 focus:outline-none"
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={saving || !password || !confirm}
              className="w-full rounded-xl bg-indigo-600 px-5 py-3.5 text-base font-extrabold text-white shadow-md shadow-indigo-600/20 transition hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {saving ? 'Guardando...' : 'Guardar nueva contraseña'}
            </button>
          </form>
        )}
      </div>
      </div>
      <LegalFooter dark onOpenLegal={onOpenLegal} />
    </div>
  );
};
