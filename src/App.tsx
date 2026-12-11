import React, { useCallback, useEffect, useState } from 'react';
import { QrCode, FileSpreadsheet, Printer, ScanLine, LogOut, RefreshCw } from 'lucide-react';
import type { Attendee, EventSettings, Stats, StatusFilter, TabId } from './types';
import {
  fetchAttendees,
  fetchAuthStatus,
  fetchEventSettings,
  logoutSession,
  UnauthorizedError,
} from './api';
import { GestionTab } from './components/GestionTab';
import { ImprimirTab } from './components/ImprimirTab';
import { EscanerTab } from './components/EscanerTab';
import { LoginScreen } from './components/LoginScreen';

export function App() {
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);

  const [activeTab, setActiveTab] = useState<TabId>('gestion');
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [allAttendees, setAllAttendees] = useState<Attendee[]>([]);
  const [stats, setStats] = useState<Stats>({ total: 0, entered: 0, pending: 0 });
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [loading, setLoading] = useState(true);
  const [eventSettings, setEventSettings] = useState<EventSettings>({
    titulo: '',
    fecha: '',
    ubicacion: '',
  });

  useEffect(() => {
    fetchAuthStatus()
      .then((res) => setAuthenticated(Boolean(res.authenticated)))
      .catch(() => setAuthenticated(false))
      .finally(() => setAuthChecked(true));
  }, []);

  const loadFilteredAttendees = useCallback(async () => {
    if (!authenticated) return;
    setLoading(true);
    try {
      const data = await fetchAttendees(search, statusFilter);
      setAttendees(data.attendees);
      setStats(data.stats);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        setAuthenticated(false);
      }
    } finally {
      setLoading(false);
    }
  }, [authenticated, search, statusFilter]);

  const loadAllForPrint = useCallback(async () => {
    if (!authenticated) return;
    try {
      const data = await fetchAttendees('', 'all');
      setAllAttendees(data.attendees);
      setStats(data.stats);
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        setAuthenticated(false);
      }
    }
  }, [authenticated]);

  const refreshEverything = useCallback(async () => {
    await Promise.all([loadFilteredAttendees(), loadAllForPrint()]);
  }, [loadFilteredAttendees, loadAllForPrint]);

  useEffect(() => {
    if (!authenticated) return;
    void loadFilteredAttendees();
  }, [authenticated, loadFilteredAttendees]);

  useEffect(() => {
    if (!authenticated) return;
    void loadAllForPrint();
    fetchEventSettings()
      .then((s) => setEventSettings(s))
      .catch((err) => {
        if (err instanceof UnauthorizedError) {
          setAuthenticated(false);
        }
      });
  }, [authenticated, loadAllForPrint]);

  // Al cambiar de pestaña a Gestión o Imprimir, refrescar datos para reflejar escaneos recientes
  useEffect(() => {
    if (!authenticated) return;
    if (activeTab === 'gestion') {
      void loadFilteredAttendees();
    } else if (activeTab === 'imprimir') {
      void loadAllForPrint();
    }
  }, [authenticated, activeTab, loadFilteredAttendees, loadAllForPrint]);

  async function handleLogout() {
    await logoutSession().catch(() => {});
    setAuthenticated(false);
    setAttendees([]);
    setAllAttendees([]);
    setStats({ total: 0, entered: 0, pending: 0 });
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
    return <LoginScreen onAuthenticated={() => setAuthenticated(true)} />;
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

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Barra de navegación principal (oculta al imprimir) */}
      <header className="no-print sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 py-3 md:flex-row md:items-center md:justify-between">
            {/* Marca */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
                  <QrCode className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-lg leading-tight font-black tracking-tight text-slate-900">
                    Control de Acceso QR
                  </h1>
                  <p className="text-xs font-medium text-slate-500">
                    Sincronizado con Turso Cloud y Excel
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 md:hidden">
                <div className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">
                  {stats.entered}/{stats.total} dentro
                </div>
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

            {/* 3 Pestañas principales + botón de bloqueo */}
            <div className="flex items-center gap-2">
              <nav
                aria-label="Navegación principal"
                className="grid flex-1 grid-cols-3 gap-1.5 rounded-2xl bg-slate-100 p-1.5 md:flex md:flex-none md:items-center"
              >
                {tabs.map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold transition md:px-4 ${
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

              <button
                type="button"
                onClick={handleLogout}
                title="Bloquear / Cerrar sesión"
                className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 md:inline-flex"
              >
                <LogOut className="h-4 w-4" />
                Salir
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Contenido principal */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 print:m-0 print:max-w-none print:p-0">
        {activeTab === 'gestion' && (
          <GestionTab
            attendees={attendees}
            stats={stats}
            search={search}
            statusFilter={statusFilter}
            loading={loading}
            onSearchChange={setSearch}
            onStatusFilterChange={setStatusFilter}
            onDataChanged={refreshEverything}
          />
        )}

        {activeTab === 'imprimir' && (
          <ImprimirTab
            attendees={allAttendees}
            eventSettings={eventSettings}
            onEventSettingsChange={setEventSettings}
          />
        )}

        {activeTab === 'escaner' && (
          <EscanerTab
            stats={stats}
            onScanCompleted={(updatedStats) => {
              setStats(updatedStats);
            }}
          />
        )}
      </main>
    </div>
  );
}

export default App;
