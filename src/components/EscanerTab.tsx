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
  ShieldCheck,
} from 'lucide-react';
import type { ScanResponse, Stats } from '../types';
import { scanCode } from '../api';
import {
  unlockAudio,
  playSuccessBeep,
  playDuplicateWarningBeep,
  playErrorBeep,
} from '../utils/audio';

interface EscanerTabProps {
  eventSlug: string;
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

        // Pausa obligatoria de 2,5 segundos tras lectura exitosa o duplicada (y breve protección para cámara)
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

        // Listar cámaras disponibles para permitir cambio si hay varias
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
            'El navegador requiere HTTPS para usar la cámara. Accede mediante https:// usando la IP local mostrada en la terminal.'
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
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-center shadow-xs">
          <p className="text-xs font-semibold text-slate-500">Total</p>
          <p className="text-2xl font-black text-slate-900">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 px-4 py-3 text-center shadow-xs">
          <p className="text-xs font-semibold text-emerald-700">Han entrado</p>
          <p className="text-2xl font-black text-emerald-700">{stats.entered}</p>
        </div>
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 px-4 py-3 text-center shadow-xs">
          <p className="text-xs font-semibold text-amber-700">Pendientes</p>
          <p className="text-2xl font-black text-amber-700">{stats.pending}</p>
        </div>
      </div>

      {/* ALERTA VISUAL GRANDE DE RESULTADO */}
      {lastResult && (
        <section
          role="alert"
          aria-live="assertive"
          className={`rounded-3xl border-4 p-6 shadow-lg transition-all ${
            lastResult.status === 'ALLOWED'
              ? 'border-emerald-500 bg-emerald-600 text-white'
              : lastResult.status === 'ALREADY_USED'
                ? 'border-orange-400 bg-gradient-to-br from-orange-600 to-rose-600 text-white'
                : 'border-rose-400 bg-rose-600 text-white'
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
                <span className="rounded-xl bg-white/20 px-4 py-1.5 text-base font-extrabold backdrop-blur-xs">
                  {lastResult.attendee.tipo_entrada || 'General'}
                </span>
                <span className="rounded-xl bg-emerald-950/35 px-4 py-1.5 font-mono text-base font-bold">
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
              <div className="mx-auto max-w-md rounded-2xl bg-black/25 px-4 py-3 text-base font-bold">
                <p>
                  Primera entrada registrada a las:{' '}
                  <span className="font-mono text-xl underline decoration-white/60 underline-offset-4">
                    {lastResult.attendee.hora_entrada || 'Hora no registrada'}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 text-sm font-bold">
                <span className="rounded-xl bg-white/20 px-3.5 py-1.5 font-mono">
                  Código: {lastResult.attendee.codigo_unico}
                </span>
                <span className="rounded-xl bg-white/15 px-3.5 py-1.5">
                  {lastResult.attendee.tipo_entrada || 'General'}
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
              <p className="font-mono text-lg font-bold text-rose-100">
                Código leído: {lastResult.code}
              </p>
            </div>
          )}

          {/* Barra visual de pausa de 2,5 segundos */}
          {cooldownRemaining > 0 && (
            <div className="mt-4">
              <div className="mb-1 flex items-center justify-between text-xs font-bold text-white/90">
                <span>Pausa antiduplicado activa (retira el papel)</span>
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
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">Escáner de Cámara QR</h2>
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
                  ? 'border-indigo-200 bg-indigo-50 text-indigo-700'
                  : 'border-slate-300 bg-slate-100 text-slate-600'
              }`}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              {soundEnabled ? 'Sonido ON' : 'Sonido OFF'}
            </button>

            {cameraActive ? (
              <button
                type="button"
                onClick={() => void stopCamera()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                <CameraOff className="h-4 w-4" />
                Detener cámara
              </button>
            ) : (
              <button
                type="button"
                disabled={cameraStarting}
                onClick={() => void startCamera(selectedCameraId || undefined)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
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
          <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-xs">
            <label htmlFor="camera-select" className="font-semibold text-slate-600">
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
              className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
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
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2 text-xs">
          <span className="font-semibold text-slate-500">Probar tonos de aviso:</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playSuccessBeep();
              }}
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700 hover:bg-emerald-100"
            >
              ✓ Permitido
            </button>
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playDuplicateWarningBeep();
              }}
              className="rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1 font-bold text-orange-700 hover:bg-orange-100"
            >
              ⚠ Duplicado
            </button>
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playErrorBeep();
              }}
              className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 font-bold text-rose-700 hover:bg-rose-100"
            >
              ✕ No encontrado
            </button>
          </div>
        </div>

        {/* Visor de cámara */}
        <div className="relative bg-slate-950 p-3 sm:p-4">
          <div
            id={SCANNER_ELEMENT_ID}
            className="mx-auto min-h-[260px] w-full max-w-md overflow-hidden rounded-xl bg-slate-900"
          />

          {!cameraActive && !cameraStarting && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-slate-300">
              <Camera className="h-12 w-12 text-slate-500" />
              <p className="mt-2 text-sm font-semibold">Cámara en pausa</p>
              <p className="mt-1 text-xs text-slate-400">
                Pulsa &quot;Activar cámara&quot; para escanear códigos QR en tiempo real.
              </p>
            </div>
          )}
        </div>

        {cameraError && (
          <div className="border-t border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
            {cameraError}
          </div>
        )}

        {/* Entrada manual debajo de la cámara */}
        <form
          onSubmit={handleManualSubmit}
          className="border-t border-slate-200 bg-slate-50/70 p-4 sm:p-5"
        >
          <label
            htmlFor="manual-code-input"
            className="mb-2 flex items-center gap-1.5 text-sm font-bold text-slate-800"
          >
            <Keyboard className="h-4 w-4 text-indigo-600" />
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
              className="flex-1 rounded-xl border-2 border-slate-300 bg-white px-4 py-3.5 font-mono text-base font-bold text-slate-900 uppercase placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!manualCode.trim() || validatingManual}
              className="rounded-xl bg-indigo-600 px-6 py-3.5 text-base font-extrabold text-white shadow-xs transition hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {validatingManual ? 'Validando...' : 'Validar código'}
            </button>
          </div>
        </form>
      </section>

      {/* Historial de últimos escaneos de la sesión */}
      {history.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
          <h3 className="text-xs font-bold tracking-wider text-slate-500 uppercase">
            Últimos escaneos en este dispositivo
          </h3>
          <ul className="mt-3 divide-y divide-slate-100">
            {history.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
              >
                <div className="flex items-center gap-2.5">
                  {item.result.status === 'ALLOWED' && (
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-800">
                      PERMITIDO
                    </span>
                  )}
                  {item.result.status === 'ALREADY_USED' && (
                    <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-extrabold text-orange-800">
                      DUPLICADO
                    </span>
                  )}
                  {item.result.status === 'NOT_FOUND' && (
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-extrabold text-rose-800">
                      NO VÁLIDO
                    </span>
                  )}
                  <span className="font-semibold text-slate-800">
                    {item.result.attendee
                      ? `${item.result.attendee.nombre} ${item.result.attendee.apellidos}`
                      : 'Código desconocido'}
                  </span>
                </div>
                <div className="flex items-center gap-3 font-mono text-xs text-slate-500">
                  <span className="font-bold text-slate-700">{item.result.code}</span>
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
