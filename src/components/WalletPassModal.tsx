import React, { useState } from 'react';
import {
  X,
  Download,
  ExternalLink,
  Calendar,
  MapPin,
  Clock,
  Maximize2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
} from 'lucide-react';
import type { UserTicket, WalletPassResponse } from '../types';
import { BrandLogo, DEFAULT_LOGO_URL } from './BrandLogo';

interface WalletPassModalProps {
  ticket: UserTicket;
  passData: WalletPassResponse;
  qrSrc?: string;
  logoUrl?: string;
  onClose: () => void;
  onOpenFullscreen: () => void;
  onDownloadPng: () => void;
}

export const WalletPassModal: React.FC<WalletPassModalProps> = ({
  ticket,
  passData,
  qrSrc,
  logoUrl,
  onClose,
  onOpenFullscreen,
  onDownloadPng,
}) => {
  const [showJson, setShowJson] = useState(false);
  const isApple = passData.platform === 'apple';
  const isBarcode = ticket.event.code_format === 'barcode';
  const ticketLogo = ticket.event.logo_url || logoUrl || DEFAULT_LOGO_URL;
  const holderName = `${ticket.nombre} ${ticket.apellidos}`.trim() || ticket.email;
  const dateDisplay = ticket.event.fecha || ticket.event.resolved_date || 'Fecha por confirmar';
  const locationDisplay = ticket.event.ubicacion || 'Recinto del evento';
  const organizer = ticket.event.organizer_name || ticket.event.organizer_username || 'Control de Acceso QR';

  const rawTechnicalPayload = isApple ? passData.passJson : passData.objectPayload;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isApple ? 'Pase de Apple Wallet' : 'Pase de Google Wallet'}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="my-auto w-full max-w-md space-y-4">
        {/* Barra superior */}
        <div className="flex items-center justify-between text-white">
          <div className="flex items-center gap-2">
            <img
              src={isApple ? '/badges/add-to-apple-wallet.png' : '/badges/add-to-google-wallet.png'}
              alt={isApple ? 'Apple Wallet' : 'Google Wallet'}
              className="h-7 w-auto object-contain"
            />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar vista de Wallet"
            className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/25"
          >
            <X className="h-4 w-4" />
            Cerrar
          </button>
        </div>

        {/* TARJETA REALISTA DE APPLE WALLET O GOOGLE WALLET */}
        {isApple ? (
          /* --- APPLE WALLET EVENT TICKET CARD --- */
          <div className="relative overflow-hidden rounded-[22px] bg-[#003DA5] text-white shadow-2xl ring-1 ring-white/15">
            {/* Muesca superior característica de Apple Wallet Event Ticket */}
            <div className="pointer-events-none mx-auto h-3.5 w-16 rounded-b-full bg-black/75" />

            {/* Cabecera del pase */}
            <div className="flex items-center justify-between gap-3 px-5 pt-2 pb-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <BrandLogo src={ticketLogo} size="sm" surface="brand" />
                <span className="truncate text-sm font-bold tracking-tight text-white">
                  {organizer}
                </span>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[9px] font-bold tracking-widest text-[#EAF1FB]/80 uppercase">
                  MODALIDAD
                </p>
                <p className="text-xs font-extrabold text-white">{ticket.tipo_entrada}</p>
              </div>
            </div>

            {/* Campo principal */}
            <div className="border-t border-white/15 px-5 py-4">
              <p className="text-[10px] font-bold tracking-widest text-[#EAF1FB]/80 uppercase">
                EVENTO
              </p>
              <h3 className="mt-0.5 text-xl leading-tight font-bold text-white">
                {ticket.event.titulo}
              </h3>

              {/* Campos secundarios */}
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <p className="text-[9px] font-bold tracking-widest text-[#EAF1FB]/75 uppercase">
                    ASISTENTE
                  </p>
                  <p className="truncate text-sm font-semibold text-white">{holderName}</p>
                </div>
                <div className="min-w-0 text-right">
                  <p className="text-[9px] font-bold tracking-widest text-[#EAF1FB]/75 uppercase">
                    FECHA
                  </p>
                  <p className="truncate text-sm font-semibold text-white">{dateDisplay}</p>
                </div>
              </div>

              {/* Campos auxiliares */}
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <p className="text-[9px] font-bold tracking-widest text-[#EAF1FB]/75 uppercase">
                    UBICACIÓN
                  </p>
                  <p className="truncate text-xs font-medium text-white/95">{locationDisplay}</p>
                </div>
                <div className="min-w-0 text-right">
                  <p className="text-[9px] font-bold tracking-widest text-[#EAF1FB]/75 uppercase">
                    EXPIRA EN WALLET
                  </p>
                  <p className="text-xs font-bold text-[#EAF1FB]">{passData.expiresLabel}</p>
                </div>
              </div>
            </div>

            {/* Zona de código QR / barras sobre blanco puro #FFFFFF */}
            <div className="px-5 pt-2 pb-5">
              <div className="mx-auto flex max-w-[260px] flex-col items-center rounded-2xl bg-[#FFFFFF] p-3.5 text-[#0B1F44] shadow-md">
                {qrSrc ? (
                  <img
                    src={qrSrc}
                    alt={ticket.codigo_unico}
                    className={
                      isBarcode ? 'h-20 w-56 object-contain' : 'h-44 w-44 object-contain'
                    }
                  />
                ) : (
                  <div className="flex h-40 w-40 items-center justify-center text-xs text-slate-400">
                    Generando código...
                  </div>
                )}
                <p className="mt-2 font-mono text-xs font-bold tracking-widest text-[#0B1F44]">
                  {ticket.codigo_unico}
                </p>
              </div>
            </div>
          </div>
        ) : (
          /* --- GOOGLE WALLET EVENT TICKET CARD --- */
          <div className="overflow-hidden rounded-[28px] bg-[#003DA5] text-white shadow-2xl ring-1 ring-white/15">
            {/* Cabecera Material Google Wallet */}
            <div className="flex items-center gap-3 px-6 pt-5 pb-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-1.5 shadow-xs">
                <img
                  src={ticketLogo}
                  alt={organizer}
                  className="h-full w-full object-contain"
                />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-white">{organizer}</p>
                <p className="text-[11px] text-white/75">Google Wallet · Entrada de evento</p>
              </div>
              <span className="rounded-full bg-white/18 px-2.5 py-1 text-[10px] font-bold tracking-wide text-white uppercase">
                {ticket.tipo_entrada}
              </span>
            </div>

            {/* Separador sutil + Título */}
            <div className="border-t border-white/15 px-6 py-4">
              <h3 className="text-2xl leading-snug font-bold text-white">
                {ticket.event.titulo}
              </h3>

              <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
                <div>
                  <p className="text-[10px] font-medium text-white/70">Asistente</p>
                  <p className="mt-0.5 font-semibold text-white">{holderName}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-medium text-white/70">Código</p>
                  <p className="mt-0.5 font-mono font-bold text-white">{ticket.codigo_unico}</p>
                </div>
                <div>
                  <p className="flex items-center gap-1 text-[10px] font-medium text-white/70">
                    <Calendar className="h-3 w-3" />
                    Fecha
                  </p>
                  <p className="mt-0.5 font-semibold text-white">{dateDisplay}</p>
                </div>
                <div className="text-right">
                  <p className="inline-flex items-center justify-end gap-1 text-[10px] font-medium text-white/70">
                    <MapPin className="h-3 w-3" />
                    Lugar
                  </p>
                  <p className="mt-0.5 truncate font-semibold text-white">{locationDisplay}</p>
                </div>
              </div>
            </div>

            {/* Contenedor blanco del código */}
            <div className="px-6 pt-1 pb-6">
              <div className="mx-auto flex flex-col items-center rounded-2xl bg-[#FFFFFF] p-4 text-[#0B1F44] shadow-md">
                {qrSrc ? (
                  <img
                    src={qrSrc}
                    alt={ticket.codigo_unico}
                    className={
                      isBarcode ? 'h-20 w-60 object-contain' : 'h-44 w-44 object-contain'
                    }
                  />
                ) : (
                  <div className="flex h-40 w-40 items-center justify-center text-xs text-slate-400">
                    Generando código...
                  </div>
                )}
                <p className="mt-2 font-mono text-xs font-bold tracking-widest text-[#0B1F44]">
                  {ticket.codigo_unico}
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Panel de acciones y expiración automática al día siguiente */}
        <div className="space-y-3 rounded-2xl border border-line bg-surface p-4 text-ink shadow-xl">
          <div className="flex items-start gap-2.5 rounded-xl bg-brand-soft px-3.5 py-2.5 text-xs text-brand-accent">
            <Clock className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-bold">
                Expiración automática al día siguiente ({passData.expiresLabel})
              </p>
              <p className="mt-0.5 text-[11px] opacity-90">
                {isApple
                  ? 'El pase incluye expirationDate oficial para que Apple Wallet lo archive en "Pases caducados" al día siguiente del evento.'
                  : 'El pase incluye validTimeInterval oficial para que Google Wallet lo archive automáticamente al día siguiente del evento.'}
              </p>
            </div>
          </div>

          {/* Botones de acción según modo live o preview */}
          <div className="flex flex-col gap-2">
            {isApple && passData.downloadUrl && (
              <a
                href={passData.downloadUrl}
                download
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-xs font-bold text-on-brand transition hover:bg-brand-hover"
              >
                <Download className="h-4 w-4" />
                {passData.configured
                  ? 'Añadir a Apple Wallet (.pkpass firmado)'
                  : 'Descargar paquete .pkpass (modo vista previa)'}
              </a>
            )}

            {!isApple && passData.configured && passData.saveUrl && (
              <a
                href={passData.saveUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-xs font-bold text-on-brand transition hover:bg-brand-hover"
              >
                <ExternalLink className="h-4 w-4" />
                Guardar ahora en Google Wallet
              </a>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenFullscreen();
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-bg px-3 py-2 text-xs font-bold text-ink transition hover:bg-brand-soft"
              >
                <Maximize2 className="h-3.5 w-3.5 text-brand-accent" />
                Pase en puerta
              </button>
              <button
                type="button"
                onClick={onDownloadPng}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-line bg-bg px-3 py-2 text-xs font-bold text-ink transition hover:bg-brand-soft"
              >
                <Download className="h-3.5 w-3.5 text-brand-accent" />
                Guardar PNG
              </button>
            </div>
          </div>

          {/* Nota informativa transparente si faltan certificados oficiales de producción */}
          {!passData.configured ? (
            <div className="rounded-xl border border-line bg-bg p-3 text-[11px] text-muted">
              <p className="flex items-center gap-1.5 font-bold text-ink">
                <Info className="h-3.5 w-3.5 text-brand-accent" />
                Modo vista previa (certificados oficiales pendientes)
              </p>
              <p className="mt-1 leading-relaxed">
                {isApple
                  ? 'Para que iPhone instale el pase .pkpass directamente con 1 toque, el administrador debe configurar los certificados de Apple Developer PassKit en Vercel (APPLE_PASS_TYPE_ID, APPLE_TEAM_ID, APPLE_PASS_CERT_BASE64 y APPLE_WWDR_CERT_BASE64).'
                  : 'Para guardar directamente en la app Google Wallet, el administrador debe configurar su Issuer ID y cuenta de servicio de Google Cloud en Vercel (GOOGLE_WALLET_ISSUER_ID y GOOGLE_WALLET_SERVICE_ACCOUNT_JSON).'}
              </p>
            </div>
          ) : (
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-sem-valid">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Pase oficial firmado criptográficamente listo para tu Wallet.
            </p>
          )}

          {/* Inspector técnico plegable del pase generado */}
          {rawTechnicalPayload && (
            <div className="border-t border-line pt-2">
              <button
                type="button"
                onClick={() => setShowJson((v) => !v)}
                className="flex w-full items-center justify-between text-[11px] font-semibold text-muted hover:text-ink"
              >
                <span>
                  Ver datos técnicos del pase ({isApple ? 'pass.json' : 'EventTicketObject'})
                </span>
                {showJson ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
              {showJson && (
                <pre className="mt-2 max-h-40 overflow-auto rounded-lg border border-line bg-bg p-2.5 font-mono text-[10px] text-ink">
                  {JSON.stringify(rawTechnicalPayload, null, 2)}
                </pre>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
