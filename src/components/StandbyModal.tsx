import React, { useEffect, useState } from 'react';
import {
  PauseCircle,
  PlayCircle,
  ShieldCheck,
  X,
  Plus,
  Users,
  UserCog,
  AlertTriangle,
  CheckCircle2,
  SlidersHorizontal,
  Search,
} from 'lucide-react';
import type {
  AdminRegisteredUser,
  ManagerAccount,
  StandbyDisabledFeatures,
  StandbyFeatureKey,
  StandbySettings,
} from '../types';
import { updateAdminStandby } from '../api';

interface StandbyModalProps {
  initialSettings: StandbySettings;
  adminUsername: string;
  managers: ManagerAccount[];
  registeredUsers: AdminRegisteredUser[];
  onSaved: (updated: StandbySettings) => void;
  onClose: () => void;
}

const FEATURE_OPTIONS: Array<{
  key: StandbyFeatureKey;
  label: string;
  description: string;
}> = [
  {
    key: 'user_portal',
    label: 'Portal de asistentes («Mis Entradas» y descargas PNG)',
    description: 'Pausa el inicio de sesión y la consulta/descarga de entradas de usuarios básicos.',
  },
  {
    key: 'user_registration',
    label: 'Registro de nuevos asistentes',
    description: 'Impide crear nuevas cuentas de usuario asistente mientras realizas cambios.',
  },
  {
    key: 'organizer_panel',
    label: 'Panel y gestión de organizadores',
    description: 'Deshabilita la creación/edición de eventos, subidas de Excel, altas y anulaciones.',
  },
  {
    key: 'door_scanner',
    label: 'Lector QR en puerta (Escáner y caché offline)',
    description: 'Detiene las validaciones QR, búsquedas en puerta y sincronización offline.',
  },
  {
    key: 'ticket_printing',
    label: 'Impresión A4 y descarga ZIP de entradas',
    description: 'Pausa la pestaña de impresión y la generación de archivos ZIP de entradas.',
  },
  {
    key: 'password_resets',
    label: 'Restablecimiento de contraseñas',
    description: 'Pausa temporalmente el uso de enlaces de restablecimiento de contraseña.',
  },
];

