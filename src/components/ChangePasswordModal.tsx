import React, { useState } from 'react';
import { KeyRound, AlertTriangle, CheckCircle2, X } from 'lucide-react';
import type { ManagerAccount } from '../types';
import { changeManagerPassword } from '../api';

interface ChangePasswordModalProps {
  mandatory: boolean;
  username: string;
  onSuccess: (updated: ManagerAccount) => void;
  onClose?: () => void;
}

export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({
  mandatory,
  username,
  onSuccess,
  onClose,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 6) {
      setError('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Las contraseñas nuevas no coinciden.');
      return;
    }
    setSaving(true);
    try {
      const res = await changeManagerPassword(currentPassword, newPassword);
      onSuccess(res.manager);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo actualizar la contraseña.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-brand-soft p-2.5 text-brand-accent">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-ink">
                {mandatory ? 'Crea tu contraseña privada' : 'Cambiar mi contraseña'}
              </h3>
              <p className="text-xs text-muted">Cuenta @{username}</p>
            </div>
          </div>
          {!mandatory && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-muted hover:bg-brand-soft hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <p className="mt-3 text-sm text-muted">
          {mandatory
            ? 'Por seguridad, sustituye la contraseña inicial entregada por el administrador por una clave personal que solo conozcas tú.'
            : 'Introduce tu contraseña actual y elige una nueva clave privada (mín. 6 caracteres).'}
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">
              Contraseña actual
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">
              Nueva contraseña (mín. 6 caracteres)
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-muted">
              Repite la nueva contraseña
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
            />
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-3 py-2 text-xs font-semibold text-sem-invalid">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            {!mandatory && onClose && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-line bg-bg px-4 py-2.5 text-sm font-semibold text-ink hover:bg-brand-soft"
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand hover:bg-brand-hover disabled:opacity-50"
            >
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Guardando...' : 'Guardar contraseña'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
