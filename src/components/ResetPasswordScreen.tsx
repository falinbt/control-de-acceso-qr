import React, { useEffect, useState } from 'react';
import {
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
import type { ThemePreference } from '../utils/theme';
import { BrandLogo } from './BrandLogo';
import { ThemeToggle } from './ThemeToggle';
import { LegalFooter } from './LegalFooter';

interface ResetPasswordScreenProps {
  token: string;
  logoUrl?: string;
  themePreference: ThemePreference;
  onThemeChange: (next: ThemePreference) => void;
  onSuccessAuthenticated: (auth: AuthState) => void;
  onGoHome: () => void;
  onOpenLegal: (page: LegalPageId) => void;
}

export const ResetPasswordScreen: React.FC<ResetPasswordScreenProps> = ({
  token,
  logoUrl,
  themePreference,
  onThemeChange,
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
        emailVerified: true,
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
    <div className="flex min-h-screen flex-col justify-between bg-bg text-ink">
      <div className="mx-auto flex w-full max-w-5xl items-center justify-end px-4 pt-4 sm:px-6">
        <ThemeToggle preference={themePreference} onChange={onThemeChange} />
      </div>

      <div className="flex flex-1 items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-7 shadow-sm sm:p-8">
          <div className="flex flex-col items-center text-center">
            <BrandLogo src={logoUrl} size="lg" />
            <h1 className="mt-5 text-2xl font-bold tracking-tight text-ink">
              Restablecer contraseña
            </h1>
          </div>

          {checking ? (
            <div className="mt-8 flex flex-col items-center justify-center gap-3 py-6 text-sm font-semibold text-muted">
              <RefreshCw className="h-6 w-6 animate-spin text-brand-accent" />
              Comprobando enlace de restablecimiento...
            </div>
          ) : doneAuth ? (
            <div className="mt-6 space-y-5 text-center">
              <div className="rounded-2xl border border-sem-valid/30 bg-sem-valid/10 p-5">
                <CheckCircle2 className="mx-auto h-10 w-10 text-sem-valid" />
                <h2 className="mt-3 text-lg font-bold text-ink">¡Contraseña actualizada!</h2>
                <p className="mt-1 text-sm text-muted">
                  Tu nueva contraseña para <strong className="text-ink">{email}</strong> se ha
                  guardado correctamente.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onSuccessAuthenticated(doneAuth)}
                className="w-full rounded-xl bg-brand px-5 py-3.5 text-base font-bold text-on-brand transition hover:bg-brand-hover"
              >
                Ver mis entradas ahora
              </button>
            </div>
          ) : !valid ? (
            <div className="mt-6 space-y-5 text-center">
              <div className="rounded-2xl border border-sem-warn/35 bg-sem-warn/10 p-5">
                <AlertTriangle className="mx-auto h-10 w-10 text-sem-warn" />
                <h2 className="mt-3 text-lg font-bold text-ink">
                  Enlace caducado o no válido
                </h2>
                <p className="mt-1.5 text-sm text-muted">
                  Este enlace ya se ha utilizado o ha pasado más de 1 hora desde su envío. Pide al
                  administrador del evento que te envíe un nuevo correo.
                </p>
              </div>

              <button
                type="button"
                onClick={onGoHome}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3.5 text-sm font-bold text-on-brand hover:bg-brand-hover"
              >
                <ArrowLeft className="h-4 w-4" />
                Volver a la pantalla de acceso
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div className="rounded-xl border border-line bg-brand-soft px-3.5 py-2.5 text-center text-xs">
                <p className="font-semibold text-brand-accent">Cuenta a restablecer</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-ink">{email}</p>
              </div>

              <div>
                <label
                  htmlFor="reset-new-pass"
                  className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-ink"
                >
                  <Lock className="h-4 w-4 text-brand-accent" />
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
                    className="w-full rounded-xl border border-line bg-bg py-3.5 pr-12 pl-4 text-base text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-soft focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-muted hover:bg-brand-soft hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reset-confirm-pass"
                  className="mb-1.5 block text-sm font-semibold text-ink"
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
                  className="w-full rounded-xl border border-line bg-bg px-4 py-3.5 text-base text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-soft focus:outline-none"
                />
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-3.5 py-2.5 text-sm font-medium text-sem-invalid">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={saving || !password || !confirm}
                className="w-full rounded-xl bg-brand px-5 py-3.5 text-base font-bold text-on-brand transition hover:bg-brand-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {saving ? 'Guardando...' : 'Guardar nueva contraseña'}
              </button>
            </form>
          )}
        </div>
      </div>

      <LegalFooter onOpenLegal={onOpenLegal} />
    </div>
  );
};
