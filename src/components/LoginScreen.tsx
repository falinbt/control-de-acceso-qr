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
  Ticket,
  UserCog,
} from 'lucide-react';
import { registerUserAccount, unifiedLogin } from '../api';
import type {
  AuthState,
  LegalPageId,
  StandbyPublicState,
  UnifiedLoginChoice,
} from '../types';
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
  logoUrl,
  standby,
  themePreference,
  onThemeChange,
  onAuthenticated,
  onOpenLegal,
}) => {
  const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
  const [eventCodeMode, setEventCodeMode] = useState(false);

  // Formulario unificado de inicio de sesión
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Selector cuando el mismo usuario tiene cuenta de Organizador/Admin y de Usuario asistente
  const [roleChoices, setRoleChoices] = useState<UnifiedLoginChoice[] | null>(null);

  // Registro de nuevo usuario asistente (RGPD)
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [acceptLegal, setAcceptLegal] = useState(false);
  const [confirmAge, setConfirmAge] = useState(false);

  // Modales informativos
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

  async function executeUnifiedLogin(preferredRole?: 'admin' | 'manager' | 'user') {
    const cleanId = eventCodeMode ? '' : identifier.trim();
    if (!eventCodeMode && !cleanId) {
      setError('Introduce tu usuario o correo electrónico.');
      return;
    }
    if (!password.trim()) {
      setError(eventCodeMode ? 'Introduce el código del evento.' : 'Introduce tu contraseña.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await unifiedLogin(cleanId, password, preferredRole);
      if (res.requiresRoleChoice && res.choices && res.choices.length > 1) {
        setRoleChoices(res.choices);
        return;
      }
      setRoleChoices(null);
      onAuthenticated({
        authenticated: true,
        role: res.role,
        allowedSlug: res.allowedSlug ?? null,
        userEmail: res.userEmail ?? null,
        emailVerified: res.emailVerified,
        manager: res.manager ?? null,
        standby: res.standby,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Usuario, correo o contraseña incorrectos.');
      if (!preferredRole) {
        setPassword('');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    await executeUnifiedLogin();
  }

  async function handleAttendeeRegister(e: React.FormEvent) {
    e.preventDefault();
    if (regPassword.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (regPassword !== confirmPassword) {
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
        email: regEmail.trim(),
        password: regPassword,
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
              {roleChoices
                ? 'Hemos detectado varias cuentas asociadas a tus credenciales.'
                : activeTab === 'register'
                  ? 'Crea tu cuenta de asistente para consultar y descargar tus entradas.'
                  : 'Acceso único para asistentes, organizadores y personal de puerta.'}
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

          {/* SELECTOR DE ROL cuando la persona tiene cuenta de Usuario Y de Organizador/Admin */}
          {roleChoices ? (
            <div className="mt-6 space-y-4">
              <div className="rounded-2xl border border-brand-accent/30 bg-brand-soft px-4 py-3 text-center">
                <p className="text-sm font-bold text-ink">¿Cómo quieres acceder ahora?</p>
                <p className="mt-0.5 text-xs text-muted">
                  Elige el perfil con el que deseas entrar en esta sesión.
                </p>
              </div>

              <div className="space-y-2.5">
                {roleChoices.map((choice) => {
                  const isOrg = choice.role === 'admin' || choice.role === 'manager';
                  return (
                    <button
                      key={choice.role}
                      type="button"
                      disabled={submitting}
                      onClick={() => void executeUnifiedLogin(choice.role)}
                      className="flex w-full items-center gap-3.5 rounded-2xl border border-line bg-bg p-4 text-left transition hover:border-brand hover:bg-brand-soft/60 disabled:opacity-50"
                    >
                      <div
                        className={`rounded-xl p-2.5 ${
                          isOrg
                            ? 'bg-brand text-on-brand'
                            : 'bg-brand-soft text-brand-accent'
                        }`}
                      >
                        {choice.role === 'admin' ? (
                          <Shield className="h-5 w-5" />
                        ) : choice.role === 'manager' ? (
                          <UserCog className="h-5 w-5" />
                        ) : (
                          <Ticket className="h-5 w-5" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-ink">{choice.label}</p>
                        <p className="mt-0.5 text-xs text-muted">{choice.subtitle}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-3.5 py-2.5 text-sm font-medium text-sem-invalid">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setRoleChoices(null);
                  setError(null);
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-line bg-bg px-4 py-2.5 text-xs font-bold text-muted hover:text-ink"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Volver al formulario
              </button>
            </div>
          ) : (
            <div className="mt-7">
              <div className="mb-5 grid grid-cols-2 gap-1 rounded-2xl border border-line bg-bg p-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('login');
                    setError(null);
                  }}
                  className={`rounded-xl py-2.5 text-sm font-bold transition ${
                    activeTab === 'login'
                      ? 'bg-brand text-on-brand'
                      : 'text-muted hover:bg-brand-soft hover:text-ink'
                  }`}
                >
                  Iniciar sesión
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('register');
                    setError(null);
                  }}
                  className={`rounded-xl py-2.5 text-sm font-bold transition ${
                    activeTab === 'register'
                      ? 'bg-brand text-on-brand'
                      : 'text-muted hover:bg-brand-soft hover:text-ink'
                  }`}
                >
                  Crear cuenta
                </button>
              </div>

              {activeTab === 'login' ? (
                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  {!eventCodeMode ? (
                    <>
                      <div>
                        <label
                          htmlFor="unified-identifier"
                          className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-ink"
                        >
                          <User className="h-4 w-4 text-brand-accent" />
                          Usuario o correo electrónico
                        </label>
                        <input
                          id="unified-identifier"
                          type="text"
                          required
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="ejemplo@correo.com o tu usuario"
                          autoFocus
                          autoComplete="username"
                          className="w-full rounded-xl border border-line bg-bg px-4 py-3 text-base text-ink placeholder:text-muted/60 focus:border-brand-accent focus:ring-2 focus:ring-brand-soft focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="unified-password"
                          className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-ink"
                        >
                          <Lock className="h-4 w-4 text-brand-accent" />
                          Contraseña
                        </label>
                        <div className="relative">
                          <input
                            id="unified-password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Introduce tu contraseña..."
                            autoComplete="current-password"
                            className="w-full rounded-xl border border-line bg-bg py-3 pr-12 pl-4 text-base text-ink placeholder:text-muted/60 focus:border-brand-accent focus:ring-2 focus:ring-brand-soft focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-muted hover:bg-brand-soft hover:text-ink"
                          >
                            {showPassword ? (
                              <EyeOff className="h-5 w-5" />
                            ) : (
                              <Eye className="h-5 w-5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div>
                      <label
                        htmlFor="event-door-code"
                        className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-ink"
                      >
                        <KeyRound className="h-4 w-4 text-brand-accent" />
                        Código exclusivo de puerta del evento
                      </label>
                      <div className="relative">
                        <input
                          id="event-door-code"
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Introduce el código exclusivo del evento..."
                          autoFocus
                          autoComplete="current-password"
                          className="w-full rounded-xl border border-line bg-bg py-3 pr-12 pl-4 font-mono text-base text-ink placeholder:font-sans placeholder:text-muted/60 focus:border-brand-accent focus:ring-2 focus:ring-brand-soft focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-muted hover:bg-brand-soft hover:text-ink"
                        >
                          {showPassword ? (
                            <EyeOff className="h-5 w-5" />
                          ) : (
                            <Eye className="h-5 w-5" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setEventCodeMode((p) => !p);
                        setError(null);
                      }}
                      className="font-semibold text-muted transition hover:text-brand-accent"
                    >
                      {eventCodeMode
                        ? '← Entrar con usuario / correo'
                        : 'Acceder con código de puerta'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowForgotModal(true)}
                      className="font-semibold text-brand-accent transition hover:underline"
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
                    disabled={submitting || !password.trim() || (!eventCodeMode && !identifier.trim())}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3.5 text-base font-bold text-on-brand transition hover:bg-brand-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <LogIn className="h-5 w-5" />
                    {submitting
                      ? 'Comprobando acceso...'
                      : eventCodeMode
                        ? 'Entrar al evento'
                        : 'Iniciar sesión'}
                  </button>

                  <div className="space-y-2 border-t border-line pt-4 text-center text-xs text-muted">
                    <p>
                      ¿Eres asistente y es tu primera vez?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('register');
                          setError(null);
                        }}
                        className="font-bold text-brand-accent underline"
                      >
                        Crea tu cuenta
                      </button>
                    </p>
                    <p>
                      ¿Organizas eventos?{' '}
                      <button
                        type="button"
                        onClick={() => setShowRequestModal(true)}
                        className="font-bold text-brand-accent underline"
                      >
                        Solicitar cuenta de organizador
                      </button>
                    </p>
                  </div>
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
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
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
                        type={showRegPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Mínimo 6 caracteres..."
                        autoComplete="new-password"
                        className="w-full rounded-xl border border-line bg-bg py-3 pr-12 pl-4 text-base text-ink placeholder:text-muted/60 focus:border-brand-accent focus:ring-2 focus:ring-brand-soft focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((prev) => !prev)}
                        className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1.5 text-muted hover:bg-brand-soft hover:text-ink"
                      >
                        {showRegPassword ? (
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
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirma tu contraseña..."
                      autoComplete="new-password"
                      className="w-full rounded-xl border border-line bg-bg px-4 py-3 text-base text-ink placeholder:text-muted/60 focus:border-brand-accent focus:ring-2 focus:ring-brand-soft focus:outline-none"
                    />
                  </div>

                  {/* Casillas RGPD / LOPDGDD obligatorias DESMARCADAS POR DEFECTO */}
                  <div className="space-y-2.5 rounded-2xl border border-line bg-bg p-3.5 text-xs text-muted">
                    <label className="flex cursor-pointer items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={acceptLegal}
                        onChange={(e) => setAcceptLegal(e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
                      />
                      <span className="leading-snug">
                        He leído y acepto la{' '}
                        <button
                          type="button"
                          onClick={() => onOpenLegal('privacidad')}
                          className="font-bold text-brand-accent underline"
                        >
                          Política de Privacidad
                        </button>{' '}
                        y los{' '}
                        <button
                          type="button"
                          onClick={() => onOpenLegal('terminos')}
                          className="font-bold text-brand-accent underline"
                        >
                          Términos y Condiciones de Uso
                        </button>
                        .
                      </span>
                    </label>

                    <label className="flex cursor-pointer items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={confirmAge}
                        onChange={(e) => setConfirmAge(e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0 accent-brand"
                      />
                      <span className="leading-snug">
                        Confirmo que tengo <strong className="text-ink">14 años o más</strong> (o
                        cuento con autorización expresa de mi madre, padre o tutor legal según el
                        art. 7 de la LOPDGDD).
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
                      !regEmail.trim() ||
                      regPassword.length < 6 ||
                      !acceptLegal ||
                      !confirmAge
                    }
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3.5 text-base font-bold text-on-brand transition hover:bg-brand-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <UserPlus className="h-5 w-5" />
                    {submitting ? 'Creando cuenta...' : 'Crear cuenta y ver mis entradas'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>

      <LegalFooter onOpenLegal={onOpenLegal} />

      {/* Modal: ¿Has olvidado tu contraseña? */}
      {showForgotModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Recuperar contraseña"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-brand-soft p-2.5 text-brand-accent">
                  <KeyRound className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-ink">¿Has olvidado tu contraseña?</h3>
                  <p className="text-xs text-muted">Restablecimiento asistido de acceso</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                aria-label="Cerrar"
                className="rounded-lg p-1 text-muted hover:bg-brand-soft hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm leading-relaxed text-muted">
              <p>
                Por motivos de seguridad, el restablecimiento de contraseñas se gestiona
                directamente a través del{' '}
                <strong className="text-ink">administrador o del punto de control del evento</strong>.
              </p>
              <div className="rounded-xl border border-line bg-bg p-3.5 text-xs text-ink">
                <p className="font-bold text-brand-accent">¿Qué debes hacer?</p>
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-muted">
                  <li>
                    Acude al <strong className="text-ink">administrador / lugar del evento</strong>{' '}
                    o contacta con la organización indicando tu correo electrónico o usuario.
                  </li>
                  <li>
                    El administrador podrá regenerarte una nueva contraseña al instante o enviarte
                    un enlace seguro para que elijas una nueva.
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand transition hover:bg-brand-hover"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Solicitar cuenta de Gestor de Puertas / Organizador */}
      {showRequestModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Solicitar acceso de organizador"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-brand-soft p-2.5 text-brand-accent">
                  <Shield className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-ink">
                    Solicitar cuenta de Gestor de Eventos
                  </h3>
                  <p className="text-xs text-muted">
                    Alta manual verificada por el administrador de la plataforma
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRequestModal(false)}
                aria-label="Cerrar"
                className="rounded-lg p-1 text-muted hover:bg-brand-soft hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm text-muted">
              <p>
                Para crear y gestionar tus propios eventos, entradas y códigos QR/barras, envía un
                correo al administrador con los datos indicados abajo. Una vez aprobada tu
                solicitud, recibirás tu <strong className="text-ink">usuario y contraseña</strong>{' '}
                personales.
              </p>

              <div className="space-y-2.5 rounded-xl border border-line bg-bg p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold tracking-wider text-muted uppercase">
                      Correo de destino
                    </p>
                    <p className="truncate font-mono text-sm font-bold text-brand-accent">
                      {REQUEST_EMAIL}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(REQUEST_EMAIL, 'email')}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-bold text-ink hover:bg-brand-soft"
                  >
                    {copiedField === 'email' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-sem-valid" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-brand-accent" />
                        Copiar
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold tracking-wider text-muted uppercase">
                      Asunto obligatorio
                    </p>
                    <p className="font-mono text-xs font-bold text-ink">{REQUEST_SUBJECT}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(REQUEST_SUBJECT, 'subject')}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-bold text-ink hover:bg-brand-soft"
                  >
                    {copiedField === 'subject' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-sem-valid" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-brand-accent" />
                        Copiar
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-line bg-bg p-4">
                <p className="text-xs font-bold tracking-wider text-ink uppercase">
                  Qué debes incluir en el mensaje:
                </p>
                <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-muted">
                  <li>
                    <strong className="text-ink">Tu nombre completo</strong> y el nombre de tu
                    asociación, entidad o empresa organizadora.
                  </li>
                  <li>
                    <strong className="text-ink">Para qué lo quieres utilizar:</strong> tipo de
                    eventos, conciertos, actividades o accesos que vas a controlar.
                  </li>
                  <li>
                    <strong className="text-ink">Volumen estimado:</strong> cuántos eventos al año
                    y asistentes aproximados por evento prevés gestionar.
                  </li>
                  <li>
                    <strong className="text-ink">Nombre de usuario deseado</strong> (sin espacios,
                    ej. <code className="font-mono text-ink">mi_organizacion</code>).
                  </li>
                  <li>
                    <strong className="text-ink">Ciudad / localidad</strong> y un teléfono o correo
                    de contacto alternativo si lo deseas.
                  </li>
                </ul>
              </div>
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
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
                <ExternalLink className="h-4 w-4" />
                Abrir correo con plantilla
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
