import React, { useCallback, useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  Printer,
  ScanLine,
  LogOut,
  RefreshCw,
  ArrowLeftRight,
  AlertTriangle,
  Link2,
  Check,
  Lock,
} from 'lucide-react';
import type {
  Attendee,
  AuthRole,
  AuthState,
  CustomTag,
  EventItem,
  EventSettings,
  LegalPageId,
  ManagerAccount,
  StandbyFeatureKey,
  StandbyPublicState,
  Stats,
  StatusFilter,
  TabId,
} from './types';
import {
  fetchAttendees,
  fetchAuthStatus,
  fetchCustomTags,
  fetchEvent,
  fetchEvents,
  fetchGlobalBrand,
  ForbiddenError,
  logoutSession,
  NotFoundError,
  UnauthorizedError,
} from './api';
import { useTheme } from './utils/theme';
import { clearAllOfflineCache } from './utils/offline';
import { BrandLogo, DEFAULT_LOGO_URL } from './components/BrandLogo';
import { ThemeToggle } from './components/ThemeToggle';
import { GestionTab } from './components/GestionTab';
import { ImprimirTab } from './components/ImprimirTab';
import { EscanerTab } from './components/EscanerTab';
import { LoginScreen } from './components/LoginScreen';
import { EventsMenu } from './components/EventsMenu';
import { UserPortal } from './components/UserPortal';
import { ResetPasswordScreen } from './components/ResetPasswordScreen';
import { VerifyEmailScreen } from './components/VerifyEmailScreen';
import { LegalPages } from './components/LegalPages';
import { LegalFooter } from './components/LegalFooter';
import { StandbyScreen } from './components/StandbyScreen';

function getEventSlugFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/evento\/([^/]+)\/?$/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

function getResetTokenFromLocation(): string | null {
  if (!window.location.pathname.startsWith('/restablecer')) return null;
  const params = new URLSearchParams(window.location.search);
  return params.get('token') || '';
}

function getVerifyTokenFromLocation(): string | null {
  if (!window.location.pathname.startsWith('/verificar-correo')) return null;
  const params = new URLSearchParams(window.location.search);
  return params.get('token') || '';
}

function getLegalPageFromPath(pathname: string): LegalPageId | null {
  const clean = pathname.replace(/\/+$/, '');
  if (clean === '/privacidad') return 'privacidad';
  if (clean === '/terminos') return 'terminos';
  if (clean === '/cookies') return 'cookies';
  if (clean === '/aviso-legal') return 'aviso-legal';
  return null;
}

