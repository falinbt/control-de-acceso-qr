import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  X,
  FileSpreadsheet,
  RefreshCw,
  Copy,
  Check,
  Search,
  AlertTriangle,
  ShieldAlert,
  UserCog,
  Calendar,
  Ticket,
  ClipboardList,
  ShieldCheck,
  QrCode,
  Barcode,
  BadgeCheck,
  Clock,
} from 'lucide-react';
import type { ActivityLogItem, ActivityReport } from '../types';
import {
  fetchManagerReport,
  fetchUserReport,
  getActivityReportExportUrl,
} from '../api';

interface ActivityReportModalProps {
  kind: 'manager' | 'user';
  targetId: number;
  targetLabel: string;
  onClose: () => void;
}

type ReportTab = 'timeline' | 'admin' | 'errors' | 'items';

const CATEGORY_LABELS: Record<string, string> = {
  AUTH: 'Acceso',
  EVENT: 'Evento',
  ATTENDEE: 'Asistentes',
  USER_BULK: 'Alta Excel',
  SCAN: 'Escáner',
  ADMIN_CHANGE: 'Cambio Admin',
  PROFILE: 'Perfil',
  TICKET: 'Entrada',
  SECURITY: 'Seguridad',
  ERROR: 'Error App',
};

function formatDateTime(raw: string): string {
  if (!raw) return '—';
  const normalized = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function buildCopySummary(report: ActivityReport): string {
  if (report.kind === 'manager') {
    const s = report.subject;
    const c = report.summary;
    const lines = [
      `REPORTE DE ACTIVIDAD — ORGANIZADOR @${s.username}`,
      `Generado: ${formatDateTime(report.generatedAt)}`,
      `Nombre: ${s.display_name || '—'} | Correo: ${s.email || '—'}`,
      `Estado: ${!s.active ? 'Suspendido' : s.is_expired ? 'Caducado' : 'Activo'} | Límite eventos: ${
        s.max_events > 0 ? s.max_events : 'Ilimitado'
      }${s.expires_at ? ` | Caducidad: ${s.expires_at}` : ''}`,
      '',
      `RESUMEN:`,
      `• Eventos creados: ${c.eventsCount} (${c.totalAttendeesAcrossEvents} entradas · ${c.totalEnteredAcrossEvents} accesos)`,
      `• Usuarios creados por Excel: ${c.bulkUsersCreatedCount}`,
      `• Movimientos totales registrados: ${c.totalActivities}`,
      `• Cambios hechos por el administrador: ${c.adminChangesCount}`,
      `• Errores registrados en la app: ${c.errorsCount}`,
    ];
    if (report.adminChanges.length > 0) {
      lines.push('', 'ÚLTIMOS CAMBIOS DEL ADMINISTRADOR:');
      for (const ch of report.adminChanges.slice(0, 10)) {
        lines.push(`- [${formatDateTime(ch.created_at)}] ${ch.summary}`);
      }
    }
    if (report.errors.length > 0) {
      lines.push('', 'ÚLTIMOS ERRORES DE LA APP:');
      for (const er of report.errors.slice(0, 10)) {
        lines.push(`- [${formatDateTime(er.created_at)}] ${er.summary}`);
      }
    }
    lines.push('', '(Por seguridad, este reporte no contiene contraseñas ni claves privadas.)');
    return lines.join('\n');
  }

  const s = report.subject;
  const c = report.summary;
  const lines = [
    `REPORTE DE ACTIVIDAD — USUARIO ${s.email}`,
    `Generado: ${formatDateTime(report.generatedAt)}`,
    `Nombre: ${s.display_name || '—'} | Verificado: ${s.email_verified ? 'SÍ' : 'NO'} | Alta: ${formatDateTime(s.created_at)}`,
    '',
    `RESUMEN:`,
    `• Total entradas: ${c.totalTickets} (${c.activeTickets} activas · ${c.usedTickets} usadas · ${c.expiredTickets} expiradas · ${c.revokedTickets} anuladas)`,
    `• Escaneos registrados en puerta: ${c.doorScansCount}`,
    `• Cambios realizados por el administrador: ${c.adminChangesCount}`,
    `• Errores registrados en la app: ${c.errorsCount}`,
    '',
    '(Por seguridad, este reporte no contiene contraseñas ni claves privadas.)',
  ];
  return lines.join('\n');
}

export const ActivityReportModal: React.FC<ActivityReportModalProps> = ({
  kind,
  targetId,
  targetLabel,
  onClose,
}) => {
  const [report, setReport] = useState<ActivityReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ReportTab>('timeline');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [copied, setCopied] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res =
        kind === 'manager'
          ? await fetchManagerReport(targetId)
          : await fetchUserReport(targetId);
      setReport(res.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el reporte.');
    } finally {
      setLoading(false);
    }
  }, [kind, targetId]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const categoriesAvailable = useMemo(() => {
    if (!report) return [];
    const set = new Set<string>();
    for (const item of report.timeline) {
      set.add(item.category);
    }
    return Array.from(set);
  }, [report]);

  const filteredTimeline = useMemo(() => {
    if (!report) return [];
    const base =
      activeTab === 'admin'
        ? report.adminChanges
        : activeTab === 'errors'
          ? report.errors
          : report.timeline;
    const q = search.trim().toLowerCase();
    return base.filter((item) => {
      if (activeTab === 'timeline' && categoryFilter !== 'ALL' && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const text = `${item.summary} ${item.action} ${item.category} ${item.actor_identifier} ${JSON.stringify(
        item.metadata || {}
      )}`.toLowerCase();
      return text.includes(q);
    });
  }, [report, activeTab, search, categoryFilter]);

  function handleCopySummary() {
    if (!report) return;
    navigator.clipboard?.writeText(buildCopySummary(report)).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  function renderLogRow(item: ActivityLogItem) {
    const isError = item.category === 'ERROR' || item.level === 'ERROR';
    const isWarn = item.level === 'WARN';
    const isAdminChange = item.category === 'ADMIN_CHANGE';

    return (
      <li
        key={`${item.id}-${item.created_at}`}
        className="flex flex-col gap-1.5 px-4 py-3 text-xs sm:flex-row sm:items-start sm:justify-between"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold uppercase ${
                isError
                  ? 'bg-sem-invalid/15 text-sem-invalid'
                  : isAdminChange
                    ? 'bg-brand-soft text-brand-accent'
                    : isWarn
                      ? 'bg-sem-warn/15 text-sem-warn'
                      : 'border border-line bg-bg text-muted'
              }`}
            >
              {CATEGORY_LABELS[item.category] || item.category}
            </span>
            <span className="font-mono text-[10px] text-muted">{item.action}</span>
            {item.actor_role === 'admin' && (
              <span className="rounded-md bg-brand px-1.5 py-0.5 text-[10px] font-bold text-on-brand">
                Admin
              </span>
            )}
          </div>
          <p className="text-sm leading-snug font-medium text-ink">{item.summary}</p>
          {item.metadata &&
            Array.isArray(item.metadata.createdUserEmails) &&
            item.metadata.createdUserEmails.length > 0 && (
              <p className="font-mono text-[11px] text-muted">
                Usuarios creados:{' '}
                {(item.metadata.createdUserEmails as string[]).join(', ')}
              </p>
            )}
          {item.metadata && typeof item.metadata.path === 'string' && (
            <p className="font-mono text-[11px] text-muted">
              {String(item.metadata.method || '')} {String(item.metadata.path)}
              {item.metadata.status ? ` · HTTP ${String(item.metadata.status)}` : ''}
            </p>
          )}
        </div>
        <div className="shrink-0 font-mono text-[11px] text-muted sm:text-right">
          {formatDateTime(item.created_at)}
        </div>
      </li>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Reporte de actividad de ${targetLabel}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs sm:p-5"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-2xl">
        {/* Cabecera */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line bg-brand px-5 py-4 text-on-brand sm:px-6">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-white/80 uppercase">
              <ClipboardList className="h-3.5 w-3.5" />
              {kind === 'manager'
                ? 'Reporte de actividad de organizador'
                : 'Reporte de actividad de usuario básico'}
            </p>
            <h3 className="mt-0.5 truncate text-lg font-bold text-white sm:text-xl">
              {targetLabel}
            </h3>
            {report && (
              <p className="mt-1 text-xs text-white/85">
                {report.kind === 'manager' ? (
                  <>
                    {report.subject.display_name || 'Sin nombre'} ·{' '}
                    {report.subject.email || 'Sin correo'} · Estado:{' '}
                    <strong>
                      {!report.subject.active
                        ? 'Suspendido'
                        : report.subject.is_expired
                          ? 'Caducado'
                          : 'Activo'}
                    </strong>{' '}
                    · Límite:{' '}
                    {report.subject.max_events > 0
                      ? `${report.subject.max_events} eventos`
                      : 'Ilimitado'}
                  </>
                ) : (
                  <>
                    {report.subject.display_name ? `${report.subject.display_name} · ` : ''}
                    Correo {report.subject.email_verified ? 'verificado' : 'sin verificar'} · Alta:{' '}
                    {formatDateTime(report.subject.created_at)}
                  </>
                )}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {report && (
              <>
                <a
                  href={getActivityReportExportUrl(kind, targetId)}
                  download
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-extrabold text-[#003DA5] transition hover:bg-[#EAF1FB]"
                >
                  <FileSpreadsheet className="h-4 w-4" />
                  Descargar Excel
                </a>
                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/25"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar resumen
                    </>
                  )}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => void loadReport()}
              disabled={loading}
              title="Actualizar reporte"
              className="rounded-xl bg-white/15 p-2 text-white transition hover:bg-white/25 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar reporte"
              className="rounded-xl bg-white/15 p-2 text-white transition hover:bg-white/25"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Contenido scrollable */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-sem-invalid/30 bg-sem-invalid/10 px-4 py-3 text-sm font-medium text-sem-invalid">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading && !report ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted">
              <RefreshCw className="h-5 w-5 animate-spin text-brand-accent" />
              Generando reporte completo...
            </div>
          ) : (
            report && (
              <>
                {/* Contadores resumen */}
                {report.kind === 'manager' ? (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-2xl border border-line bg-bg p-3.5 text-center">
                      <p className="text-[11px] font-semibold text-muted">Eventos / Entradas</p>
                      <p className="mt-1 text-xl font-bold text-ink">
                        {report.summary.eventsCount}{' '}
                        <span className="text-xs font-medium text-muted">
                          ({report.summary.totalAttendeesAcrossEvents} QR)
                        </span>
                      </p>
                    </div>
                    <div className="rounded-2xl border border-line bg-bg p-3.5 text-center">
                      <p className="text-[11px] font-semibold text-brand-accent">Movimientos</p>
                      <p className="mt-1 text-xl font-bold text-brand-accent">
                        {report.summary.totalActivities}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-line bg-bg p-3.5 text-center">
                      <p className="text-[11px] font-semibold text-ink">Cambios del Admin</p>
                      <p className="mt-1 text-xl font-bold text-ink">
                        {report.summary.adminChangesCount}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-line bg-bg p-3.5 text-center">
                      <p className="text-[11px] font-semibold text-sem-invalid">Errores App</p>
                      <p className="mt-1 text-xl font-bold text-sem-invalid">
                        {report.summary.errorsCount}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-2xl border border-line bg-bg p-3.5 text-center">
                      <p className="text-[11px] font-semibold text-muted">Entradas totales</p>
                      <p className="mt-1 text-xl font-bold text-ink">
                        {report.summary.totalTickets}{' '}
                        <span className="text-xs font-medium text-sem-valid">
                          ({report.summary.usedTickets} usadas)
                        </span>
                      </p>
                    </div>
                    <div className="rounded-2xl border border-line bg-bg p-3.5 text-center">
                      <p className="text-[11px] font-semibold text-brand-accent">
                        Movimientos / Escaneos
                      </p>
                      <p className="mt-1 text-xl font-bold text-brand-accent">
                        {report.summary.totalActivities}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-line bg-bg p-3.5 text-center">
                      <p className="text-[11px] font-semibold text-ink">Cambios del Admin</p>
                      <p className="mt-1 text-xl font-bold text-ink">
                        {report.summary.adminChangesCount}
                      </p>
                    </div>
                    <div className="rounded-2xl border border-line bg-bg p-3.5 text-center">
                      <p className="text-[11px] font-semibold text-sem-invalid">Errores App</p>
                      <p className="mt-1 text-xl font-bold text-sem-invalid">
                        {report.summary.errorsCount}
                      </p>
                    </div>
                  </div>
                )}

                {/* Pestañas del reporte */}
                <div className="flex flex-wrap items-center gap-2 border-b border-line pb-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab('timeline')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                      activeTab === 'timeline'
                        ? 'bg-brand text-on-brand'
                        : 'border border-line bg-bg text-muted hover:text-ink'
                    }`}
                  >
                    <ClipboardList className="h-3.5 w-3.5" />
                    Todos los movimientos ({report.timeline.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('admin')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                      activeTab === 'admin'
                        ? 'bg-brand text-on-brand'
                        : 'border border-line bg-bg text-muted hover:text-ink'
                    }`}
                  >
                    <UserCog className="h-3.5 w-3.5" />
                    Cambios del Admin ({report.adminChanges.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('errors')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                      activeTab === 'errors'
                        ? 'bg-sem-invalid text-white'
                        : 'border border-line bg-bg text-muted hover:text-ink'
                    }`}
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Errores de la app ({report.errors.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('items')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                      activeTab === 'items'
                        ? 'bg-brand text-on-brand'
                        : 'border border-line bg-bg text-muted hover:text-ink'
                    }`}
                  >
                    {report.kind === 'manager' ? (
                      <>
                        <Calendar className="h-3.5 w-3.5" />
                        Eventos ({report.events.length})
                      </>
                    ) : (
                      <>
                        <Ticket className="h-3.5 w-3.5" />
                        Entradas ({report.tickets.length})
                      </>
                    )}
                  </button>
                </div>

                {/* Buscador y filtros (en pestañas de timeline) */}
                {activeTab !== 'items' ? (
                  <div className="space-y-3">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      <div className="relative flex-1">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
                        <input
                          type="text"
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder="Filtrar movimientos, eventos, errores..."
                          className="w-full rounded-xl border border-line bg-bg py-2 pr-3 pl-9 text-xs text-ink focus:border-brand-accent focus:outline-none"
                        />
                      </div>

                      {activeTab === 'timeline' && categoriesAvailable.length > 1 && (
                        <select
                          value={categoryFilter}
                          onChange={(e) => setCategoryFilter(e.target.value)}
                          className="rounded-xl border border-line bg-bg px-3 py-2 text-xs font-bold text-ink focus:border-brand-accent focus:outline-none"
                        >
                          <option value="ALL">Todas las categorías</option>
                          {categoriesAvailable.map((cat) => (
                            <option key={cat} value={cat}>
                              {CATEGORY_LABELS[cat] || cat}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    {filteredTimeline.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-line bg-bg px-5 py-10 text-center text-xs text-muted">
                        {activeTab === 'errors'
                          ? 'No se han registrado errores en la aplicación para esta cuenta.'
                          : activeTab === 'admin'
                            ? 'Todavía no hay cambios registrados del administrador sobre esta cuenta.'
                            : 'No hay movimientos registrados que coincidan con este filtro.'}
                      </div>
                    ) : (
                      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-bg">
                        {filteredTimeline.map(renderLogRow)}
                      </ul>
                    )}
                  </div>
                ) : report.kind === 'manager' ? (
                  /* TABLA DE EVENTOS DEL ORGANIZADOR */
                  report.events.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-line bg-bg px-5 py-10 text-center text-xs text-muted">
                      Este organizador todavía no tiene eventos asignados.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-2xl border border-line bg-bg">
                      <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-line bg-surface font-bold text-muted uppercase">
                            <th className="px-3.5 py-2.5">Evento</th>
                            <th className="px-3.5 py-2.5">Formato</th>
                            <th className="px-3.5 py-2.5">Entradas</th>
                            <th className="px-3.5 py-2.5">Accesos</th>
                            <th className="px-3.5 py-2.5">Fecha</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {report.events.map((ev) => (
                            <tr key={ev.id}>
                              <td className="px-3.5 py-2.5">
                                <p className="font-bold text-ink">{ev.titulo}</p>
                                <p className="font-mono text-[11px] text-muted">{ev.slug}</p>
                              </td>
                              <td className="px-3.5 py-2.5">
                                <span className="inline-flex items-center gap-1 rounded-md bg-brand-soft px-2 py-0.5 text-[11px] font-bold text-brand-accent">
                                  {ev.code_format === 'barcode' ? (
                                    <>
                                      <Barcode className="h-3 w-3" />
                                      Barras
                                    </>
                                  ) : (
                                    <>
                                      <QrCode className="h-3 w-3" />
                                      QR
                                    </>
                                  )}
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5 font-mono font-bold text-ink">
                                {ev.total_attendees}
                              </td>
                              <td className="px-3.5 py-2.5 font-mono font-bold text-sem-valid">
                                {ev.entered_count}
                                {ev.revoked_count > 0 && (
                                  <span className="ml-1.5 text-sem-invalid">
                                    ({ev.revoked_count} anul.)
                                  </span>
                                )}
                              </td>
                              <td className="px-3.5 py-2.5 text-muted">
                                {ev.fecha || ev.event_date || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                ) : (
                  /* TABLA DE ENTRADAS DEL USUARIO BÁSICO */
                  report.tickets.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-line bg-bg px-5 py-10 text-center text-xs text-muted">
                      Este usuario todavía no tiene entradas asociadas a su correo.
                    </div>
                  ) : (
                    <div className="overflow-x-auto rounded-2xl border border-line bg-bg">
                      <table className="w-full min-w-[620px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-line bg-surface font-bold text-muted uppercase">
                            <th className="px-3.5 py-2.5">Evento</th>
                            <th className="px-3.5 py-2.5">Titular / Modalidad</th>
                            <th className="px-3.5 py-2.5">Código</th>
                            <th className="px-3.5 py-2.5">Estado</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {report.tickets.map((t) => (
                            <tr key={t.id}>
                              <td className="px-3.5 py-2.5">
                                <p className="font-bold text-ink">{t.event_titulo}</p>
                                <p className="text-[11px] text-muted">
                                  {t.event_fecha || 'Sin fecha'}
                                  {t.organizer_username ? ` · @${t.organizer_username}` : ''}
                                </p>
                              </td>
                              <td className="px-3.5 py-2.5">
                                <p className="font-semibold text-ink">{t.nombre}</p>
                                <p className="text-[11px] text-brand-accent">{t.tipo_entrada}</p>
                              </td>
                              <td className="px-3.5 py-2.5 font-mono font-bold text-ink">
                                {t.codigo_unico}
                              </td>
                              <td className="px-3.5 py-2.5">
                                {t.lifecycle_status === 'USED' ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-sem-valid/15 px-2.5 py-0.5 font-bold text-sem-valid">
                                    <BadgeCheck className="h-3.5 w-3.5" />
                                    USADA {t.hora_entrada ? `(${t.hora_entrada})` : ''}
                                  </span>
                                ) : t.lifecycle_status === 'REVOKED' ? (
                                  <span className="inline-flex rounded-full bg-sem-invalid/15 px-2.5 py-0.5 font-bold text-sem-invalid">
                                    ANULADA
                                  </span>
                                ) : t.lifecycle_status === 'EXPIRED' ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-0.5 font-bold text-muted">
                                    <Clock className="h-3 w-3" />
                                    EXPIRADA
                                  </span>
                                ) : (
                                  <span className="inline-flex rounded-full bg-brand-soft px-2.5 py-0.5 font-bold text-brand-accent">
                                    ACTIVA
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                )}
              </>
            )
          )}
        </div>

        {/* Pie de privacidad */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-bg px-5 py-3 text-[11px] text-muted sm:px-6">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <ShieldCheck className="h-4 w-4 text-brand-accent" />
            Por seguridad y privacidad (RGPD), este reporte nunca incluye contraseñas, tokens ni claves.
          </span>
          {report && (
            <span className="font-mono">Actualizado: {formatDateTime(report.generatedAt)}</span>
          )}
        </div>
      </div>
    </div>
  );
};
