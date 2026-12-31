import React, { useCallback, useEffect, useState } from 'react';
import {
  LogOut,
  Calendar,
  MapPin,
  Download,
  CheckCircle2,
  Clock,
  RefreshCw,
  Ticket,
  Maximize2,
  X,
  History,
  Sparkles,
  ShieldAlert,
  Mail,
  KeyRound,
  Trash2,
  AlertTriangle,
  FileDown,
  Sun,
  Ban,
  ShieldCheck,
} from 'lucide-react';
import {
  deleteUserAccount,
  fetchUserTickets,
  resendUserVerification,
  UnauthorizedError,
  verifyUserWithTicketCode,
} from '../api';
import type { LegalPageId, UserTicket, UserTicketsResponse } from '../types';
import type { ThemePreference } from '../utils/theme';
import { generateTicketCodeDataUrl } from '../utils/qr';
import { BrandLogo, DEFAULT_LOGO_URL } from './BrandLogo';
import { ThemeToggle } from './ThemeToggle';
import { LegalFooter } from './LegalFooter';

interface UserPortalProps {
  userEmail: string;
  logoUrl?: string;
  themePreference: ThemePreference;
  onThemeChange: (next: ThemePreference) => void;
  onLogout: () => void;
  onUnauthorized: () => void;
  onOpenLegal: (page: LegalPageId) => void;
}

