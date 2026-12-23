import React, { useEffect, useState } from 'react';
import {
  QrCode,
  PlusCircle,
  Calendar,
  MapPin,
  Users,
  ArrowRight,
  LogOut,
  Trash2,
  AlertTriangle,
  Link2,
  Check,
  RefreshCw,
  Ticket,
  Sparkles,
  KeyRound,
  Eye,
  EyeOff,
  Wand2,
  Copy,
  Mail,
  Send,
  CheckCircle2,
} from 'lucide-react';
import type { EventItem, LegalPageId } from '../types';
import {
  adminSendPasswordReset,
  createEvent,
  deleteEvent,
  fetchSmtpStatus,
} from '../api';
import { LegalFooter } from './LegalFooter';

interface EventsMenuProps {
  events: EventItem[];
  loading: boolean;
  onSelectEvent: (slug: string) => void;
  onEventsChanged: () => Promise<void>;
  onLogout: () => void;
  onOpenLegal: (page: LegalPageId) => void;
}

export const EventsMenu: React.FC<EventsMenuProps> = ({
  events,
  loading,
  onSelectEvent,
  onEventsChanged,
  onLogout,
  onOpenLegal,
}) => {
  const [showCreateForm, setShowCreateForm] = useState(events.length === 0);
  const [titulo, setTitulo] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [fecha, setFecha] = useState('');
  const [ubicacion, setUbicacion] = useState('');
  const [accessPassword, setAccessPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [revealedPassId, setRevealedPassId] = useState<number | null>(null);
  const [copiedPassId, setCopiedPassId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Estado del bloque de restablecimiento de contraseña de usuarios
  const [smtpStatus, setSmtpStatus] = useState<{
    configured: boolean;
    sender: string;
  } | null>(null);
  const [resetEmail, setResetEmail] = useState('');
  const [sendingReset, setSendingReset] = useState(false);
  const [resetResult, setResetResult] = useState<{
    type: 'success' | 'warn' | 'error';
    message: string;
    resetUrl?: string;
  } | null>(null);
  const [copiedResetLink, setCopiedResetLink] = useState(false);

  useEffect(() => {
    fetchSmtpStatus()
      .then((res) => setSmtpStatus(res))
      .catch(() => {});
  }, []);

  function generateRandomEventPassword() {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    let suffix = '';
    for (let i = 0; i < 6; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    setAccessPassword(`ev-${suffix}`);
    setShowNewPassword(true);
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!titulo.trim()) {
      setError('Escribe un nombre para el evento.');
      return;
    }

    setCreating(true);
    setError(null);
    try {
      const res = await createEvent({
        titulo: titulo.trim(),
        event_date: eventDate.trim(),
        fecha: fecha.trim(),
        ubicacion: ubicacion.trim(),
        access_password: accessPassword.trim(),
      });
      setTitulo('');
      setEventDate('');
      setFecha('');
      setUbicacion('');
      setAccessPassword('');
      setShowNewPassword(false);
      await onEventsChanged();
      onSelectEvent(res.event.slug);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el evento.');
    } finally {
      setCreating(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteEvent(deleteTarget.slug);
      setDeleteTarget(null);
      await onEventsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el evento.');
    } finally {
      setDeleting(false);
    }
  }

  function handleCopyLink(slug: string) {
    const fullUrl = `${window.location.origin}/evento/${slug}`;
    navigator.clipboard?.writeText(fullUrl).catch(() => {});
    setCopiedSlug(slug);
    setTimeout(() => setCopiedSlug(null), 1800);
  }

  function handleCopyEventPassword(id: number, pass: string) {
    navigator.clipboard?.writeText(pass).catch(() => {});
    setCopiedPassId(id);
    setTimeout(() => setCopiedPassId(null), 1800);
  }

  async function handleSendPasswordReset(e: React.FormEvent) {
    e.preventDefault();
    const targetEmail = resetEmail.trim();
    if (!targetEmail) return;

    setSendingReset(true);
    setResetResult(null);
    try {
      const res = await adminSendPasswordReset(targetEmail);
      setResetResult({
        type: res.sent ? 'success' : 'warn',
        message: res.message,
        resetUrl: res.resetUrl,
      });
      setResetEmail('');
    } catch (err) {
      setResetResult({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'No se pudo procesar el restablecimiento de contraseña.',
      });
    } finally {
      setSendingReset(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Cabecera superior */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <QrCode className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg leading-tight font-black tracking-tight text-slate-900">
                Control de Acceso QR
              </h1>
              <p className="text-xs font-medium text-slate-500">
                Selector de eventos · Turso Cloud
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <LogOut className="h-4 w-4" />
            Salir
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {/* Banner de bienvenida + botón crear evento */}
        <section className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-indigo-900 p-6 text-white shadow-lg sm:p-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-indigo-200">
                <Sparkles className="h-3.5 w-3.5" />
                Panel de bienvenida
              </span>
              <h2 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">
                Selecciona un evento o crea uno nuevo
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm text-indigo-100/80">
                Cada evento tiene su propia web independiente (<code>/evento/nombre</code>), su
                lista de asistentes en Excel, sus entradas con QR y su propio escáner de puerta.
              </p>
            </div>

            <button
              type="button"
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3.5 text-sm font-extrabold text-indigo-950 shadow-md transition hover:bg-indigo-50 active:scale-[0.99]"
            >
              <PlusCircle className="h-5 w-5 text-indigo-600" />
              {showCreateForm ? 'Ocultar formulario' : 'Crear nuevo evento'}
            </button>
          </div>
        </section>

        {/* Menú de creación de nuevo evento */}
        {(showCreateForm || events.length === 0) && (
          <section className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-xs sm:p-6">
            <h3 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <PlusCircle className="h-5 w-5 text-indigo-600" />
              Crear nuevo evento
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Al crear el evento se generará automáticamente su web propia y entrarás directamente
              para cargar el Excel o añadir asistentes.
            </p>

            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label
                    htmlFor="new-event-titulo"
                    className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600"
                  >
                    <Ticket className="h-3.5 w-3.5 text-indigo-500" />
                    Nombre del Evento *
                  </label>
                  <input
                    id="new-event-titulo"
                    type="text"
                    required
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    placeholder="Ej. Festival Scout Primavera 2026"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="new-event-date"
                    className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600"
                  >
                    <Calendar className="h-3.5 w-3.5 text-indigo-500" />
                    Fecha (calendario)
                  </label>
                  <input
                    id="new-event-date"
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="new-event-fecha"
                    className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600"
                  >
                    <Calendar className="h-3.5 w-3.5 text-indigo-500" />
                    Texto de Fecha y Hora (opcional)
                  </label>
                  <input
                    id="new-event-fecha"
                    type="text"
                    value={fecha}
                    onChange={(e) => setFecha(e.target.value)}
                    placeholder="Ej. 18 de Mayo · 18:30h"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="new-event-ubicacion"
                    className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600"
                  >
                    <MapPin className="h-3.5 w-3.5 text-indigo-500" />
                    Lugar / Ubicación (opcional)
                  </label>
                  <input
                    id="new-event-ubicacion"
                    type="text"
                    value={ubicacion}
                    onChange={(e) => setUbicacion(e.target.value)}
                    placeholder="Ej. Auditorio Municipal"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                  />
                </div>
              </div>

              {/* Menú de contraseña exclusiva para este evento */}
              <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div className="flex-1">
                    <label
                      htmlFor="new-event-password"
                      className="mb-1 flex items-center gap-1.5 text-xs font-bold text-indigo-950"
                    >
                      <KeyRound className="h-4 w-4 text-indigo-600" />
                      Contraseña exclusiva de acceso a este evento (opcional)
                    </label>
                    <p className="mb-2 text-xs text-slate-600">
                      Si defines una contraseña aquí, quien la escriba en la pantalla de inicio de
                      la web entrará <strong>únicamente a este evento</strong> y no podrá ver ni
                      cambiar a otros eventos.
                    </p>
                    <div className="relative">
                      <input
                        id="new-event-password"
                        type={showNewPassword ? 'text' : 'password'}
                        value={accessPassword}
                        onChange={(e) => setAccessPassword(e.target.value)}
                        placeholder="Ej. primavera2026 (dejar vacío si solo entra el admin)"
                        autoComplete="new-password"
                        className="w-full rounded-xl border border-indigo-200 bg-white py-2.5 pr-11 pl-3.5 font-mono text-sm font-semibold text-slate-900 placeholder:font-sans placeholder:font-normal focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={showNewPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        {showNewPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={generateRandomEventPassword}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-indigo-300 bg-white px-3.5 py-2.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    Generar clave
                  </button>
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={creating || !titulo.trim()}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-extrabold text-white shadow-xs transition hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  <PlusCircle className="h-4 w-4" />
                  {creating ? 'Creando evento...' : 'Crear y abrir evento'}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Listado de eventos disponibles */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900">
              Eventos disponibles ({events.length})
            </h3>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white py-16 text-sm text-slate-500">
              <RefreshCw className="h-4 w-4 animate-spin text-indigo-600" />
              Cargando eventos...
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
              <Ticket className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-base font-bold text-slate-700">
                Aún no hay eventos creados
              </p>
              <p className="mt-1 text-sm text-slate-500">
                Crea tu primer evento con el formulario de arriba para empezar a gestionar
                asistentes y códigos QR.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {events.map((ev) => {
                const pct =
                  ev.stats.total > 0
                    ? Math.round((ev.stats.entered / ev.stats.total) * 100)
                    : 0;
                return (
                  <article
                    key={ev.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300 hover:shadow-md"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-lg leading-snug font-extrabold text-slate-900">
                          {ev.titulo}
                        </h4>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(ev)}
                          title="Eliminar evento"
                          className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Fecha y ubicación */}
                      <div className="mt-2 space-y-1 text-xs font-medium text-slate-500">
                        {ev.fecha && (
                          <p className="flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-indigo-500" />
                            {ev.fecha}
                          </p>
                        )}
                        {ev.ubicacion && (
                          <p className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-indigo-500" />
                            {ev.ubicacion}
                          </p>
                        )}
                      </div>

                      {/* Enlace propio del evento */}
                      <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs">
                        <span className="truncate font-mono font-semibold text-slate-600">
                          /evento/{ev.slug}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyLink(ev.slug)}
                          title="Copiar enlace directo de este evento"
                          className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 font-bold text-indigo-700 hover:bg-indigo-100"
                        >
                          {copiedSlug === ev.slug ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              Copiado
                            </>
                          ) : (
                            <>
                              <Link2 className="h-3.5 w-3.5" />
                              Enlace
                            </>
                          )}
                        </button>
                      </div>

                      {/* Contraseña exclusiva del evento (visible solo para admin) */}
                      {ev.access_password ? (
                        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <KeyRound className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                            <span className="truncate font-mono font-bold text-amber-900">
                              {revealedPassId === ev.id ? ev.access_password : '••••••••'}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedPassId((prev) => (prev === ev.id ? null : ev.id))
                              }
                              title={
                                revealedPassId === ev.id ? 'Ocultar clave' : 'Ver clave del evento'
                              }
                              className="rounded-md p-1 text-amber-700 hover:bg-amber-100"
                            >
                              {revealedPassId === ev.id ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopyEventPassword(ev.id, ev.access_password!)}
                              title="Copiar clave del evento"
                              className="rounded-md p-1 text-amber-700 hover:bg-amber-100"
                            >
                              {copiedPassId === ev.id ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-2 px-1 text-[11px] font-medium text-slate-400">
                          Sin clave exclusiva (solo acceso de administrador)
                        </p>
                      )}

                      {/* Contadores rápidos */}
                      <div className="mt-4">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="flex items-center gap-1 text-slate-600">
                            <Users className="h-3.5 w-3.5 text-slate-400" />
                            {ev.stats.total} asistente(s)
                          </span>
                          <span className="text-emerald-700">
                            {ev.stats.entered} dentro ({pct}%)
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-emerald-500 transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectEvent(ev.slug)}
                      className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-extrabold text-white transition hover:bg-indigo-700 active:scale-[0.99]"
                    >
                      Abrir evento
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Bloque de administrador: Restablecer contraseña de un usuario asistente */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <Mail className="h-5 w-5 text-indigo-600" />
                Restablecer contraseña de un usuario
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Si un asistente olvidó la contraseña de su cuenta, introduce su correo electrónico y
                le enviaremos un enlace seguro (válido 1 hora) para crear una nueva.
              </p>
            </div>

            {smtpStatus && (
              <span
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                  smtpStatus.configured
                    ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                    : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200'
                }`}
              >
                <Mail className="h-3.5 w-3.5" />
                {smtpStatus.configured
                  ? `Gmail activo (${smtpStatus.sender})`
                  : 'Gmail SMTP pendiente de configurar'}
              </span>
            )}
          </div>

          <form
            onSubmit={handleSendPasswordReset}
            className="mt-4 flex flex-col gap-2.5 sm:flex-row"
          >
            <input
              type="email"
              required
              value={resetEmail}
              onChange={(e) => setResetEmail(e.target.value)}
              placeholder="Correo electrónico del usuario (ej. familia@correo.com)"
              className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
            />
            <button
              type="submit"
              disabled={sendingReset || !resetEmail.trim()}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-extrabold text-white transition hover:bg-slate-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <Send className="h-4 w-4" />
              {sendingReset ? 'Enviando...' : 'Enviar correo de restablecimiento'}
            </button>
          </form>

          {resetResult && (
            <div
              className={`mt-4 space-y-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
                resetResult.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : resetResult.type === 'warn'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              <div className="flex items-start gap-2">
                {resetResult.type === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                ) : (
                  <AlertTriangle
                    className={`mt-0.5 h-5 w-5 shrink-0 ${
                      resetResult.type === 'warn' ? 'text-amber-600' : 'text-rose-600'
                    }`}
                  />
                )}
                <span>{resetResult.message}</span>
              </div>

              {resetResult.resetUrl && (
                <div className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-white p-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <code className="truncate font-mono text-xs text-slate-700">
                    {resetResult.resetUrl}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(resetResult.resetUrl!).catch(() => {});
                      setCopiedResetLink(true);
                      setTimeout(() => setCopiedResetLink(false), 1800);
                    }}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
                  >
                    {copiedResetLink ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Enlace copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar enlace
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      <LegalFooter onOpenLegal={onOpenLegal} />

      {/* Modal de confirmación para eliminar un evento */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="rounded-xl bg-rose-100 p-2.5 text-rose-600">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  ¿Eliminar el evento &quot;{deleteTarget.titulo}&quot;?
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  Se borrará el evento y sus{' '}
                  <strong>{deleteTarget.stats.total} asistente(s)</strong> registrados de forma
                  permanente. Esta acción no afecta a otros eventos.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" />
                {deleting ? 'Eliminando...' : 'Sí, eliminar evento'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
