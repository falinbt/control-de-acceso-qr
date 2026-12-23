import React, { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  QrCode,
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
} from 'lucide-react';
import {
  deleteUserAccount,
  fetchUserTickets,
  resendUserVerification,
  UnauthorizedError,
  verifyUserWithTicketCode,
} from '../api';
import type { LegalPageId, UserTicket, UserTicketsResponse } from '../types';
import { LegalFooter } from './LegalFooter';

interface UserPortalProps {
  userEmail: string;
  onLogout: () => void;
  onUnauthorized: () => void;
  onOpenLegal: (page: LegalPageId) => void;
}

function getTipoBadgeClass(tipoRaw: string) {
  const norm = tipoRaw.trim().toLowerCase();
  if (norm === 'familia') return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200';
  if (norm === 'jefe') return 'bg-blue-50 text-blue-700 ring-1 ring-blue-200';
  if (norm === 'jefa') return 'bg-purple-50 text-purple-700 ring-1 ring-purple-200';
  if (norm === 'rover') return 'bg-rose-50 text-rose-700 ring-1 ring-rose-200';
  return 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200';
}

export const UserPortal: React.FC<UserPortalProps> = ({
  userEmail,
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
        try {
          next[key] = await QRCode.toDataURL(t.codigo_unico, {
            width: 440,
            margin: 2,
            errorCorrectionLevel: 'M',
            color: { dark: '#0f172a', light: '#ffffff' },
          });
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
  }, [data]);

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
    const qrSrc = qrMap[`${ticket.id}:${ticket.codigo_unico}`];

    return (
      <article
        key={ticket.id}
        className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-xs transition ${
          ticket.is_expired
            ? 'border-slate-200 opacity-90'
            : ticket.is_today
              ? 'border-indigo-400 ring-2 ring-indigo-100'
              : 'border-slate-200 hover:border-indigo-300 hover:shadow-md'
        }`}
      >
        <div
          className={`px-5 py-4 text-white ${
            ticket.is_expired
              ? 'bg-slate-700'
              : 'bg-gradient-to-r from-slate-900 to-indigo-800'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold tracking-wider text-indigo-200 uppercase">
              Entrada QR
            </span>
            <div className="flex items-center gap-1.5">
              {ticket.is_today && (
                <span className="rounded-full bg-emerald-400 px-2.5 py-0.5 text-[11px] font-black text-slate-950 uppercase">
                  HOY
                </span>
              )}
              {ticket.is_expired && (
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-slate-200 uppercase">
                  Caducada
                </span>
              )}
            </div>
          </div>
          <h3 className="mt-1 text-lg leading-snug font-black">{ticket.event.titulo}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-indigo-100/90">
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
          </div>
        </div>

        <div
          className={`flex items-center justify-between gap-2 border-b px-5 py-2.5 text-xs font-bold ${
            entered
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : ticket.is_expired
                ? 'border-slate-200 bg-slate-100 text-slate-600'
                : 'border-amber-200 bg-amber-50 text-amber-800'
          }`}
        >
          <span className="inline-flex items-center gap-1.5">
            {entered ? (
              <>
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                Ya accediste al recinto
              </>
            ) : ticket.is_expired ? (
              <>
                <Clock className="h-4 w-4 shrink-0 text-slate-500" />
                No utilizada (evento pasado)
              </>
            ) : (
              <>
                <Clock className="h-4 w-4 shrink-0 text-amber-600" />
                Pendiente de acceso (lista para usar)
              </>
            )}
          </span>
          {entered && ticket.hora_entrada && (
            <span className="rounded-md bg-emerald-100 px-2 py-0.5 font-mono text-emerald-900">
              {ticket.hora_entrada}
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col items-center gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full min-w-0 flex-1 space-y-2 text-center sm:text-left">
            <span
              className={`inline-flex rounded-lg px-2.5 py-1 text-xs font-extrabold ${getTipoBadgeClass(ticket.tipo_entrada)}`}
            >
              {ticket.tipo_entrada}
            </span>
            <p className="break-words text-xl leading-tight font-black text-slate-900">
              {ticket.nombre} {ticket.apellidos}
            </p>
            <p className="font-mono text-xs font-bold text-slate-500">
              Código: <span className="text-slate-800">{ticket.codigo_unico}</span>
            </p>
          </div>

          <div className="flex shrink-0 flex-col items-center">
            <button
              type="button"
              onClick={() => setZoomTicket(ticket)}
              title="Ampliar QR para enseñar en puerta"
              className="group relative rounded-xl border border-slate-200 bg-white p-2 shadow-xs transition hover:border-indigo-400"
            >
              {qrSrc ? (
                <img
                  src={qrSrc}
                  alt={`QR ${ticket.codigo_unico}`}
                  className="h-36 w-36 object-contain"
                />
              ) : (
                <div className="flex h-36 w-36 items-center justify-center bg-slate-100 text-xs text-slate-400">
                  Cargando QR...
                </div>
              )}
              <span className="absolute right-1.5 bottom-1.5 rounded-md bg-slate-900/80 p-1 text-white opacity-85 transition group-hover:bg-indigo-600">
                <Maximize2 className="h-3.5 w-3.5" />
              </span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
          <button
            type="button"
            onClick={() => setZoomTicket(ticket)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
          >
            <Maximize2 className="h-4 w-4" />
            Ampliar QR
          </button>

          <button
            type="button"
            disabled={downloadingId === ticket.id}
            onClick={() => void handleDownloadPng(ticket)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-indigo-700 active:scale-[0.99] disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            {downloadingId === ticket.id ? 'Descargando...' : 'Descargar PNG'}
          </button>
        </div>
      </article>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      {/* Cabecera del portal de asistente */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <QrCode className="h-6 w-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base leading-tight font-black tracking-tight text-slate-900 sm:text-lg">
                Mis Entradas QR
              </h1>
              <p className="truncate font-mono text-xs font-medium text-slate-500">
                {userEmail}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void loadTickets()}
              disabled={loading}
              title="Actualizar estado de mis entradas"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Actualizar</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-rose-50 hover:text-rose-700"
            >
              <LogOut className="h-4 w-4" />
              Salir
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-6 sm:px-6 sm:py-8">
        {error && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800">
            {error}
          </div>
        )}

        {loading && !data ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
            <RefreshCw className="h-5 w-5 animate-spin text-indigo-600" />
            Cargando tus entradas...
          </div>
        ) : data && !data.emailVerified ? (
          /* Bloqueo de seguridad anti-suplantación hasta verificar propiedad del correo */
          <section className="rounded-3xl border-2 border-amber-300 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
                <ShieldAlert className="h-7 w-7" />
              </div>
              <div className="flex-1 space-y-3">
                <h2 className="text-xl font-black text-slate-900">
                  Verifica tu correo electrónico para ver tus entradas
                </h2>
                <p className="text-sm leading-relaxed text-slate-600">
                  Para proteger tus datos personales (RGPD) y evitar que nadie más pueda abrir tus
                  códigos QR conociendo solo tu correo{' '}
                  <strong className="font-mono text-slate-800">{userEmail}</strong>, necesitamos
                  confirmar que eres el titular de esta dirección.
                </p>

                {data.smtpConfigured && (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      disabled={resending}
                      onClick={() => void handleResendEmail()}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
                    >
                      <Mail className="h-4 w-4" />
                      {resending ? 'Reenviando...' : 'Reenviar correo de verificación'}
                    </button>
                    <span className="text-xs text-slate-500">
                      Revisa tu bandeja de entrada o carpeta de spam.
                    </span>
                  </div>
                )}

                <form
                  onSubmit={handleVerifyByCode}
                  className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4"
                >
                  <label
                    htmlFor="verify-ticket-code-input"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700"
                  >
                    <KeyRound className="h-4 w-4 text-indigo-600" />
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
                      className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm font-bold text-slate-900 uppercase placeholder:font-sans placeholder:font-normal placeholder:normal-case focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={verifyingCode || !verifyCode.trim()}
                      className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:bg-slate-300"
                    >
                      {verifyingCode ? 'Comprobando...' : 'Verificar cuenta'}
                    </button>
                  </div>
                </form>

                {verifyNotice && (
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-sm font-medium ${
                      verifyNotice.type === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-rose-200 bg-rose-50 text-rose-900'
                    }`}
                  >
                    {verifyNotice.message}
                  </div>
                )}
              </div>
            </div>
          </section>
        ) : data && data.counts.total === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center shadow-xs">
            <Ticket className="mx-auto h-12 w-12 text-slate-300" />
            <h2 className="mt-4 text-xl font-extrabold text-slate-800">
              Todavía no tienes entradas asignadas
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
              Cuando el organizador añada tu correo{' '}
              <strong className="font-mono text-slate-700">{userEmail}</strong> a algún evento,
              tus entradas con código QR aparecerán aquí automáticamente.
            </p>
            <button
              type="button"
              onClick={() => void loadTickets()}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"
            >
              <RefreshCw className="h-4 w-4" />
              Comprobar de nuevo
            </button>
          </div>
        ) : (
          data && (
            <>
              <section className="grid grid-cols-3 gap-3">
                <div className="rounded-2xl border border-indigo-200 bg-white p-4 text-center shadow-xs">
                  <p className="text-xs font-semibold text-indigo-600">Próximas</p>
                  <p className="mt-1 text-3xl font-black text-slate-900">
                    {data.counts.upcoming}
                  </p>
                </div>
                <div className="rounded-2xl border border-emerald-200 bg-white p-4 text-center shadow-xs">
                  <p className="text-xs font-semibold text-emerald-700">Ya accedidas</p>
                  <p className="mt-1 text-3xl font-black text-emerald-700">
                    {data.counts.entered}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-xs">
                  <p className="text-xs font-semibold text-slate-500">Caducadas</p>
                  <p className="mt-1 text-3xl font-black text-slate-700">
                    {data.counts.expired}
                  </p>
                </div>
              </section>

              {/* SECCIÓN 1: PRÓXIMAS ENTRADAS (ORDENADAS POR FECHA ASCENDENTE) */}
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 text-xl font-black text-slate-900">
                    <Sparkles className="h-5 w-5 text-indigo-600" />
                    Próximas entradas ({data.upcoming.length})
                  </h2>
                  <span className="text-xs font-medium text-slate-500">
                    Ordenadas de la más cercana a la más lejana
                  </span>
                </div>

                {data.upcoming.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-center text-sm text-slate-500">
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
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-6">
                  <h2 className="flex items-center gap-2 text-xl font-black text-slate-700">
                    <History className="h-5 w-5 text-slate-500" />
                    Entradas caducadas ({data.expired.length})
                  </h2>
                  <span className="text-xs font-medium text-slate-500">
                    Eventos de fechas anteriores
                  </span>
                </div>

                {data.expired.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-center text-sm text-slate-500">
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

        {/* Sección RGPD: Descargar mis datos y Eliminar cuenta en cascada */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Privacidad y gestión de tu cuenta (RGPD)
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Puedes descargar una copia de tus datos personales o eliminar definitivamente tu
                cuenta y todas las entradas asociadas a tu correo.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href="/api/user/export-data"
                download
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
              >
                <FileDown className="h-4 w-4 text-indigo-600" />
                Descargar mis datos (JSON)
              </a>
              <button
                type="button"
                onClick={() => {
                  setDeletePassword('');
                  setDeleteError(null);
                  setShowDeleteModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
              >
                <Trash2 className="h-4 w-4" />
                Eliminar mi cuenta y mis datos
              </button>
            </div>
          </div>
        </section>
      </main>

      <LegalFooter onOpenLegal={onOpenLegal} />

      {/* Modal QR ampliado */}
      {zoomTicket && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setZoomTicket(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span
                className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${getTipoBadgeClass(zoomTicket.tipo_entrada)}`}
              >
                {zoomTicket.tipo_entrada}
              </span>
              <button
                type="button"
                onClick={() => setZoomTicket(null)}
                className="rounded-xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-3 text-xs font-bold tracking-wide text-indigo-600 uppercase">
              {zoomTicket.event.titulo}
            </p>
            <h3 className="mt-1 text-2xl font-black text-slate-900">
              {zoomTicket.nombre} {zoomTicket.apellidos}
            </h3>

            <div className="mx-auto mt-5 flex justify-center rounded-2xl border-2 border-slate-200 bg-white p-3">
              {qrMap[`${zoomTicket.id}:${zoomTicket.codigo_unico}`] && (
                <img
                  src={qrMap[`${zoomTicket.id}:${zoomTicket.codigo_unico}`]}
                  alt={`QR ${zoomTicket.codigo_unico}`}
                  className="h-64 w-64 object-contain"
                />
              )}
            </div>

            <p className="mt-4 inline-block rounded-xl bg-slate-900 px-5 py-2 font-mono text-lg font-extrabold tracking-widest text-white">
              {zoomTicket.codigo_unico}
            </p>

            <p className="mt-3 text-xs font-medium text-slate-500">
              {zoomTicket.ha_entrado === 'SÍ'
                ? `✅ Ya accediste al recinto a las ${zoomTicket.hora_entrada}`
                : 'Sube el brillo de tu móvil y enseña este QR en la puerta'}
            </p>
          </div>
        </div>
      )}

      {/* Modal de confirmación para Eliminar Cuenta y Datos (Art. 17 RGPD) */}
      {showDeleteModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleConfirmDeleteAccount}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start gap-3.5">
              <div className="rounded-xl bg-rose-100 p-2.5 text-rose-600">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  ¿Eliminar tu cuenta y todos tus datos?
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  Esta acción es <strong>irreversible</strong>: se borrará tu cuenta ({userEmail}),
                  tus tokens de sesión y, si tu cuenta está verificada, todas tus entradas QR
                  asociadas en la base de datos.
                </p>
              </div>
            </div>

            <div className="mt-4">
              <label
                htmlFor="delete-account-password"
                className="mb-1 block text-xs font-bold text-slate-700"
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
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-rose-500 focus:bg-white focus:ring-2 focus:ring-rose-200 focus:outline-none"
              />
            </div>

            {deleteError && (
              <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                {deleteError}
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => setShowDeleteModal(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={deletingAccount || !deletePassword}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60"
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
