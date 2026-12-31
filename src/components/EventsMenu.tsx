import React, { useEffect, useState } from 'react';
import {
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
  KeyRound,
  Eye,
  EyeOff,
  Wand2,
  Copy,
  Mail,
  Send,
  CheckCircle2,
  ShieldAlert,
  UserCog,
} from 'lucide-react';
import type { CustomTag, EventItem, LegalPageId, ManagerAccount } from '../types';
import {
  adminRegenerateUserPassword,
  adminSendPasswordReset,
  createEvent,
  deleteEvent,
  fetchSmtpStatus,
  resetGlobalBrandLogo,
  resetManagerBrandLogo,
  uploadGlobalBrandLogo,
  uploadManagerBrandLogo,
} from '../api';
import type { ThemePreference } from '../utils/theme';
import { BrandLogo, DEFAULT_LOGO_URL } from './BrandLogo';
import { BrandingSection } from './BrandingSection';
import { ManagersSection } from './ManagersSection';
import { TagsManagerSection } from './TagsManagerSection';
import { BlacklistSection } from './BlacklistSection';
import { ChangePasswordModal } from './ChangePasswordModal';
import { AdminCredentialsModal } from './AdminCredentialsModal';
import { ThemeToggle } from './ThemeToggle';
import { LegalFooter } from './LegalFooter';

interface EventsMenuProps {
  authRole: 'admin' | 'manager';
  managerAccount: ManagerAccount | null;
  events: EventItem[];
  customTags: CustomTag[];
  loading: boolean;
  globalLogoUrl: string;
  hasGlobalCustomLogo: boolean;
  themePreference: ThemePreference;
  onThemeChange: (next: ThemePreference) => void;
  onGlobalBrandChanged: (logoUrl: string, hasCustomLogo: boolean) => void;
  onManagerUpdated: (manager: ManagerAccount) => void;
  onTagsChanged: () => Promise<void>;
  onSelectEvent: (slug: string) => void;
  onEventsChanged: () => Promise<void>;
  onLogout: () => void;
  onOpenLegal: (page: LegalPageId) => void;
}

