import React, { useCallback, useEffect, useState } from 'react';
import { Ban, Plus, Trash2, AlertTriangle, RefreshCw, ShieldAlert } from 'lucide-react';
import type { BlacklistEntry, BlacklistFieldType } from '../types';
import {
  addEventBlacklistEntry,
  addGlobalBlacklistEntry,
  deleteEventBlacklistEntry,
  deleteGlobalBlacklistEntry,
  fetchEventBlacklist,
  fetchGlobalBlacklist,
} from '../api';

interface BlacklistSectionProps {
  /** Si se pasa eventSlug, gestiona la lista negra del evento (mostrando también globales heredadas); si no, la global del organizador */
  eventSlug?: string;
}

const FIELD_LABELS: Record<BlacklistFieldType, string> = {
  email: 'Correo electrónico',
  telefono: 'Teléfono',
  dni: 'DNI / Documento',
};

export const BlacklistSection: React.FC<BlacklistSectionProps> = ({ eventSlug }) => {
  const [entries, setEntries] = useState<BlacklistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [fieldType, setFieldType] = useState<BlacklistFieldType>('email');
  const [value, setValue] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const res = eventSlug
        ? await fetchEventBlacklist(eventSlug)
        : await fetchGlobalBlacklist();
      setEntries(res.entries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la lista negra.');
    } finally {
      setLoading(false);
    }
  }, [eventSlug]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!value.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const payload = {
        field_type: fieldType,
        value: value.trim(),
        reason: reason.trim(),
      };
      if (eventSlug) {
        await addEventBlacklistEntry(eventSlug, payload);
      } else {
        await addGlobalBlacklistEntry(payload);
      }
      setValue('');
      setReason('');
      await loadEntries();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo añadir el bloqueo.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: number) {
    setBusy(true);
    setError(null);
    try {
      if (eventSlug) {
        await deleteEventBlacklistEntry(eventSlug, id);
      } else {
        await deleteGlobalBlacklistEntry(id);
      }
      await loadEntries();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el bloqueo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div>
        <h3 className="flex items-center gap-2 text-base font-bold text-ink sm:text-lg">
          <Ban className="h-5 w-5 text-sem-invalid" />
          {eventSlug
            ? 'Lista negra antifraude (este evento + globales)'
            : 'Lista negra global de tu organización'}
        </h3>
        <p className="mt-1 text-sm text-muted">
          Bloquea correos, teléfonos o DNIs concretos. Las personas en lista negra no podrán recibir
          nuevas entradas y serán rechazadas automáticamente en puerta (tanto online como en caché
          offline).
        </p>
      </div>

      <form onSubmit={handleAdd} className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
        <select
          value={fieldType}
          onChange={(e) => setFieldType(e.target.value as BlacklistFieldType)}
          aria-label="Tipo de dato a bloquear"
          className="rounded-xl border border-line bg-bg px-3 py-2.5 text-sm font-semibold text-ink focus:border-brand-accent focus:outline-none sm:col-span-3"
        >
          <option value="email">Correo electrónico</option>
          <option value="telefono">Teléfono</option>
          <option value="dni">DNI / Documento</option>
        </select>

        <input
          type="text"
          required
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={
            fieldType === 'email'
              ? 'bloqueado@correo.com'
              : fieldType === 'telefono'
                ? '600123456'
                : '12345678A'
          }
          className="rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-brand-accent focus:outline-none sm:col-span-4"
        />

        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Motivo (opcional)"
          className="rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-brand-accent focus:outline-none sm:col-span-3"
        />

        <button
          type="submit"
          disabled={busy || !value.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sem-invalid px-4 py-2.5 text-sm font-bold text-white transition hover:opacity-90 disabled:opacity-45 sm:col-span-2"
        >
          <Plus className="h-4 w-4" />
          Bloquear
        </button>
      </form>

      {error && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-3.5 py-2.5 text-xs font-semibold text-sem-invalid">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="mt-4 flex items-center gap-2 text-xs text-muted">
          <RefreshCw className="h-3.5 w-3.5 animate-spin text-brand-accent" />
          Cargando lista negra...
        </div>
      ) : entries.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-line bg-bg px-4 py-4 text-center text-xs text-muted">
          No hay bloqueos activos en la lista negra.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-bg">
          {entries.map((entry) => {
            const isInheritedGlobal = Boolean(eventSlug && entry.event_id === null);
            return (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-sem-invalid/15 px-2 py-0.5 text-[11px] font-extrabold text-sem-invalid uppercase">
                    <ShieldAlert className="h-3 w-3" />
                    {FIELD_LABELS[entry.field_type] || entry.field_type}
                  </span>
                  <code className="font-mono text-xs font-bold text-ink">
                    {entry.normalized_value}
                  </code>
                  {isInheritedGlobal && (
                    <span className="rounded bg-brand-soft px-1.5 py-0.5 text-[10px] font-bold text-brand-accent">
                      GLOBAL
                    </span>
                  )}
                  {entry.reason && (
                    <span className="text-xs text-muted">— {entry.reason}</span>
                  )}
                </div>

                {!isInheritedGlobal && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDelete(entry.id)}
                    title="Quitar de la lista negra"
                    className="rounded-lg p-1.5 text-muted hover:bg-sem-invalid/15 hover:text-sem-invalid"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
