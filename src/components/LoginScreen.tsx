import React, { useState } from 'react';
import { Lock, Eye, EyeOff, QrCode, AlertTriangle, LogIn } from 'lucide-react';
import { loginWithPassword } from '../api';
import type { AuthState } from '../types';

interface LoginScreenProps {
  onAuthenticated: (auth: AuthState) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onAuthenticated }) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!password.trim()) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await loginWithPassword(password);
      onAuthenticated({
        authenticated: true,
        role: res.role,
        allowedSlug: res.allowedSlug,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Contraseña incorrecta.');
      setPassword('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-4">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white p-7 shadow-2xl sm:p-8">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/30">
            <QrCode className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-2xl font-black tracking-tight text-slate-900">
            Control de Acceso QR
          </h1>
          <p className="mt-1.5 text-sm text-slate-500">
            Introduce la contraseña general de administrador o la contraseña exclusiva de un evento.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-7 space-y-4">
          <div>
            <label
              htmlFor="app-password-input"
              className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-slate-700"
            >
              <Lock className="h-4 w-4 text-indigo-600" />
              Contraseña de acceso
            </label>
            <div className="relative">
              <input
                id="app-password-input"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Contraseña de admin o del evento..."
                autoFocus
                autoComplete="current-password"
                className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 py-3.5 pr-12 pl-4 text-base font-semibold text-slate-900 transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-200 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
              >
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !password.trim()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-base font-extrabold text-white shadow-md shadow-indigo-600/20 transition hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
          >
            <LogIn className="h-5 w-5" />
            {submitting ? 'Verificando...' : 'Entrar'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-slate-400">
          Con contraseña de evento accederás únicamente a ese evento.
        </p>
      </div>
    </div>
  );
};
