import React, { useRef, useState } from 'react';
import {
  Upload,
  Download,
  Trash2,
  Search,
  Users,
  UserPlus,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  RefreshCw,
  AlertTriangle,
  Copy,
  Check,
  RotateCcw,
  Tag,
  ShieldAlert,
  Save,
  Ban,
  Undo2,
} from 'lucide-react';
import type { Attendee, CustomTag, EventItem, Stats, StatusFilter } from '../types';
import {
  uploadExcelFile,
  createAttendee,
  toggleAttendee,
  setAttendeeRevoked,
  clearAttendees,
  updateEvent,
} from '../api';
import { getTagToneClasses, TagsManagerSection } from './TagsManagerSection';
import { BlacklistSection } from './BlacklistSection';
import { TimeWindowSection } from './TimeWindowSection';

interface GestionTabProps {
  eventSlug: string;
  currentEvent: EventItem | null;
  attendees: Attendee[];
  customTags: CustomTag[];
  canManageTags: boolean;
  stats: Stats;
  search: string;
  statusFilter: StatusFilter;
  loading: boolean;
  onSearchChange: (value: string) => void;
  onStatusFilterChange: (value: StatusFilter) => void;
  onDataChanged: () => Promise<void>;
  onTagsChanged: () => Promise<void>;
  onEventUpdated: (event: EventItem) => void;
}

const PRESET_TICKET_TYPES = ['Familia', 'Personal'] as const;

