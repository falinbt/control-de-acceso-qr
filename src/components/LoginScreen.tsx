import React, { useState } from 'react';
import {
  Lock,
  Eye,
  EyeOff,
  QrCode,
  AlertTriangle,
  LogIn,
  Mail,
  UserPlus,
  Shield,
  ArrowLeft,
} from 'lucide-react';
import {
  loginUserAccount,
  loginWithPassword,
  registerUserAccount,
} from '../api';
import type { AuthState, LegalPageId } from '../types';
import { LegalFooter } from './LegalFooter';

interface LoginScreenProps {
  defaultMode?: 'attendee' | 'organizer';
  onAuthenticated: (auth: AuthState) => void;
  onOpenLegal: (page: LegalPageId) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  defaultMode = 'attendee',
  onAuthenticated,
  onOpenLegal,
}) => {
  const [mode, setMode] = useState<'attendee' | 'organizer'>(defaultMode);
  const [attendeeTab, setAttendeeTab] = useState<'login' | 'register'>('login');

  // Campos de asistentes
  const [email, setEmail] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showUserPassword, setShowUserPassword] = useState(false);

  // Casillas RGPD / LOPDGDD obligatorias (DESMARCADAS POR DEFECTO)
  const [acceptLegal, setAcceptLegal] = useState(false);
  const [confirmAge, setConfirmAge] = useState(false);

  // Flujo organizador / puerta
  const [orgPassword, setOrgPassword] = useState('');
  const [showOrgPassword, setShowOrgPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAttendeeLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim() || !userPassword) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await loginUserAccount(email.trim(), userPassword);
      onAuthenticated({
        authenticated: true,
        role: res.role,
        allowedSlug: null,
        userEmail: res.userEmail,
        emailVerified: res.emailVerified,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Correo o contraseña incorrectos.');
      setUserPassword('');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAttendeeRegister(e: React.FormEvent) {
    e.preventDefault();
    if (userPassword.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (userPassword !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    if (!acceptLegal) {
      setError('Debes aceptar la Política de Privacidad y los Términos de Uso.');
      return;
    }
    if (!confirmAge) {
      setError(
        'Debes confirmar que tienes 14 años o más (o autorización de tu madre, padre o tutor legal).'
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await registerUserAccount({
        email: email.trim(),
        password: userPassword,
        acceptPrivacy: true,
        acceptTerms: true,
        confirmAge: true,
      });
      onAuthenticated({
        authenticated: true,
        role: res.role,
        allowedSlug: null,
        userEmail: res.userEmail,
        emailVerified: res.emailVerified,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la cuenta.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOrganizerSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!orgPassword.trim()) return;

    setSubmitting(true);
    setError(null);
    try {
      const res = await loginWithPassword(orgPassword);
      onAuthenticated({
        authenticated: true,
        role: res.role,
        allowedSlug: res.allowedSlug,
        userEmail: null,
        emailVerified: true,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Contraseña incorrecta.');
      setOrgPassword('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-between bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-4">
      <div className="flex flex-1 items-center justify-center py-4">
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white p-7 shadow-2xl sm:p-8">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/30">
              <QrCode className="h-8 w-8" />
            </div>
            <h1 className="mt-4 text-2xl font-black tracking-tight text-slate-900">
              Control de Acceso QR
            </h1>
            <p className="mt-1.5 text-sm text-slate-500">
              {mode === 'attendee'
                ? 'Accede con tu correo electrónico para ver y descargar tus entradas.'
                : 'Acceso para administradores y personal de puerta del evento.'}
            </p>
          </div>

          {/* MODO 1: ACCESO PARA ASISTENTES (POR DEFECTO) */}
          {mode === 'attendee' && (
            <div className="mt-6">
              {/* Pestañas explícitas Iniciar sesión / Crear cuenta (evita enumeración de correos) */}
              <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAttendeeTab('login');
                    setError(null);
                  }}
                  className={`rounded-xl py-2.5 text-sm font-bold transition ${
                    attendeeTab === 'login'
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Iniciar sesión
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAttendeeTab('register');
                    setError(null);
                  }}
                  className={`rounded-xl py-2.5 text-sm font-bold transition ${
                    attendeeTab === 'register'
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Crear cuenta
                </button>
              </div>

              {attendeeTab === 'login' ? (
                <form onSubmit={handleAttendeeLogin} className="space-y-4">
                  <div>
                    <label
                      htmlFor="user-email-login"
                      className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-slate-700"
                    >
                      <Mail className="h-4 w-4 text-indigo-600" />
                      Correo electrónico
                    </label>
                    <input
                      id="user-email-login"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ejemplo@correo.com"
                      autoFocus
                      autoComplete="email"
                      className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-base font-semibold text-slate-900 transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="user-pass-login"
                      className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-slate-700"
                    >
                      <Lock className="h-4 w-4 text-indigo-600" />
                      Contraseña
                    </label>
                    <div className="relative">
                      <input
                        id="user-pass-login"
                        type={showUserPassword ? 'text' : 'password'}
                        required
                        value={userPassword}
                        onChange={(e) => setUserPassword(e.target.value)}
                        placeholder="Introduce tu contraseña..."
                        autoComplete="current-password"
                        className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 py-3 pr-12 pl-4 text-base font-semibold text-slate-900 transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowUserPassword((prev) => !prev)}
                        className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                      >
                        {showUserPassword ? (
                          <EyeOff className="h-5 w-5" />
                        ) : (
                          <Eye className="h-5 w-5" />
                        )}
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
                    disabled={submitting || !email.trim() || !userPassword}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-base font-extrabold text-white shadow-md shadow-indigo-600/20 transition hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
                  >
                    <LogIn className="h-5 w-5" />
                    {submitting ? 'Entrando...' : 'Entrar a mis entradas'}
                  </button>

                  <p className="text-center text-xs text-slate-500">
                    ¿Primera vez aquí? Pulsa arriba en{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setAttendeeTab('register');
                        setError(null);
                      }}
                      className="font-bold text-indigo-600 underline"
                    >
                      Crear cuenta
                    </button>
                    . ¿Olvidaste tu clave? Pídele al organizador que te envíe un correo de
                    restablecimiento.
                  </p>
                </form>
              ) : (
                <form onSubmit={handleAttendeeRegister} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="user-email-register"
                      className="mb-1 flex items-center gap-1.5 text-sm font-bold text-slate-700"
                    >
                      <Mail className="h-4 w-4 text-indigo-600" />
                      Tu correo electrónico
                    </label>
                    <input
                      id="user-email-register"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ejemplo@correo.com"
                      autoFocus
                      autoComplete="email"
                      className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-base font-semibold text-slate-900 transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="user-register-pass"
                      className="mb-1 flex items-center gap-1.5 text-sm font-bold text-slate-700"
                    >
                      <Lock className="h-4 w-4 text-indigo-600" />
                      Crea tu contraseña
                    </label>
                    <div className="relative">
                      <input
                        id="user-register-pass"
                        type={showUserPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={userPassword}
                        onChange={(e) => setUserPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres..."
                        autoComplete="new-password"
                        className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 py-3 pr-12 pl-4 text-base font-semibold text-slate-900 transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowUserPassword((prev) => !prev)}
                        className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                      >
                        {showUserPassword ? (
                          <EyeOff className="h-5 w-5" />
                        ) : (
                          <Eye className="h-5 w-5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="user-register-confirm"
                      className="mb-1 block text-sm font-bold text-slate-700"
                    >
                      Repite tu contraseña
                    </label>
                    <input
                      id="user-register-confirm"
                      type={showUserPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Vuelve a escribirla..."
                      autoComplete="new-password"
                      className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-base font-semibold text-slate-900 transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                    />
                  </div>

                  {/* Casillas obligatorias RGPD / LOPDGDD (DESMARCADAS POR DEFECTO) */}
                  <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                    <label className="flex cursor-pointer items-start gap-2.5">
                      <input
                        id="consent-legal-checkbox"
                        type="checkbox"
                        checked={acceptLegal}
                        onChange={(e) => setAcceptLegal(e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded accent-indigo-600"
                      />
                      <span>
                        He leído y acepto la{' '}
                        <a
                          href="/privacidad"
                          onClick={(e) => {
                            e.preventDefault();
                            onOpenLegal('privacidad');
                          }}
                          className="font-bold text-indigo-700 underline"
                        >
                          Política de Privacidad
                        </a>{' '}
                        y los{' '}
                        <a
                          href="/terminos"
                          onClick={(e) => {
                            e.preventDefault();
                            onOpenLegal('terminos');
                          }}
                          className="font-bold text-indigo-700 underline"
                        >
                          Términos y Condiciones de Uso
                        </a>
                        . *
                      </span>
                    </label>

                    <label className="flex cursor-pointer items-start gap-2.5">
                      <input
                        id="consent-age-checkbox"
                        type="checkbox"
                        checked={confirmAge}
                        onChange={(e) => setConfirmAge(e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded accent-indigo-600"
                      />
                      <span>
                        Confirmo que tengo <strong>14 años o más</strong> (o cuento con la
                        autorización de mi madre, padre o tutor legal conforme al Art. 7 LOPDGDD). *
                      </span>
                    </label>
                  </div>

                  {error && (
                    <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      !email.trim() ||
                      !userPassword ||
                      !confirmPassword ||
                      !acceptLegal ||
                      !confirmAge
                    }
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3.5 text-base font-extrabold text-white shadow-md shadow-indigo-600/20 transition hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
                  >
                    <UserPlus className="h-5 w-5" />
                    {submitting ? 'Creando cuenta...' : 'Crear cuenta y entrar'}
                  </button>
                </form>
              )}

              {/* Botón discreto para Organizadores / Puerta */}
              <div className="mt-6 border-t border-slate-100 pt-4 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode('organizer');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-slate-100 hover:text-slate-800"
                >
                  <Shield className="h-3.5 w-3.5" />
                  Acceso Organizadores / Puerta
                </button>
              </div>
            </div>
          )}

          {/* MODO 2: ACCESO ORGANIZADORES / PUERTA */}
          {mode === 'organizer' && (
            <div className="mt-7">
              <form onSubmit={handleOrganizerSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="app-password-input"
                    className="mb-1.5 flex items-center gap-1.5 text-sm font-bold text-slate-700"
                  >
                    <Lock className="h-4 w-4 text-indigo-600" />
                    Contraseña de administrador o de evento
                  </label>
                  <div className="relative">
                    <input
                      id="app-password-input"
                      type={showOrgPassword ? 'text' : 'password'}
                      value={orgPassword}
                      onChange={(e) => setOrgPassword(e.target.value)}
                      placeholder="Contraseña de admin o clave del evento..."
                      autoFocus
                      autoComplete="current-password"
                      className="w-full rounded-xl border-2 border-slate-200 bg-slate-50 py-3.5 pr-12 pl-4 text-base font-semibold text-slate-900 transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOrgPassword((prev) => !prev)}
                      aria-label={showOrgPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                    >
                      {showOrgPassword ? (
                        <EyeOff className="h-5 w-5" />
                      ) : (
                        <Eye className="h-5 w-5" />
                      )}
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
                  disabled={submitting || !orgPassword.trim()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3.5 text-base font-extrabold text-white shadow-md transition hover:bg-slate-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none"
                >
                  <LogIn className="h-5 w-5" />
                  {submitting ? 'Verificando...' : 'Entrar al panel'}
                </button>
              </form>

              <div className="mt-6 border-t border-slate-100 pt-4 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode('attendee');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-indigo-600 transition hover:bg-indigo-50 hover:text-indigo-800"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Volver al acceso de asistentes (Mis Entradas)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <LegalFooter dark onOpenLegal={onOpenLegal} />
    </div>
  );
};
