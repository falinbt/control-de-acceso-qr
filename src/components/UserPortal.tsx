import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LogOut,
  Calendar,
  CalendarPlus,
  MapPin,
  Navigation,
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
  Search,
  Copy,
  Check,
  Share2,
  ChevronLeft,
  ChevronRight,
  User,
  Lock,
  Eye,
  EyeOff,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  BadgeCheck,
  QrCode,
  Barcode,
} from 'lucide-react';
import {
  changeUserPassword,
  deleteUserAccount,
  fetchAppleWalletPass,
  fetchGoogleWalletPass,
  fetchUserTickets,
  resendUserVerification,
  UnauthorizedError,
  updateUserProfile,
  verifyUserWithTicketCode,
} from '../api';
import type { LegalPageId, UserTicket, UserTicketsResponse, WalletPassResponse } from '../types';
import type { ThemePreference } from '../utils/theme';
import { generateTicketCodeDataUrl } from '../utils/qr';
import { BrandLogo, DEFAULT_LOGO_URL } from './BrandLogo';
import { ThemeToggle } from './ThemeToggle';
import { LegalFooter } from './LegalFooter';
import { WalletPassModal } from './WalletPassModal';

interface UserPortalProps {
  userEmail: string;
  logoUrl?: string;
  themePreference: ThemePreference;
  onThemeChange: (next: ThemePreference) => void;
  onLogout: () => void;
  onUnauthorized: () => void;
  onOpenLegal: (page: LegalPageId) => void;
}

type PortalTab = 'tickets' | 'account';
type TicketFilter = 'all' | 'active' | 'used' | 'expired';

