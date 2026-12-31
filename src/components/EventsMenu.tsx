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
  ArrowLeftRight,
  Search,
  BadgeCheck,
  X,
  PauseCircle,
  PlayCircle,
  QrCode,
  Barcode,
  FileSpreadsheet,
  Upload,
  ClipboardList,
} from 'lucide-react';
import type {
  AdminRegisteredUser,
  CodeFormat,
  CustomTag,
  EventItem,
  LegalPageId,
  ManagerAccount,
  MasterUsersBulkResult,
  StandbyPublicState,
  StandbySettings,
} from '../types';
import {
  adminRegenerateUserPassword,
  adminSendPasswordReset,
  adminVerifyUserEmail,
  createEvent,
  deleteEvent,
  fetchAdminStandby,
  fetchAdminUsers,
  fetchManagers,
  fetchSmtpStatus,
  reassignEventOwner,
  resetGlobalBrandLogo,
  resetManagerBrandLogo,
  updateAdminStandby,
  uploadGlobalBrandLogo,
  uploadManagerBrandLogo,
  uploadMasterUsersExcel,
} from '../api';
import type { ThemePreference } from '../utils/theme';
import { BrandLogo, DEFAULT_LOGO_URL } from './BrandLogo';
import { BrandingSection } from './BrandingSection';
import { ManagersSection } from './ManagersSection';
import { TagsManagerSection } from './TagsManagerSection';
import { BlacklistSection } from './BlacklistSection';
import { ChangePasswordModal } from './ChangePasswordModal';
import { AdminCredentialsModal } from './AdminCredentialsModal';
import { StandbyModal } from './StandbyModal';
import { ActivityReportModal } from './ActivityReportModal';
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
  standbyState?: StandbyPublicState | null;
  onStandbyChanged?: (next: StandbyPublicState) => void;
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
  standbyState,
  onStandbyChanged,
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
  const [codeFormat, setCodeFormat] = useState<CodeFormat>('qr');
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

  // Directorio de usuarios asistentes registrados (solo admin)
  const [registeredUsers, setRegisteredUsers] = useState<AdminRegisteredUser[]>([]);
  const [usersSearch, setUsersSearch] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [busyUserId, setBusyUserId] = useState<number | null>(null);
  const [userReportTarget, setUserReportTarget] = useState<AdminRegisteredUser | null>(null);

  // Reasignación de propietario de un evento (solo admin)
  const [managersList, setManagersList] = useState<ManagerAccount[]>([]);
  const [managersRefreshTick, setManagersRefreshTick] = useState(0);
  const [reassignTarget, setReassignTarget] = useState<EventItem | null>(null);
  const [reassignOwnerId, setReassignOwnerId] = useState<string>('');
  const [reassigning, setReassigning] = useState(false);
  const [reassignError, setReassignError] = useState<string | null>(null);

  // Alta masiva de usuarios por Plantilla Excel Maestra (solo admin)
  const masterExcelInputRef = React.useRef<HTMLInputElement | null>(null);
  const [uploadingMasterExcel, setUploadingMasterExcel] = useState(false);
  const [masterUpdateExisting, setMasterUpdateExisting] = useState(false);
  const [masterUploadResult, setMasterUploadResult] = useState<MasterUsersBulkResult | null>(null);
  const [masterUploadError, setMasterUploadError] = useState<string | null>(null);
  const [copiedBulkCreds, setCopiedBulkCreds] = useState(false);

  // Modo Standby / Mantenimiento temporal (solo admin)
  const [standbyConfig, setStandbyConfig] = useState<StandbySettings | null>(null);
  const [showStandbyModal, setShowStandbyModal] = useState(false);
  const [togglingStandby, setTogglingStandby] = useState(false);

  const loadStandbyConfig = React.useCallback(async () => {
    try {
      const res = await fetchAdminStandby();
      setStandbyConfig(res.standby);
    } catch {
      // ignore
    }
  }, []);

  const loadRegisteredUsers = React.useCallback(async (searchTerm = '') => {
    setLoadingUsers(true);
    try {
      const res = await fetchAdminUsers(searchTerm);
      setRegisteredUsers(res.users);
    } catch {
      // ignore
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  const loadManagersList = React.useCallback(async () => {
    try {
      const res = await fetchManagers();
      setManagersList(res.managers);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    fetchSmtpStatus()
      .then((res) => setSmtpStatus(res))
      .catch(() => {});
    void loadRegisteredUsers('');
    void loadManagersList();
    void loadStandbyConfig();
  }, [isAdmin, loadRegisteredUsers, loadManagersList, loadStandbyConfig]);

  useEffect(() => {
    if (!isAdmin) return;
    const t = window.setTimeout(() => {
      void loadRegisteredUsers(usersSearch);
    }, 250);
    return () => window.clearTimeout(t);
  }, [isAdmin, usersSearch, loadRegisteredUsers]);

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
        code_format: codeFormat,
      });
      setTitulo('');
      setEventDate('');
      setFecha('');
      setUbicacion('');
      setAccessPassword('');
      setAntiPassback('0');
      setCodeFormat('qr');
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

  async function handleQuickRegenerateForUser(u: AdminRegisteredUser) {
    setBusyUserId(u.id);
    setResetResult(null);
    setCopiedDirectPass(false);
    setCopiedShareMsg(false);
    try {
      const res = await adminRegenerateUserPassword(u.email, '');
      setUserPassMode('direct');
      setResetEmail(u.email);
      setResetResult({
        type: 'success',
        message: res.message,
        newPassword: res.newPassword,
        shareMessage: res.shareMessage,
      });
    } catch (err) {
      setResetResult({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'No se pudo regenerar la contraseña del usuario.',
      });
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleManualVerifyUser(u: AdminRegisteredUser) {
    setBusyUserId(u.id);
    setResetResult(null);
    try {
      const res = await adminVerifyUserEmail(u.id);
      setRegisteredUsers((prev) => prev.map((item) => (item.id === u.id ? res.user : item)));
      setResetResult({
        type: 'success',
        message: res.message,
      });
    } catch (err) {
      setResetResult({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo verificar la cuenta.',
      });
    } finally {
      setBusyUserId(null);
    }
  }

  function openReassignModal(ev: EventItem) {
    setReassignTarget(ev);
    setReassignOwnerId(ev.owner_manager_id ? String(ev.owner_manager_id) : '');
    setReassignError(null);
    void loadManagersList();
  }

  async function handleConfirmReassign(e: React.FormEvent) {
    e.preventDefault();
    if (!reassignTarget) return;
    setReassigning(true);
    setReassignError(null);
    try {
      const targetId = reassignOwnerId ? Number.parseInt(reassignOwnerId, 10) : null;
      const res = await reassignEventOwner(reassignTarget.slug, targetId);
      setReassignTarget(null);
      setAdminCredsNotice(
        `Evento "${res.event.titulo}" reasignado correctamente a @${res.event.organizer_username || managerAccount?.username || 'admin'}.`
      );
      await onEventsChanged();
      setManagersRefreshTick((v) => v + 1);
      await loadManagersList();
    } catch (err) {
      setReassignError(err instanceof Error ? err.message : 'No se pudo reasignar el evento.');
    } finally {
      setReassigning(false);
    }
  }

  async function handleMasterUsersFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setMasterUploadError('Solo se admiten archivos Excel (.xlsx).');
      return;
    }
    setUploadingMasterExcel(true);
    setMasterUploadError(null);
    setMasterUploadResult(null);
    setCopiedBulkCreds(false);
    try {
      const res = await uploadMasterUsersExcel(file, isAdmin && masterUpdateExisting);
      setMasterUploadResult(res);
      if (isAdmin) {
        await loadRegisteredUsers(usersSearch);
        await loadManagersList();
        setManagersRefreshTick((v) => v + 1);
      }
    } catch (err) {
      setMasterUploadError(
        err instanceof Error ? err.message : 'No se pudo procesar el archivo Excel de usuarios.'
      );
    } finally {
      setUploadingMasterExcel(false);
      if (masterExcelInputRef.current) masterExcelInputRef.current.value = '';
    }
  }

  async function handleQuickResumeFromStandby() {
    setTogglingStandby(true);
    try {
      const res = await updateAdminStandby({ enabled: false });
      setStandbyConfig(res.standby);
      onStandbyChanged?.({
        enabled: res.standby.enabled,
        message: res.standby.message,
        disabled_features: res.standby.disabled_features,
        isExempt: true,
      });
      setAdminCredsNotice('Aplicación reactivada. Todas las funciones vuelven a estar operativas.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo reactivar la aplicación.');
    } finally {
      setTogglingStandby(false);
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
              <>
                <button
                  type="button"
                  onClick={() => {
                    void loadStandbyConfig();
                    void loadManagersList();
                    void loadRegisteredUsers('');
                    setShowStandbyModal(true);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    standbyConfig?.enabled
                      ? 'border-sem-warn bg-sem-warn/15 text-sem-warn hover:bg-sem-warn/25'
                      : 'border-line bg-surface text-ink hover:bg-brand-soft'
                  }`}
                >
                  <PauseCircle className="h-3.5 w-3.5" />
                  {standbyConfig?.enabled ? 'Standby ACTIVO' : 'Modo Standby'}
                </button>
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
              </>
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
        {/* Banner visible cuando el Modo Standby está activo (solo admin) */}
        {isAdmin && standbyConfig?.enabled && (
          <div className="flex flex-col gap-3 rounded-2xl border border-sem-warn/50 bg-sem-warn/12 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-sem-warn/20 p-2 text-sem-warn">
                <PauseCircle className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-ink">
                  Modo Standby ACTIVO — La aplicación está pausada parcialmente/totalmente
                </p>
                <p className="mt-0.5 text-xs text-muted">
                  {Object.values(standbyConfig.disabled_features).filter(Boolean).length} función(es)
                  deshabilitada(s) · {standbyConfig.exempt_managers.length} organizador(es) y{' '}
                  {standbyConfig.exempt_users.length} usuario(s) básico(s) excluidos · Tu cuenta
                  maestra (@{managerAccount?.username || 'admin'}) sigue 100% operativa.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowStandbyModal(true)}
                className="rounded-xl border border-line bg-bg px-3.5 py-2 text-xs font-bold text-ink hover:bg-brand-soft"
              >
                Configurar
              </button>
              <button
                type="button"
                disabled={togglingStandby}
                onClick={() => void handleQuickResumeFromStandby()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sem-valid px-3.5 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
              >
                <PlayCircle className="h-4 w-4" />
                {togglingStandby ? 'Reactivando...' : 'Reactivar app'}
              </button>
            </div>
          </div>
        )}

        {/* Aviso para organizadores no excluidos si solo la gestión está pausada */}
        {!isAdmin &&
          standbyState?.enabled &&
          !standbyState.isExempt &&
          standbyState.disabled_features?.organizer_panel && (
            <div className="flex items-start gap-3 rounded-2xl border border-sem-warn/40 bg-sem-warn/12 p-4 text-sm">
              <PauseCircle className="mt-0.5 h-5 w-5 shrink-0 text-sem-warn" />
              <div>
                <p className="font-bold text-ink">
                  Creación y edición de eventos pausada temporalmente (Modo Standby)
                </p>
                <p className="mt-0.5 text-xs text-muted">{standbyState.message}</p>
              </div>
            </div>
          )}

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

              {/* Formato del código de acceso: QR o Código de barras profesional (Code 128) */}
              <div className="rounded-xl border border-line bg-bg p-4">
                <p className="mb-2 text-xs font-bold text-ink">
                  Formato de los códigos de acceso de este evento
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setCodeFormat('qr')}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                      codeFormat === 'qr'
                        ? 'border-brand bg-brand-soft ring-2 ring-brand/20'
                        : 'border-line bg-surface hover:border-brand-accent/40'
                    }`}
                  >
                    <div
                      className={`rounded-lg p-2 ${
                        codeFormat === 'qr'
                          ? 'bg-brand text-on-brand'
                          : 'bg-bg text-muted'
                      }`}
                    >
                      <QrCode className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-ink">Código QR (compacto)</p>
                      <p className="mt-0.5 text-xs text-muted">
                        Ideal para escanear con cámara de móvil/tablet y lectores 2D. Incluye logo
                        centrado y firma criptográfica.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCodeFormat('barcode')}
                    className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition ${
                      codeFormat === 'barcode'
                        ? 'border-brand bg-brand-soft ring-2 ring-brand/20'
                        : 'border-line bg-surface hover:border-brand-accent/40'
                    }`}
                  >
                    <div
                      className={`rounded-lg p-2 ${
                        codeFormat === 'barcode'
                          ? 'bg-brand text-on-brand'
                          : 'bg-bg text-muted'
                      }`}
                    >
                      <Barcode className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-ink">
                        Código de barras (Code 128)
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        Ideal para lectores láser / pistolas USB o Bluetooth profesionales en
                        puerta (lectura instantánea sin cámara).
                      </p>
                    </div>
                  </button>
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
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h4 className="truncate text-lg leading-snug font-bold text-ink">
                                {ev.titulo}
                              </h4>
                              <span className="inline-flex items-center gap-1 rounded-md border border-line bg-bg px-1.5 py-0.5 text-[10px] font-bold text-muted uppercase">
                                {ev.code_format === 'barcode' ? (
                                  <>
                                    <Barcode className="h-3 w-3 text-brand-accent" />
                                    Barras
                                  </>
                                ) : (
                                  <>
                                    <QrCode className="h-3 w-3 text-brand-accent" />
                                    QR
                                  </>
                                )}
                              </span>
                            </div>
                            {isAdmin && (ev.organizer_username || ev.owner_username) && (
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                                <span className="text-[11px] font-semibold text-brand-accent">
                                  Organiza: @{ev.organizer_username || ev.owner_username}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => openReassignModal(ev)}
                                  title="Transferir este evento a otro organizador o al administrador"
                                  className="inline-flex items-center gap-1 rounded-md border border-line bg-bg px-1.5 py-0.5 text-[10px] font-bold text-muted transition hover:border-brand-accent/40 hover:text-brand-accent"
                                >
                                  <ArrowLeftRight className="h-2.5 w-2.5" />
                                  Reasignar
                                </button>
                              </div>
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
        {isAdmin && (
          <ManagersSection
            refreshTrigger={managersRefreshTick}
            onManagersChanged={async () => {
              await onEventsChanged();
              await loadManagersList();
            }}
          />
        )}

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

            {/* Buscador y listado de usuarios asistentes registrados */}
            <div className="mt-6 border-t border-line pt-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h4 className="flex items-center gap-1.5 text-sm font-bold text-ink">
                    <Users className="h-4 w-4 text-brand-accent" />
                    Usuarios asistentes registrados ({registeredUsers.length})
                  </h4>
                  <p className="mt-0.5 text-xs text-muted">
                    Busca cualquier cuenta por correo para verificarla manualmente o regenerarle la
                    contraseña en un clic sin enviar correo.
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1 sm:w-64">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      type="search"
                      value={usersSearch}
                      onChange={(e) => setUsersSearch(e.target.value)}
                      placeholder="Buscar por correo..."
                      className="w-full rounded-xl border border-line bg-bg py-2 pr-3 pl-9 text-xs text-ink placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={loadingUsers}
                    onClick={() => void loadRegisteredUsers(usersSearch)}
                    title="Actualizar listado de usuarios"
                    className="rounded-xl border border-line bg-bg p-2 text-muted hover:bg-brand-soft hover:text-ink disabled:opacity-50"
                  >
                    <RefreshCw className={`h-4 w-4 ${loadingUsers ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {loadingUsers && registeredUsers.length === 0 ? (
                <div className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-line bg-bg py-6 text-xs text-muted">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin text-brand-accent" />
                  Cargando usuarios registrados...
                </div>
              ) : registeredUsers.length === 0 ? (
                <p className="mt-3 rounded-xl border border-dashed border-line bg-bg px-4 py-5 text-center text-xs text-muted">
                  {usersSearch.trim()
                    ? `No se encontraron cuentas con "${usersSearch.trim()}".`
                    : 'Todavía no hay asistentes registrados en el portal "Mis Entradas".'}
                </p>
              ) : (
                <div className="mt-3 overflow-x-auto rounded-xl border border-line bg-bg">
                  <table className="w-full min-w-[620px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-line bg-surface font-bold tracking-wider text-muted uppercase">
                        <th className="px-3.5 py-2.5">Correo del asistente</th>
                        <th className="px-3.5 py-2.5">Estado</th>
                        <th className="px-3.5 py-2.5">Entradas</th>
                        <th className="px-3.5 py-2.5 text-right">Acciones rápidas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {registeredUsers.map((u) => {
                        const isBusy = busyUserId === u.id;
                        return (
                          <tr key={u.id} className="hover:bg-brand-soft/30">
                            <td className="px-3.5 py-2.5">
                              <p className="font-mono font-bold text-ink">{u.email}</p>
                              {u.created_at && (
                                <p className="text-[11px] text-muted">
                                  Alta: {u.created_at.slice(0, 10)}
                                </p>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5">
                              {u.email_verified ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-sem-valid/15 px-2.5 py-0.5 font-bold text-sem-valid">
                                  <BadgeCheck className="h-3.5 w-3.5" />
                                  Verificado
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-sem-warn/15 px-2.5 py-0.5 font-bold text-sem-warn">
                                  Sin verificar
                                </span>
                              )}
                            </td>
                            <td className="px-3.5 py-2.5 font-mono font-semibold text-ink">
                              {u.tickets_count}
                            </td>
                            <td className="px-3.5 py-2.5 text-right">
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                {!u.email_verified && (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleManualVerifyUser(u)}
                                    title="Verificar cuenta manualmente para que pueda ver sus entradas al instante"
                                    className="inline-flex items-center gap-1 rounded-lg border border-sem-valid/40 bg-sem-valid/12 px-2.5 py-1.5 font-bold text-sem-valid hover:bg-sem-valid/20 disabled:opacity-50"
                                  >
                                    <BadgeCheck className="h-3.5 w-3.5" />
                                    Verificar cuenta
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setUserReportTarget(u)}
                                  title="Ver y exportar reporte completo de actividad, entradas y cambios"
                                  className="inline-flex items-center gap-1 rounded-lg border border-brand-accent/35 bg-brand-soft px-2.5 py-1.5 font-bold text-brand-accent hover:bg-brand hover:text-on-brand disabled:opacity-50"
                                >
                                  <ClipboardList className="h-3.5 w-3.5" />
                                  Reporte
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleQuickRegenerateForUser(u)}
                                  title="Generar contraseña nueva automáticamente sin enviar correo"
                                  className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 font-bold text-ink hover:bg-brand-soft disabled:opacity-50"
                                >
                                  <Wand2 className="h-3.5 w-3.5 text-brand-accent" />
                                  Regenerar clave
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetEmail(u.email);
                                    setUserPassMode('direct');
                                  }}
                                  className="rounded-lg border border-line bg-surface px-2 py-1.5 font-semibold text-muted hover:bg-brand-soft hover:text-ink"
                                >
                                  Elegir
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

        {/* Alta masiva de usuarios mediante Plantilla Excel (ADMIN y ORGANIZADORES) */}
        <section className="space-y-4 rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-bold text-ink">
                <FileSpreadsheet className="h-5 w-5 text-brand-accent" />
                {isAdmin
                  ? 'Alta masiva de usuarios por Excel (Plantilla Maestra)'
                  : 'Alta masiva de usuarios asistentes por Excel'}
              </h3>
              {isAdmin ? (
                <p className="mt-1 text-sm text-muted">
                  Descarga la plantilla maestra, rellena{' '}
                  <code className="rounded bg-bg px-1.5 py-0.5 text-xs font-semibold text-ink">
                    Usuario_o_Email
                  </code>
                  ,{' '}
                  <code className="rounded bg-bg px-1.5 py-0.5 text-xs font-semibold text-ink">
                    Contrasena
                  </code>{' '}
                  y{' '}
                  <code className="rounded bg-bg px-1.5 py-0.5 text-xs font-semibold text-ink">
                    Nombre
                  </code>{' '}
                  (y opcionalmente{' '}
                  <code className="rounded bg-bg px-1 py-0.5 text-xs text-ink">
                    Tipo: Usuario / Organizador
                  </code>
                  ) y súbela para registrar todas las cuentas completas de golpe.
                </p>
              ) : (
                <p className="mt-1 text-sm text-muted">
                  Descarga la plantilla de usuarios, rellena{' '}
                  <code className="rounded bg-bg px-1.5 py-0.5 text-xs font-semibold text-ink">
                    Email
                  </code>
                  ,{' '}
                  <code className="rounded bg-bg px-1.5 py-0.5 text-xs font-semibold text-ink">
                    Contrasena
                  </code>{' '}
                  (opcional, se genera automáticamente si la dejas vacía) y{' '}
                  <code className="rounded bg-bg px-1.5 py-0.5 text-xs font-semibold text-ink">
                    Nombre
                  </code>
                  . Se crearán cuentas completas y verificadas listas para que tus invitados entren en{' '}
                  <strong className="text-ink">Mis Entradas</strong>.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href="/api/admin/users/master-template"
                download
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-bg px-4 py-2.5 text-sm font-bold text-ink transition hover:bg-brand-soft"
              >
                <FileSpreadsheet className="h-4 w-4 text-brand-accent" />
                {isAdmin
                  ? 'Descargar Plantilla Maestra (.xlsx)'
                  : 'Descargar plantilla de usuarios (.xlsx)'}
              </a>

              <button
                type="button"
                disabled={uploadingMasterExcel}
                onClick={() => masterExcelInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand transition hover:bg-brand-hover disabled:opacity-50"
              >
                {uploadingMasterExcel ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="h-4 w-4" />
                )}
                {uploadingMasterExcel ? 'Registrando cuentas...' : 'Subir Excel de usuarios'}
              </button>
              <input
                ref={masterExcelInputRef}
                type="file"
                accept=".xlsx"
                onChange={(e) => void handleMasterUsersFileChange(e)}
                className="hidden"
              />
            </div>
          </div>

          {isAdmin && (
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-bg px-3.5 py-2 text-xs font-medium text-muted">
              <input
                type="checkbox"
                checked={masterUpdateExisting}
                onChange={(e) => setMasterUpdateExisting(e.target.checked)}
                className="h-4 w-4 accent-brand"
              />
              Si un usuario o correo ya existe, actualizar su contraseña con la del Excel (si se
              deja desmarcado, los existentes se omiten sin cambios)
            </label>
          )}

          {masterUploadError && (
            <div className="flex items-start gap-2 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-4 py-3 text-sm font-medium text-sem-invalid">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{masterUploadError}</span>
            </div>
          )}

          {masterUploadResult && (
            <div className="space-y-3 rounded-xl border border-sem-valid/35 bg-sem-valid/10 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-2 text-sm font-bold text-ink">
                  <CheckCircle2 className="h-4 w-4 text-sem-valid" />
                  Importación completada: {masterUploadResult.createdUsers} usuario(s) completos
                  {isAdmin && masterUploadResult.createdManagers > 0
                    ? ` y ${masterUploadResult.createdManagers} organizador(es)`
                    : ''}{' '}
                  creados
                  {masterUploadResult.updated > 0
                    ? ` · ${masterUploadResult.updated} actualizado(s)`
                    : ''}
                  {masterUploadResult.skipped.length > 0
                    ? ` · ${masterUploadResult.skipped.length} omitido(s)`
                    : ''}
                  {masterUploadResult.errors.length > 0
                    ? ` · ${masterUploadResult.errors.length} error(es)`
                    : ''}
                </p>
                {masterUploadResult.credentials.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const txt = masterUploadResult.credentials
                        .map(
                          (c) =>
                            `[${c.tipo}] ${c.displayName ? `${c.displayName} — ` : ''}${c.identifier} | Clave: ${c.password}`
                        )
                        .join('\n');
                      navigator.clipboard?.writeText(txt).catch(() => {});
                      setCopiedBulkCreds(true);
                      setTimeout(() => setCopiedBulkCreds(false), 2000);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-bold text-on-brand hover:bg-brand-hover"
                  >
                    {copiedBulkCreds ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Credenciales copiadas
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar credenciales ({masterUploadResult.credentials.length})
                      </>
                    )}
                  </button>
                )}
              </div>

              {masterUploadResult.credentials.length > 0 && (
                <div className="max-h-48 overflow-y-auto rounded-lg border border-line bg-bg">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-line bg-surface font-bold text-muted uppercase">
                        <th className="px-3 py-2">Tipo</th>
                        <th className="px-3 py-2">Nombre</th>
                        <th className="px-3 py-2">Usuario / Correo</th>
                        <th className="px-3 py-2">Contraseña</th>
                        <th className="px-3 py-2">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {masterUploadResult.credentials.map((c, idx) => (
                        <tr key={`${c.tipo}-${c.identifier}-${idx}`}>
                          <td className="px-3 py-1.5 font-bold text-brand-accent">{c.tipo}</td>
                          <td className="px-3 py-1.5 text-muted">{c.displayName || '—'}</td>
                          <td className="px-3 py-1.5 font-mono text-ink">{c.identifier}</td>
                          <td className="px-3 py-1.5 font-mono font-bold text-ink">
                            {c.password}
                            {c.autoGenerated && (
                              <span className="ml-1.5 rounded bg-brand-soft px-1.5 py-0.5 text-[10px] text-brand-accent">
                                auto
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-1.5 text-sem-valid">
                            {c.action === 'updated' ? 'Actualizado' : 'Creado'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {masterUploadResult.skipped.length > 0 && (
                <div className="rounded-lg border border-sem-warn/35 bg-bg p-3">
                  <p className="font-bold text-sem-warn">
                    Omitidos ({masterUploadResult.skipped.length}):
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted">
                    {masterUploadResult.skipped.map((s, i) => (
                      <li key={i}>
                        Fila {s.row} (<code className="font-mono text-ink">{s.identifier}</code>):{' '}
                        {s.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {masterUploadResult.errors.length > 0 && (
                <div className="rounded-lg border border-sem-invalid/35 bg-bg p-3">
                  <p className="font-bold text-sem-invalid">
                    Errores ({masterUploadResult.errors.length}):
                  </p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted">
                    {masterUploadResult.errors.map((errItem, i) => (
                      <li key={i}>
                        Fila {errItem.row} (
                        <code className="font-mono text-ink">{errItem.identifier || 'vacío'}</code>
                        ): {errItem.reason}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      </main>

      <LegalFooter onOpenLegal={onOpenLegal} />

      {/* Modal de configuración de Modo Standby (SOLO ADMIN) */}
      {isAdmin && showStandbyModal && standbyConfig && (
        <StandbyModal
          initialSettings={standbyConfig}
          adminUsername={managerAccount?.username || 'admin'}
          managers={managersList}
          registeredUsers={registeredUsers}
          onSaved={(updated) => {
            setStandbyConfig(updated);
            onStandbyChanged?.({
              enabled: updated.enabled,
              message: updated.message,
              disabled_features: updated.disabled_features,
              isExempt: true,
            });
            setShowStandbyModal(false);
            setAdminCredsNotice(
              updated.enabled
                ? 'Modo Standby activado correctamente. Tu cuenta maestra y los usuarios excluidos mantienen acceso.'
                : 'Modo Standby desactivado. La aplicación vuelve a estar disponible con normalidad.'
            );
          }}
          onClose={() => setShowStandbyModal(false)}
        />
      )}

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

      {/* Modal para reasignar propietario de un evento (SOLO ADMIN) */}
      {isAdmin && reassignTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Reasignar propietario del evento"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="rounded-xl bg-brand-soft p-2.5 text-brand-accent">
                  <ArrowLeftRight className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-ink">Reasignar propietario</h3>
                  <p className="text-xs text-muted">Evento: {reassignTarget.titulo}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReassignTarget(null)}
                className="rounded-lg p-1 text-muted hover:bg-brand-soft hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-muted">
              Transfiere este evento a otro organizador o devuélvelo al administrador principal sin
              perder asistentes ni escaneos. El nuevo organizador aparecerá automáticamente en las
              entradas y en su panel.
            </p>

            <form onSubmit={handleConfirmReassign} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted">
                  Nuevo propietario del evento
                </label>
                <select
                  value={reassignOwnerId}
                  onChange={(e) => setReassignOwnerId(e.target.value)}
                  className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm font-semibold text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                >
                  <option value="">
                    Administrador principal (@{managerAccount?.username || 'admin'})
                  </option>
                  {managersList.map((m) => (
                    <option key={m.id} value={String(m.id)}>
                      @{m.username} · {m.display_name} ({m.events_count}/
                      {m.max_events > 0 ? m.max_events : '∞'} ev.)
                      {!m.active ? ' [Revocado]' : ''}
                    </option>
                  ))}
                </select>
              </div>

              {reassignError && (
                <div className="flex items-start gap-2 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-3 py-2 text-xs font-semibold text-sem-invalid">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{reassignError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={reassigning}
                  onClick={() => setReassignTarget(null)}
                  className="rounded-xl border border-line bg-bg px-4 py-2 text-sm font-semibold text-ink hover:bg-brand-soft"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={reassigning}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-bold text-on-brand hover:bg-brand-hover disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {reassigning ? 'Transfiriendo...' : 'Guardar propietario'}
                </button>
              </div>
            </form>
          </div>
        </div>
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
      {userReportTarget && (
        <ActivityReportModal
          kind="user"
          targetId={userReportTarget.id}
          targetLabel={userReportTarget.email}
          onClose={() => setUserReportTarget(null)}
        />
      )}
    </div>
  );
};