export const StandbyModal: React.FC<StandbyModalProps> = ({
  initialSettings,
  adminUsername,
  managers,
  registeredUsers,
  onSaved,
  onClose,
}) => {
  const [enabled, setEnabled] = useState(initialSettings.enabled);
  const [message, setMessage] = useState(initialSettings.message);
  const [features, setFeatures] = useState<StandbyDisabledFeatures>(
    initialSettings.disabled_features
  );
  const [exemptManagers, setExemptManagers] = useState<string[]>(initialSettings.exempt_managers);
  const [exemptUsers, setExemptUsers] = useState<string[]>(initialSettings.exempt_users);

  const [manualManagerInput, setManualManagerInput] = useState('');
  const [manualUserInput, setManualUserInput] = useState('');
  const [userPickerSearch, setUserPickerSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEnabled(initialSettings.enabled);
    setMessage(initialSettings.message);
    setFeatures(initialSettings.disabled_features);
    setExemptManagers(initialSettings.exempt_managers);
    setExemptUsers(initialSettings.exempt_users);
  }, [initialSettings]);

  const disabledCount = Object.values(features).filter(Boolean).length;

  function toggleFeature(key: StandbyFeatureKey) {
    setFeatures((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  function setAllFeatures(val: boolean) {
    setFeatures({
      user_portal: val,
      user_registration: val,
      organizer_panel: val,
      door_scanner: val,
      ticket_printing: val,
      password_resets: val,
    });
  }

  function toggleExemptManager(username: string) {
    const clean = username.trim().toLowerCase().replace(/^@+/, '');
    if (!clean) return;
    setExemptManagers((prev) =>
      prev.includes(clean) ? prev.filter((u) => u !== clean) : [...prev, clean]
    );
  }

  function handleAddManualManager() {
    const clean = manualManagerInput
      .trim()
      .toLowerCase()
      .replace(/^@+/, '')
      .replace(/[^a-z0-9._-]/g, '');
    if (!clean) return;
    if (!exemptManagers.includes(clean)) {
      setExemptManagers((prev) => [...prev, clean]);
    }
    setManualManagerInput('');
  }

  function toggleExemptUser(email: string) {
    const clean = email.trim().toLowerCase();
    if (!clean) return;
    setExemptUsers((prev) =>
      prev.includes(clean) ? prev.filter((e) => e !== clean) : [...prev, clean]
    );
  }

  function handleAddManualUser() {
    const clean = manualUserInput.trim().toLowerCase();
    if (!clean || !clean.includes('@')) return;
    if (!exemptUsers.includes(clean)) {
      setExemptUsers((prev) => [...prev, clean]);
    }
    setManualUserInput('');
  }

  async function handleSubmit(nextEnabledOverride?: boolean) {
    const finalEnabled =
      nextEnabledOverride !== undefined ? nextEnabledOverride : enabled;
    setSaving(true);
    setError(null);
    try {
      const res = await updateAdminStandby({
        enabled: finalEnabled,
        message: message.trim(),
        disabled_features: features,
        exempt_managers: exemptManagers,
        exempt_users: exemptUsers,
      });
      onSaved(res.standby);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el modo Standby.');
    } finally {
      setSaving(false);
    }
  }

  const filteredRegisteredUsers = registeredUsers.filter((u) =>
    !userPickerSearch.trim()
      ? true
      : u.email.toLowerCase().includes(userPickerSearch.trim().toLowerCase())
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configurar Modo Standby"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs sm:p-5"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl">
        {/* Cabecera fija */}
        <div className="flex items-start justify-between gap-3 border-b border-line bg-bg px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div
              className={`rounded-xl p-2.5 ${
                enabled
                  ? 'bg-sem-warn/15 text-sem-warn'
                  : 'bg-brand-soft text-brand-accent'
              }`}
            >
              <PauseCircle className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-ink">
                Modo Standby / Mantenimiento temporal
              </h3>
              <p className="text-xs text-muted">
                Pausa funciones concretas mientras aplicas novedades y reactiva la app cuando estés
                listo.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1.5 text-muted hover:bg-brand-soft hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Contenido con scroll */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Garantía del administrador maestro */}
          <div className="flex items-start gap-2.5 rounded-xl border border-brand-accent/30 bg-brand-soft px-4 py-3 text-xs">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-accent" />
            <p className="text-ink">
              El usuario maestro <strong className="font-mono">@{adminUsername}</strong>{' '}
              <strong>nunca se deshabilita</strong> y siempre podrá iniciar sesión, gestionar la app
              y desactivar el modo Standby en cualquier momento.
            </p>
          </div>

          {/* Interruptor maestro de Standby */}
          <div className="flex flex-col gap-3 rounded-xl border border-line bg-bg p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-bold text-ink">
                Estado del Modo Standby:{' '}
                <span className={enabled ? 'text-sem-warn' : 'text-sem-valid'}>
                  {enabled ? 'ACTIVO (app en pausa parcial/total)' : 'DESACTIVADO (app operativa)'}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-muted">
                {enabled
                  ? `${disabledCount} de ${FEATURE_OPTIONS.length} funciones seleccionadas quedarán pausadas para usuarios no excluidos.`
                  : 'Actívalo para pausar las funciones que selecciones debajo.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEnabled((prev) => !prev)}
              className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                enabled
                  ? 'border border-sem-warn/40 bg-sem-warn/15 text-sem-warn hover:bg-sem-warn/25'
                  : 'bg-brand text-on-brand hover:bg-brand-hover'
              }`}
            >
              {enabled ? (
                <>
                  <PauseCircle className="h-4 w-4" />
                  Standby seleccionado
                </>
              ) : (
                <>
                  <PlayCircle className="h-4 w-4" />
                  Activar Standby
                </>
              )}
            </button>
          </div>

          {/* Mensaje visible */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-ink">
              Mensaje visible para los usuarios durante el Standby
            </label>
            <textarea
              rows={2}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Ej. Estamos actualizando la plataforma con novedades. Volvemos en unos minutos."
              className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
            />
          </div>

          {/* 1. Opciones granulares: qué deshabilitar y qué mantener activo */}
          <div className="space-y-3 rounded-xl border border-line bg-bg p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="flex items-center gap-1.5 text-sm font-bold text-ink">
                <SlidersHorizontal className="h-4 w-4 text-brand-accent" />
                Funciones a deshabilitar temporalmente
              </h4>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setAllFeatures(true)}
                  className="font-bold text-sem-warn hover:underline"
                >
                  Deshabilitar todas
                </button>
                <span className="text-muted">·</span>
                <button
                  type="button"
                  onClick={() => setAllFeatures(false)}
                  className="font-bold text-brand-accent hover:underline"
                >
                  Mantener todas activas
                </button>
              </div>
            </div>

            <p className="text-xs text-muted">
              Marca las funciones que quieres <strong className="text-ink">deshabilitar</strong>{' '}
              durante el Standby. Las que dejes desmarcadas seguirán funcionando normalmente.
            </p>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {FEATURE_OPTIONS.map((opt) => {
                const isDisabled = features[opt.key];
                return (
                  <label
                    key={opt.key}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition ${
                      isDisabled
                        ? 'border-sem-warn/45 bg-sem-warn/10'
                        : 'border-line bg-surface hover:border-brand-accent/40'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isDisabled}
                      onChange={() => toggleFeature(opt.key)}
                      className="mt-0.5 h-4 w-4 accent-[#D97706]"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-ink">{opt.label}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-muted">
                        {opt.description}
                      </p>
                      <span
                        className={`mt-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                          isDisabled
                            ? 'bg-sem-warn/20 text-sem-warn'
                            : 'bg-sem-valid/15 text-sem-valid'
                        }`}
                      >
                        {isDisabled ? 'Se deshabilitará' : 'Seguirá activa'}
                      </span>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* 2. Menú de usuarios excluidos del Standby (Organizadores + Usuarios básicos) */}
          <div className="space-y-4 rounded-xl border border-line bg-bg p-4">
            <div>
              <h4 className="flex items-center gap-1.5 text-sm font-bold text-ink">
                <Users className="h-4 w-4 text-brand-accent" />
                Usuarios excluidos del Modo Standby (acceso permitido)
              </h4>
              <p className="mt-0.5 text-xs text-muted">
                Los organizadores y usuarios básicos añadidos aquí podrán seguir usando la app sin
                restricciones mientras realizas pruebas o cambios.
              </p>
            </div>

            {/* A) Organizadores excluidos */}
            <div className="space-y-2.5 rounded-xl border border-line bg-surface p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <UserCog className="h-3.5 w-3.5 text-brand-accent" />
                Organizadores excluidos ({exemptManagers.length})
              </p>

              {managers.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {managers.map((m) => {
                    const selected = exemptManagers.includes(m.username.toLowerCase());
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleExemptManager(m.username)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                          selected
                            ? 'border-brand bg-brand text-on-brand'
                            : 'border-line bg-bg text-ink hover:bg-brand-soft'
                        }`}
                      >
                        <span>@{m.username}</span>
                        {selected && <CheckCircle2 className="h-3 w-3" />}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="text"
                  value={manualManagerInput}
                  onChange={(e) => setManualManagerInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddManualManager();
                    }
                  }}
                  placeholder="Añadir @usuario de organizador manualmente..."
                  className="flex-1 rounded-xl border border-line bg-bg px-3 py-2 font-mono text-xs text-ink focus:border-brand-accent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddManualManager}
                  className="inline-flex items-center gap-1 rounded-xl border border-line bg-bg px-3 py-2 text-xs font-bold text-brand-accent hover:bg-brand-soft"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Añadir
                </button>
              </div>

              {exemptManagers.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {exemptManagers.map((uname) => (
                    <span
                      key={uname}
                      className="inline-flex items-center gap-1 rounded-full border border-brand-accent/30 bg-brand-soft px-2.5 py-0.5 font-mono text-[11px] font-bold text-brand-accent"
                    >
                      @{uname}
                      <button
                        type="button"
                        onClick={() => toggleExemptManager(uname)}
                        aria-label={`Quitar @${uname}`}
                        className="rounded-full p-0.5 hover:bg-brand-accent/20"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* B) Usuarios básicos (asistentes) excluidos */}
            <div className="space-y-2.5 rounded-xl border border-line bg-surface p-3.5">
              <p className="flex items-center gap-1.5 text-xs font-bold text-ink">
                <Users className="h-3.5 w-3.5 text-brand-accent" />
                Usuarios básicos (asistentes) excluidos ({exemptUsers.length})
              </p>

              {registeredUsers.length > 0 && (
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                    <input
                      type="search"
                      value={userPickerSearch}
                      onChange={(e) => setUserPickerSearch(e.target.value)}
                      placeholder="Filtrar asistentes registrados..."
                      className="w-full rounded-xl border border-line bg-bg py-1.5 pr-3 pl-8 text-xs text-ink focus:border-brand-accent focus:outline-none"
                    />
                  </div>
                  <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto pr-1">
                    {filteredRegisteredUsers.slice(0, 40).map((u) => {
                      const selected = exemptUsers.includes(u.email.toLowerCase());
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => toggleExemptUser(u.email)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold transition ${
                            selected
                              ? 'border-brand bg-brand text-on-brand'
                              : 'border-line bg-bg text-ink hover:bg-brand-soft'
                          }`}
                        >
                          <span>{u.email}</span>
                          {selected && <CheckCircle2 className="h-3 w-3" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex gap-2">
                <input
                  type="email"
                  value={manualUserInput}
                  onChange={(e) => setManualUserInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddManualUser();
                    }
                  }}
                  placeholder="Añadir correo de usuario básico manualmente..."
                  className="flex-1 rounded-xl border border-line bg-bg px-3 py-2 text-xs text-ink focus:border-brand-accent focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddManualUser}
                  className="inline-flex items-center gap-1 rounded-xl border border-line bg-bg px-3 py-2 text-xs font-bold text-brand-accent hover:bg-brand-soft"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Añadir
                </button>
              </div>

              {exemptUsers.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {exemptUsers.map((email) => (
                    <span
                      key={email}
                      className="inline-flex items-center gap-1 rounded-full border border-sem-valid/35 bg-sem-valid/10 px-2.5 py-0.5 font-mono text-[11px] font-bold text-sem-valid"
                    >
                      {email}
                      <button
                        type="button"
                        onClick={() => toggleExemptUser(email)}
                        aria-label={`Quitar ${email}`}
                        className="rounded-full p-0.5 hover:bg-sem-valid/20"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-3.5 py-2.5 text-xs font-semibold text-sem-invalid">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* Pie fijo con acciones claras */}
        <div className="flex flex-col-reverse gap-2 border-t border-line bg-bg px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="rounded-xl border border-line bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-brand-soft"
          >
            Cancelar
          </button>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {initialSettings.enabled && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSubmit(false)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sem-valid px-4 py-2.5 text-sm font-bold text-white hover:opacity-90 disabled:opacity-50"
              >
                <PlayCircle className="h-4 w-4" />
                Reactivar app ahora
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSubmit()}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-bold text-white transition disabled:opacity-50 ${
                enabled ? 'bg-sem-warn hover:opacity-90' : 'bg-brand hover:bg-brand-hover'
              }`}
            >
              {enabled ? <PauseCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
              {saving
                ? 'Guardando...'
                : enabled
                  ? initialSettings.enabled
                    ? 'Guardar cambios de Standby'
                    : 'Poner app en Standby'
                  : 'Guardar configuración'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
