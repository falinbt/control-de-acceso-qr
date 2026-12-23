import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Keyboard,
  Volume2,
  VolumeX,
  RefreshCw,
  Clock,
} from 'lucide-react';
import type { ScanResponse, Stats } from '../types';
import { scanCode } from '../api';
import {
  unlockAudio,
  playSuccessBeep,
  playDuplicateWarningBeep,
  playErrorBeep,
} from '../utils/audio';
import { BrandLogo } from './BrandLogo';

interface EscanerTabProps {
  eventSlug: string;
  eventTitle?: string;
  logoUrl?: string;
  stats: Stats;
  onScanCompleted: (stats: Stats) => void;
}

interface ScanHistoryItem {
  id: string;
  timestamp: string;
  result: ScanResponse;
}

const COOLDOWN_MS = 2500;
const SCANNER_ELEMENT_ID = 'qr-reader-viewport';

export const EscanerTab: React.FC<EscanerTabProps> = ({
  eventSlug,
  eventTitle,
  logoUrl,
  stats,
  onScanCompleted,
}) => {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const isMountedRef = useRef(true);
  const isProcessingRef = useRef(false);
  const cooldownUntilRef = useRef<number>(0);
  const lastScannedCodeRef = useRef<string>('');
  const soundEnabledRef = useRef(true);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [manualCode, setManualCode] = useState('');
  const [validatingManual, setValidatingManual] = useState(false);
  const [lastResult, setLastResult] = useState<ScanResponse | null>(null);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const [history, setHistory] = useState<ScanHistoryItem[]>([]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const triggerCooldown = useCallback(() => {
    const until = Date.now() + COOLDOWN_MS;
    cooldownUntilRef.current = until;
    setCooldownRemaining(COOLDOWN_MS);
  }, []);

  // Temporizador visual para la pausa de 2,5 segundos
  useEffect(() => {
    if (cooldownRemaining <= 0) return;
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, cooldownUntilRef.current - Date.now());
      setCooldownRemaining(remaining);
      if (remaining === 0) {
        lastScannedCodeRef.current = '';
        window.clearInterval(interval);
      }
    }, 100);

    return () => window.clearInterval(interval);
  }, [cooldownRemaining]);

  const executeValidation = useCallback(
    async (rawCode: string, fromCamera: boolean) => {
      const trimmed = rawCode.trim();
      if (!trimmed) return;

      if (fromCamera) {
        const now = Date.now();
        if (isProcessingRef.current) return;
        if (now < cooldownUntilRef.current) return;
      }

      isProcessingRef.current = true;
      lastScannedCodeRef.current = trimmed.toUpperCase();

      try {
        const result = await scanCode(eventSlug, trimmed);
        if (!isMountedRef.current) return;

        setLastResult(result);
        onScanCompleted(result.stats);

        const nowTime = new Date().toLocaleTimeString('es-ES', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        setHistory((prev) => [
          { id: `${Date.now()}-${Math.random()}`, timestamp: nowTime, result },
          ...prev.slice(0, 7),
        ]);

        if (soundEnabledRef.current) {
          if (result.status === 'ALLOWED') {
            playSuccessBeep();
          } else if (result.status === 'ALREADY_USED') {
            playDuplicateWarningBeep();
          } else {
            playErrorBeep();
          }
        }

        if (
          result.status === 'ALLOWED' ||
          result.status === 'ALREADY_USED' ||
          fromCamera
        ) {
          triggerCooldown();
        }
      } catch (err) {
        if (!isMountedRef.current) return;
        setCameraError(
          err instanceof Error ? err.message : 'Error de conexión al validar el código.'
        );
      } finally {
        isProcessingRef.current = false;
      }
    },
    [eventSlug, onScanCompleted, triggerCooldown]
  );

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // Ignorar errores al detener cámara ya cerrada
      }
      scannerRef.current = null;
    }
    if (isMountedRef.current) {
      setCameraActive(false);
    }
  }, []);

  const startCamera = useCallback(
    async (preferredCameraId?: string) => {
      unlockAudio();
      setCameraError(null);
      setCameraStarting(true);

      await stopCamera();

      try {
        const container = document.getElementById(SCANNER_ELEMENT_ID);
        if (!container) {
          throw new Error('Contenedor del escáner no disponible.');
        }

        const html5QrCode = new Html5Qrcode(SCANNER_ELEMENT_ID);
        scannerRef.current = html5QrCode;

        try {
          const devices = await Html5Qrcode.getCameras();
          if (isMountedRef.current && Array.isArray(devices)) {
            setCameras(devices.map((d) => ({ id: d.id, label: d.label || 'Cámara' })));
          }
        } catch {
          // Algunos navegadores móviles requieren primero getUserMedia
        }

        const cameraConfig = preferredCameraId
          ? preferredCameraId
          : { facingMode: 'environment' as const };

        await html5QrCode.start(
          cameraConfig,
          {
            fps: 10,
            qrbox: (viewfinderWidth, viewfinderHeight) => {
              const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
              const size = Math.max(180, Math.floor(minEdge * 0.72));
              return { width: size, height: size };
            },
            aspectRatio: 1.0,
          },
          (decodedText) => {
            void executeValidation(decodedText, true);
          },
          () => {
            // Ignorar frames sin QR
          }
        );

        if (isMountedRef.current) {
          setCameraActive(true);
        }
      } catch (err) {
        if (!isMountedRef.current) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
          setCameraError(
            'Permiso de cámara denegado. Autoriza el acceso a la cámara en tu navegador o usa el campo manual de abajo.'
          );
        } else if (
          msg.toLowerCase().includes('secure') ||
          msg.toLowerCase().includes('https')
        ) {
          setCameraError(
            'El navegador requiere HTTPS para usar la cámara. Accede mediante https:// para activar el lector.'
          );
        } else {
          setCameraError(
            'No se pudo iniciar la cámara automáticamente. Pulsa "Activar cámara" o introduce el código manualmente abajo.'
          );
        }
        setCameraActive(false);
      } finally {
        if (isMountedRef.current) {
          setCameraStarting(false);
        }
      }
    },
    [executeValidation, stopCamera]
  );

  useEffect(() => {
    isMountedRef.current = true;
    void startCamera();

    return () => {
      isMountedRef.current = false;
      void stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    unlockAudio();
    const code = manualCode.trim();
    if (!code) return;
    setValidatingManual(true);
    try {
      await executeValidation(code, false);
      setManualCode('');
    } finally {
      setValidatingManual(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Barra rápida de aforo en directo */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-line bg-surface px-4 py-3 text-center">
          <p className="text-xs font-semibold text-muted">Total</p>
          <p className="text-2xl font-extrabold text-ink">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-sem-valid/30 bg-surface px-4 py-3 text-center">
          <p className="text-xs font-semibold text-sem-valid">Han entrado</p>
          <p className="text-2xl font-extrabold text-sem-valid">{stats.entered}</p>
        </div>
        <div className="rounded-2xl border border-sem-warn/30 bg-surface px-4 py-3 text-center">
          <p className="text-xs font-semibold text-sem-warn">Pendientes</p>
          <p className="text-2xl font-extrabold text-sem-warn">{stats.pending}</p>
        </div>
      </div>

      {/* ALERTA VISUAL GRANDE DE RESULTADO (colores semánticos estrictos: #16A34A / #DC2626 / #D97706) */}
      {lastResult && (
        <section
          role="alert"
          aria-live="assertive"
          className={`rounded-3xl border-4 p-6 shadow-lg transition-all ${
            lastResult.status === 'ALLOWED'
              ? 'border-[#15803D] bg-[#16A34A] text-white'
              : lastResult.status === 'ALREADY_USED'
                ? 'border-[#B91C1C] bg-[#DC2626] text-white'
                : 'border-[#B91C1C] bg-[#DC2626] text-white'
          }`}
        >
          {lastResult.status === 'ALLOWED' && lastResult.attendee && (
            <div className="space-y-3 text-center">
              <div className="flex items-center justify-center gap-2.5">
                <CheckCircle2 className="h-10 w-10 shrink-0" />
                <h2 className="text-2xl font-black tracking-wide uppercase sm:text-3xl">
                  ACCESO PERMITIDO
                </h2>
              </div>
              <p className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                {lastResult.attendee.nombre} {lastResult.attendee.apellidos}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <span className="rounded-xl bg-white/20 px-4 py-1.5 text-base font-extrabold">
                  {lastResult.attendee.tipo_entrada || 'Familia'}
                </span>
                <span className="rounded-xl bg-black/25 px-4 py-1.5 font-mono text-base font-bold">
                  {lastResult.attendee.codigo_unico}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-1.5 font-mono text-sm font-semibold">
                  <Clock className="h-4 w-4" />
                  {lastResult.attendee.hora_entrada}
                </span>
              </div>
            </div>
          )}

          {lastResult.status === 'ALREADY_USED' && lastResult.attendee && (
            <div className="space-y-3 text-center">
              <div className="flex items-center justify-center gap-2.5">
                <AlertTriangle className="h-10 w-10 shrink-0" />
                <h2 className="text-2xl font-black tracking-wide uppercase sm:text-3xl">
                  ENTRADA YA UTILIZADA
                </h2>
              </div>
              <p className="text-2xl font-extrabold sm:text-3xl">
                {lastResult.attendee.nombre} {lastResult.attendee.apellidos}
              </p>
              <div className="mx-auto max-w-md rounded-2xl bg-[#D97706] px-4 py-3 text-base font-bold text-white">
                <p>
                  Primera entrada registrada a las:{' '}
                  <span className="font-mono text-xl underline decoration-white/70 underline-offset-4">
                    {lastResult.attendee.hora_entrada || 'Hora no registrada'}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 text-sm font-bold">
                <span className="rounded-xl bg-black/25 px-3.5 py-1.5 font-mono">
                  Código: {lastResult.attendee.codigo_unico}
                </span>
                <span className="rounded-xl bg-white/15 px-3.5 py-1.5">
                  {lastResult.attendee.tipo_entrada || 'Familia'}
                </span>
              </div>
            </div>
          )}

          {lastResult.status === 'NOT_FOUND' && (
            <div className="space-y-2.5 text-center">
              <div className="flex items-center justify-center gap-2.5">
                <XCircle className="h-10 w-10 shrink-0" />
                <h2 className="text-2xl font-black tracking-wide uppercase sm:text-3xl">
                  CÓDIGO NO ENCONTRADO EN LA LISTA
                </h2>
              </div>
              <p className="font-mono text-lg font-bold text-white/90">
                Código leído: {lastResult.code}
              </p>
            </div>
          )}

          {/* Barra visual de pausa de 2,5 segundos */}
          {cooldownRemaining > 0 && (
            <div className="mt-4">
              <div className="mb-1 flex items-center justify-between text-xs font-bold text-white/90">
                <span>Pausa antiduplicado activa (retira la entrada)</span>
                <span>{(cooldownRemaining / 1000).toFixed(1)} s</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-black/25">
                <div
                  className="h-full bg-white transition-all duration-100"
                  style={{ width: `${(cooldownRemaining / COOLDOWN_MS) * 100}%` }}
                />
              </div>
            </div>
          )}
        </section>
      )}

      {/* Panel de Cámara */}
      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <BrandLogo src={logoUrl} alt={eventTitle || 'Logo organizador'} size="sm" />
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-ink">Escáner de Cámara QR</h2>
              {eventTitle && (
                <p className="truncate text-xs text-muted">Puerta de acceso · {eventTitle}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                setSoundEnabled((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                soundEnabled
                  ? 'border-brand-accent/30 bg-brand-soft text-brand-accent'
                  : 'border-line bg-bg text-muted'
              }`}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              {soundEnabled ? 'Sonido ON' : 'Sonido OFF'}
            </button>

            {cameraActive ? (
              <button
                type="button"
                onClick={() => void stopCamera()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sem-invalid px-3.5 py-2 text-xs font-bold text-white hover:opacity-90"
              >
                <CameraOff className="h-4 w-4" />
                Detener cámara
              </button>
            ) : (
              <button
                type="button"
                disabled={cameraStarting}
                onClick={() => void startCamera(selectedCameraId || undefined)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-bold text-on-brand hover:bg-brand-hover disabled:opacity-60"
              >
                {cameraStarting ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
                {cameraStarting ? 'Iniciando...' : 'Activar cámara'}
              </button>
            )}
          </div>
        </div>

        {/* Selector de cámara si hay varias disponibles */}
        {cameras.length > 1 && (
          <div className="flex items-center gap-2 border-b border-line bg-bg px-4 py-2.5 text-xs">
            <label htmlFor="camera-select" className="font-semibold text-muted">
              Cámara:
            </label>
            <select
              id="camera-select"
              value={selectedCameraId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedCameraId(nextId);
                void startCamera(nextId || undefined);
              }}
              className="flex-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink"
            >
              <option value="">Automática (trasera prioritaria)</option>
              {cameras.map((cam) => (
                <option key={cam.id} value={cam.id}>
                  {cam.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Prueba rápida de los 3 tonos diferenciados */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-bg px-4 py-2 text-xs">
          <span className="font-semibold text-muted">Probar tonos de aviso:</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playSuccessBeep();
              }}
              className="rounded-lg border border-sem-valid/35 bg-sem-valid/10 px-2.5 py-1 font-bold text-sem-valid hover:bg-sem-valid/20"
            >
              ✓ Permitido
            </button>
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playDuplicateWarningBeep();
              }}
              className="rounded-lg border border-sem-warn/35 bg-sem-warn/10 px-2.5 py-1 font-bold text-sem-warn hover:bg-sem-warn/20"
            >
              ⚠ Duplicado
            </button>
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playErrorBeep();
              }}
              className="rounded-lg border border-sem-invalid/35 bg-sem-invalid/10 px-2.5 py-1 font-bold text-sem-invalid hover:bg-sem-invalid/20"
            >
              ✕ No encontrado
            </button>
          </div>
        </div>

        {/* Visor de cámara */}
        <div className="relative bg-[#0A0F1A] p-3 sm:p-4">
          <div
            id={SCANNER_ELEMENT_ID}
            className="mx-auto min-h-[260px] w-full max-w-md overflow-hidden rounded-xl bg-[#121A2B]"
          />

          {!cameraActive && !cameraStarting && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-[#CBD5E1]">
              <Camera className="h-12 w-12 text-[#526480]" />
              <p className="mt-2 text-sm font-semibold text-white">Cámara en pausa</p>
              <p className="mt-1 text-xs text-[#CBD5E1]">
                Pulsa &quot;Activar cámara&quot; para escanear códigos QR en tiempo real.
              </p>
            </div>
          )}
        </div>

        {cameraError && (
          <div className="border-t border-sem-warn/30 bg-sem-warn/10 px-4 py-3 text-xs font-medium text-ink">
            {cameraError}
          </div>
        )}

        {/* Entrada manual debajo de la cámara */}
        <form
          onSubmit={handleManualSubmit}
          className="border-t border-line bg-bg p-4 sm:p-5"
        >
          <label
            htmlFor="manual-code-input"
            className="mb-2 flex items-center gap-1.5 text-sm font-bold text-ink"
          >
            <Keyboard className="h-4 w-4 text-brand-accent" />
            Validación manual (escribe o pega el Código Único y pulsa Enter)
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              id="manual-code-input"
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Ej. EVT-8F3K9A"
              autoComplete="off"
              autoCapitalize="characters"
              className="flex-1 rounded-xl border border-line bg-surface px-4 py-3.5 font-mono text-base font-bold text-ink uppercase placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!manualCode.trim() || validatingManual}
              className="rounded-xl bg-brand px-6 py-3.5 text-base font-bold text-on-brand transition hover:bg-brand-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {validatingManual ? 'Validando...' : 'Validar código'}
            </button>
          </div>
        </form>
      </section>

      {/* Historial de últimos escaneos de la sesión */}
      {history.length > 0 && (
        <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <h3 className="text-xs font-bold tracking-wider text-muted uppercase">
            Últimos escaneos en este dispositivo
          </h3>
          <ul className="mt-3 divide-y divide-line">
            {history.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
              >
                <div className="flex items-center gap-2.5">
                  {item.result.status === 'ALLOWED' && (
                    <span className="rounded-full bg-sem-valid/15 px-2.5 py-0.5 text-xs font-extrabold text-sem-valid">
                      PERMITIDO
                    </span>
                  )}
                  {item.result.status === 'ALREADY_USED' && (
                    <span className="rounded-full bg-sem-warn/15 px-2.5 py-0.5 text-xs font-extrabold text-sem-warn">
                      DUPLICADO
                    </span>
                  )}
                  {item.result.status === 'NOT_FOUND' && (
                    <span className="rounded-full bg-sem-invalid/15 px-2.5 py-0.5 text-xs font-extrabold text-sem-invalid">
                      NO VÁLIDO
                    </span>
                  )}
                  <span className="font-semibold text-ink">
                    {item.result.attendee
                      ? `${item.result.attendee.nombre} ${item.result.attendee.apellidos}`
                      : 'Código desconocido'}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono text-xs text-muted">
                  <span className="font-bold text-ink">{item.result.code}</span>
                  <span>{item.timestamp}</span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