export const UserPortal: React.FC<UserPortalProps> = ({
  userEmail,
  logoUrl,
  themePreference,
  onThemeChange,
  onLogout,
  onUnauthorized,
  onOpenLegal,
}) => {
  const [data, setData] = useState<UserTicketsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [zoomTicket, setZoomTicket] = useState<UserTicket | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [privacyShield, setPrivacyShield] = useState(false);
  const [screenshotWarning, setScreenshotWarning] = useState(false);
  const [liveClock, setLiveClock] = useState(() =>
    new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  // Verificación de correo / código
  const [resending, setResending] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Modal de eliminación definitiva de cuenta y datos (Art. 17 RGPD)
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchUserTickets();
      setData(res);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onUnauthorized();
        return;
      }
      setError(err instanceof Error ? err.message : 'No se pudieron cargar tus entradas.');
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  // Mitigación web contra capturas de pantalla en la vista de entradas
  useEffect(() => {
    const handleVisibility = () => {
      setPrivacyShield(document.visibilityState !== 'visible');
    };
    const handleBlur = () => setPrivacyShield(true);
    const handleFocus = () => {
      setPrivacyShield(false);
      setScreenshotWarning(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const isPrintScreen = e.key === 'PrintScreen';
      const isMacShot = (e.metaKey || e.ctrlKey) && e.shiftKey && ['3', '4', '5', 's'].includes(k);
      const isPrintShortcut = (e.metaKey || e.ctrlKey) && k === 'p';
      if (isPrintScreen || isMacShot || isPrintShortcut) {
        if (isPrintShortcut) e.preventDefault();
        setPrivacyShield(true);
        setScreenshotWarning(true);
        window.setTimeout(() => {
          setPrivacyShield(false);
        }, 2500);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Reloj en vivo para marca de agua dinámica en el pase ampliado
  useEffect(() => {
    if (!zoomTicket) return;
    const tick = () =>
      setLiveClock(
        new Date().toLocaleTimeString('es-ES', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [zoomTicket]);

  // Generar códigos QR con Nivel H y logo de marca centrado
  useEffect(() => {
    if (!data || !data.emailVerified) {
      setQrMap({});
      return;
    }
    let cancelled = false;
    const allTickets = [...data.upcoming, ...data.expired];

    async function buildQrs() {
      const next: Record<string, string> = {};
      for (const t of allTickets) {
        const key = `${t.id}:${t.codigo_unico}`;
        const effectiveLogo = t.event.logo_url || logoUrl || DEFAULT_LOGO_URL;
        try {
          next[key] = await generateTicketCodeDataUrl(
            t.event.code_format || 'qr',
            t.qr_token || t.codigo_unico,
            t.codigo_unico,
            effectiveLogo,
            520
          );
        } catch {
          // ignore
        }
      }
      if (!cancelled) setQrMap(next);
    }

    if (allTickets.length > 0) {
      void buildQrs();
    } else {
      setQrMap({});
    }

    return () => {
      cancelled = true;
    };
  }, [data, logoUrl]);

  // Screen Wake Lock API al ampliar el QR: mantiene la pantalla encendida y se libera siempre al cerrar
  useEffect(() => {
    if (!zoomTicket) {
      setWakeLockActive(false);
      return;
    }

    let sentinel: WakeLockSentinel | null = null;
    let released = false;

    async function requestLock() {
      if (released) return;
      if (!('wakeLock' in navigator) || !navigator.wakeLock) return;
      try {
        sentinel = await navigator.wakeLock.request('screen');
        if (!released) {
          setWakeLockActive(true);
        }
        sentinel.addEventListener('release', () => {
          if (!released) setWakeLockActive(false);
        });
      } catch {
        setWakeLockActive(false);
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible' && !released) {
        void requestLock();
      }
    }

    void requestLock();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      released = true;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (sentinel) {
        sentinel.release().catch(() => {});
        sentinel = null;
      }
      setWakeLockActive(false);
    };
  }, [zoomTicket]);

  async function handleDownloadPng(ticket: UserTicket) {
    setDownloadingId(ticket.id);
    try {
      const res = await fetch(`/api/user/tickets/${ticket.id}/png`, {
        credentials: 'same-origin',
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      if (!res.ok) {
        throw new Error('No se pudo descargar la entrada');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${ticket.event.slug}_${ticket.codigo_unico}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      alert('No se pudo descargar la imagen de la entrada. Inténtalo de nuevo.');
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleResendEmail() {
    setResending(true);
    setVerifyNotice(null);
    try {
      const res = await resendUserVerification();
      setVerifyNotice({ type: 'success', message: res.message });
    } catch (err) {
      setVerifyNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo reenviar el correo.',
      });
    } finally {
      setResending(false);
    }
  }

  async function handleVerifyByCode(e: React.FormEvent) {
    e.preventDefault();
    if (!verifyCode.trim()) return;
    setVerifyingCode(true);
    setVerifyNotice(null);
    try {
      await verifyUserWithTicketCode(verifyCode.trim());
      setVerifyCode('');
      setVerifyNotice({
        type: 'success',
        message: '¡Cuenta verificada correctamente! Cargando tus entradas...',
      });
      await loadTickets();
    } catch (err) {
      setVerifyNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'Código no válido.',
      });
    } finally {
      setVerifyingCode(false);
    }
  }

  async function handleConfirmDeleteAccount(e: React.FormEvent) {
    e.preventDefault();
    if (!deletePassword) return;
    setDeletingAccount(true);
    setDeleteError(null);
    try {
      await deleteUserAccount(deletePassword);
      setShowDeleteModal(false);
      onLogout();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'No se pudo eliminar la cuenta.'
      );
    } finally {
      setDeletingAccount(false);
    }
  }

  function renderTicketCard(ticket: UserTicket) {
    const entered = ticket.ha_entrado === 'SÍ';
    const revoked = Boolean(ticket.revoked);
    const qrSrc = qrMap[`${ticket.id}:${ticket.codigo_unico}`];
    const ticketLogo = ticket.event.logo_url || logoUrl || DEFAULT_LOGO_URL;

    return (
      <article
        key={ticket.id}
        onContextMenu={(e) => e.preventDefault()}
        className={`anti-screenshot-pass flex flex-col overflow-hidden rounded-2xl border bg-surface transition select-none ${
          revoked
            ? 'border-sem-invalid/50 opacity-85'
            : ticket.is_expired
              ? 'border-line opacity-85'
              : ticket.is_today
                ? 'border-brand-accent ring-2 ring-brand-soft'
                : 'border-line hover:border-brand-accent'
        }`}
      >
        {/* Cabecera azul institucional (#003DA5) */}
        <div
          className={`flex items-start justify-between gap-3 px-5 py-4 text-on-brand ${
            revoked
              ? 'bg-sem-invalid'
              : ticket.is_expired
                ? 'bg-slate-600 dark:bg-slate-800'
                : 'bg-brand'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold tracking-wider text-white/80 uppercase">
                Entrada QR
              </span>
              {ticket.is_today && (
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#003DA5] uppercase">
                  HOY
                </span>
              )}
              {ticket.is_expired && (
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white uppercase">
                  Caducada
                </span>
              )}
            </div>
            <h3 className="mt-1 text-lg leading-snug font-bold text-white">
              {ticket.event.titulo}
            </h3>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/85">
              {(ticket.event.fecha || ticket.event.resolved_date) && (
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5" />
                  {ticket.event.fecha || ticket.event.resolved_date}
                </span>
              )}
              {ticket.event.ubicacion && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {ticket.event.ubicacion}
                </span>
              )}
              {ticket.event.organizer_username && (
                <span className="inline-flex items-center gap-1 font-semibold text-white/95">
                  Organiza: <span className="font-mono">@{ticket.event.organizer_username}</span>
                </span>
              )}
            </div>
          </div>

          <BrandLogo src={ticketLogo} size="sm" surface="brand" />
        </div>

        {/* Estado semántico de acceso */}
        <div
          className={`flex items-center justify-between gap-2 border-b border-line px-5 py-2.5 text-xs font-bold ${
            revoked
              ? 'bg-sem-invalid/15 text-sem-invalid'
              : entered
                ? 'bg-sem-valid/12 text-sem-valid'
                : ticket.is_expired
                  ? 'bg-bg text-muted'
                  : 'bg-brand-soft text-brand-accent'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            {revoked ? (
              <>
                <Ban className="h-4 w-4 shrink-0" />
                Entrada anulada por el organizador
                {ticket.revoked_reason ? ` (${ticket.revoked_reason})` : ''}
              </>
            ) : entered ? (
              <>
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Ya accediste al recinto
              </>
            ) : ticket.is_expired ? (
              <>
                <Clock className="h-4 w-4 shrink-0" />
                No utilizada (evento pasado)
              </>
            ) : (
              <>
                <Clock className="h-4 w-4 shrink-0" />
                Pendiente de acceso (lista para usar)
              </>
            )}
          </span>
          {!revoked && entered && ticket.hora_entrada && (
            <span className="rounded-md bg-sem-valid/15 px-2 py-0.5 font-mono">
              {ticket.hora_entrada}
            </span>
          )}
        </div>

        {/* Cuerpo de la tarjeta */}
        <div className="flex flex-1 flex-col items-center gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full min-w-0 flex-1 space-y-2 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
              <span className="inline-flex rounded-lg bg-brand-soft px-2.5 py-1 text-xs font-bold text-brand-accent">
                {ticket.tipo_entrada}
              </span>
              {ticket.time_window && (ticket.time_window.hora_inicio || ticket.time_window.hora_limite) && (
                <span className="inline-flex items-center gap-1 rounded-lg border border-sem-warn/35 bg-sem-warn/12 px-2 py-1 text-[11px] font-bold text-sem-warn">
                  <Clock className="h-3 w-3" />
                  {ticket.time_window.hora_inicio && ticket.time_window.hora_limite
                    ? `${ticket.time_window.hora_inicio}–${ticket.time_window.hora_limite}`
                    : ticket.time_window.hora_limite
                      ? `Hasta ${ticket.time_window.hora_limite}`
                      : `Desde ${ticket.time_window.hora_inicio}`}
                </span>
              )}
            </div>
            <p className="break-words text-xl leading-tight font-bold text-ink">
              {ticket.nombre} {ticket.apellidos}
            </p>
            <p className="font-mono text-xs text-muted">
              Código: <strong className="text-ink">{ticket.codigo_unico}</strong>
            </p>
          </div>

          {/* QR siempre sobre lienzo blanco puro #FFFFFF (protegido contra capturas y oculto si está anulada) */}
          <div className="flex shrink-0 flex-col items-center">
            {revoked ? (
              <div className="flex h-36 w-36 flex-col items-center justify-center rounded-xl border border-sem-invalid/40 bg-sem-invalid/10 p-3 text-center text-xs font-bold text-sem-invalid">
                <Ban className="mb-1.5 h-8 w-8" />
                QR anulado
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setZoomTicket(ticket)}
                title="Ampliar pase a pantalla completa para enseñar en puerta"
                className="group relative rounded-xl border border-line bg-white p-2 transition hover:border-brand-accent"
              >
                {qrSrc ? (
                  <img
                    src={qrSrc}
                    alt={`${ticket.event.code_format === 'barcode' ? 'Código de barras' : 'QR'} ${ticket.codigo_unico}`}
                    draggable={false}
                    className={`${
                      ticket.event.code_format === 'barcode'
                        ? 'h-24 w-52 object-contain'
                        : 'h-36 w-36 object-contain'
                    } transition duration-150 ${privacyShield ? 'blur-lg' : ''}`}
                  />
                ) : (
                  <div
                    className={`flex items-center justify-center bg-white text-xs text-slate-400 ${
                      ticket.event.code_format === 'barcode' ? 'h-24 w-52' : 'h-36 w-36'
                    }`}
                  >
                    Cargando...
                  </div>
                )}
                <span className="absolute right-1.5 bottom-1.5 rounded-md bg-[#003DA5] p-1 text-white shadow-xs">
                  <Maximize2 className="h-3.5 w-3.5" />
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Botones de acción */}
        <div className="flex items-center gap-2 border-t border-line bg-bg px-5 py-3">
          <button
            type="button"
            disabled={revoked}
            onClick={() => setZoomTicket(ticket)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2.5 text-xs font-bold text-ink transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Maximize2 className="h-4 w-4 text-brand-accent" />
            Ampliar QR
          </button>

          <button
            type="button"
            disabled={revoked || downloadingId === ticket.id}
            onClick={() => void handleDownloadPng(ticket)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand px-3 py-2.5 text-xs font-bold text-on-brand transition hover:bg-brand-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-4 w-4" />
            {downloadingId === ticket.id ? 'Descargando...' : 'Descargar PNG'}
          </button>
        </div>
      </article>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      {/* Cabecera */}
      <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <BrandLogo src={logoUrl} size="sm" />
            <div className="min-w-0">
              <h1 className="text-base leading-tight font-bold tracking-tight text-ink sm:text-lg">
                Mis Entradas QR
              </h1>
              <p className="truncate font-mono text-xs text-muted">{userEmail}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle preference={themePreference} onChange={onThemeChange} compact />
            <button
              type="button"
              onClick={() => void loadTickets()}
              disabled={loading}
              title="Actualizar estado de mis entradas"
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-bold text-ink transition hover:bg-brand-soft disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Actualizar</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-bold text-muted transition hover:border-sem-invalid/40 hover:text-sem-invalid"
            >
              <LogOut className="h-4 w-4" />
              Salir
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-6 sm:px-6 sm:py-8">
        {error && (
          <div className="rounded-2xl border border-sem-invalid/30 bg-sem-invalid/10 p-4 text-sm font-medium text-sem-invalid">
            {error}
          </div>
        )}

        {loading && !data ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface py-16 text-sm text-muted">
            <RefreshCw className="h-5 w-5 animate-spin text-brand-accent" />
            Cargando tus entradas...
          </div>
        ) : data && !data.emailVerified ? (
          <section className="rounded-3xl border border-sem-warn/40 bg-surface p-6 sm:p-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sem-warn/15 text-sem-warn">
                <ShieldAlert className="h-7 w-7" />
              </div>
              <div className="flex-1 space-y-3">
                <h2 className="text-xl font-bold text-ink">
                  Verifica tu correo electrónico para ver tus entradas
                </h2>
                <p className="text-sm leading-relaxed text-muted">
                  Para proteger tus datos personales (RGPD) y evitar que nadie más pueda abrir tus
                  códigos QR conociendo solo tu correo{' '}
                  <strong className="font-mono text-ink">{userEmail}</strong>, necesitamos confirmar
                  que eres el titular de esta dirección.
                </p>

                {data.smtpConfigured && (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      disabled={resending}
                      onClick={() => void handleResendEmail()}
                      className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand hover:bg-brand-hover disabled:opacity-60"
                    >
                      <Mail className="h-4 w-4" />
                      {resending ? 'Reenviando...' : 'Reenviar correo de verificación'}
                    </button>
                    <span className="text-xs text-muted">
                      Revisa tu bandeja de entrada o carpeta de spam.
                    </span>
                  </div>
                )}

                <form
                  onSubmit={handleVerifyByCode}
                  className="mt-4 rounded-2xl border border-line bg-bg p-4"
                >
                  <label
                    htmlFor="verify-ticket-code-input"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-ink"
                  >
                    <KeyRound className="h-4 w-4 text-brand-accent" />
                    {data.smtpConfigured
                      ? '¿Tienes ya un código de entrada? También puedes verificar al instante:'
                      : 'Verifica tu cuenta al instante introduciendo uno de tus códigos de entrada:'}
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      id="verify-ticket-code-input"
                      type="text"
                      value={verifyCode}
                      onChange={(e) => setVerifyCode(e.target.value)}
                      placeholder="Ej. EVT-8F3K9A"
                      className="flex-1 rounded-xl border border-line bg-surface px-3.5 py-2.5 font-mono text-sm font-bold text-ink uppercase placeholder:font-sans placeholder:font-normal placeholder:normal-case focus:border-brand-accent focus:ring-2 focus:ring-brand-soft focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={verifyingCode || !verifyCode.trim()}
                      className="rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand hover:bg-brand-hover disabled:opacity-45"
                    >
                      {verifyingCode ? 'Comprobando...' : 'Verificar cuenta'}
                    </button>
                  </div>
                </form>

                {verifyNotice && (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-sm font-medium ${
                      verifyNotice.type === 'success'
                        ? 'border-sem-valid/30 bg-sem-valid/10 text-sem-valid'
                        : 'border-sem-invalid/30 bg-sem-invalid/10 text-sem-invalid'
                    }`}
                  >
                    {verifyNotice.message}
                  </div>
                )}
              </div>
            </div>
          </section>
        ) : data && data.counts.total === 0 ? (
          <div className="rounded-3xl border border-dashed border-line bg-surface px-6 py-16 text-center">
            <Ticket className="mx-auto h-12 w-12 text-muted/40" />
            <h2 className="mt-4 text-xl font-bold text-ink">
              Todavía no tienes entradas asignadas
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">
              Cuando el organizador añada tu correo{' '}
              <strong className="font-mono text-ink">{userEmail}</strong> a algún evento, tus
              entradas con código QR aparecerán aquí automáticamente.
            </p>
            <button
              type="button"
              onClick={() => void loadTickets()}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand hover:bg-brand-hover"
            >
              <RefreshCw className="h-4 w-4" />
              Comprobar de nuevo
            </button>
          </div>
        ) : (
          data && (
            <>
              <section className="grid grid-cols-3 gap-3">
                <div className="rounded-2xl border border-line bg-surface p-4 text-center">
                  <p className="text-xs font-semibold text-brand-accent">Próximas</p>
                  <p className="mt-1 text-3xl font-bold text-ink">{data.counts.upcoming}</p>
                </div>
                <div className="rounded-2xl border border-line bg-surface p-4 text-center">
                  <p className="text-xs font-semibold text-sem-valid">Ya accedidas</p>
                  <p className="mt-1 text-3xl font-bold text-sem-valid">{data.counts.entered}</p>
                </div>
                <div className="rounded-2xl border border-line bg-surface p-4 text-center">
                  <p className="text-xs font-semibold text-muted">Caducadas</p>
                  <p className="mt-1 text-3xl font-bold text-muted">{data.counts.expired}</p>
                </div>
              </section>

              {/* SECCIÓN 1: PRÓXIMAS ENTRADAS */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
                    <Sparkles className="h-5 w-5 text-brand-accent" />
                    Próximas entradas ({data.upcoming.length})
                  </h2>
                  <span className="text-xs text-muted">
                    Ordenadas de la más cercana a la más lejana
                  </span>
                </div>

                {data.upcoming.length === 0 ? (
                  <div className="rounded-2xl border border-line bg-surface px-5 py-8 text-center text-sm text-muted">
                    No tienes entradas para eventos próximos en este momento.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {data.upcoming.map(renderTicketCard)}
                  </div>
                )}
              </section>

              {/* SECCIÓN 2: ENTRADAS CADUCADAS */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-6">
                  <h2 className="flex items-center gap-2 text-xl font-bold text-muted">
                    <History className="h-5 w-5" />
                    Entradas caducadas ({data.expired.length})
                  </h2>
                  <span className="text-xs text-muted">Eventos de fechas anteriores</span>
                </div>

                {data.expired.length === 0 ? (
                  <div className="rounded-2xl border border-line bg-surface px-5 py-8 text-center text-sm text-muted">
                    No tienes entradas caducadas todavía.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {data.expired.map(renderTicketCard)}
                  </div>
                )}
              </section>
            </>
          )
        )}

        {/* Sección RGPD */}
        <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-ink">
                Privacidad y gestión de tu cuenta (RGPD)
              </h2>
              <p className="mt-1 text-xs text-muted">
                Puedes descargar una copia de tus datos personales o eliminar definitivamente tu
                cuenta y todas las entradas asociadas a tu correo.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href="/api/user/export-data"
                download
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-bg px-3.5 py-2.5 text-xs font-bold text-ink transition hover:bg-brand-soft"
              >
                <FileDown className="h-4 w-4 text-brand-accent" />
                Descargar mis datos (JSON)
              </a>
              <button
                type="button"
                onClick={() => {
                  setDeletePassword('');
                  setDeleteError(null);
                  setShowDeleteModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-3.5 py-2.5 text-xs font-bold text-sem-invalid transition hover:bg-sem-invalid/15"
              >
                <Trash2 className="h-4 w-4" />
                Eliminar mi cuenta y mis datos
              </button>
            </div>
          </div>
        </section>
      </main>

      <LegalFooter onOpenLegal={onOpenLegal} />

      {/* VISTA AMPLIADA DE ALTA LUMINANCIA A PANTALLA COMPLETA (Lienzo #FFFFFF + Screen Wake Lock + Protección Capturas) */}
      {zoomTicket && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pase QR ampliado"
          onContextMenu={(e) => e.preventDefault()}
          className="anti-screenshot-pass fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#FFFFFF] p-5 text-[#0B1F44] select-none sm:p-8"
        >
          {/* Cabecera del pase a pantalla completa */}
          <div className="flex w-full max-w-md items-center justify-between">
            <BrandLogo
              src={zoomTicket.event.logo_url || logoUrl || DEFAULT_LOGO_URL}
              size="sm"
              surface="light"
            />
            <button
              type="button"
              onClick={() => setZoomTicket(null)}
              aria-label="Cerrar pase QR"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE4F2] bg-[#F7F9FC] px-3.5 py-2 text-xs font-bold text-[#0B1F44] hover:bg-[#EAF1FB]"
            >
              <X className="h-4 w-4" />
              Cerrar
            </button>
          </div>

          {/* Tarjeta central blanca de máximo contraste + protección anti-capturas */}
          <div className="my-auto flex w-full max-w-md flex-col items-center text-center">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="rounded-lg bg-[#EAF1FB] px-3 py-1 text-xs font-bold tracking-wide text-[#003DA5] uppercase">
                {zoomTicket.tipo_entrada}
              </span>
              {zoomTicket.time_window &&
                (zoomTicket.time_window.hora_inicio || zoomTicket.time_window.hora_limite) && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#D97706]/15 px-2.5 py-1 text-xs font-bold text-[#D97706]">
                    <Clock className="h-3.5 w-3.5" />
                    {zoomTicket.time_window.hora_inicio && zoomTicket.time_window.hora_limite
                      ? `Válida ${zoomTicket.time_window.hora_inicio}–${zoomTicket.time_window.hora_limite}`
                      : zoomTicket.time_window.hora_limite
                        ? `Hasta ${zoomTicket.time_window.hora_limite}`
                        : `Desde ${zoomTicket.time_window.hora_inicio}`}
                  </span>
                )}
            </div>

            <p className="mt-2.5 text-xs font-bold tracking-wider text-[#526480] uppercase">
              {zoomTicket.event.titulo}
              {zoomTicket.event.organizer_username && (
                <span className="ml-1.5 font-mono normal-case text-[#003DA5]">
                  · @{zoomTicket.event.organizer_username}
                </span>
              )}
            </p>
            <h3 className="mt-1 text-2xl font-bold text-[#0B1F44] sm:text-3xl">
              {zoomTicket.nombre} {zoomTicket.apellidos}
            </h3>

            {/* QR o Código de barras grande sobre blanco puro con quiet zone generosa + velo de privacidad */}
            <div className="relative mt-5 rounded-3xl border-2 border-[#DCE4F2] bg-[#FFFFFF] p-4 shadow-sm">
              {qrMap[`${zoomTicket.id}:${zoomTicket.codigo_unico}`] && (
                <img
                  src={qrMap[`${zoomTicket.id}:${zoomTicket.codigo_unico}`]}
                  alt={`${zoomTicket.event.code_format === 'barcode' ? 'Código de barras' : 'QR'} ${zoomTicket.codigo_unico}`}
                  draggable={false}
                  className={`${
                    zoomTicket.event.code_format === 'barcode'
                      ? 'h-40 w-80 max-w-full object-contain sm:h-44 sm:w-96'
                      : 'h-72 w-72 object-contain sm:h-80 sm:w-80'
                  } transition duration-150 ${privacyShield ? 'blur-xl' : ''}`}
                />
              )}

              {privacyShield && (
                <div className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl bg-[#FFFFFF]/90 p-5 text-center">
                  <ShieldAlert className="h-10 w-10 text-[#DC2626]" />
                  <p className="mt-2 text-sm font-extrabold text-[#0B1F44]">
                    {screenshotWarning
                      ? 'Captura bloqueada por seguridad'
                      : 'Pase oculto en segundo plano'}
                  </p>
                  <p className="mt-1 text-xs text-[#526480]">
                    Mantén esta pantalla activa en primer plano para mostrar el QR en puerta.
                  </p>
                </div>
              )}
            </div>

            {/* Sello dinámico en vivo (fuera del quiet zone del QR para no afectar al escaneo) */}
            <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#DCE4F2] bg-[#F7F9FC] px-3.5 py-1 text-[11px] font-bold text-[#526480]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#003DA5]" />
              <span>Pase en vivo · {liveClock}</span>
              <span>·</span>
              <span className="truncate max-w-[140px]">{userEmail}</span>
            </div>

            <p className="mt-4 rounded-xl bg-[#003DA5] px-6 py-2.5 font-mono text-xl font-bold tracking-widest text-white">
              {zoomTicket.codigo_unico}
            </p>

            {zoomTicket.ha_entrado === 'SÍ' && (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#16A34A]/15 px-3.5 py-1 text-xs font-bold text-[#16A34A]">
                <CheckCircle2 className="h-4 w-4" />
                Ya accediste al recinto a las {zoomTicket.hora_entrada}
              </p>
            )}
          </div>

          {/* Aviso discreto de brillo + estado Wake Lock + protección anti-captura */}
          <div className="w-full max-w-md rounded-2xl border border-[#DCE4F2] bg-[#F7F9FC] px-4 py-3 text-center text-xs text-[#526480]">
            <p className="inline-flex items-center justify-center gap-1.5 font-semibold text-[#0B1F44]">
              <Sun className="h-4 w-4 text-[#003DA5]" />
              {wakeLockActive
                ? 'Pantalla bloqueada activa · Protegida contra capturas'
                : 'Modo pase de máxima luminosidad · Protegido contra capturas'}
            </p>
            <p className="mt-0.5 text-[11px]">
              Muestra esta pantalla en vivo en la puerta y sube el brillo si está bajo.
            </p>
          </div>
        </div>
      )}

      {/* Modal de confirmación para Eliminar Cuenta y Datos (Art. 17 RGPD) */}
      {showDeleteModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleConfirmDeleteAccount}
            className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3.5">
              <div className="rounded-xl bg-sem-invalid/15 p-2.5 text-sem-invalid">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-ink">
                  ¿Eliminar tu cuenta y todos tus datos?
                </h3>
                <p className="mt-1.5 text-sm text-muted">
                  Esta acción es <strong className="text-ink">irreversible</strong>: se borrará tu
                  cuenta ({userEmail}), tus tokens de sesión y, si tu cuenta está verificada, todas
                  tus entradas QR asociadas en la base de datos.
                </p>
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="delete-account-password"
                className="mb-1 block text-xs font-bold text-ink"
              >
                Confirma tu contraseña actual para continuar:
              </label>
              <input
                id="delete-account-password"
                type="password"
                required
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                placeholder="Tu contraseña actual..."
                className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm font-semibold text-ink focus:border-sem-invalid focus:outline-none"
              />
            </div>

            {deleteError && (
              <div className="mt-3 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-3 py-2 text-xs font-semibold text-sem-invalid">
                {deleteError}
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setShowDeleteModal(false)}
                className="rounded-xl border border-line bg-bg px-4 py-2.5 text-sm font-semibold text-ink hover:bg-brand-soft"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={deletingAccount || !deletePassword}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-sem-invalid px-4 py-2.5 text-sm font-bold text-white hover:opacity-90 disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" />
                {deletingAccount ? 'Eliminando...' : 'Sí, eliminar definitivamente'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
