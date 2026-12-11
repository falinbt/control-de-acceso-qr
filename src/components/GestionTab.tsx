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
} from 'lucide-react';
import type { Attendee, Stats, StatusFilter } from '../types';
import { uploadExcelFile, createAttendee, toggleAttendee, clearAttendees } from '../api';

interface GestionTabProps {
  eventSlug: string;
  attendees: Attendee[];
  stats: Stats;
  search: string;
  statusFilter: StatusFilter;
  loading: boolean;
  onSearchChange: (value: string) => void;
  onStatusFilterChange: (value: StatusFilter) => void;
  onDataChanged: () => Promise<void>;
}

const PRESET_TICKET_TYPES = ['Familia', 'Jefe', 'Jefa', 'Rover'] as const;

function getTipoBadgeClass(tipoRaw: string) {
  const norm = tipoRaw.trim().toLowerCase();
  if (norm === 'familia') return 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200';
  if (norm === 'jefe') return 'bg-blue-50 text-blue-700 ring-1 ring-blue-200';
  if (norm === 'jefa') return 'bg-purple-50 text-purple-700 ring-1 ring-purple-200';
  if (norm === 'rover') return 'bg-rose-50 text-rose-700 ring-1 ring-rose-200';
  return 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200';
}

export const GestionTab: React.FC<GestionTabProps> = ({
  eventSlug,
  attendees,
  stats,
  search,
  statusFilter,
  loading,
  onSearchChange,
  onStatusFilterChange,
  onDataChanged,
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
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [showClearModal, setShowClearModal] = useState(false);
  const [clearing, setClearing] = useState(false);

  // Estado del formulario de alta manual
  const nombreInputRef = useRef<HTMLInputElement>(null);
  const customTipoInputRef = useRef<HTMLInputElement>(null);
  const [isCustomTipo, setIsCustomTipo] = useState(false);
  const [manualForm, setManualForm] = useState({
    nombre: '',
    apellidos: '',
    email: '',
    tipo_entrada: 'Familia',
    codigo_unico: '',
  });
  const [addingManual, setAddingManual] = useState(false);
  const [manualFeedback, setManualFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const progressPercent =
    stats.total > 0 ? Math.round((stats.entered / stats.total) * 100) : 0;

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
          ? ` Se generaron automáticamente ${result.generatedCodes} código(s) único(s).`
          : '';
      setFeedback({
        type: 'success',
        message: `Excel procesado correctamente: ${result.processed} fila(s) importadas (${result.inserted} nuevas, ${result.updated} actualizadas).${genMsg}`,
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

    setAddingManual(true);
    setManualFeedback(null);
    try {
      const res = await createAttendee(eventSlug, manualForm);
      setManualFeedback({
        type: 'success',
        message: `Asistente añadido sin modificar el resto de la lista: ${res.attendee.nombre} ${res.attendee.apellidos} (${res.attendee.tipo_entrada} · Código: ${res.attendee.codigo_unico}).`,
      });
      setManualForm({
        nombre: '',
        apellidos: '',
        email: '',
        tipo_entrada: isCustomTipo ? manualForm.tipo_entrada : manualForm.tipo_entrada || 'Familia',
        codigo_unico: '',
      });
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
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-500">Total asistentes</span>
            <div className="rounded-xl bg-indigo-50 p-2.5 text-indigo-600">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-4xl font-extrabold tracking-tight text-slate-900">
            {stats.total}
          </p>
          <p className="mt-1 text-xs text-slate-500">Registrados en la base de datos local</p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-emerald-700">Han entrado</span>
            <div className="rounded-xl bg-emerald-50 p-2.5 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <p className="text-4xl font-extrabold tracking-tight text-emerald-700">
              {stats.entered}
            </p>
            <span className="text-sm font-semibold text-emerald-600">({progressPercent}%)</span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-emerald-100">
            <div
              className="h-full rounded-full bg-emerald-600 transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-amber-700">Pendientes</span>
            <div className="rounded-xl bg-amber-50 p-2.5 text-amber-600">
              <Clock className="h-5 w-5" />
            </div>
          </div>
          <p className="mt-3 text-4xl font-extrabold tracking-tight text-amber-700">
            {stats.pending}
          </p>
          <p className="mt-1 text-xs text-slate-500">Aún no han pasado el control de acceso</p>
        </div>
      </section>

      {/* Zona de carga y exportación Excel */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
              <FileSpreadsheet className="h-5 w-5 text-indigo-600" />
              Importar y Exportar Excel (.xlsx)
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Columnas requeridas:{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800">
                Nombre, Apellidos, Email, Tipo_Entrada, Codigo_Unico, Ha_Entrado, Hora_Entrada
              </code>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <a
              href="/api/attendees/template"
              download
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[0.99]"
            >
              <FileSpreadsheet className="h-4 w-4 text-slate-500" />
              Plantilla (.xlsx)
            </a>

            <a
              href={`/api/events/${encodeURIComponent(eventSlug)}/attendees/export`}
              download
              aria-disabled={stats.total === 0}
              onClick={(e) => {
                if (stats.total === 0) e.preventDefault();
              }}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold text-white shadow-xs transition active:scale-[0.99] ${
                stats.total === 0
                  ? 'cursor-not-allowed bg-slate-300'
                  : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              <Download className="h-4 w-4" />
              Exportar Excel Actualizado (.xlsx)
            </a>

            <button
              type="button"
              disabled={stats.total === 0}
              onClick={() => setShowClearModal(true)}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700 transition hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Trash2 className="h-4 w-4" />
              Reiniciar lista
            </button>
          </div>
        </div>

        {/* Selector de modo si ya existen asistentes */}
        {stats.total > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm">
            <span className="font-semibold text-slate-700">Al subir un nuevo archivo:</span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700">
              <input
                type="radio"
                name="uploadMode"
                value="merge"
                checked={uploadMode === 'merge'}
                onChange={() => setUploadMode('merge')}
                className="accent-indigo-600"
              />
              Añadir / actualizar asistentes
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-700">
              <input
                type="radio"
                name="uploadMode"
                value="replace"
                checked={uploadMode === 'replace'}
                onChange={() => setUploadMode('replace')}
                className="accent-indigo-600"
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
              ? 'border-indigo-500 bg-indigo-50/70'
              : 'border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/30'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx"
            onChange={handleFileInput}
            className="hidden"
          />
          <div className="rounded-2xl bg-indigo-100 p-3 text-indigo-700">
            {uploading ? (
              <RefreshCw className="h-6 w-6 animate-spin" />
            ) : (
              <Upload className="h-6 w-6" />
            )}
          </div>
          <p className="mt-3 text-base font-bold text-slate-900">
            {uploading
              ? 'Procesando archivo Excel...'
              : 'Haz clic o arrastra tu archivo Excel (.xlsx) aquí'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Si <strong>Codigo_Unico</strong> está vacío se generará automáticamente (ej. EVT-8F3K9A)
            y <strong>Ha_Entrado</strong> vacío pasará a <strong>NO</strong>.
          </p>
        </div>

        {/* Mensajes de estado */}
        {feedback && (
          <div
            className={`mt-4 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
              feedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}
      </section>

      {/* Sección para añadir asistentes manualmente sin borrar el Excel */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <UserPlus className="h-5 w-5 text-indigo-600" />
            Añadir asistente manualmente
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Añade personas nuevas de última hora directamente a la lista actual sin borrar ni volver
            a subir el Excel. Si dejas el código vacío se generará uno automáticamente.
          </p>
        </div>

        <form onSubmit={handleAddManual} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label
                htmlFor="manual-nombre"
                className="mb-1 block text-xs font-semibold text-slate-600"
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
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="manual-apellidos"
                className="mb-1 block text-xs font-semibold text-slate-600"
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
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="manual-email"
                className="mb-1 block text-xs font-semibold text-slate-600"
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
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="manual-tipo"
                className="mb-1 block text-xs font-semibold text-slate-600"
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
                    className="min-w-0 flex-1 rounded-xl border border-indigo-400 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomTipo(false);
                      setManualForm((prev) => ({ ...prev, tipo_entrada: 'Familia' }));
                    }}
                    className="shrink-0 rounded-xl border border-slate-300 bg-slate-100 px-2.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-200"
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
                    className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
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
                    className="shrink-0 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100"
                  >
                    Otro
                  </button>
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="manual-codigo"
                className="mb-1 block text-xs font-semibold text-slate-600"
              >
                Código Único (opcional)
              </label>
              <input
                id="manual-codigo"
                type="text"
                value={manualForm.codigo_unico}
                onChange={(e) =>
                  setManualForm((prev) => ({ ...prev, codigo_unico: e.target.value }))
                }
                placeholder="Automático (EVT-...)"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 uppercase placeholder:font-sans placeholder:normal-case focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-500">
              El asistente quedará listo inmediatamente en la tabla, en las entradas para imprimir,
              en el escáner QR y en el Excel exportado.
            </p>
            <button
              type="submit"
              disabled={addingManual || !manualForm.nombre.trim()}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <UserPlus className="h-4 w-4" />
              {addingManual ? 'Añadiendo...' : 'Añadir asistente'}
            </button>
          </div>
        </form>

        {manualFeedback && (
          <div
            className={`mt-4 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
              manualFeedback.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            {manualFeedback.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            )}
            <span>{manualFeedback.message}</span>
          </div>
        )}
      </section>

      {/* Tabla interactiva con buscador y filtros */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          {/* Buscador */}
          <div className="relative flex-1 sm:max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Buscar por nombre, apellidos o código..."
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
            />
          </div>

          {/* Filtros por estado */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-100 p-1">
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
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
                  statusFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 text-xs ${
                    statusFilter === opt.id
                      ? 'bg-indigo-100 text-indigo-700'
                      : 'bg-slate-200/80 text-slate-600'
                  }`}
                >
                  {opt.count}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Contenido tabla */}
        <div className="overflow-x-auto">
          {loading && attendees.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
              <RefreshCw className="h-4 w-4 animate-spin" />
              Cargando asistentes...
            </div>
          ) : attendees.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <Users className="mx-auto h-10 w-10 text-slate-300" />
              <p className="mt-3 text-base font-semibold text-slate-700">
                {stats.total === 0
                  ? 'Todavía no hay asistentes cargados'
                  : 'No hay asistentes que coincidan con tu búsqueda o filtro'}
              </p>
              <p className="mt-1 text-sm text-slate-500">
                {stats.total === 0
                  ? 'Sube un archivo Excel (.xlsx) arriba o descarga la plantilla de ejemplo para comenzar.'
                  : 'Prueba con otro nombre, código o cambia el filtro de estado.'}
              </p>
            </div>
          ) : (
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-bold tracking-wider text-slate-500 uppercase">
                  <th className="px-4 py-3.5">Asistente</th>
                  <th className="px-4 py-3.5">Email</th>
                  <th className="px-4 py-3.5">Tipo de Entrada</th>
                  <th className="px-4 py-3.5">Código Único</th>
                  <th className="px-4 py-3.5 text-center">Ha Entrado</th>
                  <th className="px-4 py-3.5">Hora Entrada</th>
                  <th className="px-4 py-3.5 text-right">Acción Manual</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {attendees.map((a) => {
                  const hasEntered = a.ha_entrado === 'SÍ';
                  const isBusy = togglingId === a.id;
                  return (
                    <tr
                      key={a.id}
                      className={`transition hover:bg-slate-50/90 ${
                        hasEntered ? 'bg-emerald-50/20' : ''
                      }`}
                    >
                      <td className="px-4 py-3.5 font-semibold text-slate-900">
                        {a.nombre} {a.apellidos}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">{a.email || '—'}</td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-lg px-2.5 py-1 text-xs font-bold ${getTipoBadgeClass(a.tipo_entrada || 'Familia')}`}
                        >
                          {a.tipo_entrada || 'Familia'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="inline-flex items-center gap-1.5">
                          <code className="whitespace-nowrap rounded-md border border-slate-200 bg-slate-100 px-2 py-1 font-mono text-xs font-bold text-slate-800">
                            {a.codigo_unico}
                          </code>
                          <button
                            type="button"
                            title="Copiar código"
                            onClick={() => handleCopyCode(a.codigo_unico)}
                            className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                          >
                            {copiedCode === a.codigo_unico ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold ${
                            hasEntered
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200/80 text-slate-600'
                          }`}
                        >
                          {hasEntered ? 'SÍ' : 'NO'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-700">
                        {a.hora_entrada || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleToggle(a)}
                          title={
                            hasEntered
                              ? 'Deshacer entrada (cambiar a NO)'
                              : 'Marcar entrada manual (cambiar a SÍ)'
                          }
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition active:scale-[0.98] disabled:opacity-50 ${
                            hasEntered
                              ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                              : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          }`}
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {hasEntered ? 'Cambiar a NO' : 'Marcar SÍ'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Modal de confirmación para reiniciar/limpiar lista */}
      {showClearModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3.5">
              <div className="rounded-xl bg-rose-100 p-2.5 text-rose-600">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  ¿Reiniciar y limpiar toda la lista?
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  Se eliminarán los <strong>{stats.total} asistentes</strong> actuales de la base de
                  datos local. Si necesitas conservar los registros de entrada, exporta primero el
                  Excel actualizado.
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={clearing}
                onClick={() => setShowClearModal(false)}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={clearing}
                onClick={handleConfirmClear}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-60"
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