export const EventsMenu: React.FC<EventsMenuProps> = ({
  authRole,
  managerAccount,
  events,
  customTags,
  loading,
  globalLogoUrl,
  hasGlobalCustomLogo,
  themePreference,
  onThemeChange,
  onGlobalBrandChanged,
  onManagerUpdated,
  onTagsChanged,
  onSelectEvent,
  onEventsChanged,
  onLogout,
  onOpenLegal,
}) => {
  const isAdmin = authRole === 'admin';
  const [showCreateForm, setShowCreateForm] = useState(events.length === 0);
  const [titulo, setTitulo] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [fecha, setFecha] = useState('');
  const [ubicacion, setUbicacion] = useState('');
  const [accessPassword, setAccessPassword] = useState('');
  const [antiPassback, setAntiPassback] = useState('0');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [revealedPassId, setRevealedPassId] = useState<number | null>(null);
  const [copiedPassId, setCopiedPassId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [showAdminCredsModal, setShowAdminCredsModal] = useState(false);
  const [adminCredsNotice, setAdminCredsNotice] = useState<string | null>(null);

  // Estado del bloque de gestión de contraseñas de asistentes (solo admin)
  const [userPassMode, setUserPassMode] = useState<'direct' | 'email'>('direct');
  const [smtpStatus, setSmtpStatus] = useState<{
    configured: boolean;
    sender: string;
  } | null>(null);
  const [resetEmail, setResetEmail] = useState('');
  const [customUserPass, setCustomUserPass] = useState('');
  const [showCustomUserPass, setShowCustomUserPass] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [resetResult, setResetResult] = useState<{
    type: 'success' | 'warn' | 'error';
    message: string;
    resetUrl?: string;
    newPassword?: string;
    shareMessage?: string;
  } | null>(null);
  const [copiedResetLink, setCopiedResetLink] = useState(false);
  const [copiedDirectPass, setCopiedDirectPass] = useState(false);
  const [copiedShareMsg, setCopiedShareMsg] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    fetchSmtpStatus()
      .then((res) => setSmtpStatus(res))
      .catch(() => {});
  }, [isAdmin]);

  const effectiveOrgLogo =
    (!isAdmin && managerAccount?.logo_data_url) || globalLogoUrl || DEFAULT_LOGO_URL;
  const hasOrgCustomLogo = isAdmin
    ? hasGlobalCustomLogo
    : Boolean(managerAccount?.logo_data_url);

  const reachedQuota =
    !isAdmin &&
    Boolean(managerAccount && managerAccount.max_events > 0 && events.length >= managerAccount.max_events);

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
        anti_passback_minutes: Number.parseInt(antiPassback, 10) || 0,
      });
      setTitulo('');
      setEventDate('');
      setFecha('');
      setUbicacion('');
      setAccessPassword('');
      setAntiPassback('0');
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

  async function handleRegenerateUserPassword(e: React.FormEvent) {
    e.preventDefault();
    const targetEmail = resetEmail.trim();
    if (!targetEmail) return;

    setSendingReset(true);
    setResetResult(null);
    setCopiedDirectPass(false);
    setCopiedShareMsg(false);
    try {
      const res = await adminRegenerateUserPassword(targetEmail, customUserPass.trim());
      setResetResult({
        type: 'success',
        message: res.message,
        newPassword: res.newPassword,
        shareMessage: res.shareMessage,
      });
      setCustomUserPass('');
    } catch (err) {
      setResetResult({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'No se pudo regenerar la contraseña del usuario.',
      });
    } finally {
      setSendingReset(false);
    }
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

  async function handleUploadBrand(file: File) {
    if (isAdmin) {
      const res = await uploadGlobalBrandLogo(file);
      onGlobalBrandChanged(res.logoUrl, res.hasCustomLogo);
    } else {
      const res = await uploadManagerBrandLogo(file);
      onManagerUpdated(res.manager);
    }
    await onEventsChanged();
  }

  async function handleResetBrand() {
    if (isAdmin) {
      const res = await resetGlobalBrandLogo();
      onGlobalBrandChanged(res.logoUrl, res.hasCustomLogo);
    } else {
      const res = await resetManagerBrandLogo();
      onManagerUpdated(res.manager);
    }
    await onEventsChanged();
  }

  return (
    <div className="min-h-screen bg-bg text-ink">
      {/* Cabecera superior */}
      <header className="sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <BrandLogo src={effectiveOrgLogo} size="md" />
            <div>
              <h1 className="text-base leading-tight font-extrabold tracking-tight text-ink sm:text-lg">
                Control de Acceso QR
              </h1>
              <p className="text-xs font-medium text-muted">
                {isAdmin
                  ? `Administrador principal (@${managerAccount?.username || 'admin'}) · Todos los eventos`
                  : `Organizador @${managerAccount?.username || ''} · ${managerAccount?.display_name || ''}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setAdminCredsNotice(null);
                  setShowAdminCredsModal(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-bold text-ink transition hover:bg-brand-soft"
              >
                <UserCog className="h-3.5 w-3.5 text-brand-accent" />
                Mi usuario y clave
              </button>
            )}
            {!isAdmin && managerAccount && (
              <button
                type="button"
                onClick={() => setShowChangePasswordModal(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-bold text-ink transition hover:bg-brand-soft"
              >
                <KeyRound className="h-3.5 w-3.5 text-brand-accent" />
                Cambiar clave
              </button>
            )}
            <ThemeToggle preference={themePreference} onChange={onThemeChange} />
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-bold text-ink transition hover:bg-brand-soft"
            >
              <LogOut className="h-4 w-4 text-muted" />
              Salir
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        {adminCredsNotice && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-sem-valid/35 bg-sem-valid/10 px-4 py-3 text-sm font-semibold text-sem-valid">
            <span className="inline-flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {adminCredsNotice}
            </span>
            <button
              type="button"
              onClick={() => setAdminCredsNotice(null)}
              className="text-xs font-bold underline"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Banner institucional limpio */}
        <section className="rounded-3xl bg-brand p-6 text-on-brand sm:p-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
                  {isAdmin ? 'Panel de administración' : 'Panel de organizador'}
                </span>
                {!isAdmin && managerAccount && managerAccount.max_events > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
                    Eventos: {events.length} / {managerAccount.max_events}
                  </span>
                )}
                {!isAdmin && managerAccount?.expires_at && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
                    Válido hasta: {managerAccount.expires_at}
                  </span>
                )}
              </div>
              <h2 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
                Selecciona un evento o crea uno nuevo
              </h2>
              <p className="mt-1.5 max-w-2xl text-sm text-white/85">
                Cada evento dispone de su propia URL (<code>/evento/nombre</code>), entradas QR con
                firma criptográfica ES256 verificable offline, etiquetas visuales y lector en puerta.
              </p>
            </div>

            <button
              type="button"
              disabled={reachedQuota}
              onClick={() => setShowCreateForm((prev) => !prev)}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3.5 text-sm font-bold text-[#003DA5] transition hover:bg-[#EAF1FB] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-55"
            >
              <PlusCircle className="h-5 w-5" />
              {reachedQuota
                ? 'Límite de eventos alcanzado'
                : showCreateForm
                  ? 'Ocultar formulario'
                  : 'Crear nuevo evento'}
            </button>
          </div>
        </section>

        {/* Menú de creación de nuevo evento */}
        {(showCreateForm || events.length === 0) && !reachedQuota && (
          <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <h3 className="flex items-center gap-2 text-lg font-bold text-ink">
              <PlusCircle className="h-5 w-5 text-brand-accent" />
              Crear nuevo evento
            </h3>
            <p className="mt-1 text-sm text-muted">
              Al crear el evento se generará automáticamente su web propia y accederás directamente
              para cargar el Excel o añadir asistentes.
            </p>

            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label
                    htmlFor="new-event-titulo"
                    className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted"
                  >
                    <Ticket className="h-3.5 w-3.5 text-brand-accent" />
                    Nombre del Evento *
                  </label>
                  <input
                    id="new-event-titulo"
                    type="text"
                    required
                    value={titulo}
                    onChange={(e) => setTitulo(e.target.value)}
                    placeholder="Ej. Festival Primavera 2026"
                    className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="new-event-date"
                    className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted"
                  >
                    <Calendar className="h-3.5 w-3.5 text-brand-accent" />
                    Fecha (calendario)
                  </label>
                  <input
                    id="new-event-date"
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="new-event-fecha"
                    className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted"
                  >
                    <Calendar className="h-3.5 w-3.5 text-brand-accent" />
                    Texto Fecha y Hora
                  </label>
                  <input
                    id="new-event-fecha"
                    type="text"
                    value={fecha}
                    onChange={(e) => setFecha(e.target.value)}
                    placeholder="Ej. 18 de Mayo · 18:30h"
                    className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="new-event-ubicacion"
                    className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted"
                  >
                    <MapPin className="h-3.5 w-3.5 text-brand-accent" />
                    Ubicación
                  </label>
                  <input
                    id="new-event-ubicacion"
                    type="text"
                    value={ubicacion}
                    onChange={(e) => setUbicacion(e.target.value)}
                    placeholder="Ej. Auditorio Municipal"
                    className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="new-event-ap"
                    className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted"
                  >
                    <ShieldAlert className="h-3.5 w-3.5 text-brand-accent" />
                    Anti-passback (min)
                  </label>
                  <input
                    id="new-event-ap"
                    type="number"
                    min={0}
                    max={1440}
                    value={antiPassback}
                    onChange={(e) => setAntiPassback(e.target.value)}
                    className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                  />
                </div>
              </div>

              {/* Contraseña exclusiva para este evento */}
              <div className="rounded-xl border border-brand-accent/25 bg-brand-soft p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                  <div className="flex-1">
                    <label
                      htmlFor="new-event-password"
                      className="mb-1 flex items-center gap-1.5 text-xs font-bold text-ink"
                    >
                      <KeyRound className="h-4 w-4 text-brand-accent" />
                      Código / contraseña exclusiva de puerta para este evento (opcional)
                    </label>
                    <p className="mb-2 text-xs text-muted">
                      Quien introduzca este código en &quot;Organizador / Puerta → Código
                      evento&quot; entrará <strong>únicamente a este evento</strong> y no podrá ver
                      ni cambiar a otros eventos.
                    </p>
                    <div className="relative">
                      <input
                        id="new-event-password"
                        type={showNewPassword ? 'text' : 'password'}
                        value={accessPassword}
                        onChange={(e) => setAccessPassword(e.target.value)}
                        placeholder="Ej. primavera2026 (opcional)"
                        autoComplete="new-password"
                        className="w-full rounded-xl border border-line bg-bg py-2.5 pr-11 pl-3.5 font-mono text-sm font-semibold text-ink placeholder:font-sans placeholder:font-normal placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((prev) => !prev)}
                        aria-label={showNewPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-lg p-1 text-muted hover:bg-brand-soft hover:text-ink"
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
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-line bg-bg px-3.5 py-2.5 text-xs font-bold text-brand-accent transition hover:bg-surface"
                  >
                    <Wand2 className="h-3.5 w-3.5" />
                    Generar clave
                  </button>
                </div>
              </div>

              {error && (
                <div className="flex items-start gap-2 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-3.5 py-2.5 text-sm font-medium text-sem-invalid">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={creating || !titulo.trim()}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand px-6 py-3 text-sm font-bold text-on-brand transition hover:bg-brand-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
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
            <h3 className="text-lg font-bold text-ink">
              {isAdmin ? `Todos los eventos (${events.length})` : `Mis eventos (${events.length})`}
            </h3>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface py-16 text-sm text-muted">
              <RefreshCw className="h-4 w-4 animate-spin text-brand-accent" />
              Cargando eventos...
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-14 text-center">
              <Ticket className="mx-auto h-10 w-10 text-muted/60" />
              <p className="mt-3 text-base font-bold text-ink">Aún no hay eventos creados</p>
              <p className="mt-1 text-sm text-muted">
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
                const cardLogo = ev.effective_logo_url || effectiveOrgLogo;
                return (
                  <article
                    key={ev.id}
                    className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-5 transition hover:border-brand-accent/60"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          {ev.logo_data_url && (
                            <BrandLogo src={cardLogo} alt={ev.titulo} size="sm" />
                          )}
                          <div className="min-w-0">
                            <h4 className="truncate text-lg leading-snug font-bold text-ink">
                              {ev.titulo}
                            </h4>
                            {isAdmin && (ev.organizer_username || ev.owner_username) && (
                              <span className="text-[11px] font-semibold text-brand-accent">
                                Organiza: @{ev.organizer_username || ev.owner_username}
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(ev)}
                          title="Eliminar evento"
                          className="shrink-0 rounded-lg p-1.5 text-muted transition hover:bg-sem-invalid/10 hover:text-sem-invalid"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Fecha y ubicación */}
                      <div className="mt-2.5 space-y-1 text-xs font-medium text-muted">
                        {ev.fecha && (
                          <p className="flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-brand-accent" />
                            {ev.fecha}
                          </p>
                        )}
                        {ev.ubicacion && (
                          <p className="flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-brand-accent" />
                            {ev.ubicacion}
                          </p>
                        )}
                      </div>

                      {/* Enlace propio del evento */}
                      <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-line bg-bg px-3 py-2 text-xs">
                        <span className="truncate font-mono font-semibold text-muted">
                          /evento/{ev.slug}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyLink(ev.slug)}
                          title="Copiar enlace directo de este evento"
                          className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 font-bold text-brand-accent hover:bg-brand-soft"
                        >
                          {copiedSlug === ev.slug ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-sem-valid" />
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

                      {/* Contraseña exclusiva del evento */}
                      {ev.access_password ? (
                        <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-line bg-bg px-3 py-2 text-xs">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <KeyRound className="h-3.5 w-3.5 shrink-0 text-brand-accent" />
                            <span className="truncate font-mono font-bold text-ink">
                              {revealedPassId === ev.id ? ev.access_password : '••••••••'}
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedPassId((prev) => (prev === ev.id ? null : ev.id))
                              }
                              className="rounded-md p-1 text-muted hover:bg-brand-soft hover:text-ink"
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
                              className="rounded-md p-1 text-muted hover:bg-brand-soft hover:text-ink"
                            >
                              {copiedPassId === ev.id ? (
                                <Check className="h-3.5 w-3.5 text-sem-valid" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-2 px-1 text-[11px] font-medium text-muted">
                          Sin código de puerta (acceso con tu usuario)
                        </p>
                      )}

                      {/* Contadores rápidos */}
                      <div className="mt-4">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="flex items-center gap-1 text-muted">
                            <Users className="h-3.5 w-3.5" />
                            {ev.stats.total} asistente(s)
                          </span>
                          <span className="text-sem-valid">
                            {ev.stats.entered} dentro ({pct}%)
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-bg">
                          <div
                            className="h-full rounded-full bg-brand transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectEvent(ev.slug)}
                      className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-on-brand transition hover:bg-brand-hover active:scale-[0.99]"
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

        {/* Gestión de Gestores / Organizadores (SOLO ADMIN) */}
        {isAdmin && <ManagersSection onManagersChanged={onEventsChanged} />}

        {/* Etiquetas personalizadas permanentes (propias de admin o del gestor) */}
        <TagsManagerSection tags={customTags} onTagsChanged={onTagsChanged} />

        {/* Lista negra global de tu organización (antifraude) */}
        <BlacklistSection />

        {/* Personalización de marca (global para admin, o propia de la empresa del gestor) */}
        <BrandingSection
          title={
            isAdmin
              ? 'Personalización de marca (Logo oficial global)'
              : 'Personalización de marca de tu empresa'
          }
          description={
            isAdmin
              ? 'Este logo se mostrará por defecto en la pantalla de inicio y en los eventos que no tengan logo propio.'
              : 'Este logo se aplicará automáticamente en la cabecera, el escáner y dentro de los QR de todos TUS eventos sin afectar a otros organizadores.'
          }
          currentLogoUrl={effectiveOrgLogo}
          hasCustomLogo={hasOrgCustomLogo}
          onUploadLogo={handleUploadBrand}
          onResetLogo={handleResetBrand}
        />

        {/* Regenerar o restablecer contraseña de un asistente (SOLO ADMIN) */}
        {isAdmin && (
          <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="flex items-center gap-2 text-lg font-bold text-ink">
                  <KeyRound className="h-5 w-5 text-brand-accent" />
                  Contraseñas de usuarios asistentes
                </h3>
                <p className="mt-1 text-sm text-muted">
                  Regenera tú mismo una nueva contraseña para cualquier asistente{' '}
                  <strong className="text-ink">sin que le llegue ningún correo</strong>, o envíale
                  un enlace de restablecimiento por email si lo prefieres.
                </p>
              </div>

              <div className="inline-flex shrink-0 rounded-xl border border-line bg-bg p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setUserPassMode('direct');
                    setResetResult(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    userPassMode === 'direct'
                      ? 'bg-brand text-on-brand'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  Regenerar directa (sin correo)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUserPassMode('email');
                    setResetResult(null);
                  }}
                  className={`rounded-lg px-3 py-1.5 transition ${
                    userPassMode === 'email'
                      ? 'bg-brand text-on-brand'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  Enviar enlace por correo
                </button>
              </div>
            </div>

            {userPassMode === 'direct' ? (
              <form
                onSubmit={handleRegenerateUserPassword}
                className="mt-4 space-y-3 rounded-xl border border-line bg-bg p-4"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-muted">
                      Correo electrónico del usuario *
                    </label>
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="Ej. familia@correo.com"
                      className="w-full rounded-xl border border-line bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-muted">
                      Nueva contraseña (déjala vacía para generarla automáticamente)
                    </label>
                    <div className="relative">
                      <input
                        type={showCustomUserPass ? 'text' : 'password'}
                        minLength={6}
                        value={customUserPass}
                        onChange={(e) => setCustomUserPass(e.target.value)}
                        placeholder="Automática (o escribe mín. 6 caracteres)"
                        autoComplete="new-password"
                        className="w-full rounded-xl border border-line bg-surface py-2.5 pr-10 pl-3.5 font-mono text-sm text-ink placeholder:font-sans placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCustomUserPass((v) => !v)}
                        aria-label={showCustomUserPass ? 'Ocultar' : 'Mostrar'}
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
                      >
                        {showCustomUserPass ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs text-muted">
                    La nueva clave se guarda al instante y{' '}
                    <strong className="text-ink">no se envía ningún correo</strong> al asistente.
                  </p>
                  <button
                    type="submit"
                    disabled={sendingReset || !resetEmail.trim()}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand transition hover:bg-brand-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Wand2 className="h-4 w-4" />
                    {sendingReset ? 'Regenerando...' : 'Regenerar contraseña'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="mt-4 space-y-3">
                {smtpStatus && (
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                      smtpStatus.configured
                        ? 'border-sem-valid/30 bg-sem-valid/10 text-sem-valid'
                        : 'border-sem-warn/30 bg-sem-warn/10 text-sem-warn'
                    }`}
                  >
                    <Mail className="h-3.5 w-3.5" />
                    {smtpStatus.configured
                      ? `Gmail activo (${smtpStatus.sender})`
                      : 'Gmail SMTP pendiente de configurar'}
                  </span>
                )}

                <form
                  onSubmit={handleSendPasswordReset}
                  className="flex flex-col gap-2.5 sm:flex-row"
                >
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="Correo electrónico del asistente (ej. familia@correo.com)"
                    className="flex-1 rounded-xl border border-line bg-bg px-4 py-3 text-sm text-ink placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingReset || !resetEmail.trim()}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-bold text-on-brand transition hover:bg-brand-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Send className="h-4 w-4" />
                    {sendingReset ? 'Enviando...' : 'Enviar correo de restablecimiento'}
                  </button>
                </form>
              </div>
            )}

            {resetResult && (
              <div
                className={`mt-4 space-y-3 rounded-xl border px-4 py-3.5 text-sm font-medium ${
                  resetResult.type === 'success'
                    ? 'border-sem-valid/30 bg-sem-valid/10 text-ink'
                    : resetResult.type === 'warn'
                      ? 'border-sem-warn/30 bg-sem-warn/10 text-ink'
                      : 'border-sem-invalid/30 bg-sem-invalid/10 text-sem-invalid'
                }`}
              >
                <div className="flex items-start gap-2">
                  {resetResult.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-sem-valid" />
                  ) : (
                    <AlertTriangle
                      className={`mt-0.5 h-5 w-5 shrink-0 ${
                        resetResult.type === 'warn' ? 'text-sem-warn' : 'text-sem-invalid'
                      }`}
                    />
                  )}
                  <span>{resetResult.message}</span>
                </div>

                {resetResult.newPassword && (
                  <div className="space-y-2.5 rounded-lg border border-line bg-bg p-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-[11px] font-bold tracking-wider text-muted uppercase">
                          Nueva contraseña generada (sin envío de correo)
                        </p>
                        <code className="mt-0.5 block font-mono text-lg font-extrabold tracking-wide text-brand-accent">
                          {resetResult.newPassword}
                        </code>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(resetResult.newPassword!).catch(() => {});
                            setCopiedDirectPass(true);
                            setTimeout(() => setCopiedDirectPass(false), 1800);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-bold text-on-brand hover:bg-brand-hover"
                        >
                          {copiedDirectPass ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              Clave copiada
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Copiar contraseña
                            </>
                          )}
                        </button>
                        {resetResult.shareMessage && (
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard
                                ?.writeText(resetResult.shareMessage!)
                                .catch(() => {});
                              setCopiedShareMsg(true);
                              setTimeout(() => setCopiedShareMsg(false), 1800);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-bold text-ink hover:bg-brand-soft"
                          >
                            {copiedShareMsg ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-sem-valid" />
                                Mensaje copiado
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5 text-brand-accent" />
                                Copiar mensaje completo
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {resetResult.resetUrl && (
                  <div className="flex flex-col gap-2 rounded-lg border border-line bg-bg p-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <code className="truncate font-mono text-xs text-ink">
                      {resetResult.resetUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(resetResult.resetUrl!).catch(() => {});
                        setCopiedResetLink(true);
                        setTimeout(() => setCopiedResetLink(false), 1800);
                      }}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-bold text-on-brand hover:bg-brand-hover"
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
        )}
      </main>

      <LegalFooter onOpenLegal={onOpenLegal} />

      {/* Modal de cambio de usuario y contraseña del administrador principal */}
      {isAdmin && showAdminCredsModal && (
        <AdminCredentialsModal
          currentUsername={managerAccount?.username || 'admin'}
          onSuccess={async (updated) => {
            onManagerUpdated(updated);
            setShowAdminCredsModal(false);
            setAdminCredsNotice(
              `Credenciales actualizadas correctamente. Tu usuario actual es @${updated.username} (reflejado en tus eventos y entradas).`
            );
            await onEventsChanged();
          }}
          onClose={() => setShowAdminCredsModal(false)}
        />
      )}

      {/* Modal obligatorio o voluntario de cambio de contraseña del gestor */}
      {!isAdmin && managerAccount && (managerAccount.must_change_password || showChangePasswordModal) && (
        <ChangePasswordModal
          mandatory={managerAccount.must_change_password}
          username={managerAccount.username}
          onSuccess={(updated) => {
            onManagerUpdated(updated);
            setShowChangePasswordModal(false);
          }}
          onClose={() => setShowChangePasswordModal(false)}
        />
      )}

      {/* Modal de confirmación para eliminar un evento */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="rounded-xl bg-sem-invalid/15 p-2.5 text-sem-invalid">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-ink">
                  ¿Eliminar el evento &quot;{deleteTarget.titulo}&quot;?
                </h3>
                <p className="mt-1.5 text-sm text-muted">
                  Se borrará el evento y sus{' '}
                  <strong className="text-ink">{deleteTarget.stats.total} asistente(s)</strong>{' '}
                  registrados de forma permanente. Esta acción no afecta a otros eventos.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-line bg-bg px-4 py-2.5 text-sm font-semibold text-ink hover:bg-brand-soft"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-sem-invalid px-4 py-2.5 text-sm font-bold text-white hover:opacity-90 disabled:opacity-60"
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
