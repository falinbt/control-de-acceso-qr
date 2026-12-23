import React, { useState } from 'react';
import { ShieldCheck, AlertTriangle, CheckCircle2, X, Eye, EyeOff, User, KeyRound } from 'lucide-react';
import type { ManagerAccount } from '../types';
import { updateAdminCredentials } from '../api';

interface AdminCredentialsModalProps {
  currentUsername: string;
  onSuccess: (updated: ManagerAccount) => Promise<void> | void;
  onClose: () => void;
}

export const AdminCredentialsModal: React.FC<AdminCredentialsModalProps> = ({
  currentUsername,
  onSuccess,
  onClose,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newUsername, setNewUsername] = useState(currentUsername);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmedUser = newUsername.trim();
    const wantsUserChange = trimmedUser.toLowerCase() !== currentUsername.toLowerCase();
    const wantsPassChange = newPassword.length > 0;

    if (!currentPassword) {
      setError('Introduce tu contraseña actual para confirmar los cambios.');
      return;
    }
    if (!wantsUserChange && !wantsPassChange) {
      setError('Modifica tu nombre de usuario o escribe una nueva contraseña para guardar.');
      return;
    }
    if (wantsUserChange && (trimmedUser.length < 3 || trimmedUser.length > 32)) {
      setError('El nombre de usuario debe tener entre 3 y 32 caracteres.');
      return;
    }
    if (wantsPassChange) {
      if (newPassword.length < 6) {
        setError('La nueva contraseña debe tener al menos 6 caracteres.');
        return;
      }
      if (newPassword !== confirmPassword) {
        setError('Las contraseñas nuevas no coinciden.');
        return;
      }
    }

    setSaving(true);
    try {
      const res = await updateAdminCredentials({
        currentPassword,
        newUsername: wantsUserChange ? trimmedUser : undefined,
        newPassword: wantsPassChange ? newPassword : undefined,
      });
      await onSuccess(res.manager);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron actualizar las credenciales.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cambiar usuario y contraseña de administrador"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-brand-soft p-2.5 text-brand-accent">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-ink">Mi usuario y contraseña</h3>
              <p className="text-xs text-muted">
                Administrador actual: <span className="font-mono font-bold text-brand-accent">@{currentUsername}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-lg p-1 text-muted hover:bg-brand-soft hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-muted">
          Puedes cambiar tu <strong className="text-ink">nombre de usuario</strong>, tu{' '}
          <strong className="text-ink">contraseña</strong> o ambos. Al cambiar tu usuario, se
          actualizará automáticamente en todos tus eventos y en las entradas visibles desde las
          cuentas de los asistentes.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted">
              <User className="h-3.5 w-3.5 text-brand-accent" />
              Nombre de usuario de administrador
            </label>
            <input
              type="text"
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              placeholder="Ej. admin_rafa"
              autoComplete="username"
              className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 font-mono text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-muted">
              Solo letras, números, puntos, guiones o guion bajo (3–32 caracteres).
            </p>
          </div>

          <div className="border-t border-line pt-3">
            <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted">
              <KeyRound className="h-3.5 w-3.5 text-brand-accent" />
              Nueva contraseña (déjala vacía para mantener la actual)
            </label>
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres (opcional)"
                autoComplete="new-password"
                className="w-full rounded-xl border border-line bg-bg py-2.5 pr-10 pl-3.5 text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {newPassword.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-muted">
                Repite la nueva contraseña
              </label>
              <input
                type={showNew ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
              />
            </div>
          )}

          <div className="border-t border-line pt-3">
            <label className="mb-1 block text-xs font-bold text-ink">
              Contraseña actual * (obligatoria para confirmar)
            </label>
            <div className="relative">
              <input
                type={showCurrent ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Tu contraseña actual"
                autoComplete="current-password"
                className="w-full rounded-xl border border-line bg-bg py-2.5 pr-10 pl-3.5 text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-3 py-2 text-xs font-semibold text-sem-invalid">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-xl border border-line bg-bg px-4 py-2.5 text-sm font-semibold text-ink hover:bg-brand-soft"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand hover:bg-brand-hover disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
