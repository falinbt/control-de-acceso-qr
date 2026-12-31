import React, { useEffect, useState } from 'react';
import {
  Printer,
  FolderArchive,
  Calendar,
  MapPin,
  Ticket,
  Save,
  CheckCircle2,
  Scissors,
  Users,
  QrCode,
  Barcode,
} from 'lucide-react';
import type { Attendee, CodeFormat, EventItem, EventSettings } from '../types';
import { resetEventLogo, updateEvent, uploadEventLogo } from '../api';
import { generateTicketCodeDataUrl } from '../utils/qr';
import { BrandingSection } from './BrandingSection';
import { DEFAULT_LOGO_URL } from './BrandLogo';

interface ImprimirTabProps {
  eventSlug: string;
  attendees: Attendee[];
  eventSettings: EventSettings;
  eventLogoUrl: string;
  hasEventCustomLogo: boolean;
  organizerUsername?: string;
  onEventSettingsChange: (next: EventSettings) => void;
  onEventUpdated: (event: EventItem) => void;
}

export const ImprimirTab: React.FC<ImprimirTabProps> = ({
  eventSlug,
  attendees,
  eventSettings,
  eventLogoUrl,
  hasEventCustomLogo,
  organizerUsername,
  onEventSettingsChange,
  onEventUpdated,
}) => {
  const [form, setForm] = useState<EventSettings>(eventSettings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [downloadingZip, setDownloadingZip] = useState(false);

  const effectiveLogo = eventLogoUrl || DEFAULT_LOGO_URL;
  const activeCodeFormat: CodeFormat = form.code_format === 'barcode' ? 'barcode' : 'qr';

  useEffect(() => {
    setForm(eventSettings);
  }, [eventSettings]);

  // Generar códigos QR (Nivel H + logo) o Código de barras CODE 128 según el formato del evento
  useEffect(() => {
    let cancelled = false;

    async function generateAll() {
      const nextMap: Record<string, string> = {};
      for (const a of attendees) {
        try {
          nextMap[a.codigo_unico] = await generateTicketCodeDataUrl(
            activeCodeFormat,
            a.qr_token || a.codigo_unico,
            a.codigo_unico,
            effectiveLogo,
            480
          );
        } catch {
          // ignore
        }
      }
      if (!cancelled) {
        setQrMap(nextMap);
      }
    }

    if (attendees.length > 0) {
      void generateAll();
    } else {
      setQrMap({});
    }

    return () => {
      cancelled = true;
    };
  }, [attendees, effectiveLogo, activeCodeFormat]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setSavedNotice(false);
    try {
      const res = await updateEvent(eventSlug, form);
      onEventUpdated(res.event);
      onEventSettingsChange({
        titulo: res.event.titulo,
        fecha: res.event.fecha,
        event_date: res.event.event_date,
        ubicacion: res.event.ubicacion,
        anti_passback_minutes: res.event.anti_passback_minutes,
        code_format: res.event.code_format || 'qr',
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSavingSettings(false);
    }
  }

  function handleFieldChange(field: keyof EventSettings, value: string) {
    const updated = { ...form, [field]: value };
    setForm(updated);
    onEventSettingsChange(updated);
  }

  async function handleUploadEventBrand(file: File) {
    const res = await uploadEventLogo(eventSlug, file);
    onEventUpdated(res.event);
  }

  async function handleResetEventBrand() {
    const res = await resetEventLogo(eventSlug);
    onEventUpdated(res.event);
  }

  async function handleDownloadZip() {
    if (attendees.length === 0) return;
    setDownloadingZip(true);
    try {
      const params = new URLSearchParams();
      params.set('titulo', form.titulo.trim());
      params.set('fecha', form.fecha.trim());
      params.set('ubicacion', form.ubicacion.trim());

      const res = await fetch(
        `/api/events/${encodeURIComponent(eventSlug)}/qr-zip?${params.toString()}`,
        {
          credentials: 'same-origin',
        }
      );
      if (!res.ok) {
        throw new Error('No se pudo generar el archivo ZIP');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `entradas_${eventSlug}_${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      alert('Ocurrió un error al descargar las entradas completas en ZIP.');
    } finally {
      setDownloadingZip(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Controles superiores y formulario opcional del evento (oculto al imprimir) */}
      <section className="no-print space-y-5 rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-bold text-ink">Entradas para Imprimir (Formato A4)</h2>
            <p className="mt-1 text-sm text-muted">
              Tarjetas listas para recortar con líneas discontinuas y QR Nivel H (3,4 × 3,4 cm) con
              logo incrustado sobre fondo blanco de alto contraste.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              disabled={attendees.length === 0 || downloadingZip}
              onClick={handleDownloadZip}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-bg px-5 py-3 text-sm font-bold text-ink transition hover:bg-brand-soft active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <FolderArchive className="h-5 w-5 text-brand-accent" />
              {downloadingZip
                ? 'Generando entradas ZIP...'
                : 'Descargar entradas completas (.zip)'}
            </button>

            <button
              type="button"
              disabled={attendees.length === 0}
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-6 py-3 text-base font-bold text-on-brand transition hover:bg-brand-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Printer className="h-5 w-5" />
              Imprimir / Guardar en PDF
            </button>
          </div>
        </div>

        {/* Formulario opcional para encabezado del evento */}
        <form
          onSubmit={handleSaveSettings}
          className="rounded-xl border border-line bg-bg p-4"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold tracking-wider text-muted uppercase">
              Encabezado de las entradas (se imprime en cada tarjeta y en el ZIP)
            </span>
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-bold text-ink transition hover:bg-brand-soft"
            >
              {savedNotice ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-sem-valid" />
                  Guardado
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5 text-brand-accent" />
                  {savingSettings ? 'Guardando...' : 'Guardar datos del evento'}
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted">
                <Ticket className="h-3.5 w-3.5 text-brand-accent" />
                Título del Evento
              </label>
              <input
                type="text"
                value={form.titulo}
                onChange={(e) => handleFieldChange('titulo', e.target.value)}
                placeholder="Ej. Congreso Innovación 2026"
                className="w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted">
                <Calendar className="h-3.5 w-3.5 text-brand-accent" />
                Fecha (calendario)
              </label>
              <input
                type="date"
                value={form.event_date}
                onChange={(e) => handleFieldChange('event_date', e.target.value)}
                className="w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted">
                <Calendar className="h-3.5 w-3.5 text-brand-accent" />
                Texto Fecha y Hora
              </label>
              <input
                type="text"
                value={form.fecha}
                onChange={(e) => handleFieldChange('fecha', e.target.value)}
                placeholder="Ej. 15 de Mayo · 19:00h"
                className="w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted">
                <MapPin className="h-3.5 w-3.5 text-brand-accent" />
                Ubicación
              </label>
              <input
                type="text"
                value={form.ubicacion}
                onChange={(e) => handleFieldChange('ubicacion', e.target.value)}
                placeholder="Ej. Auditorio Central, Madrid"
                className="w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs">
            <span className="font-semibold text-muted">Formato del código en las entradas:</span>
            <div className="inline-flex rounded-xl border border-line bg-surface p-1 font-bold">
              <button
                type="button"
                onClick={() => handleFieldChange('code_format', 'qr')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                  activeCodeFormat === 'qr'
                    ? 'bg-brand text-on-brand'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <QrCode className="h-3.5 w-3.5" />
                Código QR
              </button>
              <button
                type="button"
                onClick={() => handleFieldChange('code_format', 'barcode')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                  activeCodeFormat === 'barcode'
                    ? 'bg-brand text-on-brand'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Barcode className="h-3.5 w-3.5" />
                Código de barras (Code 128)
              </button>
            </div>
          </div>
        </form>

        {attendees.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-muted">
            <Scissors className="h-4 w-4 text-brand-accent" />
            <span>
              Mostrando <strong className="text-ink">{attendees.length}</strong> tarjeta(s). Al
              imprimir se ocultarán los menús y botones automáticamente y las entradas se imprimirán
              siempre sobre fondo blanco limpio (2 columnas por hoja A4).
            </span>
          </div>
        )}
      </section>

      {/* Personalización de marca (logo del gestor / empresa para este evento) */}
      <div className="no-print">
        <BrandingSection
          title="Personalización de marca para este evento"
          description="Sube el logo de la empresa organizadora para sustituir el logo en la cabecera de este evento, la vista del escáner de puerta, las tarjetas impresas, los PNG descargables y dentro de cada código QR."
          currentLogoUrl={effectiveLogo}
          hasCustomLogo={hasEventCustomLogo}
          onUploadLogo={handleUploadEventBrand}
          onResetLogo={handleResetEventBrand}
        />
      </div>

      {/* Vista previa e impresión de tarjetas (siempre sobre fondo blanco puro) */}
      {attendees.length === 0 ? (
        <div className="no-print rounded-2xl border border-line bg-surface px-6 py-16 text-center">
          <Users className="mx-auto h-10 w-10 text-muted/60" />
          <p className="mt-3 text-base font-semibold text-ink">No hay entradas para generar</p>
          <p className="mt-1 text-sm text-muted">
            Ve a la pestaña <strong className="text-ink">Gestión y Excel</strong> y carga tu listado
            de asistentes para generar sus entradas con QR.
          </p>
        </div>
      ) : (
        <div className="print-only-container">
          <div className="tickets-print-grid grid grid-cols-1 gap-4 md:grid-cols-2">
            {attendees.map((attendee) => (
              <article
                key={attendee.id}
                className="ticket-card flex flex-col justify-between rounded-xl border-2 border-dashed border-[#94A3B8] bg-white p-5 text-[#0B1F44]"
              >
                {/* Encabezado corporativo con logo + datos del evento */}
                <div className="mb-3 flex items-center justify-between gap-3 border-b border-[#DCE4F2] pb-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-extrabold tracking-wide text-[#003DA5] uppercase">
                      {form.titulo.trim() || 'Entrada Oficial'}
                    </p>
                    {(form.fecha.trim() || form.ubicacion.trim() || organizerUsername) && (
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-[#526480]">
                        {form.fecha.trim() && <span>{form.fecha.trim()}</span>}
                        {form.fecha.trim() && form.ubicacion.trim() && <span>•</span>}
                        {form.ubicacion.trim() && <span>{form.ubicacion.trim()}</span>}
                        {organizerUsername && (
                          <>
                            {(form.fecha.trim() || form.ubicacion.trim()) && <span>•</span>}
                            <span className="font-mono font-semibold text-[#003DA5]">
                              @{organizerUsername}
                            </span>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                  <img
                    src={effectiveLogo}
                    alt="Logo organizador"
                    className="h-8 w-auto max-w-[96px] shrink-0 object-contain"
                  />
                </div>

                {/* Cuerpo de la tarjeta: Datos a la izquierda + QR Nivel H >= 3x3cm a la derecha */}
                <div className="flex flex-1 items-center justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div>
                      <span className="inline-block rounded-md bg-[#003DA5] px-2.5 py-1 text-xs font-bold tracking-wider text-white uppercase">
                        {attendee.tipo_entrada || 'Familia'}
                      </span>
                    </div>

                    <h3 className="break-words text-xl leading-tight font-extrabold text-[#0B1F44] sm:text-2xl">
                      {attendee.nombre} {attendee.apellidos}
                    </h3>

                    {attendee.email && (
                      <p className="truncate text-xs text-[#526480]">{attendee.email}</p>
                    )}
                  </div>

                  {/* Bloque QR o Código de Barras siempre sobre fondo blanco puro con quiet zone */}
                  <div className="flex shrink-0 flex-col items-center">
                    <div className="rounded-lg border border-[#DCE4F2] bg-white p-1.5">
                      {qrMap[attendee.codigo_unico] ? (
                        <img
                          src={qrMap[attendee.codigo_unico]}
                          alt={`${activeCodeFormat === 'barcode' ? 'Código de barras' : 'QR'} ${attendee.codigo_unico}`}
                          className={
                            activeCodeFormat === 'barcode'
                              ? 'block h-[2.1cm] w-[5.2cm] object-contain'
                              : 'ticket-qr-img block'
                          }
                        />
                      ) : (
                        <div
                          className={
                            activeCodeFormat === 'barcode'
                              ? 'flex h-[2.1cm] w-[5.2cm] items-center justify-center bg-[#F7F9FC] text-xs text-[#526480]'
                              : 'ticket-qr-img flex items-center justify-center bg-[#F7F9FC] text-xs text-[#526480]'
                          }
                        >
                          {activeCodeFormat === 'barcode' ? 'Barras...' : 'QR...'}
                        </div>
                      )}
                    </div>
                    <p className="mt-1.5 font-mono text-xs font-extrabold tracking-wider text-[#0B1F44]">
                      {attendee.codigo_unico}
                    </p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
