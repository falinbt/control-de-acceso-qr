import React, { useState } from 'react';
import { Tag, Plus, Trash2, AlertTriangle } from 'lucide-react';
import type { CustomTag, TagTone } from '../types';
import { createCustomTag, deleteCustomTag } from '../api';

interface TagsManagerSectionProps {
  tags: CustomTag[];
  onTagsChanged: () => Promise<void>;
  compact?: boolean;
}

export function getTagToneClasses(tone: TagTone | string): string {
  if (tone === 'valid') return 'border-sem-valid/35 bg-sem-valid/12 text-sem-valid';
  if (tone === 'warn') return 'border-sem-warn/35 bg-sem-warn/12 text-sem-warn';
  if (tone === 'invalid') return 'border-sem-invalid/35 bg-sem-invalid/12 text-sem-invalid';
  return 'border-brand-accent/30 bg-brand-soft text-brand-accent';
}

export const TagsManagerSection: React.FC<TagsManagerSectionProps> = ({
  tags,
  onTagsChanged,
  compact = false,
}) => {
  const [nombre, setNombre] = useState('');
  const [tone, setTone] = useState<TagTone>('brand');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await createCustomTag(nombre.trim(), tone);
      setNombre('');
      await onTagsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la etiqueta.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(id: number) {
    setBusy(true);
    setError(null);
    try {
      await deleteCustomTag(id);
      await onTagsChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar la etiqueta.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className={`rounded-2xl border border-line bg-surface ${compact ? 'p-4' : 'p-5 sm:p-6'}`}
    >
      <div>
        <h3 className="flex items-center gap-2 text-base font-bold text-ink sm:text-lg">
          <Tag className="h-5 w-5 text-brand-accent" />
          Etiquetas visuales permanentes
        </h3>
        <p className="mt-1 text-sm text-muted">
          Además de las etiquetas predeterminadas (<strong>PERSONAL</strong>,{' '}
          <strong>FAMILIA</strong>, <strong>VIP</strong>, <strong>MENOR DE EDAD</strong>,{' '}
          <strong>CON CONSUMICIÓN</strong>, <strong>PRENSA</strong>), crea tus propias etiquetas
          permanentes para destacarlas en grande al escanear en puerta.
        </p>
      </div>

      {/* Lista de etiquetas */}
      <div className="mt-4 flex flex-wrap gap-2">
        {tags.map((t) => (
          <span
            key={t.id}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold tracking-wide uppercase ${getTagToneClasses(t.tone)}`}
          >
            {t.nombre}
            {!t.is_default && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDelete(t.id)}
                title={`Eliminar etiqueta ${t.nombre}`}
                className="ml-0.5 rounded p-0.5 opacity-75 hover:opacity-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </span>
        ))}
      </div>

      {/* Formulario añadir etiqueta permanente */}
      <form onSubmit={handleAdd} className="mt-4 flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          maxLength={36}
          placeholder="Nueva etiqueta permanente (ej. BACKSTAGE, INVITADO, ALERGIA...)"
          className="flex-1 rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink uppercase placeholder:normal-case placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
        />

        <select
          value={tone}
          onChange={(e) => setTone(e.target.value as TagTone)}
          aria-label="Color semántico de la etiqueta"
          className="rounded-xl border border-line bg-bg px-3 py-2.5 text-sm font-semibold text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
        >
          <option value="brand">Azul institucional</option>
          <option value="valid">Verde destacado</option>
          <option value="warn">Ámbar aviso / VIP</option>
          <option value="invalid">Rojo alerta / restricción</option>
        </select>

        <button
          type="submit"
          disabled={busy || nombre.trim().length < 2}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand px-4 py-2.5 text-sm font-bold text-on-brand hover:bg-brand-hover disabled:opacity-45"
        >
          <Plus className="h-4 w-4" />
          Añadir etiqueta
        </button>
      </form>

      {error && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-3 py-2 text-xs font-semibold text-sem-invalid">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </section>
  );
};
