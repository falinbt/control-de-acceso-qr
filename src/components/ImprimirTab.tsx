import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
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
} from 'lucide-react';
import type { Attendee, EventSettings } from '../types';
import { updateEvent } from '../api';

interface ImprimirTabProps {
  eventSlug: string;
  attendees: Attendee[];
  eventSettings: EventSettings;
  onEventSettingsChange: (next: EventSettings) => void;
}

export const ImprimirTab: React.FC<ImprimirTabProps> = ({
  eventSlug,
  attendees,
  eventSettings,
  onEventSettingsChange,
}) => {
  const [form, setForm] = useState<EventSettings>(eventSettings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [downloadingZip, setDownloadingZip] = useState(false);

  useEffect(() => {
    setForm(eventSettings);
  }, [eventSettings]);

  // Generar códigos QR de alta resolución para cada asistente
  useEffect(() => {
    let cancelled = false;

    async function generateAll() {
      const nextMap: Record<string, string> = {};
      for (const a of attendees) {
        if (qrMap[a.codigo_unico]) {
          nextMap[a.codigo_unico] = qrMap[a.codigo_unico];
          continue;
        }
        try {
          nextMap[a.codigo_unico] = await QRCode.toDataURL(a.codigo_unico, {
            width: 400,
            margin: 1,
            errorCorrectionLevel: 'M',
            color: {
              dark: '#0f172a',
              light: '#ffffff',
            },
          });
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attendees]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setSavedNotice(false);
    try {
      const res = await updateEvent(eventSlug, form);
      onEventSettingsChange({
        titulo: res.event.titulo,
        fecha: res.event.fecha,
        event_date: res.event.event_date,
        ubicacion: res.event.ubicacion,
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

  const hasEventHeader = Boolean(
    form.titulo.trim() || form.fecha.trim() || form.ubicacion.trim()
  );

  return (
    <div className="space-y-6">
      {/* Controles superiores y formulario opcional del evento (oculto al imprimir) */}
      <section className="no-print space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Entradas para Imprimir (Formato A4)
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Tarjetas listas para recortar con líneas discontinuas y QR de 3,4 × 3,4 cm para
              lectura instantánea.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              disabled={attendees.length === 0 || downloadingZip}
              onClick={handleDownloadZip}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-5 py-3 text-sm font-bold text-indigo-800 transition hover:bg-indigo-100 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <FolderArchive className="h-5 w-5" />
              {downloadingZip ? 'Generando entradas ZIP...' : 'Descargar entradas completas (.zip)'}
            </button>

            <button
              type="button"
              disabled={attendees.length === 0}
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-base font-extrabold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <Printer className="h-5 w-5" />
              Imprimir / Guardar en PDF
            </button>
          </div>
        </div>

        {/* Formulario opcional para encabezado del evento */}
        <form
          onSubmit={handleSaveSettings}
          className="rounded-xl border border-slate-200 bg-slate-50/80 p-4"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold tracking-wider text-slate-500 uppercase">
              Encabezado opcional de las entradas (se imprime en cada tarjeta)
            </span>
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-xs ring-1 ring-slate-300 hover:bg-slate-100"
            >
              {savedNotice ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Guardado
                </>
              ) : (
                <>
                  <Save className="h-3.5 w-3.5" />
                  {savingSettings ? 'Guardando...' : 'Guardar datos del evento'}
                </>
              )}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <Ticket className="h-3.5 w-3.5 text-indigo-500" />
                Título del Evento
              </label>
              <input
                type="text"
                value={form.titulo}
                onChange={(e) => handleFieldChange('titulo', e.target.value)}
                placeholder="Ej. Congreso Innovación 2026"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <Calendar className="h-3.5 w-3.5 text-indigo-500" />
                Fecha (calendario)
              </label>
              <input
                type="date"
                value={form.event_date}
                onChange={(e) => handleFieldChange('event_date', e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <Calendar className="h-3.5 w-3.5 text-indigo-500" />
                Texto Fecha y Hora
              </label>
              <input
                type="text"
                value={form.fecha}
                onChange={(e) => handleFieldChange('fecha', e.target.value)}
                placeholder="Ej. 15 de Mayo · 19:00h"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <MapPin className="h-3.5 w-3.5 text-indigo-500" />
                Ubicación
              </label>
              <input
                type="text"
                value={form.ubicacion}
                onChange={(e) => handleFieldChange('ubicacion', e.target.value)}
                placeholder="Ej. Auditorio Central, Madrid"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
              />
            </div>
          </div>
        </form>

        {attendees.length > 0 && (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Scissors className="h-4 w-4 text-slate-400" />
            <span>
              Mostrando <strong>{attendees.length}</strong> tarjeta(s). Al imprimir se ocultarán los
              menús y botones automáticamente (2 columnas por hoja A4).
            </span>
          </div>
        )}
      </section>

      {/* Vista previa e impresión de tarjetas */}
      {attendees.length === 0 ? (
        <div className="no-print rounded-2xl border border-slate-200 bg-white px-6 py-16 text-center shadow-xs">
          <Users className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-base font-semibold text-slate-700">
            No hay entradas para generar
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Ve a la pestaña <strong>Gestión y Excel</strong> y carga tu listado de asistentes para
            generar sus entradas con QR.
          </p>
        </div>
      ) : (
        <div className="print-only-container">
          <div className="tickets-print-grid grid grid-cols-1 gap-4 md:grid-cols-2">
            {attendees.map((attendee) => (
              <article
                key={attendee.id}
                className="ticket-card flex flex-col justify-between rounded-xl border-2 border-dashed border-slate-400 bg-white p-5 shadow-xs"
              >
                {/* Encabezado opcional del evento */}
                {hasEventHeader && (
                  <div className="mb-3 border-b border-slate-200 pb-2">
                    {form.titulo.trim() && (
                      <p className="text-xs font-extrabold tracking-wide text-indigo-700 uppercase">
                        {form.titulo.trim()}
                      </p>
                    )}
                    {(form.fecha.trim() || form.ubicacion.trim()) && (
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-medium text-slate-600">
                        {form.fecha.trim() && <span>{form.fecha.trim()}</span>}
                        {form.fecha.trim() && form.ubicacion.trim() && <span>•</span>}
                        {form.ubicacion.trim() && <span>{form.ubicacion.trim()}</span>}
                      </div>
                    )}
                  </div>
                )}

                {/* Cuerpo de la tarjeta: Datos a la izquierda + QR >= 3x3cm a la derecha */}
                <div className="flex flex-1 items-center justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div>
                      <span className="inline-block rounded-md bg-slate-900 px-2.5 py-1 text-xs font-extrabold tracking-wider text-white uppercase">
                        {attendee.tipo_entrada || 'Familia'}
                      </span>
                    </div>

                    <h3 className="break-words text-xl leading-tight font-black text-slate-950 sm:text-2xl">
                      {attendee.nombre} {attendee.apellidos}
                    </h3>

                    {attendee.email && (
                      <p className="truncate text-xs text-slate-500">{attendee.email}</p>
                    )}
                  </div>

                  {/* Bloque QR con tamaño mínimo garantizado > 3x3 cm */}
                  <div className="flex shrink-0 flex-col items-center">
                    <div className="rounded-lg border border-slate-200 bg-white p-1">
                      {qrMap[attendee.codigo_unico] ? (
                        <img
                          src={qrMap[attendee.codigo_unico]}
                          alt={`QR ${attendee.codigo_unico}`}
                          className="ticket-qr-img block"
                        />
                      ) : (
                        <div className="ticket-qr-img flex items-center justify-center bg-slate-100 text-xs text-slate-400">
                          QR...
                        </div>
                      )}
                    </div>
                    <p className="mt-1.5 font-mono text-xs font-extrabold tracking-wider text-slate-900">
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