export function App() {
  const { preference: themePreference, setPreference: setThemePreference } = useTheme();

  // Marca global (white-label por defecto)
  const [globalLogoUrl, setGlobalLogoUrl] = useState<string>(DEFAULT_LOGO_URL);
  const [hasGlobalCustomLogo, setHasGlobalCustomLogo] = useState<boolean>(false);

  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [authRole, setAuthRole] = useState<AuthRole>(null);
  const [allowedSlug, setAllowedSlug] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [managerAccount, setManagerAccount] = useState<ManagerAccount | null>(null);
  const [standbyState, setStandbyState] = useState<StandbyPublicState | null>(null);

  // Etiquetas visuales permanentes del organizador
  const [customTags, setCustomTags] = useState<CustomTag[]>([]);

  // Rutas públicas
  const [resetToken, setResetToken] = useState<string | null>(() =>
    getResetTokenFromLocation()
  );
  const [verifyToken, setVerifyToken] = useState<string | null>(() =>
    getVerifyTokenFromLocation()
  );
  const [legalPage, setLegalPage] = useState<LegalPageId | null>(() =>
    getLegalPageFromPath(window.location.pathname)
  );

  // Navegación por URL
  const [selectedSlug, setSelectedSlug] = useState<string | null>(() =>
    getEventSlugFromPath(window.location.pathname)
  );
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [currentEvent, setCurrentEvent] = useState<EventItem | null>(null);
  const [loadingCurrentEvent, setLoadingCurrentEvent] = useState(false);
  const [eventNotFound, setEventNotFound] = useState(false);
  const [showSwitchModal, setShowSwitchModal] = useState(false);
  const [copiedEventUrl, setCopiedEventUrl] = useState(false);

  // Estado interno del evento activo
  const [activeTab, setActiveTab] = useState<TabId>('gestion');
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [allAttendees, setAllAttendees] = useState<Attendee[]>([]);
  const [stats, setStats] = useState<Stats>({ total: 0, entered: 0, pending: 0 });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [loadingAttendees, setLoadingAttendees] = useState(false);
  const [eventSettings, setEventSettings] = useState<EventSettings>({
    titulo: '',
    fecha: '',
    event_date: '',
    ubicacion: '',
    anti_passback_minutes: 0,
  });

  const isOrganizer = authRole === 'admin' || authRole === 'manager';
  const isStaff = authRole === 'admin' || authRole === 'manager' || authRole === 'event';

  // Cargar logo de marca global al iniciar
  useEffect(() => {
    fetchGlobalBrand()
      .then((res) => {
        setGlobalLogoUrl(res.logoUrl || DEFAULT_LOGO_URL);
        setHasGlobalCustomLogo(Boolean(res.hasCustomLogo));
      })
      .catch(() => {
        setGlobalLogoUrl(DEFAULT_LOGO_URL);
        setHasGlobalCustomLogo(false);
      });
  }, []);

  // Sincronizar con botones Atrás/Adelante del navegador
  useEffect(() => {
    function handlePopState() {
      setResetToken(getResetTokenFromLocation());
      setVerifyToken(getVerifyTokenFromLocation());
      setLegalPage(getLegalPageFromPath(window.location.pathname));
      setSelectedSlug(getEventSlugFromPath(window.location.pathname));
      setShowSwitchModal(false);
    }
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateHome = useCallback(() => {
    if (window.location.pathname !== '/' || window.location.search) {
      window.history.pushState(null, '', '/');
    }
    setResetToken(null);
    setVerifyToken(null);
    setLegalPage(null);
    setSelectedSlug(null);
    setCurrentEvent(null);
    setEventNotFound(false);
    setShowSwitchModal(false);
    setAttendees([]);
    setAllAttendees([]);
    setSearch('');
    setStatusFilter('all');
    setActiveTab('gestion');
    document.title = 'Control de Acceso QR';
  }, []);

  const navigateToLegal = useCallback((page: LegalPageId) => {
    const targetPath = `/${page}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    setResetToken(null);
    setVerifyToken(null);
    setLegalPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const navigateToEvent = useCallback((slug: string) => {
    const targetPath = `/evento/${encodeURIComponent(slug)}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    setResetToken(null);
    setVerifyToken(null);
    setLegalPage(null);
    setSelectedSlug(slug);
    setEventNotFound(false);
    setSearch('');
    setStatusFilter('all');
    setActiveTab('gestion');
  }, []);

  const handleUnauthorizedReset = useCallback(() => {
    setAuthenticated(false);
    setAuthRole(null);
    setAllowedSlug(null);
    setUserEmail(null);
    setManagerAccount(null);
  }, []);

  // Comprobar sesión inicial y estado Standby
  const refreshAuthAndStandby = useCallback(() => {
    return fetchAuthStatus()
      .then((res) => {
        setAuthenticated(Boolean(res.authenticated));
        setAuthRole(res.role ?? null);
        setAllowedSlug(res.allowedSlug ?? null);
        setUserEmail(res.userEmail ?? null);
        setManagerAccount(res.manager ?? null);
        setStandbyState(res.standby ?? null);
      })
      .catch(() => {
        handleUnauthorizedReset();
      });
  }, [handleUnauthorizedReset]);

  useEffect(() => {
    refreshAuthAndStandby().finally(() => setAuthChecked(true));
  }, [refreshAuthAndStandby]);

  // Cargar catálogo permanente de etiquetas para staff
  const loadTags = useCallback(async () => {
    if (!authenticated || !isStaff) return;
    try {
      const res = await fetchCustomTags();
      setCustomTags(res.tags);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleUnauthorizedReset();
      }
    }
  }, [authenticated, isStaff, handleUnauthorizedReset]);

  useEffect(() => {
    if (authenticated && isStaff) {
      void loadTags();
    }
  }, [authenticated, isStaff, loadTags]);

  // Si inició sesión con código exclusivo de evento, forzar su URL
  useEffect(() => {
    if (!authenticated || authRole !== 'event' || !allowedSlug) return;
    if (selectedSlug !== allowedSlug) {
      navigateToEvent(allowedSlug);
    }
  }, [authenticated, authRole, allowedSlug, selectedSlug, navigateToEvent]);

  // Si inició sesión como usuario asistente en una URL /evento/..., llevarlo a /
  useEffect(() => {
    if (!authenticated || authRole !== 'user') return;
    if (selectedSlug) {
      navigateHome();
    }
  }, [authenticated, authRole, selectedSlug, navigateHome]);

  // Cargar lista de eventos (admin ve todos, manager ve solo los suyos)
  const loadEventsList = useCallback(async () => {
    if (!authenticated || !isOrganizer) return;
    setLoadingEvents(true);
    try {
      const res = await fetchEvents();
      setEvents(res.events);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleUnauthorizedReset();
      }
    } finally {
      setLoadingEvents(false);
    }
  }, [authenticated, isOrganizer, handleUnauthorizedReset]);

  useEffect(() => {
    if (authenticated && isOrganizer && !selectedSlug && resetToken === null) {
      void loadEventsList();
    }
  }, [authenticated, isOrganizer, selectedSlug, resetToken, loadEventsList]);

  // Cargar detalle del evento activo
  useEffect(() => {
    if (!authenticated || !isStaff || !selectedSlug) {
      return;
    }
    let cancelled = false;
    setLoadingCurrentEvent(true);
    setEventNotFound(false);

    fetchEvent(selectedSlug)
      .then((res) => {
        if (cancelled) return;
        setCurrentEvent(res.event);
        setStats(res.event.stats);
        setEventSettings({
          titulo: res.event.titulo,
          fecha: res.event.fecha,
          event_date: res.event.event_date || '',
          ubicacion: res.event.ubicacion,
          anti_passback_minutes: res.event.anti_passback_minutes || 0,
          code_format: res.event.code_format || 'qr',
        });
        document.title = `${res.event.titulo} · Control de Acceso QR`;
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof UnauthorizedError) {
          handleUnauthorizedReset();
        } else if (err instanceof ForbiddenError) {
          if (allowedSlug) navigateToEvent(allowedSlug);
          else navigateHome();
        } else if (err instanceof NotFoundError) {
          setEventNotFound(true);
          setCurrentEvent(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingCurrentEvent(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    authenticated,
    isStaff,
    selectedSlug,
    allowedSlug,
    navigateToEvent,
    navigateHome,
    handleUnauthorizedReset,
  ]);

  const loadFilteredAttendees = useCallback(async () => {
    if (!authenticated || !isStaff || !selectedSlug || eventNotFound) {
      return;
    }
    setLoadingAttendees(true);
    try {
      const data = await fetchAttendees(selectedSlug, search, statusFilter);
      setAttendees(data.attendees);
      setStats(data.stats);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleUnauthorizedReset();
      }
    } finally {
      setLoadingAttendees(false);
    }
  }, [authenticated, isStaff, selectedSlug, eventNotFound, search, statusFilter, handleUnauthorizedReset]);

  const loadAllForPrint = useCallback(async () => {
    if (!authenticated || !isStaff || !selectedSlug || eventNotFound) {
      return;
    }
    try {
      const data = await fetchAttendees(selectedSlug, '', 'all');
      setAllAttendees(data.attendees);
      setStats(data.stats);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        handleUnauthorizedReset();
      }
    }
  }, [authenticated, isStaff, selectedSlug, eventNotFound, handleUnauthorizedReset]);

  const refreshEverything = useCallback(async () => {
    await Promise.all([loadFilteredAttendees(), loadAllForPrint()]);
  }, [loadFilteredAttendees, loadAllForPrint]);

  useEffect(() => {
    if (!authenticated || !isStaff || !selectedSlug || eventNotFound) return;
    void loadFilteredAttendees();
  }, [authenticated, isStaff, selectedSlug, eventNotFound, loadFilteredAttendees]);

  useEffect(() => {
    if (!authenticated || !isStaff || !selectedSlug || eventNotFound) return;
    void loadAllForPrint();
  }, [authenticated, isStaff, selectedSlug, eventNotFound, loadAllForPrint]);

  useEffect(() => {
    if (!authenticated || !isStaff || !selectedSlug || eventNotFound) return;
    if (activeTab === 'gestion') {
      void loadFilteredAttendees();
    } else if (activeTab === 'imprimir') {
      void loadAllForPrint();
    }
  }, [authenticated, isStaff, selectedSlug, eventNotFound, activeTab, loadFilteredAttendees, loadAllForPrint]);

  function handleAuthenticated(auth: AuthState) {
    setAuthenticated(true);
    setAuthRole(auth.role);
    setAllowedSlug(auth.allowedSlug);
    setUserEmail(auth.userEmail);
    setManagerAccount(auth.manager ?? null);
    setResetToken(null);

    if (auth.role === 'event' && auth.allowedSlug) {
      navigateToEvent(auth.allowedSlug);
    } else if (auth.role === 'user') {
      navigateHome();
    }
  }

  async function handleLogout() {
    await logoutSession().catch(() => {});
    await clearAllOfflineCache();
    handleUnauthorizedReset();
    setShowSwitchModal(false);
    setAttendees([]);
    setAllAttendees([]);
    setEvents([]);
    setCustomTags([]);
    setCurrentEvent(null);
    setStats({ total: 0, entered: 0, pending: 0 });
  }

  function handleCopyCurrentEventLink() {
    if (!selectedSlug) return;
    const url = `${window.location.origin}/evento/${encodeURIComponent(selectedSlug)}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedEventUrl(true);
    setTimeout(() => setCopiedEventUrl(false), 1800);
  }

  // Rutas legales públicas
  if (legalPage) {
    return (
      <LegalPages
        page={legalPage}
        themePreference={themePreference}
        onThemeChange={setThemePreference}
        onNavigateLegal={navigateToLegal}
        onBack={() => {
          if (selectedSlug) {
            navigateToEvent(selectedSlug);
          } else {
            navigateHome();
          }
        }}
      />
    );
  }

  // Ruta pública de verificación de correo
  if (verifyToken !== null) {
    return (
      <VerifyEmailScreen
        token={verifyToken}
        logoUrl={globalLogoUrl}
        themePreference={themePreference}
        onThemeChange={setThemePreference}
        onVerifiedAuthenticated={(auth) => {
          navigateHome();
          handleAuthenticated(auth);
        }}
        onGoHome={navigateHome}
        onOpenLegal={navigateToLegal}
      />
    );
  }

  // Ruta pública de restablecimiento de contraseña
  if (resetToken !== null) {
    return (
      <ResetPasswordScreen
        token={resetToken}
        logoUrl={globalLogoUrl}
        themePreference={themePreference}
        onThemeChange={setThemePreference}
        onSuccessAuthenticated={(auth) => {
          navigateHome();
          handleAuthenticated(auth);
        }}
        onGoHome={navigateHome}
        onOpenLegal={navigateToLegal}
      />
    );
  }

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-muted">
        <div className="flex items-center gap-2.5 text-sm font-semibold">
          <RefreshCw className="h-5 w-5 animate-spin text-brand-accent" />
          Comprobando acceso...
        </div>
      </div>
    );
  }

  function isFeaturePaused(featureKey: StandbyFeatureKey): boolean {
    if (!standbyState?.enabled) return false;
    if (authRole === 'admin' || standbyState.isExempt) return false;
    return Boolean(standbyState.disabled_features?.[featureKey]);
  }

  if (!authenticated) {
    return (
      <LoginScreen
        defaultMode={selectedSlug ? 'organizer' : 'attendee'}
        logoUrl={globalLogoUrl}
        standby={standbyState}
        themePreference={themePreference}
        onThemeChange={setThemePreference}
        onAuthenticated={(auth) => {
          if (auth.standby) setStandbyState(auth.standby);
          handleAuthenticated(auth);
          void refreshAuthAndStandby();
        }}
        onOpenLegal={navigateToLegal}
      />
    );
  }

  // Portal de Asistentes ("Mis Entradas") — bloqueado si Standby tiene user_portal pausado y el usuario no está excluido
  if (authRole === 'user' && userEmail) {
    if (isFeaturePaused('user_portal')) {
      return (
        <StandbyScreen
          title="Portal de entradas en mantenimiento"
          message={standbyState!.message}
          logoUrl={globalLogoUrl}
          themePreference={themePreference}
          onThemeChange={setThemePreference}
          onRetry={() => void refreshAuthAndStandby()}
          onLogout={handleLogout}
          onOpenLegal={navigateToLegal}
        />
      );
    }
    return (
      <UserPortal
        userEmail={userEmail}
        logoUrl={globalLogoUrl}
        themePreference={themePreference}
        onThemeChange={setThemePreference}
        onLogout={handleLogout}
        onUnauthorized={handleUnauthorizedReset}
        onOpenLegal={navigateToLegal}
      />
    );
  }

  // Si todas las funciones de organizador/puerta están pausadas y no es admin ni excluido -> pantalla completa Standby
  if (
    isFeaturePaused('organizer_panel') &&
    isFeaturePaused('door_scanner') &&
    isFeaturePaused('ticket_printing')
  ) {
    return (
      <StandbyScreen
        title="Panel de organizador en mantenimiento"
        message={standbyState!.message}
        logoUrl={globalLogoUrl}
        themePreference={themePreference}
        onThemeChange={setThemePreference}
        onRetry={() => void refreshAuthAndStandby()}
        onLogout={handleLogout}
        onOpenLegal={navigateToLegal}
      />
    );
  }

  // Menú de Eventos (admin o gestor autorizado)
  if (!selectedSlug) {
    if (authRole === 'event' && allowedSlug) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-bg text-muted">
          <div className="flex items-center gap-2.5 text-sm font-semibold">
            <RefreshCw className="h-5 w-5 animate-spin text-brand-accent" />
            Entrando a tu evento...
          </div>
        </div>
      );
    }
    return (
      <EventsMenu
        authRole={authRole === 'manager' ? 'manager' : 'admin'}
        managerAccount={managerAccount}
        events={events}
        customTags={customTags}
        loading={loadingEvents}
        globalLogoUrl={globalLogoUrl}
        hasGlobalCustomLogo={hasGlobalCustomLogo}
        themePreference={themePreference}
        onThemeChange={setThemePreference}
        onGlobalBrandChanged={(nextLogo, hasCustom) => {
          setGlobalLogoUrl(nextLogo || DEFAULT_LOGO_URL);
          setHasGlobalCustomLogo(hasCustom);
        }}
        onManagerUpdated={(updated) => setManagerAccount(updated)}
        onTagsChanged={loadTags}
        onSelectEvent={navigateToEvent}
        onEventsChanged={loadEventsList}
        standbyState={standbyState}
        onStandbyChanged={(next) => setStandbyState(next)}
        onLogout={handleLogout}
        onOpenLegal={navigateToLegal}
      />
    );
  }

  // Evento no encontrado
  if (eventNotFound) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg p-4">
        <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-7 text-center">
          <AlertTriangle className="mx-auto h-12 w-12 text-sem-warn" />
          <h2 className="mt-3 text-xl font-extrabold text-ink">Evento no encontrado</h2>
          <p className="mt-1.5 text-sm text-muted">
            No existe ningún evento en la dirección{' '}
            <code className="rounded bg-bg px-1.5 py-0.5 font-mono text-xs text-ink">
              /evento/{selectedSlug}
            </code>
            .
          </p>
          <button
            type="button"
            onClick={navigateHome}
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-bold text-on-brand hover:bg-brand-hover"
          >
            <ArrowLeftRight className="h-4 w-4" />
            Volver al menú de eventos
          </button>
        </div>
      </div>
    );
  }

  const tabs: Array<{
    id: TabId;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'gestion',
      label: 'Gestión y Excel',
      shortLabel: 'Gestión',
      icon: <FileSpreadsheet className="h-5 w-5" />,
    },
    {
      id: 'imprimir',
      label: 'Entradas para Imprimir',
      shortLabel: 'Imprimir',
      icon: <Printer className="h-5 w-5" />,
    },
    {
      id: 'escaner',
      label: 'Lector de Acceso (Escáner)',
      shortLabel: 'Escáner',
      icon: <ScanLine className="h-5 w-5" />,
    },
  ];

  const eventTitleDisplay = eventSettings.titulo || currentEvent?.titulo || selectedSlug;
  const activeEventLogo =
    currentEvent?.effective_logo_url ||
    (authRole === 'manager' && managerAccount?.logo_data_url) ||
    globalLogoUrl ||
    DEFAULT_LOGO_URL;

  return (
    <div className="min-h-screen bg-bg text-ink">
      {/* Barra de navegación principal del evento */}
      <header className="no-print sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 py-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                <BrandLogo src={activeEventLogo} alt={eventTitleDisplay} size="md" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h1 className="truncate text-base leading-tight font-extrabold tracking-tight text-ink sm:text-lg">
                      {loadingCurrentEvent ? 'Cargando evento...' : eventTitleDisplay}
                    </h1>
                    <button
                      type="button"
                      onClick={handleCopyCurrentEventLink}
                      title="Copiar enlace web de este evento"
                      className="hidden shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-[11px] font-bold text-muted hover:bg-brand-soft hover:text-brand-accent sm:inline-flex"
                    >
                      {copiedEventUrl ? (
                        <>
                          <Check className="h-3 w-3 text-sem-valid" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Link2 className="h-3 w-3" />
                          Enlace
                        </>
                      )}
                    </button>
                  </div>
                  <p className="truncate text-xs font-medium text-muted">
                    Control de Acceso QR · <span className="font-mono">/evento/{selectedSlug}</span>
                  </p>
                </div>
              </div>

              {/* Botones rápidos en móvil */}
              <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
                <ThemeToggle
                  preference={themePreference}
                  onChange={setThemePreference}
                  compact
                />
                {isOrganizer ? (
                  <button
                    type="button"
                    onClick={() => setShowSwitchModal(true)}
                    className="inline-flex items-center gap-1 rounded-xl border border-brand-accent/30 bg-brand-soft px-2.5 py-2 text-xs font-bold text-brand-accent"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    <span>Eventos</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-2 py-1.5 text-[11px] font-bold text-muted">
                    <Lock className="h-3 w-3 text-brand-accent" />
                    Solo este
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Bloquear / Cerrar sesión"
                  className="rounded-xl border border-line bg-surface p-2 text-muted hover:bg-brand-soft hover:text-ink"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <nav
                aria-label="Navegación principal"
                className="grid flex-1 grid-cols-3 gap-1 rounded-2xl border border-line bg-surface p-1 lg:flex lg:flex-none lg:items-center"
              >
                {tabs.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-bold transition lg:px-3.5 ${
                        active
                          ? 'bg-brand text-on-brand'
                          : 'text-muted hover:bg-brand-soft hover:text-ink'
                      }`}
                    >
                      {tab.icon}
                      <span className="hidden sm:inline">{tab.label}</span>
                      <span className="sm:hidden">{tab.shortLabel}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="hidden lg:block">
                <ThemeToggle
                  preference={themePreference}
                  onChange={setThemePreference}
                  compact
                />
              </div>

              {isOrganizer ? (
                <button
                  type="button"
                  onClick={() => setShowSwitchModal(true)}
                  className="hidden shrink-0 items-center gap-1.5 rounded-xl border border-brand-accent/30 bg-brand-soft px-3 py-2.5 text-xs font-bold text-brand-accent transition hover:opacity-90 lg:inline-flex"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                  Cambiar de evento
                </button>
              ) : (
                <span className="hidden shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2.5 text-xs font-bold text-muted lg:inline-flex">
                  <Lock className="h-3.5 w-3.5 text-brand-accent" />
                  Acceso exclusivo
                </span>
              )}

              <button
                type="button"
                onClick={handleLogout}
                title="Bloquear / Cerrar sesión"
                className="hidden shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2.5 text-xs font-bold text-ink transition hover:bg-brand-soft lg:inline-flex"
              >
                <LogOut className="h-4 w-4 text-muted" />
                Salir
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 print:m-0 print:max-w-none print:p-0">
        {activeTab === 'gestion' &&
          (isFeaturePaused('organizer_panel') ? (
            <StandbyScreen
              inline
              title="Gestión y Excel en pausa temporal"
              message={standbyState!.message}
              onRetry={() => void refreshAuthAndStandby()}
            />
          ) : (
            <GestionTab
              eventSlug={selectedSlug}
              currentEvent={currentEvent}
              attendees={attendees}
              customTags={customTags}
              canManageTags={isOrganizer}
              stats={stats}
              search={search}
              statusFilter={statusFilter}
              loading={loadingAttendees}
              onSearchChange={setSearch}
              onStatusFilterChange={setStatusFilter}
              onDataChanged={refreshEverything}
              onTagsChanged={loadTags}
              onEventUpdated={(updated) => setCurrentEvent(updated)}
            />
          ))}

        {activeTab === 'imprimir' &&
          (isFeaturePaused('ticket_printing') ? (
            <StandbyScreen
              inline
              title="Impresión y descarga de entradas en pausa temporal"
              message={standbyState!.message}
              onRetry={() => void refreshAuthAndStandby()}
            />
          ) : (
            <ImprimirTab
              eventSlug={selectedSlug}
              attendees={allAttendees}
              eventSettings={eventSettings}
              eventLogoUrl={activeEventLogo}
              hasEventCustomLogo={Boolean(currentEvent?.logo_data_url)}
              organizerUsername={currentEvent?.organizer_username}
              onEventSettingsChange={(next) => {
                setEventSettings(next);
                if (next.titulo.trim()) {
                  document.title = `${next.titulo.trim()} · Control de Acceso QR`;
                }
              }}
              onEventUpdated={(updatedEvent) => {
                setCurrentEvent(updatedEvent);
              }}
            />
          ))}

        {activeTab === 'escaner' &&
          (isFeaturePaused('door_scanner') ? (
            <StandbyScreen
              inline
              title="Lector QR en puerta en pausa temporal"
              message={standbyState!.message}
              onRetry={() => void refreshAuthAndStandby()}
            />
          ) : (
            <EscanerTab
              eventSlug={selectedSlug}
              eventTitle={eventTitleDisplay}
              logoUrl={activeEventLogo}
              codeFormat={currentEvent?.code_format || 'qr'}
              antiPassbackMinutes={currentEvent?.anti_passback_minutes || 0}
              customTags={customTags}
              stats={stats}
              onScanCompleted={(updatedStats) => {
                setStats(updatedStats);
              }}
            />
          ))}
      </main>

      <LegalFooter onOpenLegal={navigateToLegal} />

      {showSwitchModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="rounded-xl bg-brand-soft p-2.5 text-brand-accent">
                <ArrowLeftRight className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-ink">¿Cambiar de evento?</h3>
                <p className="mt-1.5 text-sm text-muted">
                  Vas a salir de <strong className="text-ink">{eventTitleDisplay}</strong> para
                  volver a tu lista de eventos. Todos los asistentes y escaneos quedan guardados
                  automáticamente.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowSwitchModal(false)}
                className="rounded-xl border border-line bg-bg px-4 py-2.5 text-sm font-semibold text-ink hover:bg-brand-soft"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={navigateHome}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand hover:bg-brand-hover"
              >
                <ArrowLeftRight className="h-4 w-4" />
                Sí, cambiar de evento
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
