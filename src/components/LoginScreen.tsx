import React, { useState } from 'react';
import {
  Lock,
  Eye,
  EyeOff,
  AlertTriangle,
  LogIn,
  Mail,
  UserPlus,
  Shield,
  ArrowLeft,
  User,
  KeyRound,
  Copy,
  Check,
  ExternalLink,
  X,
  PauseCircle,
} from 'lucide-react';
import {
  loginUserAccount,
  loginWithPassword,
  registerUserAccount,
} from '../api';
import type { AuthState, LegalPageId, StandbyPublicState } from '../types';
import type { ThemePreference } from '../utils/theme';
import { BrandLogo } from './BrandLogo';
import { ThemeToggle } from './ThemeToggle';
import { LegalFooter } from './LegalFooter';

interface LoginScreenProps {
  defaultMode?: 'attendee' | 'organizer';
  logoUrl?: string;
  standby?: StandbyPublicState | null;
  themePreference: ThemePreference;
  onThemeChange: (next: ThemePreference) => void;
  onAuthenticated: (auth: AuthState) => void;
  onOpenLegal: (page: LegalPageId) => void;
}

const REQUEST_EMAIL = 'spamfbt004@gmail.com';
const REQUEST_SUBJECT = 'Solicitud acceso a Gestor de entradas QR';
const REQUEST_BODY = [
  'Hola,',
  '',
  'Solicito acceso como Organizador / Gestor de Entradas QR con los siguientes datos:',
  '',
  '• Nombre y apellidos / Entidad u organización: ',
  '• Para qué tipo de eventos quiero usar la plataforma: ',
  '• Volumen aproximado de asistentes y número de eventos al año: ',
  '• Nombre de usuario deseado: ',
  '• Ciudad / País: ',
  '',
  '¡Muchas gracias!',
].join('\n');

