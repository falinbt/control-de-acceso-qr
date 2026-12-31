import React, { useCallback, useEffect, useState } from 'react';
import {
  UserCog,
  UserPlus,
  Wand2,
  Eye,
  EyeOff,
  Copy,
  Check,
  Ban,
  CheckCircle2,
  KeyRound,
  Trash2,
  AlertTriangle,
  RefreshCw,
  Calendar,
  Hash,
  Pencil,
  X,
  ClipboardList,
} from 'lucide-react';
import type { ManagerAccount } from '../types';
import {
  createManagerAccount,
  deleteManagerAccount,
  fetchManagers,
  resetManagerAccountPassword,
  updateManagerAccount,
} from '../api';
import { ActivityReportModal } from './ActivityReportModal';

function generateTempPassword(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'Org-';
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

interface ManagersSectionProps {
  onManagersChanged?: () => Promise<void> | void;
  refreshTrigger?: number;
}

export const ManagersSection: React.FC<ManagersSectionProps> = ({
  onManagersChanged,
  refreshTrigger = 0,
}) => {
  const [managers, setManagers] = useState<ManagerAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Formulario de creación
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [maxEvents, setMaxEvents] = useState('0');
  const [expiresAt, setExpiresAt] = useState('');
  const [mustChange, setMustChange] = useState(true);
  const [creating, setCreating] = useState(false);

  // Mensaje de bienvenida listo para copiar
  const [welcomeText, setWelcomeText] = useState<string | null>(null);
  const [copiedWelcome, setCopiedWelcome] = useState(false);

  // Acciones por fila
  const [busyId, setBusyId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ManagerAccount | null>(null);
  const [reportTarget, setReportTarget] = useState<ManagerAccount | null>(null);
  const [editTarget, setEditTarget] = useState<ManagerAccount | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editMaxEvents, setEditMaxEvents] = useState('0');
  const [editExpiresAt, setEditExpiresAt] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const loadManagers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchManagers();
      setManagers(res.managers);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar los gestores.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadManagers();
  }, [loadManagers, refreshTrigger]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setWelcomeText(null);
    try {
      const res = await createManagerAccount({
        username: username.trim(),
        display_name: displayName.trim(),
        email: email.trim(),
        password,
        max_events: Number.parseInt(maxEvents, 10) || 0,
        expires_at: expiresAt.trim(),
        must_change_password: mustChange,
      });
      setWelcomeText(res.welcomeMessage);
      setUsername('');
      setDisplayName('');
      setEmail('');
      setPassword('');
      setMaxEvents('0');
      setExpiresAt('');
      setMustChange(true);
      await loadManagers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el gestor.');
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleActive(m: ManagerAccount) {
    setBusyId(m.id);
    setError(null);
    try {
      await updateManagerAccount(m.id, { active: !m.active });
      await loadManagers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cambiar el estado del gestor.');
    } finally {
      setBusyId(null);
    }
  }

  async function handleResetPass(m: ManagerAccount) {
    setBusyId(m.id);
    setError(null);
    try {
      const temp = generateTempPassword();
      const res = await resetManagerAccountPassword(m.id, temp, true);
      setWelcomeText(res.welcomeMessage);
      await loadManagers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo restablecer la clave.');
    } finally {
      setBusyId(null);
    }
  }

  function openEditUserModal(m: ManagerAccount) {
    setEditTarget(m);
    setEditUsername(m.username);
    setEditDisplayName(m.display_name);
    setEditEmail(m.email || '');
    setEditMaxEvents(String(m.max_events ?? 0));
    setEditExpiresAt(m.expires_at || '');
    setEditError(null);
  }

  async function handleSaveEditUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;
    const cleanUser = editUsername.trim();
    if (cleanUser.length < 3 || cleanUser.length > 32) {
      setEditError('El usuario debe tener entre 3 y 32 caracteres.');
      return;
    }
    const parsedMax = Math.max(0, Number.parseInt(editMaxEvents, 10) || 0);
    setSavingEdit(true);
    setEditError(null);
    setError(null);
    setStatusNotice(null);
    try {
      const res = await updateManagerAccount(editTarget.id, {
        username: cleanUser,
        display_name: editDisplayName.trim() || cleanUser,
        email: editEmail.trim(),
        max_events: parsedMax,
        expires_at: editExpiresAt.trim(),
      });
      if (res.noticeMessage) {
        setWelcomeText(res.noticeMessage);
      } else {
        setStatusNotice(
          `Gestor @${res.manager.username} actualizado (límite: ${
            res.manager.max_events > 0 ? `${res.manager.max_events} evento(s)` : 'ilimitado'
          }${res.manager.expires_at ? ` · caduca ${res.manager.expires_at}` : ''}).`
        );
      }
      setEditTarget(null);
      await loadManagers();
      if (onManagersChanged) await onManagersChanged();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'No se pudo actualizar el gestor.');
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    setError(null);
    try {
      await deleteManagerAccount(deleteTarget.id);
      setDeleteTarget(null);
      await loadManagers();
      if (onManagersChanged) await onManagersChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el gestor.');
    } finally {
      setBusyId(null);
    }
  }

  function handleCopyWelcome() {
    if (!welcomeText) return;
    navigator.clipboard?.writeText(welcomeText).catch(() => {});
    setCopiedWelcome(true);
    setTimeout(() => setCopiedWelcome(false), 2000);
  }

  return (
    <section className="space-y-5 rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div>
        <h3 className="flex items-center gap-2 text-lg font-bold text-ink">
          <UserCog className="h-5 w-5 text-brand-accent" />
          Cuentas de Gestores / Organizadores autorizados
        </h3>
        <p className="mt-1 text-sm text-muted">
          Crea y revoca cuentas para organizadores externos. Cada gestor solo puede ver y gestionar{' '}
          <strong className="text-ink">sus propios eventos, su logo y sus etiquetas</strong>. Al
          revocar una cuenta, su sesión activa se cierra al instante.
        </p>
      </div>

      {/* Alta de nuevo gestor */}
      <form
        onSubmit={handleCreate}
        className="space-y-4 rounded-xl border border-line bg-bg p-4"
      >
        <p className="text-xs font-bold tracking-wider text-muted uppercase">
          Autorizar nuevo gestor de eventos
        </p>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">
              Usuario de acceso *
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Ej. sala_central"
              className="w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">
              Nombre / Organización
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ej. Eventos Levante SL"
              className="w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">
              Correo de contacto (opcional)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contacto@empresa.es"
              className="w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">
              Contraseña inicial * (mín. 6)
            </label>
            <div className="flex gap-1.5">
              <div className="relative flex-1">
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Contraseña inicial"
                  autoComplete="new-password"
                  className="w-full rounded-xl border border-line bg-surface py-2 pr-9 pl-3 font-mono text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((p) => !p)}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPassword(generateTempPassword());
                  setShowPass(true);
                }}
                title="Generar contraseña segura"
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-line bg-surface px-2.5 py-2 text-xs font-bold text-brand-accent hover:bg-brand-soft"
              >
                <Wand2 className="h-3.5 w-3.5" />
                Generar
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-muted">
              <Hash className="h-3.5 w-3.5 text-brand-accent" />
              Límite de eventos (0 = ilimitado)
            </label>
            <input
              type="number"
              min={0}
              max={500}
              value={maxEvents}
              onChange={(e) => setMaxEvents(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-muted">
              <Calendar className="h-3.5 w-3.5 text-brand-accent" />
              Caducidad del acceso (opcional)
            </label>
            <input
              type="date"
              value={expiresAt}
              onChange={(e) => setExpiresAt(e.target.value)}
              className="w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-muted">
            <input
              type="checkbox"
              checked={mustChange}
              onChange={(e) => setMustChange(e.target.checked)}
              className="h-4 w-4 accent-brand"
            />
            Pedir cambio de contraseña obligatorio en su primer inicio de sesión
          </label>

          <button
            type="submit"
            disabled={creating || !username.trim() || password.length < 6}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand transition hover:bg-brand-hover disabled:opacity-45"
          >
            <UserPlus className="h-4 w-4" />
            {creating ? 'Creando gestor...' : 'Crear cuenta de gestor'}
          </button>
        </div>
      </form>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-4 py-3 text-sm font-medium text-sem-invalid">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {statusNotice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-sem-valid/35 bg-sem-valid/10 px-4 py-3 text-sm font-semibold text-sem-valid">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {statusNotice}
          </span>
          <button
            type="button"
            onClick={() => setStatusNotice(null)}
            className="text-xs font-bold underline"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Mensaje de bienvenida listo para copiar y responder a spamfbt004@gmail.com */}
      {welcomeText && (
        <div className="space-y-2.5 rounded-xl border border-sem-valid/35 bg-sem-valid/10 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-sem-valid uppercase">
              <CheckCircle2 className="h-4 w-4" />
              Credenciales listas para responder al solicitante
            </span>
            <button
              type="button"
              onClick={handleCopyWelcome}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-bold text-on-brand hover:bg-brand-hover"
            >
              {copiedWelcome ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Mensaje copiado
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copiar mensaje de bienvenida
                </>
              )}
            </button>
          </div>
          <pre className="overflow-x-auto rounded-lg border border-line bg-bg p-3 font-mono text-xs whitespace-pre-wrap text-ink">
            {welcomeText}
          </pre>
        </div>
      )}

      {/* Listado de gestores */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-sm text-muted">
          <RefreshCw className="h-4 w-4 animate-spin text-brand-accent" />
          Cargando cuentas de gestores...
        </div>
      ) : managers.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-bg px-4 py-6 text-center text-sm text-muted">
          Todavía no has autorizado ninguna cuenta de gestor externo.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line bg-bg">
          <table className="w-full min-w-[700px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-surface text-xs font-bold tracking-wider text-muted uppercase">
                <th className="px-4 py-3">Usuario / Organización</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Eventos</th>
                <th className="px-4 py-3">Caducidad</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {managers.map((m) => {
                const isBusy = busyId === m.id;
                return (
                  <tr key={m.id} className="hover:bg-brand-soft/35">
                    <td className="px-4 py-3">
                      <p className="font-bold text-ink">
                        <span className="font-mono text-brand-accent">@{m.username}</span>{' '}
                        <span className="font-semibold text-ink">· {m.display_name}</span>
                      </p>
                      {m.email && <p className="text-xs text-muted">{m.email}</p>}
                    </td>
                    <td className="px-4 py-3">
                      {!m.active ? (
                        <span className="inline-flex rounded-full bg-sem-invalid/15 px-2.5 py-0.5 text-xs font-bold text-sem-invalid">
                          Revocado
                        </span>
                      ) : m.is_expired ? (
                        <span className="inline-flex rounded-full bg-sem-warn/15 px-2.5 py-0.5 text-xs font-bold text-sem-warn">
                          Caducado
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full bg-sem-valid/15 px-2.5 py-0.5 text-xs font-bold text-sem-valid">
                          Activo
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-semibold text-ink">
                      {m.events_count} / {m.max_events > 0 ? m.max_events : '∞'}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted">
                      {m.expires_at || 'Sin caducidad'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleActive(m)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
                            m.active
                              ? 'border-sem-warn/40 bg-sem-warn/10 text-sem-warn hover:bg-sem-warn/20'
                              : 'border-sem-valid/40 bg-sem-valid/10 text-sem-valid hover:bg-sem-valid/20'
                          }`}
                        >
                          {m.active ? (
                            <>
                              <Ban className="h-3.5 w-3.5" />
                              Revocar
                            </>
                          ) : (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Reactivar
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setReportTarget(m)}
                          title="Ver y exportar reporte completo de movimientos, cambios del admin y errores"
                          className="inline-flex items-center gap-1 rounded-lg border border-brand-accent/35 bg-brand-soft px-2.5 py-1.5 text-xs font-bold text-brand-accent hover:bg-brand hover:text-on-brand disabled:opacity-50"
                        >
                          <ClipboardList className="h-3.5 w-3.5" />
                          Reporte
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => openEditUserModal(m)}
                          title="Editar usuario, límite de eventos y caducidad (solo administrador)"
                          className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-bold text-ink hover:bg-brand-soft disabled:opacity-50"
                        >
                          <Pencil className="h-3.5 w-3.5 text-brand-accent" />
                          Editar
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleResetPass(m)}
                          title="Regenerar nueva contraseña temporal sin enviar ningún correo"
                          className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-bold text-ink hover:bg-brand-soft disabled:opacity-50"
                        >
                          <KeyRound className="h-3.5 w-3.5 text-brand-accent" />
                          Nueva clave
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setDeleteTarget(m)}
                          title="Eliminar cuenta de gestor"
                          className="rounded-lg p-1.5 text-muted hover:bg-sem-invalid/15 hover:text-sem-invalid disabled:opacity-50"
                        >
                          <Trash2 className="h-4 w-4" />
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

      {editTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Editar organizador"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="text-lg font-bold text-ink">Editar cuenta de organizador</h4>
                <p className="mt-0.5 text-xs text-muted">
                  Usuario actual:{' '}
                  <span className="font-mono font-bold text-brand-accent">
                    @{editTarget.username}
                  </span>{' '}
                  · {editTarget.events_count} evento(s) creados
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="rounded-lg p-1 text-muted hover:bg-brand-soft hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2.5 text-xs leading-relaxed text-muted">
              Modifica el usuario, el <strong className="text-ink">límite de eventos</strong> o la
              caducidad sin eliminar la cuenta ni perder sus eventos. Si cambias el usuario, se
              reflejará automáticamente en sus eventos y en las entradas de los asistentes.
            </p>

            <form onSubmit={handleSaveEditUser} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted">
                  Usuario de acceso *
                </label>
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={32}
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  placeholder="Ej. sala_nueva"
                  className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 font-mono text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted">
                    Nombre / Organización
                  </label>
                  <input
                    type="text"
                    value={editDisplayName}
                    onChange={(e) => setEditDisplayName(e.target.value)}
                    placeholder="Nombre visible"
                    className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-muted">
                    Correo de contacto
                  </label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="contacto@empresa.es"
                    className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-muted">
                    <Hash className="h-3.5 w-3.5 text-brand-accent" />
                    Límite de eventos (0 = ∞)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={editMaxEvents}
                    onChange={(e) => setEditMaxEvents(e.target.value)}
                    className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm font-semibold text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                  />
                  <p className="mt-1 text-[11px] text-muted">
                    Usa <strong className="text-ink">0</strong> para eventos ilimitados.
                  </p>
                </div>

                <div>
                  <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-muted">
                    <Calendar className="h-3.5 w-3.5 text-brand-accent" />
                    Caducidad (opcional)
                  </label>
                  <input
                    type="date"
                    value={editExpiresAt}
                    onChange={(e) => setEditExpiresAt(e.target.value)}
                    className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                  />
                  {editExpiresAt && (
                    <button
                      type="button"
                      onClick={() => setEditExpiresAt('')}
                      className="mt-1 text-[11px] font-semibold text-brand-accent hover:underline"
                    >
                      Quitar fecha de caducidad
                    </button>
                  )}
                </div>
              </div>

              {editError && (
                <div className="flex items-start gap-2 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-3 py-2 text-xs font-semibold text-sem-invalid">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditTarget(null)}
                  className="rounded-xl border border-line bg-bg px-4 py-2 text-sm font-semibold text-ink hover:bg-brand-soft"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-bold text-on-brand hover:bg-brand-hover disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {savingEdit ? 'Guardando...' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {reportTarget && (
        <ActivityReportModal
          kind="manager"
          targetId={reportTarget.id}
          targetLabel={`@${reportTarget.username}${
            reportTarget.display_name ? ` · ${reportTarget.display_name}` : ''
          }`}
          onClose={() => setReportTarget(null)}
        />
      )}

      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <h4 className="text-lg font-bold text-ink">
              ¿Eliminar la cuenta @{deleteTarget.username}?
            </h4>
            <p className="mt-1.5 text-sm text-muted">
              El usuario perderá el acceso inmediatamente. Sus eventos existentes se conservarán
              reasignados al administrador principal para evitar pérdidas accidentales.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-xl border border-line bg-bg px-4 py-2 text-sm font-semibold text-ink hover:bg-brand-soft"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="rounded-xl bg-sem-invalid px-4 py-2 text-sm font-bold text-white hover:opacity-90"
              >
                Sí, eliminar gestor
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
