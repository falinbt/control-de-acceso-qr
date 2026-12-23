import React, { useCallback, useEffect, useState } from 'react';
import {
  QrCode,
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
  EventItem,
  EventSettings,
  LegalPageId,
  Stats,
  StatusFilter,
  TabId,
} from './types';
import {
  fetchAttendees,
  fetchAuthStatus,
  fetchEvent,
  fetchEvents,
  ForbiddenError,
  logoutSession,
  NotFoundError,
  UnauthorizedError,
} from './api';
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
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [authRole, setAuthRole] = useState<AuthRole>(null);
  const [allowedSlug, setAllowedSlug] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  // Rutas públicas: /restablecer, /verificar-correo y páginas legales (/privacidad, /terminos, /cookies, /aviso-legal)
  const [resetToken, setResetToken] = useState<string | null>(() =>
    getResetTokenFromLocation()
  );
  const [verifyToken, setVerifyToken] = useState<string | null>(() =>
    getVerifyTokenFromLocation()
  );
  const [legalPage, setLegalPage] = useState<LegalPageId | null>(() =>
    getLegalPageFromPath(window.location.pathname)
  );

  // Navegación por URL: null = Menú de eventos (/), string = Web del evento (/evento/<slug>)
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
  });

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

  // Comprobar sesión inicial
  useEffect(() => {
    fetchAuthStatus()
      .then((res) => {
        setAuthenticated(Boolean(res.authenticated));
        setAuthRole(res.role ?? null);
        setAllowedSlug(res.allowedSlug ?? null);
        setUserEmail(res.userEmail ?? null);
      })
      .catch(() => {
        setAuthenticated(false);
        setAuthRole(null);
        setAllowedSlug(null);
        setUserEmail(null);
      })
      .finally(() => setAuthChecked(true));
  }, []);

  // Si inició sesión con la contraseña exclusiva de un evento, forzar su URL de evento
  useEffect(() => {
    if (!authenticated || authRole !== 'event' || !allowedSlug) return;
    if (selectedSlug !== allowedSlug) {
      navigateToEvent(allowedSlug);
    }
  }, [authenticated, authRole, allowedSlug, selectedSlug, navigateToEvent]);

  // Si inició sesión como usuario asistente en una URL /evento/..., llevarlo a su portal en /
  useEffect(() => {
    if (!authenticated || authRole !== 'user') return;
    if (selectedSlug) {
      navigateHome();
    }
  }, [authenticated, authRole, selectedSlug, navigateHome]);

  // Cargar lista de eventos para el menú de bienvenida (solo admin)
  const loadEventsList = useCallback(async () => {
    if (!authenticated || authRole !== 'admin') return;
    setLoadingEvents(true);
    try {
      const res = await fetchEvents();
      setEvents(res.events);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        setAuthenticated(false);
        setAuthRole(null);
        setAllowedSlug(null);
        setUserEmail(null);
      }
    } finally {
      setLoadingEvents(false);
    }
  }, [authenticated, authRole]);

  useEffect(() => {
    if (authenticated && authRole === 'admin' && !selectedSlug && resetToken === null) {
      void loadEventsList();
    }
  }, [authenticated, authRole, selectedSlug, resetToken, loadEventsList]);

  // Cargar detalle del evento activo cuando selectedSlug cambia (admin o event)
  useEffect(() => {
    if (
      !authenticated ||
      (authRole !== 'admin' && authRole !== 'event') ||
      !selectedSlug
    ) {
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
        });
        document.title = `${res.event.titulo} · Control de Acceso QR`;
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof UnauthorizedError) {
          setAuthenticated(false);
          setAuthRole(null);
          setAllowedSlug(null);
          setUserEmail(null);
        } else if (err instanceof ForbiddenError && allowedSlug) {
          navigateToEvent(allowedSlug);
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
  }, [authenticated, authRole, selectedSlug, allowedSlug, navigateToEvent]);

  const loadFilteredAttendees = useCallback(async () => {
    if (
      !authenticated ||
      (authRole !== 'admin' && authRole !== 'event') ||
      !selectedSlug ||
      eventNotFound
    ) {
      return;
    }
    setLoadingAttendees(true);
    try {
      const data = await fetchAttendees(selectedSlug, search, statusFilter);
      setAttendees(data.attendees);
      setStats(data.stats);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        setAuthenticated(false);
        setAuthRole(null);
      }
    } finally {
      setLoadingAttendees(false);
    }
  }, [authenticated, authRole, selectedSlug, eventNotFound, search, statusFilter]);

  const loadAllForPrint = useCallback(async () => {
    if (
      !authenticated ||
      (authRole !== 'admin' && authRole !== 'event') ||
      !selectedSlug ||
      eventNotFound
    ) {
      return;
    }
    try {
      const data = await fetchAttendees(selectedSlug, '', 'all');
      setAllAttendees(data.attendees);
      setStats(data.stats);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        setAuthenticated(false);
        setAuthRole(null);
      }
    }
  }, [authenticated, authRole, selectedSlug, eventNotFound]);

  const refreshEverything = useCallback(async () => {
    await Promise.all([loadFilteredAttendees(), loadAllForPrint()]);
  }, [loadFilteredAttendees, loadAllForPrint]);

  useEffect(() => {
    if (
      !authenticated ||
      (authRole !== 'admin' && authRole !== 'event') ||
      !selectedSlug ||
      eventNotFound
    ) {
      return;
    }
    void loadFilteredAttendees();
  }, [authenticated, authRole, selectedSlug, eventNotFound, loadFilteredAttendees]);

  useEffect(() => {
    if (
      !authenticated ||
      (authRole !== 'admin' && authRole !== 'event') ||
      !selectedSlug ||
      eventNotFound
    ) {
      return;
    }
    void loadAllForPrint();
  }, [authenticated, authRole, selectedSlug, eventNotFound, loadAllForPrint]);

  useEffect(() => {
    if (
      !authenticated ||
      (authRole !== 'admin' && authRole !== 'event') ||
      !selectedSlug ||
      eventNotFound
    ) {
      return;
    }
    if (activeTab === 'gestion') {
      void loadFilteredAttendees();
    } else if (activeTab === 'imprimir') {
      void loadAllForPrint();
    }
  }, [
    authenticated,
    authRole,
    selectedSlug,
    eventNotFound,
    activeTab,
    loadFilteredAttendees,
    loadAllForPrint,
  ]);

  function handleAuthenticated(auth: AuthState) {
    setAuthenticated(true);
    setAuthRole(auth.role);
    setAllowedSlug(auth.allowedSlug);
    setUserEmail(auth.userEmail);
    setResetToken(null);

    if (auth.role === 'event' && auth.allowedSlug) {
      navigateToEvent(auth.allowedSlug);
    } else if (auth.role === 'user') {
      navigateHome();
    }
  }

  async function handleLogout() {
    await logoutSession().catch(() => {});
    setAuthenticated(false);
    setAuthRole(null);
    setAllowedSlug(null);
    setUserEmail(null);
    setShowSwitchModal(false);
    setAttendees([]);
    setAllAttendees([]);
    setEvents([]);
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

  // Rutas legales públicas accesibles sin iniciar sesión (/privacidad, /terminos, /cookies, /aviso-legal)
  if (legalPage) {
    return (
      <LegalPages
        page={legalPage}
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

  // Ruta pública de verificación de correo (/verificar-correo?token=...)
  if (verifyToken !== null) {
    return (
      <VerifyEmailScreen
        token={verifyToken}
        onVerifiedAuthenticated={(auth) => {
          navigateHome();
          handleAuthenticated(auth);
        }}
        onGoHome={navigateHome}
        onOpenLegal={navigateToLegal}
      />
    );
  }

  // Ruta pública de restablecimiento de contraseña (/restablecer?token=...)
  if (resetToken !== null) {
    return (
      <ResetPasswordScreen
        token={resetToken}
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
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-500">
        <div className="flex items-center gap-2.5 text-sm font-semibold">
          <RefreshCw className="h-5 w-5 animate-spin text-indigo-600" />
          Comprobando acceso...
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <LoginScreen
        defaultMode={selectedSlug ? 'organizer' : 'attendee'}
        onAuthenticated={handleAuthenticated}
        onOpenLegal={navigateToLegal}
      />
    );
  }

  // Portal de Asistentes ("Mis Entradas": Próximas y Caducadas)
  if (authRole === 'user' && userEmail) {
    return (
      <UserPortal
        userEmail={userEmail}
        onLogout={handleLogout}
        onUnauthorized={() => {
          setAuthenticated(false);
          setAuthRole(null);
          setUserEmail(null);
        }}
        onOpenLegal={navigateToLegal}
      />
    );
  }

  // Menú de bienvenida de Eventos (solo admin)
  if (!selectedSlug) {
    if (authRole === 'event' && allowedSlug) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-500">
          <div className="flex items-center gap-2.5 text-sm font-semibold">
            <RefreshCw className="h-5 w-5 animate-spin text-indigo-600" />
            Entrando a tu evento...
          </div>
        </div>
      );
    }
    return (
      <EventsMenu
        events={events}
        loading={loadingEvents}
        onSelectEvent={navigateToEvent}
        onEventsChanged={loadEventsList}
        onLogout={handleLogout}
        onOpenLegal={navigateToLegal}
      />
    );
  }

  // Evento no encontrado
  if (eventNotFound) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <AlertTriangle className="mx-auto h-12 w-12 text-amber-500" />
          <h2 className="mt-3 text-xl font-black text-slate-900">Evento no encontrado</h2>
          <p className="mt-1.5 text-sm text-slate-600">
            No existe ningún evento en la dirección{' '}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
              /evento/{selectedSlug}
            </code>
            .
          </p>
          <button
            type="button"
            onClick={navigateHome}
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-extrabold text-white hover:bg-indigo-700"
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

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Barra de navegación principal del evento (oculta al imprimir) */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 py-3 lg:flex-row lg:items-center lg:justify-between">
            {/* Marca + Nombre del evento activo */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
                  <QrCode className="h-6 w-6" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h1 className="truncate text-base leading-tight font-black tracking-tight text-slate-900 sm:text-lg">
                      {loadingCurrentEvent ? 'Cargando evento...' : eventTitleDisplay}
                    </h1>
                    <button
                      type="button"
                      onClick={handleCopyCurrentEventLink}
                      title="Copiar enlace web de este evento"
                      className="hidden shrink-0 items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 sm:inline-flex"
                    >
                      {copiedEventUrl ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" />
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
                  <p className="truncate text-xs font-medium text-slate-500">
                    Control de Acceso QR · <span className="font-mono">/evento/{selectedSlug}</span>
                  </p>
                </div>
              </div>

              {/* Botones rápidos en móvil */}
              <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
                {authRole === 'admin' ? (
                  <button
                    type="button"
                    onClick={() => setShowSwitchModal(true)}
                    className="inline-flex items-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 px-2.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                    <span>Eventos</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-800">
                    <Lock className="h-3 w-3" />
                    Solo este evento
                  </span>
                )}
                <button
                  type="button"
                  onClick={handleLogout}
                  title="Bloquear / Cerrar sesión"
                  className="rounded-xl border border-slate-200 bg-white p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* 3 Pestañas + Cambiar de evento + Salir */}
            <div className="flex items-center gap-2">
              <nav
                aria-label="Navegación principal"
                className="grid flex-1 grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 p-1.5 lg:flex lg:flex-none lg:items-center"
              >
                {tabs.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold transition lg:px-3.5 ${
                        active
                          ? 'bg-indigo-600 text-white shadow-sm'
                          : 'text-slate-700 hover:bg-white/80 hover:text-slate-950'
                      }`}
                    >
                      {tab.icon}
                      <span className="hidden sm:inline">{tab.label}</span>
                      <span className="sm:hidden">{tab.shortLabel}</span>
                    </button>
                  );
                })}
              </nav>

              {authRole === 'admin' ? (
                <button
                  type="button"
                  onClick={() => setShowSwitchModal(true)}
                  className="hidden shrink-0 items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100 lg:inline-flex"
                >
                  <ArrowLeftRight className="h-4 w-4" />
                  Cambiar de evento
                </button>
              ) : (
                <span className="hidden shrink-0 items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-bold text-amber-800 lg:inline-flex">
                  <Lock className="h-3.5 w-3.5" />
                  Acceso exclusivo
                </span>
              )}

              <button
                type="button"
                onClick={handleLogout}
                title="Bloquear / Cerrar sesión"
                className="hidden shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 lg:inline-flex"
              >
                <LogOut className="h-4 w-4" />
                Salir
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Contenido principal del evento */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 print:m-0 print:max-w-none print:p-0">
        {activeTab === 'gestion' && (
          <GestionTab
            eventSlug={selectedSlug}
            attendees={attendees}
            stats={stats}
            search={search}
            statusFilter={statusFilter}
            loading={loadingAttendees}
            onSearchChange={setSearch}
            onStatusFilterChange={setStatusFilter}
            onDataChanged={refreshEverything}
          />
        )}

        {activeTab === 'imprimir' && (
          <ImprimirTab
            eventSlug={selectedSlug}
            attendees={allAttendees}
            eventSettings={eventSettings}
            onEventSettingsChange={(next) => {
              setEventSettings(next);
              if (next.titulo.trim()) {
                document.title = `${next.titulo.trim()} · Control de Acceso QR`;
              }
            }}
          />
        )}

        {activeTab === 'escaner' && (
          <EscanerTab
            eventSlug={selectedSlug}
            stats={stats}
            onScanCompleted={(updatedStats) => {
              setStats(updatedStats);
            }}
          />
        )}
      </main>

      <LegalFooter onOpenLegal={navigateToLegal} />

      {/* Modal de confirmación para "Cambiar de evento" */}
      {showSwitchModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="rounded-xl bg-indigo-100 p-2.5 text-indigo-600">
                <ArrowLeftRight className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">¿Cambiar de evento?</h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  Vas a salir de <strong>{eventTitleDisplay}</strong> para volver a la pantalla de
                  selección de eventos. Todos los asistentes y escaneos registrados quedan
                  guardados automáticamente.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowSwitchModal(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={navigateHome}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"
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