export const LoginScreen: React.FC<LoginScreenProps> = ({
  defaultMode = 'attendee',
  logoUrl,
  standby,
  themePreference,
  onThemeChange,
  onAuthenticated,
  onOpenLegal,
}) => {
  const [mode, setMode] = useState<'attendee' | 'organizer'>(defaultMode);
  const [attendeeTab, setAttendeeTab] = useState<'login' | 'register'>('login');
  const [orgLoginTab, setOrgLoginTab] = useState<'credentials' | 'eventCode'>('credentials');

  const [email, setEmail] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showUserPassword, setShowUserPassword] = useState(false);

  // Casillas RGPD / LOPDGDD obligatorias (DESMARCADAS POR DEFECTO)
  const [acceptLegal, setAcceptLegal] = useState(false);
  const [confirmAge, setConfirmAge] = useState(false);

  // Acceso organizador / gestor / evento
  const [orgUsername, setOrgUsername] = useState('');
  const [orgPassword, setOrgPassword] = useState('');
  const [showOrgPassword, setShowOrgPassword] = useState(false);

  // Modal solicitud de cuenta de gestor y modal "¿Has olvidado tu contraseña?"
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [copiedField, setCopiedField] = useState<'email' | 'subject' | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mailtoHref = `mailto:${REQUEST_EMAIL}?subject=${encodeURIComponent(
    REQUEST_SUBJECT
  )}&body=${encodeURIComponent(REQUEST_BODY)}`;

  function handleCopy(text: string, field: 'email' | 'subject') {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1800);
  }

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
        manager: null,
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
        manager: null,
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
    if (orgLoginTab === 'credentials' && !orgUsername.trim()) {
      setError('Introduce tu nombre de usuario y tu contraseña.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await loginWithPassword(
        orgPassword,
        orgLoginTab === 'credentials' ? orgUsername.trim() : undefined
      );
      onAuthenticated({
        authenticated: true,
        role: res.role,
        allowedSlug: res.allowedSlug,
        userEmail: null,
        emailVerified: true,
        manager: res.manager ?? null,
        standby: res.standby,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Credenciales incorrectas.');
      setOrgPassword('');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-between bg-bg text-ink">
      {/* Barra superior minimalista con selector de tema */}
      <div className="mx-auto flex w-full max-w-5xl items-center justify-end px-4 pt-4 sm:px-6">
        <ThemeToggle preference={themePreference} onChange={onThemeChange} />
      </div>

      <div className="flex flex-1 items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-7 shadow-sm sm:p-9">
          <div className="flex flex-col items-center text-center">
            <BrandLogo src={logoUrl} size="lg" />
            <h1 className="mt-5 text-2xl font-bold tracking-tight text-ink">
              Control de Acceso QR
            </h1>
            <p className="mt-1.5 text-sm font-normal text-muted">
              {mode === 'attendee'
                ? 'Accede con tu correo electrónico para ver y descargar tus entradas.'
                : 'Acceso para organizadores, gestores autorizados y personal de puerta.'}
            </p>
          </div>

          {standby?.enabled && (
            <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-sem-warn/40 bg-sem-warn/12 px-4 py-3 text-left text-xs">
              <PauseCircle className="mt-0.5 h-4 w-4 shrink-0 text-sem-warn" />
              <div>
                <p className="font-bold text-ink">Modo Standby / Mantenimiento activo</p>
                <p className="mt-0.5 leading-relaxed text-muted">{standby.message}</p>
                <p className="mt-1 text-[11px] font-semibold text-sem-warn">
                  El administrador maestro y los usuarios autorizados pueden acceder con normalidad.
                </p>
              </div>
            </div>
          )}

          {mode === 'attendee' && (
            <div className="mt-7">
              <div className="mb-5 grid grid-cols-2 gap-1 rounded-2xl border border-line bg-bg p-1">
                <button
                  type="button"
                  onClick={() => {
                    setAttendeeTab('login');
                    setError(null);
                  }}
                  className={`rounded-xl py-2.5 text-sm font-bold transition ${
                    attendeeTab === 'login'
                      ? 'bg-brand text-on-brand'
                      : 'text-muted hover:bg-brand-soft hover:text-ink'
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
                      ? 'bg-brand text-on-brand'
                      : 'text-muted hover:bg-brand-soft hover:text-ink'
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
                      className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-ink"
                    >
                      <Mail className="h-4 w-4 text-brand-accent" />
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
                      className="w-full rounded-xl border border-line bg-bg px-4 py-3 text-base text-ink placeholder:text-muted/60 focus:border-brand-accent focus:ring-2 focus:ring-brand-soft focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="user-pass-login"
                      className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-ink"
                    >
                      <Lock className="h-4 w-4 text-brand-accent" />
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
                        className="w-full rounded-xl border border-line bg-bg py-3 pr-12 pl-4 text-base text-ink placeholder:text-muted/60 focus:border-brand-accent focus:ring-2 focus:ring-brand-soft focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowUserPassword((prev) => !prev)}
                        className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-muted hover:bg-brand-soft hover:text-ink"
                      >
                        {showUserPassword ? (
                          <EyeOff className="h-5 w-5" />
                        ) : (
                          <Eye className="h-5 w-5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setShowForgotModal(true)}
                      className="text-xs font-semibold text-brand-accent transition hover:underline"
                    >
                      ¿Has olvidado tu contraseña?
                    </button>
                  </div>

                  {error && (
                    <div className="flex items-start gap-2 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-3.5 py-2.5 text-sm font-medium text-sem-invalid">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || !email.trim() || !userPassword}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3.5 text-base font-bold text-on-brand transition hover:bg-brand-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <LogIn className="h-5 w-5" />
                    {submitting ? 'Entrando...' : 'Entrar a mis entradas'}
                  </button>

                  <p className="text-center text-xs text-muted">
                    ¿Primera vez aquí? Pulsa arriba en{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setAttendeeTab('register');
                        setError(null);
                      }}
                      className="font-bold text-brand-accent underline"
                    >
                      Crear cuenta
                    </button>
                    .
                  </p>
                </form>
              ) : (
                <form onSubmit={handleAttendeeRegister} className="space-y-3.5">
                  <div>
                    <label
                      htmlFor="user-email-register"
                      className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-ink"
                    >
                      <Mail className="h-4 w-4 text-brand-accent" />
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
                      className="w-full rounded-xl border border-line bg-bg px-4 py-3 text-base text-ink placeholder:text-muted/60 focus:border-brand-accent focus:ring-2 focus:ring-brand-soft focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="user-register-pass"
                      className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-ink"
                    >
                      <Lock className="h-4 w-4 text-brand-accent" />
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
                        className="w-full rounded-xl border border-line bg-bg py-3 pr-12 pl-4 text-base text-ink placeholder:text-muted/60 focus:border-brand-accent focus:ring-2 focus:ring-brand-soft focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowUserPassword((prev) => !prev)}
                        className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-muted hover:bg-brand-soft hover:text-ink"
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
                      className="mb-1 block text-sm font-semibold text-ink"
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
                      className="w-full rounded-xl border border-line bg-bg px-4 py-3 text-base text-ink placeholder:text-muted/60 focus:border-brand-accent focus:ring-2 focus:ring-brand-soft focus:outline-none"
                    />
                  </div>

                  {/* Casillas obligatorias RGPD / LOPDGDD (DESMARCADAS POR DEFECTO) */}
                  <div className="space-y-2.5 rounded-xl border border-line bg-bg p-3.5 text-xs text-muted">
                    <label className="flex cursor-pointer items-start gap-2.5">
                      <input
                        id="consent-legal-checkbox"
                        type="checkbox"
                        checked={acceptLegal}
                        onChange={(e) => setAcceptLegal(e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded accent-brand"
                      />
                      <span>
                        He leído y acepto la{' '}
                        <a
                          href="/privacidad"
                          onClick={(e) => {
                            e.preventDefault();
                            onOpenLegal('privacidad');
                          }}
                          className="font-bold text-brand-accent underline"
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
                          className="font-bold text-brand-accent underline"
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
                        className="mt-0.5 h-4 w-4 shrink-0 rounded accent-brand"
                      />
                      <span>
                        Confirmo que tengo <strong className="text-ink">14 años o más</strong> (o
                        cuento con la autorización de mi madre, padre o tutor legal conforme al Art.
                        7 LOPDGDD). *
                      </span>
                    </label>
                  </div>

                  {error && (
                    <div className="flex items-start gap-2 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-3.5 py-2.5 text-sm font-medium text-sem-invalid">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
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
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3.5 text-base font-bold text-on-brand transition hover:bg-brand-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <UserPlus className="h-5 w-5" />
                    {submitting ? 'Creando cuenta...' : 'Crear cuenta y entrar'}
                  </button>
                </form>
              )}

              <div className="mt-6 border-t border-line pt-4 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode('organizer');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-muted transition hover:bg-brand-soft hover:text-ink"
                >
                  <Shield className="h-3.5 w-3.5" />
                  Acceso Organizadores / Gestor de Puerta
                </button>
              </div>
            </div>
          )}

          {mode === 'organizer' && (
            <div className="mt-7">
              {/* Sub-pestañas: Usuario y contraseña (Admin / Gestor) vs Código exclusivo de evento */}
              <div className="mb-5 grid grid-cols-2 gap-1 rounded-2xl border border-line bg-bg p-1">
                <button
                  type="button"
                  onClick={() => {
                    setOrgLoginTab('credentials');
                    setError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition sm:text-sm ${
                    orgLoginTab === 'credentials'
                      ? 'bg-brand text-on-brand'
                      : 'text-muted hover:bg-brand-soft hover:text-ink'
                  }`}
                >
                  <User className="h-4 w-4" />
                  Usuario y clave
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOrgLoginTab('eventCode');
                    setError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition sm:text-sm ${
                    orgLoginTab === 'eventCode'
                      ? 'bg-brand text-on-brand'
                      : 'text-muted hover:bg-brand-soft hover:text-ink'
                  }`}
                >
                  <KeyRound className="h-4 w-4" />
                  Código evento
                </button>
              </div>

              <form onSubmit={handleOrganizerSubmit} className="space-y-4">
                {orgLoginTab === 'credentials' && (
                  <div>
                    <label
                      htmlFor="org-username-input"
                      className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-ink"
                    >
                      <User className="h-4 w-4 text-brand-accent" />
                      Usuario
                    </label>
                    <input
                      id="org-username-input"
                      type="text"
                      required
                      value={orgUsername}
                      onChange={(e) => setOrgUsername(e.target.value)}
                      placeholder="Tu usuario (ej. admin o tu cuenta de gestor)"
                      autoFocus
                      autoComplete="username"
                      className="w-full rounded-xl border border-line bg-bg px-4 py-3 text-base text-ink placeholder:text-muted/60 focus:border-brand-accent focus:ring-2 focus:ring-brand-soft focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="app-password-input"
                    className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-ink"
                  >
                    <Lock className="h-4 w-4 text-brand-accent" />
                    {orgLoginTab === 'credentials'
                      ? 'Contraseña'
                      : 'Código / contraseña exclusiva del evento'}
                  </label>
                  <div className="relative">
                    <input
                      id="app-password-input"
                      type={showOrgPassword ? 'text' : 'password'}
                      value={orgPassword}
                      onChange={(e) => setOrgPassword(e.target.value)}
                      placeholder={
                        orgLoginTab === 'credentials'
                          ? 'Introduce tu contraseña...'
                          : 'Ej. ev-x7k2p9'
                      }
                      autoFocus={orgLoginTab === 'eventCode'}
                      autoComplete="current-password"
                      className="w-full rounded-xl border border-line bg-bg py-3 pr-12 pl-4 text-base text-ink placeholder:text-muted/60 focus:border-brand-accent focus:ring-2 focus:ring-brand-soft focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowOrgPassword((prev) => !prev)}
                      aria-label={showOrgPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-muted hover:bg-brand-soft hover:text-ink"
                    >
                      {showOrgPassword ? (
                        <EyeOff className="h-5 w-5" />
                      ) : (
                        <Eye className="h-5 w-5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setShowForgotModal(true)}
                    className="text-xs font-semibold text-brand-accent transition hover:underline"
                  >
                    ¿Has olvidado tu contraseña?
                  </button>
                </div>

                {error && (
                  <div className="flex items-start gap-2 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-3.5 py-2.5 text-sm font-medium text-sem-invalid">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    !orgPassword.trim() ||
                    (orgLoginTab === 'credentials' && !orgUsername.trim())
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3.5 text-base font-bold text-on-brand transition hover:bg-brand-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <LogIn className="h-5 w-5" />
                  {submitting ? 'Verificando...' : 'Entrar al panel'}
                </button>
              </form>

              {/* Botón para solicitar cuenta de organizador / gestor */}
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => setShowRequestModal(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-brand-accent/35 bg-brand-soft px-4 py-3 text-sm font-bold text-brand-accent transition hover:opacity-90"
                >
                  <UserPlus className="h-4 w-4" />
                  Crear usuario (Solicitar cuenta de organizador)
                </button>
              </div>

              <div className="mt-5 border-t border-line pt-4 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode('attendee');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-brand-accent transition hover:bg-brand-soft"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Volver al acceso de asistentes (Mis Entradas)
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <LegalFooter onOpenLegal={onOpenLegal} />

      {/* Modal informativo: ¿Has olvidado tu contraseña? */}
      {showForgotModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-brand-soft p-2.5 text-brand-accent">
                  <KeyRound className="h-5 w-5" />
                </div>
                <h2 className="text-lg font-extrabold text-ink">
                  ¿Has olvidado tu contraseña?
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                aria-label="Cerrar"
                className="rounded-lg p-1.5 text-muted hover:bg-brand-soft hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm leading-relaxed text-muted">
              <p>
                Por motivos de seguridad, debes{' '}
                <strong className="text-ink">
                  acudir al administrador o al lugar / organización del evento
                </strong>{' '}
                para solicitar un restablecimiento de contraseña.
              </p>

              <div className="rounded-2xl border border-line bg-bg p-4 text-xs leading-relaxed">
                {mode === 'attendee' ? (
                  <p>
                    Indícales el <strong className="text-ink">correo electrónico</strong> con el que
                    te registraste y te enviarán al momento un correo con un enlace seguro (válido
                    durante 1 hora) para crear tu nueva contraseña.
                  </p>
                ) : (
                  <p>
                    Contacta con el <strong className="text-ink">administrador principal</strong>{' '}
                    (o en el punto de organización del evento) para que restablezca tu clave de
                    gestor o te facilite el código de acceso actualizado del evento.
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand hover:bg-brand-hover"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal explicativo para solicitar cuenta de Gestor de Eventos */}
      {showRequestModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-line bg-surface p-6 shadow-2xl sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand-accent">
                  <Shield className="h-3.5 w-3.5" />
                  Acceso para organizadores
                </span>
                <h2 className="mt-2 text-xl font-extrabold text-ink">
                  Solicita tu cuenta de Gestor de Entradas QR
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowRequestModal(false)}
                aria-label="Cerrar"
                className="rounded-lg p-1.5 text-muted hover:bg-brand-soft hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-3 text-sm leading-relaxed text-muted">
              Para garantizar la seguridad de los eventos y evitar abusos, las cuentas de organizador
              se activan manualmente. Envíanos un correo electrónico con los siguientes datos y te
              enviaremos tu <strong className="text-ink">usuario y contraseña</strong>:
            </p>

            <div className="mt-4 space-y-2.5 rounded-2xl border border-line bg-bg p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="font-bold text-muted uppercase">Destinatario:</span>
                  <p className="truncate font-mono text-sm font-bold text-ink">{REQUEST_EMAIL}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(REQUEST_EMAIL, 'email')}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 font-bold text-brand-accent hover:bg-brand-soft"
                >
                  {copiedField === 'email' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-sem-valid" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
                <div className="min-w-0">
                  <span className="font-bold text-muted uppercase">Asunto exacto:</span>
                  <p className="font-semibold text-ink">{REQUEST_SUBJECT}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(REQUEST_SUBJECT, 'subject')}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 font-bold text-brand-accent hover:bg-brand-soft"
                >
                  {copiedField === 'subject' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-sem-valid" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="mt-4 space-y-1.5 text-sm text-muted">
              <p className="font-bold text-ink">Indica en tu mensaje:</p>
              <ul className="list-disc space-y-1 pl-5 text-xs leading-relaxed">
                <li>
                  <strong className="text-ink">Tu nombre y entidad/empresa</strong> (asociación,
                  sala, club, grupo o particular).
                </li>
                <li>
                  <strong className="text-ink">Para qué lo quieres utilizar</strong> (tipo de
                  eventos, festivales, actos escolares, conciertos, etc.).
                </li>
                <li>
                  <strong className="text-ink">Volumen aproximado</strong> de asistentes y número
                  de eventos previstos.
                </li>
                <li>
                  <strong className="text-ink">Nombre de usuario deseado</strong> y correo donde
                  deseas recibir tus credenciales.
                </li>
                <li>
                  <strong className="text-ink">Ciudad / país</strong> donde organizas los eventos.
                </li>
              </ul>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowRequestModal(false)}
                className="rounded-xl border border-line bg-bg px-4 py-2.5 text-sm font-semibold text-ink hover:bg-brand-soft"
              >
                Cerrar
              </button>
              <a
                href={mailtoHref}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand hover:bg-brand-hover"
              >
                <Mail className="h-4 w-4" />
                Abrir correo pre-rellenado
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