function computeDaysUntil(isoDate: string, todayIso: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate) || !/^\d{4}-\d{2}-\d{2}$/.test(todayIso)) {
    return null;
  }
  const a = new Date(`${todayIso}T00:00:00Z`).getTime();
  const b = new Date(`${isoDate}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86_400_000);
}

function escapeIcsText(raw: string): string {
  return String(raw || '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function downloadTicketCalendarIcs(ticket: UserTicket) {
  const iso = ticket.event.resolved_date || ticket.event.event_date;
  const fallbackDate = new Date();
  const ymd = /^\d{4}-\d{2}-\d{2}$/.test(iso)
    ? iso.replace(/-/g, '')
    : `${fallbackDate.getFullYear()}${String(fallbackDate.getMonth() + 1).padStart(2, '0')}${String(
        fallbackDate.getDate()
      ).padStart(2, '0')}`;

  // Día siguiente para evento de día completo (estándar RFC 5545)
  const startDate = new Date(
    Number(ymd.slice(0, 4)),
    Number(ymd.slice(4, 6)) - 1,
    Number(ymd.slice(6, 8))
  );
  const nextDate = new Date(startDate.getTime() + 86_400_000);
  const nextYmd = `${nextDate.getFullYear()}${String(nextDate.getMonth() + 1).padStart(2, '0')}${String(
    nextDate.getDate()
  ).padStart(2, '0')}`;

  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const descParts = [
    `Asistente: ${ticket.nombre} ${ticket.apellidos}`.trim(),
    `Tipo de entrada: ${ticket.tipo_entrada}`,
    `Código de entrada: ${ticket.codigo_unico}`,
  ];
  if (ticket.time_window && (ticket.time_window.hora_inicio || ticket.time_window.hora_limite)) {
    descParts.push(
      `Horario permitido: ${ticket.time_window.hora_inicio || '00:00'} - ${
        ticket.time_window.hora_limite || '23:59'
      }`
    );
  }
  if (ticket.event.organizer_username) {
    descParts.push(`Organiza: @${ticket.event.organizer_username}`);
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Control de Acceso QR//Entradas//ES',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:ticket-${ticket.id}-${ticket.codigo_unico}@control-acceso-qr`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART;VALUE=DATE:${ymd}`,
    `DTEND;VALUE=DATE:${nextYmd}`,
    `SUMMARY:${escapeIcsText(ticket.event.titulo)}`,
    ticket.event.ubicacion ? `LOCATION:${escapeIcsText(ticket.event.ubicacion)}` : '',
    `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${ticket.event.slug}_${ticket.codigo_unico}.ics`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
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
  const [activeTab, setActiveTab] = useState<PortalTab>('tickets');
  const [data, setData] = useState<UserTicketsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [copiedCodeId, setCopiedCodeId] = useState<number | null>(null);
  const [sharedTicketId, setSharedTicketId] = useState<number | null>(null);
  const [showTips, setShowTips] = useState(false);

  // Apple Wallet y Google Wallet
  const [walletLoadingKey, setWalletLoadingKey] = useState<string | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [walletModal, setWalletModal] = useState<{
    ticket: UserTicket;
    passData: WalletPassResponse;
  } | null>(null);

  // Buscador y filtros rápidos
  const [searchQuery, setSearchQuery] = useState('');
  const [ticketFilter, setTicketFilter] = useState<TicketFilter>('all');

  // Vista ampliada + carrusel entre entradas
  const [zoomTicketId, setZoomTicketId] = useState<number | null>(null);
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

  // Perfil del usuario (nombre visible)
  const [profileName, setProfileName] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Cambio de contraseña del usuario
  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [changingPass, setChangingPass] = useState(false);
  const [passNotice, setPassNotice] = useState<{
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
      setProfileName(res.displayName || '');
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

  const allTickets = useMemo(() => {
    if (!data) return [];
    return [...data.upcoming, ...data.expired];
  }, [data]);

  const zoomableTickets = useMemo(
    () => allTickets.filter((t) => !t.revoked),
    [allTickets]
  );

  const zoomIndex = useMemo(() => {
    if (zoomTicketId === null) return -1;
    return zoomableTickets.findIndex((t) => t.id === zoomTicketId);
  }, [zoomTicketId, zoomableTickets]);

  const zoomTicket = zoomIndex >= 0 ? zoomableTickets[zoomIndex] : null;

  // Próximo evento destacado (primera entrada activa pendiente)
  const nextHighlightTicket = useMemo(() => {
    if (!data || !data.emailVerified) return null;
    return data.upcoming[0] || null;
  }, [data]);

  const sameEventHighlightCount = useMemo(() => {
    if (!data || !nextHighlightTicket) return 0;
    return data.upcoming.filter((t) => t.event_id === nextHighlightTicket.event_id).length;
  }, [data, nextHighlightTicket]);

  const activeCount = useMemo(() => (data ? data.upcoming.length : 0), [data]);

  // Filtrado por texto y estado
  const filterMatches = useCallback(
    (ticket: UserTicket) => {
      const isUsed = ticket.ha_entrado === 'SÍ';
      const isPureExpired = ticket.is_expired && !isUsed;
      const isActive = !ticket.revoked && !isUsed && !ticket.is_expired;

      if (ticketFilter === 'active' && !isActive) return false;
      if (ticketFilter === 'used' && !isUsed) return false;
      if (ticketFilter === 'expired' && !isPureExpired && !ticket.revoked) return false;

      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      const haystack = [
        ticket.event.titulo,
        ticket.event.ubicacion,
        ticket.event.fecha,
        ticket.event.organizer_username,
        ticket.nombre,
        ticket.apellidos,
        ticket.tipo_entrada,
        ticket.codigo_unico,
        ...(ticket.etiquetas || []),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    },
    [ticketFilter, searchQuery]
  );

  const filteredUpcoming = useMemo(
    () => (data ? data.upcoming.filter(filterMatches) : []),
    [data, filterMatches]
  );
  const filteredExpired = useMemo(
    () => (data ? data.expired.filter(filterMatches) : []),
    [data, filterMatches]
  );

  // Mitigación web contra capturas de pantalla + atajos de teclado en vista ampliada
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
      if (zoomTicketId !== null) {
        if (e.key === 'Escape') {
          setZoomTicketId(null);
          return;
        }
        if (e.key === 'ArrowRight' && zoomableTickets.length > 1) {
          e.preventDefault();
          const idx = zoomableTickets.findIndex((t) => t.id === zoomTicketId);
          if (idx >= 0) {
            setZoomTicketId(zoomableTickets[(idx + 1) % zoomableTickets.length].id);
          }
          return;
        }
        if (e.key === 'ArrowLeft' && zoomableTickets.length > 1) {
          e.preventDefault();
          const idx = zoomableTickets.findIndex((t) => t.id === zoomTicketId);
          if (idx >= 0) {
            setZoomTicketId(
              zoomableTickets[(idx - 1 + zoomableTickets.length) % zoomableTickets.length].id
            );
          }
          return;
        }
      }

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
  }, [zoomTicketId, zoomableTickets]);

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

  // Generar códigos QR o códigos de barras
  useEffect(() => {
    if (!data || !data.emailVerified) {
      setQrMap({});
      return;
    }
    let cancelled = false;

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
  }, [data, allTickets, logoUrl]);

  // Screen Wake Lock API al ampliar el pase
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
        if (!released) setWakeLockActive(true);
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

  function handleCopyCode(ticket: UserTicket) {
    navigator.clipboard?.writeText(ticket.codigo_unico).catch(() => {});
    setCopiedCodeId(ticket.id);
    window.setTimeout(() => {
      setCopiedCodeId((prev) => (prev === ticket.id ? null : prev));
    }, 1800);
  }

  async function handleShareTicket(ticket: UserTicket) {
    const lines = [
      `Entrada para ${ticket.event.titulo}`,
      ticket.event.fecha || ticket.event.resolved_date
        ? `Fecha: ${ticket.event.fecha || ticket.event.resolved_date}`
        : '',
      ticket.event.ubicacion ? `Lugar: ${ticket.event.ubicacion}` : '',
      `Asistente: ${ticket.nombre} ${ticket.apellidos}`.trim(),
      `Tipo: ${ticket.tipo_entrada}`,
      `Código: ${ticket.codigo_unico}`,
    ].filter(Boolean);
    const shareText = lines.join('\n');

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Entrada · ${ticket.event.titulo}`,
          text: shareText,
        });
        return;
      } catch {
        // Usuario canceló o falló: continuamos con copia al portapapeles
      }
    }

    navigator.clipboard?.writeText(shareText).catch(() => {});
    setSharedTicketId(ticket.id);
    window.setTimeout(() => {
      setSharedTicketId((prev) => (prev === ticket.id ? null : prev));
    }, 2000);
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

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setProfileNotice(null);
    try {
      const res = await updateUserProfile(profileName);
      setData((prev) => (prev ? { ...prev, displayName: res.displayName } : prev));
      setProfileNotice({ type: 'success', message: res.message });
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onUnauthorized();
        return;
      }
      setProfileNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo guardar tu nombre.',
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPassNotice(null);
    if (newPass.length < 6) {
      setPassNotice({
        type: 'error',
        message: 'La nueva contraseña debe tener al menos 6 caracteres.',
      });
      return;
    }
    if (newPass !== confirmPass) {
      setPassNotice({
        type: 'error',
        message: 'Las contraseñas nuevas no coinciden.',
      });
      return;
    }
    setChangingPass(true);
    try {
      const res = await changeUserPassword(currPass, newPass);
      setCurrPass('');
      setNewPass('');
      setConfirmPass('');
      setPassNotice({ type: 'success', message: res.message });
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onUnauthorized();
        return;
      }
      setPassNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo cambiar la contraseña.',
      });
    } finally {
      setChangingPass(false);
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

  async function handleOpenWallet(ticket: UserTicket, platform: 'apple' | 'google') {
    const key = `${ticket.id}:${platform}`;
    setWalletLoadingKey(key);
    setWalletError(null);
    try {
      const res =
        platform === 'apple'
          ? await fetchAppleWalletPass(ticket.id)
          : await fetchGoogleWalletPass(ticket.id);

      if (platform === 'apple' && res.configured && res.downloadUrl) {
        // En iOS/macOS con certificados oficiales firmados, lanza directamente el .pkpass nativo
        window.location.href = res.downloadUrl;
        return;
      }
      if (platform === 'google' && res.configured && res.saveUrl) {
        window.open(res.saveUrl, '_blank', 'noopener,noreferrer');
        return;
      }

      setWalletModal({ ticket, passData: res });
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onUnauthorized();
        return;
      }
      setWalletError(
        err instanceof Error
          ? err.message
          : `No se pudo abrir el pase para ${platform === 'apple' ? 'Apple Wallet' : 'Google Wallet'}.`
      );
    } finally {
      setWalletLoadingKey(null);
    }
  }

  function renderTicketCard(ticket: UserTicket) {
    const entered = ticket.ha_entrado === 'SÍ';
    const revoked = Boolean(ticket.revoked);
    const isArchived = entered || ticket.is_expired || revoked;
    const isActive = !isArchived;
    const isBarcode = ticket.event.code_format === 'barcode';
    const qrSrc = qrMap[`${ticket.id}:${ticket.codigo_unico}`];
    const ticketLogo = ticket.event.logo_url || logoUrl || DEFAULT_LOGO_URL;
    const daysUntil = data ? computeDaysUntil(ticket.event.resolved_date, data.today) : null;
    const mapsUrl = ticket.event.ubicacion
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ticket.event.ubicacion)}`
      : null;

    return (
      <article
        key={ticket.id}
        onContextMenu={(e) => e.preventDefault()}
        className={`anti-screenshot-pass flex flex-col overflow-hidden rounded-2xl border bg-surface transition select-none ${
          revoked
            ? 'border-sem-invalid/50 opacity-80'
            : isArchived
              ? 'border-line opacity-85'
              : ticket.is_today
                ? 'border-brand-accent ring-2 ring-brand-soft'
                : 'border-line hover:border-brand-accent'
        }`}
      >
        {/* Cabecera azul institucional (#003DA5) o gris archivada */}
        <div
          className={`flex items-start justify-between gap-3 px-5 py-4 text-on-brand ${
            revoked
              ? 'bg-sem-invalid'
              : isArchived
                ? 'bg-slate-600 dark:bg-slate-800'
                : 'bg-brand'
          }`}
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wider text-white/85 uppercase">
                {isBarcode ? (
                  <>
                    <Barcode className="h-3.5 w-3.5" />
                    Código de barras
                  </>
                ) : (
                  <>
                    <QrCode className="h-3.5 w-3.5" />
                    Entrada QR
                  </>
                )}
              </span>
              {isActive && ticket.is_today && (
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#003DA5] uppercase">
                  HOY
                </span>
              )}
              {isActive && !ticket.is_today && daysUntil !== null && daysUntil > 0 && (
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white">
                  {daysUntil === 1 ? 'Mañana' : `En ${daysUntil} días`}
                </span>
              )}
              {entered && !revoked && (
                <span className="rounded-full bg-[#16A34A] px-2.5 py-0.5 text-[11px] font-bold text-white uppercase">
                  USADA
                </span>
              )}
              {ticket.is_expired && !entered && !revoked && (
                <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white uppercase">
                  EXPIRADA
                </span>
              )}
              {revoked && (
                <span className="rounded-full bg-black/25 px-2.5 py-0.5 text-[11px] font-bold text-white uppercase">
                  ANULADA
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
                Usada · Ya accediste al recinto
              </>
            ) : ticket.is_expired ? (
              <>
                <Clock className="h-4 w-4 shrink-0" />
                Expirada (evento finalizado · archivada en Wallet)
              </>
            ) : (
              <>
                <Clock className="h-4 w-4 shrink-0" />
                Activa · Lista para acceder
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
              {(ticket.etiquetas || [])
                .filter(
                  (tag) => tag.toLowerCase() !== String(ticket.tipo_entrada || '').toLowerCase()
                )
                .map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex rounded-lg border border-line bg-bg px-2 py-0.5 text-[11px] font-bold text-ink"
                  >
                    {tag}
                  </span>
                ))}
              {ticket.time_window &&
                (ticket.time_window.hora_inicio || ticket.time_window.hora_limite) && (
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

            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <span className="font-mono text-xs text-muted">
                Código: <strong className="text-ink">{ticket.codigo_unico}</strong>
              </span>
              <button
                type="button"
                onClick={() => handleCopyCode(ticket)}
                title="Copiar código único"
                className="inline-flex items-center gap-1 rounded-md border border-line bg-bg px-2 py-0.5 text-[11px] font-bold text-muted transition hover:border-brand-accent hover:text-brand-accent"
              >
                {copiedCodeId === ticket.id ? (
                  <>
                    <Check className="h-3 w-3 text-sem-valid" />
                    <span className="text-sem-valid">Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copiar
                  </>
                )}
              </button>
            </div>

            {/* Utilidades rápidas del evento */}
            {!revoked && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 sm:justify-start">
                {!ticket.is_expired && (
                  <button
                    type="button"
                    onClick={() => downloadTicketCalendarIcs(ticket)}
                    className="inline-flex items-center gap-1 rounded-lg border border-line bg-bg px-2.5 py-1 text-[11px] font-semibold text-muted transition hover:border-brand-accent hover:text-ink"
                  >
                    <CalendarPlus className="h-3.5 w-3.5 text-brand-accent" />
                    Calendario
                  </button>
                )}
                {mapsUrl && (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-line bg-bg px-2.5 py-1 text-[11px] font-semibold text-muted transition hover:border-brand-accent hover:text-ink"
                  >
                    <Navigation className="h-3.5 w-3.5 text-brand-accent" />
                    Cómo llegar
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void handleShareTicket(ticket)}
                  className="inline-flex items-center gap-1 rounded-lg border border-line bg-bg px-2.5 py-1 text-[11px] font-semibold text-muted transition hover:border-brand-accent hover:text-ink"
                >
                  {sharedTicketId === ticket.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-sem-valid" />
                      <span className="text-sem-valid">Resumen copiado</span>
                    </>
                  ) : (
                    <>
                      <Share2 className="h-3.5 w-3.5 text-brand-accent" />
                      Compartir
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* QR o Código de barras siempre sobre lienzo blanco puro #FFFFFF */}
          <div className="flex shrink-0 flex-col items-center">
            {revoked ? (
              <div className="flex h-36 w-36 flex-col items-center justify-center rounded-xl border border-sem-invalid/40 bg-sem-invalid/10 p-3 text-center text-xs font-bold text-sem-invalid">
                <Ban className="mb-1.5 h-8 w-8" />
                Pase anulado
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setZoomTicketId(ticket.id)}
                title="Ampliar pase a pantalla completa para enseñar en puerta"
                className="group relative rounded-xl border border-line bg-white p-2 transition hover:border-brand-accent"
              >
                {qrSrc ? (
                  <img
                    src={qrSrc}
                    alt={`${isBarcode ? 'Código de barras' : 'QR'} ${ticket.codigo_unico}`}
                    draggable={false}
                    className={`${
                      isBarcode ? 'h-24 w-52 object-contain' : 'h-36 w-36 object-contain'
                    } transition duration-150 ${privacyShield ? 'blur-lg' : ''}`}
                  />
                ) : (
                  <div
                    className={`flex items-center justify-center bg-white text-xs text-slate-400 ${
                      isBarcode ? 'h-24 w-52' : 'h-36 w-36'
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

        {/* Botones oficiales de Apple Wallet y Google Wallet (solo entradas activas) */}
        {isActive && (
          <div className="border-t border-line bg-surface px-5 py-3">
            <div className="flex flex-wrap items-center justify-center gap-2.5 sm:justify-start">
              <button
                type="button"
                disabled={walletLoadingKey === `${ticket.id}:apple`}
                onClick={() => void handleOpenWallet(ticket, 'apple')}
                title="Añadir a Cartera de Apple (Apple Wallet)"
                className="inline-flex items-center justify-center rounded-xl transition hover:scale-[1.02] active:scale-[0.98] disabled:opacity-55"
              >
                <img
                  src="/badges/add-to-apple-wallet.png"
                  alt="Add to Apple Wallet"
                  draggable={false}
                  className="h-10 w-auto object-contain"
                />
              </button>

              <button
                type="button"
                disabled={walletLoadingKey === `${ticket.id}:google`}
                onClick={() => void handleOpenWallet(ticket, 'google')}
                title="Añadir a Google Wallet"
                className="inline-flex items-center justify-center rounded-full transition hover:scale-[1.02] active:scale-[0.98] disabled:opacity-55"
              >
                <img
                  src="/badges/add-to-google-wallet.png"
                  alt="Add to Google Wallet"
                  draggable={false}
                  className="h-10 w-auto object-contain"
                />
              </button>
            </div>
            {ticket.wallet_expires_label && (
              <p className="mt-1.5 text-center text-[11px] text-muted sm:text-left">
                Expira y se archiva automáticamente en Wallet el {ticket.wallet_expires_label} (al
                día siguiente del evento).
              </p>
            )}
          </div>
        )}

        {/* Botones de acción principales */}
        <div className="flex items-center gap-2 border-t border-line bg-bg px-5 py-3">
          <button
            type="button"
            disabled={revoked}
            onClick={() => setZoomTicketId(ticket.id)}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2.5 text-xs font-bold text-ink transition hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Maximize2 className="h-4 w-4 text-brand-accent" />
            {isBarcode ? 'Ampliar barras' : 'Ampliar QR'}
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

  const greetingName = data?.displayName?.trim();
  const highlightDays =
    nextHighlightTicket && data
      ? computeDaysUntil(nextHighlightTicket.event.resolved_date, data.today)
      : null;

  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      {/* Cabecera */}
      <header className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <BrandLogo src={logoUrl} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-base leading-tight font-bold tracking-tight text-ink sm:text-lg">
                  {greetingName ? `Hola, ${greetingName}` : 'Mis Entradas'}
                </h1>
                {data?.emailVerified && (
                  <span
                    title="Cuenta verificada"
                    className="hidden items-center gap-1 rounded-full bg-sem-valid/12 px-2 py-0.5 text-[10px] font-bold text-sem-valid sm:inline-flex"
                  >
                    <BadgeCheck className="h-3 w-3" />
                    Verificada
                  </span>
                )}
              </div>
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

        {/* Navegación del portal */}
        <div className="border-t border-line/70 bg-surface/60">
          <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2 sm:px-6">
            <button
              type="button"
              onClick={() => setActiveTab('tickets')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                activeTab === 'tickets'
                  ? 'bg-brand text-on-brand'
                  : 'text-muted hover:bg-brand-soft hover:text-ink'
              }`}
            >
              <Ticket className="h-4 w-4" />
              Mis Entradas
              {data && data.emailVerified && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    activeTab === 'tickets'
                      ? 'bg-white/20 text-white'
                      : 'bg-brand-soft text-brand-accent'
                  }`}
                >
                  {data.counts.total}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('account')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                activeTab === 'account'
                  ? 'bg-brand text-on-brand'
                  : 'text-muted hover:bg-brand-soft hover:text-ink'
              }`}
            >
              <User className="h-4 w-4" />
              Mi cuenta y seguridad
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-7 px-4 py-6 sm:px-6 sm:py-8">
        {error && (
          <div className="rounded-2xl border border-sem-invalid/30 bg-sem-invalid/10 p-4 text-sm font-medium text-sem-invalid">
            {error}
          </div>
        )}

        {walletError && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-sem-invalid/30 bg-sem-invalid/10 p-4 text-sm font-medium text-sem-invalid">
            <span>{walletError}</span>
            <button
              type="button"
              onClick={() => setWalletError(null)}
              className="rounded-lg px-2 py-1 text-xs font-bold hover:bg-sem-invalid/10"
            >
              Cerrar
            </button>
          </div>
        )}

        {activeTab === 'tickets' ? (
          loading && !data ? (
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
                    códigos conociendo solo tu correo{' '}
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
                entradas aparecerán aquí automáticamente.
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
                {/* TARJETA DESTACADA: TU PRÓXIMO EVENTO (1 toque para abrir pase en puerta) */}
                {nextHighlightTicket && (
                  <section className="overflow-hidden rounded-3xl border border-brand/25 bg-brand p-5 text-on-brand shadow-sm sm:p-6">
                    <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-extrabold text-[#003DA5] uppercase">
                            <Sparkles className="h-3.5 w-3.5" />
                            {nextHighlightTicket.is_today
                              ? '¡Tu evento es HOY!'
                              : highlightDays === 1
                                ? 'Tu próximo evento · Mañana'
                                : highlightDays !== null && highlightDays > 1
                                  ? `Tu próximo evento · En ${highlightDays} días`
                                  : 'Tu próxima entrada'}
                          </span>
                          {sameEventHighlightCount > 1 && (
                            <span className="rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-bold text-white">
                              Tienes {sameEventHighlightCount} entradas para este evento
                            </span>
                          )}
                        </div>

                        <h2 className="text-2xl leading-tight font-bold text-white">
                          {nextHighlightTicket.event.titulo}
                        </h2>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/90">
                          {(nextHighlightTicket.event.fecha ||
                            nextHighlightTicket.event.resolved_date) && (
                            <span className="inline-flex items-center gap-1.5">
                              <Calendar className="h-4 w-4" />
                              {nextHighlightTicket.event.fecha ||
                                nextHighlightTicket.event.resolved_date}
                            </span>
                          )}
                          {nextHighlightTicket.event.ubicacion && (
                            <span className="inline-flex items-center gap-1.5">
                              <MapPin className="h-4 w-4" />
                              {nextHighlightTicket.event.ubicacion}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1.5 font-mono">
                            <Ticket className="h-4 w-4" />
                            {nextHighlightTicket.codigo_unico}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-col gap-2 sm:items-end">
                        <button
                          type="button"
                          onClick={() => setZoomTicketId(nextHighlightTicket.id)}
                          className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-extrabold text-[#003DA5] shadow-sm transition hover:bg-[#EAF1FB] active:scale-[0.99]"
                        >
                          <Maximize2 className="h-4 w-4" />
                          Mostrar pase en puerta
                        </button>
                        <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-end">
                          <button
                            type="button"
                            disabled={walletLoadingKey === `${nextHighlightTicket.id}:apple`}
                            onClick={() => void handleOpenWallet(nextHighlightTicket, 'apple')}
                            className="inline-flex items-center rounded-xl transition hover:scale-[1.03] active:scale-[0.98] disabled:opacity-55"
                          >
                            <img
                              src="/badges/add-to-apple-wallet.png"
                              alt="Add to Apple Wallet"
                              draggable={false}
                              className="h-9 w-auto object-contain"
                            />
                          </button>
                          <button
                            type="button"
                            disabled={walletLoadingKey === `${nextHighlightTicket.id}:google`}
                            onClick={() => void handleOpenWallet(nextHighlightTicket, 'google')}
                            className="inline-flex items-center rounded-full transition hover:scale-[1.03] active:scale-[0.98] disabled:opacity-55"
                          >
                            <img
                              src="/badges/add-to-google-wallet.png"
                              alt="Add to Google Wallet"
                              draggable={false}
                              className="h-9 w-auto object-contain"
                            />
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-end">
                          <button
                            type="button"
                            onClick={() => downloadTicketCalendarIcs(nextHighlightTicket)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/25"
                          >
                            <CalendarPlus className="h-3.5 w-3.5" />
                            Calendario
                          </button>
                          {nextHighlightTicket.event.ubicacion && (
                            <a
                              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                                nextHighlightTicket.event.ubicacion
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/25"
                            >
                              <Navigation className="h-3.5 w-3.5" />
                              Cómo llegar
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  </section>
                )}

                {/* Contadores interactivos */}
                <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <button
                    type="button"
                    onClick={() => setTicketFilter('all')}
                    className={`rounded-2xl border p-4 text-center transition ${
                      ticketFilter === 'all'
                        ? 'border-brand-accent bg-brand-soft/60'
                        : 'border-line bg-surface hover:border-brand-accent'
                    }`}
                  >
                    <p className="text-xs font-semibold text-muted">Total</p>
                    <p className="mt-1 text-2xl font-bold text-ink sm:text-3xl">
                      {data.counts.total}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTicketFilter('active')}
                    className={`rounded-2xl border p-4 text-center transition ${
                      ticketFilter === 'active'
                        ? 'border-brand-accent bg-brand-soft/60'
                        : 'border-line bg-surface hover:border-brand-accent'
                    }`}
                  >
                    <p className="text-xs font-semibold text-brand-accent">Activas</p>
                    <p className="mt-1 text-2xl font-bold text-brand-accent sm:text-3xl">
                      {activeCount}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTicketFilter('used')}
                    className={`rounded-2xl border p-4 text-center transition ${
                      ticketFilter === 'used'
                        ? 'border-sem-valid bg-sem-valid/10'
                        : 'border-line bg-surface hover:border-sem-valid'
                    }`}
                  >
                    <p className="text-xs font-semibold text-sem-valid">Usadas</p>
                    <p className="mt-1 text-2xl font-bold text-sem-valid sm:text-3xl">
                      {data.counts.entered}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTicketFilter('expired')}
                    className={`rounded-2xl border p-4 text-center transition ${
                      ticketFilter === 'expired'
                        ? 'border-brand-accent bg-brand-soft/60'
                        : 'border-line bg-surface hover:border-brand-accent'
                    }`}
                  >
                    <p className="text-xs font-semibold text-muted">Expiradas</p>
                    <p className="mt-1 text-2xl font-bold text-muted sm:text-3xl">
                      {data.counts.expired}
                    </p>
                  </button>
                </section>

                {/* Buscador y filtros rápidos */}
                <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Buscar por evento, lugar, nombre o código..."
                      className="w-full rounded-xl border border-line bg-bg py-2 pr-9 pl-10 text-sm text-ink placeholder:text-muted focus:border-brand-accent focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Limpiar búsqueda"
                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-muted hover:text-ink"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'Todas' },
                        { id: 'active', label: 'Activas' },
                        { id: 'used', label: 'Usadas' },
                        { id: 'expired', label: 'Expiradas' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTicketFilter(opt.id)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                          ticketFilter === opt.id
                            ? 'bg-brand text-on-brand'
                            : 'border border-line bg-bg text-muted hover:bg-brand-soft hover:text-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </section>

                {/* Sin resultados tras filtrar */}
                {filteredUpcoming.length === 0 && filteredExpired.length === 0 ? (
                  <div className="rounded-2xl border border-line bg-surface px-5 py-10 text-center">
                    <p className="text-sm font-semibold text-ink">
                      No hay entradas que coincidan con tu búsqueda o filtro actual.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setTicketFilter('all');
                      }}
                      className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-xs font-bold text-on-brand hover:bg-brand-hover"
                    >
                      Ver todas mis entradas
                    </button>
                  </div>
                ) : (
                  <>
                    {/* SECCIÓN 1: PRÓXIMAS ENTRADAS ACTIVAS */}
                    {ticketFilter !== 'expired' && ticketFilter !== 'used' && (
                      <section className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h2 className="flex items-center gap-2 text-xl font-bold text-ink">
                            <Sparkles className="h-5 w-5 text-brand-accent" />
                            Próximas entradas activas ({filteredUpcoming.length})
                          </h2>
                          <span className="text-xs text-muted">
                            Ordenadas de la más cercana a la más lejana
                          </span>
                        </div>

                        {filteredUpcoming.length === 0 ? (
                          <div className="rounded-2xl border border-line bg-surface px-5 py-8 text-center text-sm text-muted">
                            No tienes entradas activas pendientes en este momento.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                            {filteredUpcoming.map(renderTicketCard)}
                          </div>
                        )}
                      </section>
                    )}

                    {/* SECCIÓN 2 (AL FINAL): ENTRADAS USADAS Y EXPIRADAS */}
                    {ticketFilter !== 'active' && (
                      <section className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-6">
                          <h2 className="flex items-center gap-2 text-xl font-bold text-muted">
                            <History className="h-5 w-5" />
                            Entradas usadas y expiradas ({filteredExpired.length})
                          </h2>
                          <span className="text-xs text-muted">
                            Se mueven aquí automáticamente al escanearse o al día siguiente del evento
                          </span>
                        </div>

                        {filteredExpired.length === 0 ? (
                          <div className="rounded-2xl border border-line bg-surface px-5 py-8 text-center text-sm text-muted">
                            No tienes entradas usadas ni expiradas todavía.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                            {filteredExpired.map(renderTicketCard)}
                          </div>
                        )}
                      </section>
                    )}
                  </>
                )}

                {/* Consejos útiles para el día del evento (plegable) */}
                <section className="rounded-2xl border border-line bg-surface">
                  <button
                    type="button"
                    onClick={() => setShowTips((v) => !v)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
                  >
                    <span className="flex items-center gap-2 text-sm font-bold text-ink">
                      <HelpCircle className="h-4 w-4 text-brand-accent" />
                      Consejos rápidos para el acceso en puerta
                    </span>
                    {showTips ? (
                      <ChevronUp className="h-4 w-4 text-muted" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-muted" />
                    )}
                  </button>
                  {showTips && (
                    <div className="grid grid-cols-1 gap-3 border-t border-line px-5 py-4 text-xs text-muted sm:grid-cols-3">
                      <div className="rounded-xl border border-line bg-bg p-3.5">
                        <p className="font-bold text-ink">1. Pulsa «Ampliar» al llegar</p>
                        <p className="mt-1 leading-relaxed">
                          La pantalla se pondrá en blanco de alto contraste y se mantendrá encendida
                          para que el lector valide tu entrada al instante.
                        </p>
                      </div>
                      <div className="rounded-xl border border-line bg-bg p-3.5">
                        <p className="font-bold text-ink">2. ¿Poca cobertura en el recinto?</p>
                        <p className="mt-1 leading-relaxed">
                          Pulsa <strong>Descargar PNG</strong> antes de salir de casa para guardar
                          tu entrada en la galería y tenerla siempre a mano.
                        </p>
                      </div>
                      <div className="rounded-xl border border-line bg-bg p-3.5">
                        <p className="font-bold text-ink">3. Varias entradas juntas</p>
                        <p className="mt-1 leading-relaxed">
                          Si llevas entradas para familiares o acompañantes, usa las flechas{' '}
                          <strong>Anterior / Siguiente</strong> dentro de la vista ampliada para
                          enseñarlas seguidas sin salir.
                        </p>
                      </div>
                    </div>
                  )}
                </section>
              </>
            )
          )
        ) : (
          /* PESTAÑA 2: MI CUENTA, SEGURIDAD Y RGPD */
          <div className="space-y-6">
            {/* Tarjeta de perfil */}
            <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                    <User className="h-5 w-5 text-brand-accent" />
                    Datos de tu perfil
                  </h2>
                  <p className="mt-1 text-xs text-muted">
                    Personaliza tu nombre visible en el portal. Tus entradas siguen vinculadas
                    automáticamente a tu correo{' '}
                    <strong className="font-mono text-ink">{userEmail}</strong>.
                  </p>
                </div>
                {data?.emailVerified && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-sem-valid/12 px-3 py-1 text-xs font-bold text-sem-valid">
                    <BadgeCheck className="h-4 w-4" />
                    Correo verificado
                  </span>
                )}
              </div>

              <form onSubmit={handleSaveProfile} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-muted">
                    Correo electrónico de la cuenta
                  </label>
                  <input
                    type="email"
                    value={userEmail}
                    disabled
                    className="w-full cursor-not-allowed rounded-xl border border-line bg-bg/60 px-3.5 py-2.5 font-mono text-sm text-muted"
                  />
                </div>
                <div>
                  <label
                    htmlFor="user-display-name"
                    className="mb-1 block text-xs font-bold text-ink"
                  >
                    Tu nombre visible (opcional)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="user-display-name"
                      type="text"
                      maxLength={80}
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      placeholder="Ej. Ana García"
                      className="flex-1 rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm font-medium text-ink focus:border-brand-accent focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="rounded-xl bg-brand px-4 py-2.5 text-xs font-bold text-on-brand transition hover:bg-brand-hover disabled:opacity-50"
                    >
                      {savingProfile ? 'Guardando...' : 'Guardar'}
                    </button>
                  </div>
                </div>
              </form>

              {profileNotice && (
                <div
                  className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                    profileNotice.type === 'success'
                      ? 'border-sem-valid/30 bg-sem-valid/10 text-sem-valid'
                      : 'border-sem-invalid/30 bg-sem-invalid/10 text-sem-invalid'
                  }`}
                >
                  {profileNotice.message}
                </div>
              )}
            </section>

            {/* Cambio de contraseña */}
            <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                    <Lock className="h-5 w-5 text-brand-accent" />
                    Cambiar mi contraseña
                  </h2>
                  <p className="mt-1 text-xs text-muted">
                    Si el organizador te dio una contraseña inicial, te recomendamos cambiarla aquí
                    por una propia que solo conozcas tú.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPasswords((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl border border-line bg-bg px-3 py-1.5 text-xs font-bold text-muted hover:text-ink"
                >
                  {showPasswords ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      Ocultar
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      Ver claves
                    </>
                  )}
                </button>
              </div>

              <form onSubmit={handleChangePassword} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="user-curr-pass"
                    className="mb-1 block text-xs font-bold text-ink"
                  >
                    Contraseña actual
                  </label>
                  <input
                    id="user-curr-pass"
                    type={showPasswords ? 'text' : 'password'}
                    required
                    value={currPass}
                    onChange={(e) => setCurrPass(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink focus:border-brand-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="user-new-pass"
                    className="mb-1 block text-xs font-bold text-ink"
                  >
                    Nueva contraseña (mín. 6)
                  </label>
                  <input
                    id="user-new-pass"
                    type={showPasswords ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink focus:border-brand-accent focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="user-confirm-pass"
                    className="mb-1 block text-xs font-bold text-ink"
                  >
                    Repite la nueva contraseña
                  </label>
                  <input
                    id="user-confirm-pass"
                    type={showPasswords ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPass}
                    onChange={(e) => setConfirmPass(e.target.value)}
                    placeholder="Repite tu clave"
                    className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink focus:border-brand-accent focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-3 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-muted">
                    Tu sesión seguirá abierta tras actualizar la contraseña.
                  </span>
                  <button
                    type="submit"
                    disabled={changingPass || !currPass || !newPass || !confirmPass}
                    className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-xs font-bold text-on-brand transition hover:bg-brand-hover disabled:opacity-45"
                  >
                    <KeyRound className="h-4 w-4" />
                    {changingPass ? 'Actualizando...' : 'Actualizar contraseña'}
                  </button>
                </div>
              </form>

              {passNotice && (
                <div
                  className={`mt-4 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                    passNotice.type === 'success'
                      ? 'border-sem-valid/30 bg-sem-valid/10 text-sem-valid'
                      : 'border-sem-invalid/30 bg-sem-invalid/10 text-sem-invalid'
                  }`}
                >
                  {passNotice.message}
                </div>
              )}
            </section>

            {/* Privacidad y derechos RGPD */}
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
          </div>
        )}
      </main>

      <LegalFooter onOpenLegal={onOpenLegal} />

      {/* MODAL REALISTA DE APPLE WALLET / GOOGLE WALLET */}
      {walletModal && (
        <WalletPassModal
          ticket={walletModal.ticket}
          passData={walletModal.passData}
          qrSrc={qrMap[`${walletModal.ticket.id}:${walletModal.ticket.codigo_unico}`]}
          logoUrl={logoUrl}
          onClose={() => setWalletModal(null)}
          onOpenFullscreen={() => setZoomTicketId(walletModal.ticket.id)}
          onDownloadPng={() => void handleDownloadPng(walletModal.ticket)}
        />
      )}

      {/* VISTA AMPLIADA DE ALTA LUMINANCIA A PANTALLA COMPLETA + CARRUSEL DE PASES */}
      {zoomTicket && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pase ampliado"
          onContextMenu={(e) => e.preventDefault()}
          className="anti-screenshot-pass fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#FFFFFF] p-5 text-[#0B1F44] select-none sm:p-8"
        >
          {/* Cabecera del pase a pantalla completa */}
          <div className="flex w-full max-w-md items-center justify-between gap-2">
            <BrandLogo
              src={zoomTicket.event.logo_url || logoUrl || DEFAULT_LOGO_URL}
              size="sm"
              surface="light"
            />

            {zoomableTickets.length > 1 && (
              <div className="inline-flex items-center gap-1 rounded-xl border border-[#DCE4F2] bg-[#F7F9FC] px-2 py-1 text-xs font-bold text-[#0B1F44]">
                <button
                  type="button"
                  aria-label="Entrada anterior"
                  onClick={() =>
                    setZoomTicketId(
                      zoomableTickets[
                        (zoomIndex - 1 + zoomableTickets.length) % zoomableTickets.length
                      ].id
                    )
                  }
                  className="rounded-lg p-1 hover:bg-[#EAF1FB]"
                >
                  <ChevronLeft className="h-4 w-4 text-[#003DA5]" />
                </button>
                <span className="px-1.5 font-mono text-[11px]">
                  {zoomIndex + 1} / {zoomableTickets.length}
                </span>
                <button
                  type="button"
                  aria-label="Siguiente entrada"
                  onClick={() =>
                    setZoomTicketId(
                      zoomableTickets[(zoomIndex + 1) % zoomableTickets.length].id
                    )
                  }
                  className="rounded-lg p-1 hover:bg-[#EAF1FB]"
                >
                  <ChevronRight className="h-4 w-4 text-[#003DA5]" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setZoomTicketId(null)}
              aria-label="Cerrar pase"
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
                    Mantén esta pantalla activa en primer plano para mostrar el código en puerta.
                  </p>
                </div>
              )}
            </div>

            {/* Sello dinámico en vivo */}
            <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-[#DCE4F2] bg-[#F7F9FC] px-3.5 py-1 text-[11px] font-bold text-[#526480]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#003DA5]" />
              <span>Pase en vivo · {liveClock}</span>
              <span>·</span>
              <span className="max-w-[140px] truncate">{userEmail}</span>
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

          {/* Aviso discreto de brillo + estado Wake Lock */}
          <div className="w-full max-w-md rounded-2xl border border-[#DCE4F2] bg-[#F7F9FC] px-4 py-3 text-center text-xs text-[#526480]">
            <p className="inline-flex items-center justify-center gap-1.5 font-semibold text-[#0B1F44]">
              <Sun className="h-4 w-4 text-[#003DA5]" />
              {wakeLockActive
                ? 'Pantalla bloqueada activa · Protegida contra capturas'
                : 'Modo pase de máxima luminosidad · Protegido contra capturas'}
            </p>
            <p className="mt-0.5 text-[11px]">
              {zoomableTickets.length > 1
                ? 'Usa las flechas superiores para cambiar entre tus entradas sin cerrar esta vista.'
                : 'Muestra esta pantalla en vivo en la puerta y sube el brillo si está bajo.'}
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
                  tus entradas asociadas en la base de datos.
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