export const GestionTab: React.FC<GestionTabProps> = ({
  eventSlug,
  currentEvent,
  attendees,
  customTags,
  canManageTags,
  stats,
  search,
  statusFilter,
  loading,
  onSearchChange,
  onStatusFilterChange,
  onDataChanged,
  onTagsChanged,
  onEventUpdated,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMode, setUploadMode] = useState<'merge' | 'replace'>('merge');
  const [dragActive, setDragActive] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [revokingId, setRevokingId] = useState<number | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<Attendee | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [showClearModal, setShowClearModal] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [showTagsManager, setShowTagsManager] = useState(false);
  const [showAntifraudPanel, setShowAntifraudPanel] = useState(false);

  // Control Anti-passback configurable por evento
  const [antiPassbackValue, setAntiPassbackValue] = useState<string>(
    String(currentEvent?.anti_passback_minutes ?? 0)
  );
  const [savingAp, setSavingAp] = useState(false);
  const [savedAp, setSavedAp] = useState(false);

  // Estado del formulario de alta manual
  const nombreInputRef = useRef<HTMLInputElement>(null);
  const customTipoInputRef = useRef<HTMLInputElement>(null);
  const [isCustomTipo, setIsCustomTipo] = useState(false);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [manualForm, setManualForm] = useState({
    nombre: '',
    apellidos: '',
    email: '',
    dni: '',
    telefono: '',
    tipo_entrada: 'Familia',
    codigo_unico: '',
    cantidad: '1',
  });
  const [addingManual, setAddingManual] = useState(false);
  const [manualFeedback, setManualFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const progressPercent =
    stats.total > 0 ? Math.round((stats.entered / stats.total) * 100) : 0;

  const tagToneMap = new Map<string, string>();
  for (const t of customTags) {
    tagToneMap.set(t.nombre.toUpperCase(), t.tone);
  }

  function toggleSelectedTag(tagName: string) {
    const upper = tagName.toUpperCase();
    setSelectedTags((prev) =>
      prev.includes(upper) ? prev.filter((item) => item !== upper) : [...prev, upper]
    );
  }

  async function handleSaveAntiPassback() {
    if (!currentEvent) return;
    setSavingAp(true);
    setSavedAp(false);
    try {
      const minutes = Math.max(0, Math.min(1440, Number.parseInt(antiPassbackValue, 10) || 0));
      const res = await updateEvent(eventSlug, {
        titulo: currentEvent.titulo,
        fecha: currentEvent.fecha,
        event_date: currentEvent.event_date,
        ubicacion: currentEvent.ubicacion,
        anti_passback_minutes: minutes,
      });
      onEventUpdated(res.event);
      setAntiPassbackValue(String(res.event.anti_passback_minutes ?? 0));
      setSavedAp(true);
      setTimeout(() => setSavedAp(false), 2000);
    } finally {
      setSavingAp(false);
    }
  }

  async function processFile(file: File) {
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setFeedback({
        type: 'error',
        message: 'Formato no compatible. Por favor sube un archivo Excel (.xlsx).',
      });
      return;
    }

    setUploading(true);
    setFeedback(null);
    try {
      const result = await uploadExcelFile(eventSlug, file, uploadMode);
      const genMsg =
        result.generatedCodes > 0
          ? ` Se generaron automáticamente ${result.generatedCodes} código(s) único(s) firmados con ES256.`
          : '';
      const blMsg =
        result.blockedBlacklist && result.blockedBlacklist.length > 0
          ? ` ⚠️ ${result.blockedBlacklist.length} fila(s) bloqueada(s) por lista negra.`
          : '';
      setFeedback({
        type: 'success',
        message: `Excel procesado correctamente: ${result.processed} fila(s) importadas (${result.inserted} nuevas, ${result.updated} actualizadas).${genMsg}${blMsg}`,
      });
      await onDataChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al importar el archivo Excel.',
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  }

  async function handleToggle(attendee: Attendee) {
    setTogglingId(attendee.id);
    setFeedback(null);
    try {
      await toggleAttendee(eventSlug, attendee.id);
      await onDataChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al cambiar el estado del asistente.',
      });
    } finally {
      setTogglingId(null);
    }
  }

  async function handleRevokeAction(attendee: Attendee, revoke: boolean, reason = '') {
    setRevokingId(attendee.id);
    setFeedback(null);
    try {
      await setAttendeeRevoked(eventSlug, attendee.id, revoke, reason);
      setRevokeTarget(null);
      setRevokeReason('');
      await onDataChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo actualizar la anulación.',
      });
    } finally {
      setRevokingId(null);
    }
  }

  async function handleConfirmClear() {
    setClearing(true);
    setFeedback(null);
    try {
      await clearAttendees(eventSlug);
      setShowClearModal(false);
      setFeedback({
        type: 'success',
        message: 'Lista de asistentes vaciada correctamente. Ya puedes cargar un nuevo evento.',
      });
      await onDataChanged();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al limpiar la lista.',
      });
    } finally {
      setClearing(false);
    }
  }

  async function handleAddManual(e: React.FormEvent) {
    e.preventDefault();
    if (!manualForm.nombre.trim()) {
      setManualFeedback({
        type: 'error',
        message: 'Introduce al menos el nombre del asistente.',
      });
      return;
    }

    if (isCustomTipo && !manualForm.tipo_entrada.trim()) {
      setManualFeedback({
        type: 'error',
        message: 'Escribe el tipo de entrada personalizado o vuelve al desplegable.',
      });
      return;
    }

    const parsedQty = Math.max(1, Math.min(200, Number.parseInt(manualForm.cantidad, 10) || 1));

    setAddingManual(true);
    setManualFeedback(null);
    try {
      const res = await createAttendee(eventSlug, {
        ...manualForm,
        cantidad: parsedQty,
        etiquetas: selectedTags,
      });
      const createdList = res.attendees && res.attendees.length > 0 ? res.attendees : [res.attendee];
      const count = res.createdCount || createdList.length;
      const codesPreview =
        createdList.length <= 6
          ? createdList.map((a) => a.codigo_unico).join(', ')
          : `${createdList
              .slice(0, 5)
              .map((a) => a.codigo_unico)
              .join(', ')} y ${createdList.length - 5} más`;

      setManualFeedback({
        type: 'success',
        message:
          count > 1
            ? `${count} entradas creadas con QR distintos (ES256) para ${res.attendee.nombre} ${res.attendee.apellidos} (${res.attendee.tipo_entrada}) · Códigos: ${codesPreview}.`
            : `Asistente añadido con QR firmado (ES256): ${res.attendee.nombre} ${res.attendee.apellidos} (${res.attendee.tipo_entrada} · Código: ${res.attendee.codigo_unico}).`,
      });
      setManualForm({
        nombre: '',
        apellidos: '',
        email: '',
        dni: '',
        telefono: '',
        tipo_entrada: isCustomTipo ? manualForm.tipo_entrada : manualForm.tipo_entrada || 'Familia',
        codigo_unico: '',
        cantidad: '1',
      });
      setSelectedTags([]);
      await onDataChanged();
      nombreInputRef.current?.focus();
    } catch (err) {
      setManualFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo añadir el asistente.',
      });
    } finally {
      setAddingManual(false);
    }
  }

  function handleCopyCode(code: string) {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1500);
  }

  return (
    <div className="space-y-6">
      {/* Panel superior de contadores en tiempo real */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-line bg-surface p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-muted">Total asistentes</span>
            <div className="rounded-xl bg-brand-soft p-2.5 text-brand-accent">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-4xl font-extrabold tracking-tight text-ink">{stats.total}</p>
          <p className="mt-1 text-xs text-muted">Registrados en este evento</p>
        </div>

        <div className="rounded-2xl border border-sem-valid/30 bg-surface p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-sem-valid">Han entrado</span>
            <div className="rounded-xl bg-sem-valid/15 p-2.5 text-sem-valid">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <p className="text-4xl font-extrabold tracking-tight text-sem-valid">{stats.entered}</p>
            <span className="text-sm font-semibold text-sem-valid">({progressPercent}%)</span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-bg">
            <div
              className="h-full rounded-full bg-sem-valid transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-sem-warn/30 bg-surface p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-sem-warn">Pendientes</span>
            <div className="rounded-xl bg-sem-warn/15 p-2.5 text-sem-warn">
              <Clock className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-4xl font-extrabold tracking-tight text-sem-warn">
            {stats.pending}
          </p>
          <p className="mt-1 text-xs text-muted">Aún no han pasado el control de acceso</p>
        </div>
      </section>

      {/* Configuración rápida de seguridad en puerta: Anti-passback */}
      <section className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-brand-accent" />
          <div>
            <p className="text-sm font-bold text-ink">
              Control Anti-passback en puerta (minutos)
            </p>
            <p className="text-xs text-muted">
              Impide volver a leer el mismo QR durante la ventana configurada (0 = desactivado).
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min={0}
            max={1440}
            value={antiPassbackValue}
            onChange={(e) => setAntiPassbackValue(e.target.value)}
            aria-label="Minutos de anti-passback"
            className="w-24 rounded-xl border border-line bg-bg px-3 py-2 text-sm font-bold text-ink focus:border-brand-accent focus:outline-none"
          />
          <button
            type="button"
            disabled={savingAp}
            onClick={() => void handleSaveAntiPassback()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-bold text-on-brand hover:bg-brand-hover disabled:opacity-50"
          >
            {savedAp ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Guardado
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" />
                {savingAp ? 'Guardando...' : 'Aplicar'}
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setShowAntifraudPanel((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-brand-accent/30 bg-brand-soft px-3.5 py-2 text-xs font-bold text-brand-accent hover:opacity-90"
          >
            <Ban className="h-3.5 w-3.5" />
            {showAntifraudPanel ? 'Ocultar reglas antifraude' : 'Lista negra y Franjas horarias'}
          </button>
        </div>
      </section>

      {showAntifraudPanel && (
        <div className="space-y-4">
          <TimeWindowSection eventSlug={eventSlug} />
          <BlacklistSection eventSlug={eventSlug} />
        </div>
      )}

      {/* Zona de carga y exportación Excel */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
              <FileSpreadsheet className="h-5 w-5 text-brand-accent" />
              Importar y Exportar Excel (.xlsx)
            </h2>
            <p className="mt-1 text-sm text-muted">
              Columnas obligatorias:{' '}
              <code className="rounded bg-bg px-1.5 py-0.5 text-xs font-semibold text-ink">
                Nombre, Apellidos, Email, Tipo_Entrada, Codigo_Unico, Ha_Entrado, Hora_Entrada
              </code>{' '}
              (opcionales:{' '}
              <code className="rounded bg-bg px-1 py-0.5 text-xs font-semibold text-ink">
                Cantidad
              </code>{' '}
              para generar varias entradas con QR distinto por fila,{' '}
              <code className="rounded bg-bg px-1 py-0.5 text-xs text-ink">DNI, Telefono, Etiquetas</code>).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="/api/attendees/template"
              download
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-bg px-4 py-2.5 text-sm font-semibold text-ink transition hover:bg-brand-soft active:scale-[0.99]"
            >
              <FileSpreadsheet className="h-4 w-4 text-brand-accent" />
              Plantilla (.xlsx)
            </a>

            <a
              href={`/api/events/${encodeURIComponent(eventSlug)}/attendees/export`}
              download
              aria-disabled={stats.total === 0}
              onClick={(e) => {
                if (stats.total === 0) e.preventDefault();
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-on-brand transition active:scale-[0.99] ${
                stats.total === 0
                  ? 'cursor-not-allowed bg-brand opacity-40'
                  : 'bg-brand hover:bg-brand-hover'
              }`}
            >
              <Download className="h-4 w-4" />
              Exportar Excel Actualizado (.xlsx)
            </a>

            <button
              type="button"
              disabled={stats.total === 0}
              onClick={() => setShowClearModal(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-4 py-2.5 text-sm font-semibold text-sem-invalid transition hover:bg-sem-invalid/15 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Trash2 className="h-4 w-4" />
              Reiniciar lista
            </button>
          </div>
        </div>

        {/* Selector de modo si ya existen asistentes */}
        {stats.total > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm">
            <span className="font-semibold text-ink">Al subir un nuevo archivo:</span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-muted">
              <input
                type="radio"
                name="uploadMode"
                value="merge"
                checked={uploadMode === 'merge'}
                onChange={() => setUploadMode('merge')}
                className="accent-brand"
              />
              Añadir / actualizar asistentes
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-muted">
              <input
                type="radio"
                name="uploadMode"
                value="replace"
                checked={uploadMode === 'replace'}
                onChange={() => setUploadMode('replace')}
                className="accent-brand"
              />
              Reemplazar toda la lista actual
            </label>
          </div>
        )}

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => !uploading && fileInputRef.current?.click()}
          className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${
            dragActive
              ? 'border-brand-accent bg-brand-soft'
              : 'border-line bg-bg hover:border-brand-accent hover:bg-brand-soft/60'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx"
            onChange={handleFileInput}
            className="hidden"
          />
          <div className="rounded-2xl bg-brand-soft p-3 text-brand-accent">
            {uploading ? (
              <RefreshCw className="h-6 w-6 animate-spin" />
            ) : (
              <Upload className="h-6 w-6" />
            )}
          </div>
          <p className="mt-3 text-base font-bold text-ink">
            {uploading
              ? 'Procesando archivo Excel...'
              : 'Haz clic o arrastra tu archivo Excel (.xlsx) aquí'}
          </p>
          <p className="mt-1 text-xs text-muted">
            Cada fila se firma criptográficamente con <strong className="text-ink">ES256</strong>{' '}
            para validación segura incluso sin internet.
          </p>
        </div>

        {feedback && (
          <div
            className={`mt-4 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
              feedback.type === 'success'
                ? 'border-sem-valid/30 bg-sem-valid/10 text-ink'
                : 'border-sem-invalid/30 bg-sem-invalid/10 text-sem-invalid'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-sem-valid" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-sem-invalid" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}
      </section>

      {/* Sección para añadir asistentes manualmente */}
      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
              <UserPlus className="h-5 w-5 text-brand-accent" />
              Añadir asistente manualmente
            </h2>
            <p className="mt-1 text-sm text-muted">
              Añade asistentes de última hora con sus etiquetas visuales de puerta y firma
              criptográfica automática.
            </p>
          </div>
          {canManageTags && (
            <button
              type="button"
              onClick={() => setShowTagsManager((p) => !p)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-brand-accent/30 bg-brand-soft px-3 py-2 text-xs font-bold text-brand-accent hover:opacity-90"
            >
              <Tag className="h-3.5 w-3.5" />
              {showTagsManager ? 'Ocultar gestor de etiquetas' : 'Gestionar etiquetas permanentes'}
            </button>
          )}
        </div>

        {showTagsManager && canManageTags && (
          <div className="mb-5">
            <TagsManagerSection tags={customTags} onTagsChanged={onTagsChanged} compact />
          </div>
        )}

        <form onSubmit={handleAddManual} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label
                htmlFor="manual-nombre"
                className="mb-1 block text-xs font-semibold text-muted"
              >
                Nombre *
              </label>
              <input
                ref={nombreInputRef}
                id="manual-nombre"
                type="text"
                required
                value={manualForm.nombre}
                onChange={(e) =>
                  setManualForm((prev) => ({ ...prev, nombre: e.target.value }))
                }
                placeholder="Ej. María"
                className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="manual-apellidos"
                className="mb-1 block text-xs font-semibold text-muted"
              >
                Apellidos
              </label>
              <input
                id="manual-apellidos"
                type="text"
                value={manualForm.apellidos}
                onChange={(e) =>
                  setManualForm((prev) => ({ ...prev, apellidos: e.target.value }))
                }
                placeholder="Ej. García Ruiz"
                className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="manual-email"
                className="mb-1 block text-xs font-semibold text-muted"
              >
                Email (opcional)
              </label>
              <input
                id="manual-email"
                type="email"
                value={manualForm.email}
                onChange={(e) =>
                  setManualForm((prev) => ({ ...prev, email: e.target.value }))
                }
                placeholder="maria@ejemplo.es"
                className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="manual-dni"
                className="mb-1 block text-xs font-semibold text-muted"
              >
                DNI / Documento (opcional, respaldo puerta)
              </label>
              <input
                id="manual-dni"
                type="text"
                value={manualForm.dni}
                onChange={(e) =>
                  setManualForm((prev) => ({ ...prev, dni: e.target.value }))
                }
                placeholder="Ej. 12345678A"
                className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 font-mono text-sm text-ink uppercase placeholder:font-sans placeholder:normal-case placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="manual-telefono"
                className="mb-1 block text-xs font-semibold text-muted"
              >
                Teléfono (opcional)
              </label>
              <input
                id="manual-telefono"
                type="tel"
                value={manualForm.telefono}
                onChange={(e) =>
                  setManualForm((prev) => ({ ...prev, telefono: e.target.value }))
                }
                placeholder="Ej. 600123456"
                className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="manual-tipo"
                className="mb-1 block text-xs font-semibold text-muted"
              >
                Tipo de Entrada
              </label>
              {isCustomTipo ? (
                <div className="flex gap-1.5">
                  <input
                    ref={customTipoInputRef}
                    id="manual-tipo"
                    type="text"
                    value={manualForm.tipo_entrada}
                    onChange={(e) =>
                      setManualForm((prev) => ({ ...prev, tipo_entrada: e.target.value }))
                    }
                    placeholder="Escribe el tipo..."
                    className="min-w-0 flex-1 rounded-xl border border-brand-accent bg-bg px-3 py-2.5 text-sm text-ink focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomTipo(false);
                      setManualForm((prev) => ({ ...prev, tipo_entrada: 'Familia' }));
                    }}
                    className="shrink-0 rounded-xl border border-line bg-bg px-2.5 py-2 text-xs font-bold text-ink hover:bg-brand-soft"
                  >
                    Lista
                  </button>
                </div>
              ) : (
                <div className="flex gap-1.5">
                  <select
                    id="manual-tipo"
                    value={manualForm.tipo_entrada}
                    onChange={(e) =>
                      setManualForm((prev) => ({ ...prev, tipo_entrada: e.target.value }))
                    }
                    className="min-w-0 flex-1 rounded-xl border border-line bg-bg px-3 py-2.5 text-sm font-medium text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                  >
                    {PRESET_TICKET_TYPES.map((tipo) => (
                      <option key={tipo} value={tipo}>
                        {tipo}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomTipo(true);
                      setManualForm((prev) => ({ ...prev, tipo_entrada: '' }));
                      setTimeout(() => customTipoInputRef.current?.focus(), 0);
                    }}
                    className="shrink-0 rounded-xl border border-brand-accent/30 bg-brand-soft px-3 py-2 text-xs font-bold text-brand-accent transition hover:opacity-90"
                  >
                    Otro
                  </button>
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="manual-cantidad"
                className="mb-1 block text-xs font-semibold text-muted"
              >
                Nº de entradas (QR distintos)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="manual-cantidad"
                  type="number"
                  min={1}
                  max={200}
                  value={manualForm.cantidad}
                  onChange={(e) =>
                    setManualForm((prev) => ({ ...prev, cantidad: e.target.value }))
                  }
                  className="w-20 rounded-xl border border-line bg-bg px-3 py-2.5 text-center font-mono text-sm font-bold text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
                />
                <div className="flex flex-1 items-center gap-1">
                  {[1, 2, 3, 4, 5].map((n) => {
                    const active = (Number.parseInt(manualForm.cantidad, 10) || 1) === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() =>
                          setManualForm((prev) => ({ ...prev, cantidad: String(n) }))
                        }
                        className={`flex-1 rounded-lg border py-2 text-xs font-bold transition ${
                          active
                            ? 'border-brand bg-brand text-on-brand'
                            : 'border-line bg-bg text-muted hover:bg-brand-soft hover:text-ink'
                        }`}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="manual-codigo"
                className="mb-1 block text-xs font-semibold text-muted"
              >
                {(Number.parseInt(manualForm.cantidad, 10) || 1) > 1
                  ? 'Prefijo de código (opcional: -1, -2...)'
                  : 'Código Único (opcional — automático)'}
              </label>
              <input
                id="manual-codigo"
                type="text"
                value={manualForm.codigo_unico}
                onChange={(e) =>
                  setManualForm((prev) => ({ ...prev, codigo_unico: e.target.value }))
                }
                placeholder={
                  (Number.parseInt(manualForm.cantidad, 10) || 1) > 1
                    ? 'Automáticos (EVT-...)'
                    : 'Automático (EVT-...)'
                }
                className="w-full rounded-xl border border-line bg-bg px-3.5 py-2.5 font-mono text-sm text-ink uppercase placeholder:font-sans placeholder:normal-case placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
              />
            </div>
          </div>

          {/* Selector de etiquetas visuales grandes en escáner */}
          {customTags.length > 0 && (
            <div className="rounded-xl border border-line bg-bg p-3.5">
              <p className="mb-2 text-xs font-semibold text-muted">
                Etiquetas visuales en escáner (opcional — pulsa para asignar):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {customTags.map((t) => {
                  const active = selectedTags.includes(t.nombre.toUpperCase());
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => toggleSelectedTag(t.nombre)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-bold tracking-wide uppercase transition ${
                        active
                          ? 'border-brand bg-brand text-on-brand'
                          : `${getTagToneClasses(t.tone)} opacity-80 hover:opacity-100`
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {t.nombre}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-muted">
              El asistente quedará listo inmediatamente en la tabla, en las entradas para imprimir,
              en el escáner QR (online y offline) y en el Excel exportado.
            </p>
            <button
              type="submit"
              disabled={addingManual || !manualForm.nombre.trim()}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand transition hover:bg-brand-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <UserPlus className="h-4 w-4" />
              {addingManual
                ? 'Creando...'
                : (Number.parseInt(manualForm.cantidad, 10) || 1) > 1
                  ? `Añadir ${Math.min(200, Number.parseInt(manualForm.cantidad, 10) || 1)} entradas`
                  : 'Añadir asistente'}
            </button>
          </div>
        </form>

        {manualFeedback && (
          <div
            className={`mt-4 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
              manualFeedback.type === 'success'
                ? 'border-sem-valid/30 bg-sem-valid/10 text-ink'
                : 'border-sem-invalid/30 bg-sem-invalid/10 text-sem-invalid'
            }`}
          >
            {manualFeedback.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-sem-valid" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-sem-invalid" />
            )}
            <span>{manualFeedback.message}</span>
          </div>
        )}
      </section>

      {/* Tabla interactiva con buscador y filtros */}
      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="relative flex-1 sm:max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Buscar por nombre, correo, DNI, etiqueta o código..."
              className="w-full rounded-xl border border-line bg-bg py-2.5 pr-4 pl-10 text-sm text-ink placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-line bg-bg p-1">
            {(
              [
                { id: 'all', label: 'Todos', count: stats.total },
                { id: 'pending', label: 'Pendientes', count: stats.pending },
                { id: 'entered', label: 'Han entrado', count: stats.entered },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onStatusFilterChange(opt.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                  statusFilter === opt.id
                    ? 'bg-brand text-on-brand'
                    : 'text-muted hover:bg-brand-soft hover:text-ink'
                }`}
              >
                {opt.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-xs ${
                    statusFilter === opt.id
                      ? 'bg-white/20 text-white'
                      : 'bg-surface text-muted'
                  }`}
                >
                  {opt.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          {loading && attendees.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
              <RefreshCw className="h-4 w-4 animate-spin text-brand-accent" />
              Cargando asistentes...
            </div>
          ) : attendees.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <Users className="mx-auto h-10 w-10 text-muted/60" />
              <p className="mt-3 text-base font-semibold text-ink">
                {stats.total === 0
                  ? 'Todavía no hay asistentes cargados'
                  : 'No hay asistentes que coincidan con tu búsqueda o filtro'}
              </p>
              <p className="mt-1 text-sm text-muted">
                {stats.total === 0
                  ? 'Sube un archivo Excel (.xlsx) arriba o añade asistentes manualmente.'
                  : 'Prueba con otro nombre, DNI, código o cambia el filtro de estado.'}
              </p>
            </div>
          ) : (
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-line bg-bg text-xs font-bold tracking-wider text-muted uppercase">
                  <th className="px-4 py-3.5">Asistente</th>
                  <th className="px-4 py-3.5">Email / DNI</th>
                  <th className="px-4 py-3.5">Tipo y Etiquetas</th>
                  <th className="px-4 py-3.5">Código Único</th>
                  <th className="px-4 py-3.5 text-center">Ha Entrado</th>
                  <th className="px-4 py-3.5">Hora Entrada</th>
                  <th className="px-4 py-3.5 text-right">Acción Manual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {attendees.map((a) => {
                  const hasEntered = a.ha_entrado === 'SÍ';
                  const isRevoked = Boolean(a.revoked);
                  const isBusy = togglingId === a.id || revokingId === a.id;
                  const tags = a.etiquetas || [];
                  return (
                    <tr
                      key={a.id}
                      className={`transition hover:bg-brand-soft/40 ${isRevoked ? 'opacity-70' : ''}`}
                    >
                      <td className="px-4 py-3.5 font-semibold text-ink">
                        <div className={isRevoked ? 'line-through' : ''}>
                          {a.nombre} {a.apellidos}
                        </div>
                        {isRevoked && (
                          <span className="mt-0.5 inline-flex items-center gap-1 rounded bg-sem-invalid/15 px-1.5 py-0.5 text-[10px] font-extrabold text-sem-invalid uppercase">
                            <Ban className="h-3 w-3" />
                            Anulada{a.revoked_reason ? `: ${a.revoked_reason}` : ''}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-muted">
                        <div>{a.email || '—'}</div>
                        {a.dni && (
                          <div className="font-mono text-[11px] text-muted">DNI: {a.dni}</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="inline-flex rounded-lg border border-brand-accent/20 bg-brand-soft px-2.5 py-0.5 text-xs font-bold text-brand-accent">
                            {a.tipo_entrada || 'Familia'}
                          </span>
                          {tags.map((tagName) => (
                            <span
                              key={tagName}
                              className={`inline-flex rounded-lg border px-2 py-0.5 text-[11px] font-extrabold uppercase ${getTagToneClasses(
                                tagToneMap.get(tagName.toUpperCase()) || 'brand'
                              )}`}
                            >
                              {tagName}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="inline-flex items-center gap-1.5">
                          <code className="whitespace-nowrap rounded-md border border-line bg-bg px-2 py-1 font-mono text-xs font-bold text-ink">
                            {a.codigo_unico}
                          </code>
                          <button
                            type="button"
                            title="Copiar código"
                            onClick={() => handleCopyCode(a.codigo_unico)}
                            className="rounded p-1 text-muted hover:bg-brand-soft hover:text-ink"
                          >
                            {copiedCode === a.codigo_unico ? (
                              <Check className="h-3.5 w-3.5 text-sem-valid" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        {isRevoked ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sem-invalid/15 px-3 py-1 text-xs font-extrabold text-sem-invalid">
                            ANULADA
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold ${
                              hasEntered
                                ? 'bg-sem-valid/15 text-sem-valid'
                                : 'border border-line bg-bg text-muted'
                            }`}
                          >
                            {hasEntered ? 'SÍ' : 'NO'}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-muted">
                        {a.hora_entrada || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy || isRevoked}
                            onClick={() => handleToggle(a)}
                            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition active:scale-[0.98] disabled:opacity-45 ${
                              hasEntered
                                ? 'border-sem-warn/40 bg-sem-warn/10 text-sem-warn hover:bg-sem-warn/20'
                                : 'border-sem-valid/40 bg-sem-valid/10 text-sem-valid hover:bg-sem-valid/20'
                            }`}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            {hasEntered ? 'Cambiar a NO' : 'Marcar SÍ'}
                          </button>

                          {isRevoked ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleRevokeAction(a, false)}
                              title="Reactivar entrada anulada"
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-line bg-bg px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-brand-soft disabled:opacity-45"
                            >
                              <Undo2 className="h-3.5 w-3.5 text-brand-accent" />
                              Restaurar
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                setRevokeTarget(a);
                                setRevokeReason('');
                              }}
                              title="Anular entrada instantáneamente (robo, pérdida o incidencia)"
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg border border-sem-invalid/35 bg-sem-invalid/10 px-2.5 py-1.5 text-xs font-semibold text-sem-invalid hover:bg-sem-invalid/20 disabled:opacity-45"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              Anular
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Modal de confirmación para anular una entrada al instante */}
      {revokeTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="rounded-xl bg-sem-invalid/15 p-2.5 text-sem-invalid">
                <Ban className="h-6 w-6" />
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-bold text-ink">
                  Anular entrada de {revokeTarget.nombre} {revokeTarget.apellidos}
                </h3>
                <p className="mt-1 text-sm text-muted">
                  El código <strong className="font-mono text-ink">{revokeTarget.codigo_unico}</strong>{' '}
                  quedará invalidado al instante online y bloqueado en la siguiente sincronización
                  offline.
                </p>
                <div className="mt-3">
                  <label className="mb-1 block text-xs font-semibold text-muted">
                    Motivo (opcional, ej. robo, pérdida o incidencia)
                  </label>
                  <input
                    type="text"
                    value={revokeReason}
                    onChange={(e) => setRevokeReason(e.target.value)}
                    placeholder="Ej. Entrada extraviada / reemitida"
                    className="w-full rounded-xl border border-line bg-bg px-3.5 py-2 text-sm text-ink focus:border-brand-accent focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={revokingId === revokeTarget.id}
                onClick={() => setRevokeTarget(null)}
                className="rounded-xl border border-line bg-bg px-4 py-2.5 text-sm font-semibold text-ink hover:bg-brand-soft"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={revokingId === revokeTarget.id}
                onClick={() => void handleRevokeAction(revokeTarget, true, revokeReason)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-sem-invalid px-4 py-2.5 text-sm font-bold text-white hover:opacity-90 disabled:opacity-60"
              >
                <Ban className="h-4 w-4" />
                {revokingId === revokeTarget.id ? 'Anulando...' : 'Confirmar anulación'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de confirmación para reiniciar/limpiar lista */}
      {showClearModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="rounded-xl bg-sem-invalid/15 p-2.5 text-sem-invalid">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-ink">
                  ¿Reiniciar y limpiar toda la lista?
                </h3>
                <p className="mt-1.5 text-sm text-muted">
                  Se eliminarán los <strong className="text-ink">{stats.total} asistentes</strong>{' '}
                  actuales de este evento. Si necesitas conservar los registros de entrada, exporta
                  primero el Excel actualizado.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={clearing}
                onClick={() => setShowClearModal(false)}
                className="rounded-xl border border-line bg-bg px-4 py-2.5 text-sm font-semibold text-ink hover:bg-brand-soft"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={handleConfirmClear}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-sem-invalid px-4 py-2.5 text-sm font-bold text-white hover:opacity-90 disabled:opacity-60"
              >
                <Trash2 className="h-4 w-4" />
                {clearing ? 'Limpiando...' : 'Sí, vaciar lista'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
