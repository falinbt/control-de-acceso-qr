import React, { useCallback, useEffect, useState } from 'react';
import { Clock, Plus, Trash2, AlertTriangle, RefreshCw } from 'lucide-react';
import type { TimeWindowRule } from '../types';
import {
  deleteTimeWindowRule,
  fetchTimeWindowRules,
  saveTimeWindowRule,
} from '../api';

interface TimeWindowSectionProps {
  eventSlug: string;
}

export const TimeWindowSection: React.FC<TimeWindowSectionProps> = ({ eventSlug }) => {
  const [rules, setRules] = useState<TimeWindowRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [nombre, setNombre] = useState('Familia');
  const [horaInicio, setHoraInicio] = useState('');
  const [horaLimite, setHoraLimite] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRules = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetchTimeWindowRules(eventSlug);
      setRules(res.rules.filter((r) => r.hora_inicio || r.hora_limite));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las franjas horarias.');
    } finally {
      setLoading(false);
    }
  }, [eventSlug]);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return;
    if (!horaInicio && !horaLimite) {
      setError('Indica al menos una hora de inicio o una hora límite.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await saveTimeWindowRule(eventSlug, {
        nombre: nombre.trim(),
        hora_inicio: horaInicio,
        hora_limite: horaLimite,
      });
      setHoraInicio('');
      setHoraLimite('');
      await loadRules();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la franja horaria.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: number) {
    setBusy(true);
    setError(null);
    try {
      await deleteTimeWindowRule(eventSlug, id);
      await loadRules();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la regla.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div>
        <h3 className="flex items-center gap-2 text-base font-bold text-ink sm:text-lg">
          <Clock className="h-5 w-5 text-brand-accent" />
          Restricción por franja horaria
        </h3>
        <p className="mt-1 text-sm text-muted">
          Configura horarios límite de acceso por modalidad o tipo de entrada (ej.{' '}
          <strong className="text-ink">&quot;Válida solo hasta las 01:00&quot;</strong> o{' '}
          <strong className="text-ink">&quot;Acceso entre 18:00 y 20:00&quot;</strong>). Usa{' '}
          <code className="rounded bg-bg px-1 py-0.5 text-xs font-bold text-ink">*</code> para
          aplicarlo a todas las entradas del evento.
        </p>
      </div>

      <form onSubmit={handleSave} className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-12">
        <div className="sm:col-span-4">
          <label className="mb-1 block text-xs font-semibold text-muted">
            Tipo de entrada (o * para todas)
          </label>
          <input
            type="text"
            required
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej. Familia, Personal, VIP, *"
            className="w-full rounded-xl border border-line bg-bg px-3.5 py-2 text-sm text-ink focus:border-brand-accent focus:outline-none"
          />
        </div>

        <div className="sm:col-span-3">
          <label className="mb-1 block text-xs font-semibold text-muted">
            Hora inicio (opcional)
          </label>
          <input
            type="time"
            value={horaInicio}
            onChange={(e) => setHoraInicio(e.target.value)}
            className="w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-ink focus:border-brand-accent focus:outline-none"
          />
        </div>

        <div className="sm:col-span-3">
          <label className="mb-1 block text-xs font-semibold text-muted">
            Hora límite (opcional)
          </label>
          <input
            type="time"
            value={horaLimite}
            onChange={(e) => setHoraLimite(e.target.value)}
            className="w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm text-ink focus:border-brand-accent focus:outline-none"
          />
        </div>

        <div className="flex items-end sm:col-span-2">
          <button
            type="submit"
            disabled={busy || !nombre.trim() || (!horaInicio && !horaLimite)}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-sm font-bold text-on-brand hover:bg-brand-hover disabled:opacity-45"
          >
            <Plus className="h-4 w-4" />
            Guardar
          </button>
        </div>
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
          Cargando reglas horarias...
        </div>
      ) : rules.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-line bg-bg px-4 py-4 text-center text-xs text-muted">
          Sin restricciones horarias configuradas (las entradas se validan a cualquier hora).
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-line rounded-xl border border-line bg-bg">
          {rules.map((r) => (
            <li
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg border border-brand-accent/25 bg-brand-soft px-2.5 py-0.5 text-xs font-bold text-brand-accent">
                  {r.nombre === '*' ? 'Todas las entradas' : r.nombre}
                </span>
                <span className="text-xs font-semibold text-ink">
                  {r.hora_inicio && r.hora_limite
                    ? `Acceso permitido entre ${r.hora_inicio} y ${r.hora_limite}`
                    : r.hora_limite
                      ? `Válida solo hasta las ${r.hora_limite}`
                      : `Válida a partir de las ${r.hora_inicio}`}
                </span>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDelete(r.id)}
                title="Eliminar restricción horaria"
                className="rounded-lg p-1.5 text-muted hover:bg-sem-invalid/15 hover:text-sem-invalid"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
