import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Keyboard,
  Volume2,
  VolumeX,
  Vibrate,
  RefreshCw,
  Clock,
  Wifi,
  WifiOff,
  DownloadCloud,
  CloudUpload,
  Zap,
  Eye,
  Flashlight,
  SwitchCamera,
  Search,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Barcode,
  QrCode,
  RotateCcw,
} from 'lucide-react';
import type {
  Attendee,
  CodeFormat,
  CustomTag,
  OfflineBundle,
  OfflineSyncSummary,
  ScanResponse,
  Stats,
} from '../types';
import {
  doorSearchAttendees,
  fetchOfflineBundle,
  scanCode,
  syncOfflineScans,
  undoAttendeeCheckIn,
} from '../api';
import {
  unlockAudio,
  playSuccessBeep,
  playDuplicateWarningBeep,
  playErrorBeep,
  playInspectBeep,
} from '../utils/audio';
import {
  createClientOpId,
  enqueueOfflineOp,
  getOrCreateDeviceId,
  getPendingOfflineOps,
  loadEncryptedSnapshot,
  removeSyncedOfflineOps,
  saveEncryptedSnapshot,
  searchOfflineBundle,
  undoOfflineAttendeeEntry,
  validateScanOffline,
} from '../utils/offline';
import { BrandLogo } from './BrandLogo';

interface EscanerTabProps {
  eventSlug: string;
  eventTitle?: string;
  logoUrl?: string;
  codeFormat?: CodeFormat;
  antiPassbackMinutes?: number;
  customTags: CustomTag[];
  stats: Stats;
  onScanCompleted: (stats: Stats) => void;
}

interface ScanHistoryItem {
  id: string;
  timestamp: string;
  result: ScanResponse;
  undone?: boolean;
}

const BURST_COOLDOWN_MS = 1200;
const NORMAL_COOLDOWN_MS = 2200;
const SCANNER_ELEMENT_ID = 'qr-reader-viewport';
const PREFERRED_CAMERA_STORAGE_KEY = 'acceso_qr_preferred_camera_id';

function formatMinutesAgo(minutesAgo: number | null | undefined): string {
  if (minutesAgo === null || minutesAgo === undefined || !Number.isFinite(minutesAgo)) {
    return '';
  }
  if (minutesAgo < 1) return 'hace menos de 1 minuto';
  if (minutesAgo === 1) return 'hace 1 minuto';
  if (minutesAgo < 60) return `hace ${minutesAgo} minutos`;
  const h = Math.floor(minutesAgo / 60);
  const m = minutesAgo % 60;
  return m > 0 ? `hace ${h} h ${m} min` : `hace ${h} h`;
}

export const EscanerTab: React.FC<EscanerTabProps> = ({
  eventSlug,
  eventTitle,
  logoUrl,
  codeFormat = 'qr',
  antiPassbackMinutes = 0,
  customTags,
  stats,
  onScanCompleted,
}) => {
  const isBarcodeEvent = codeFormat === 'barcode';
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const isMountedRef = useRef(true);
  const isProcessingRef = useRef(false);
  const cooldownUntilRef = useRef<number>(0);
  const soundEnabledRef = useRef(true);
  const hapticsEnabledRef = useRef(true);
  const burstModeRef = useRef(true);
  const inspectModeRef = useRef(false);
  const holdUntilDismissRef = useRef(false);
  const offlineBundleRef = useRef<OfflineBundle | null>(null);
  const deviceIdRef = useRef<string>(getOrCreateDeviceId());

  // Estado de cámara y controles físicos
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [loadingCameras, setLoadingCameras] = useState(false);
  const [selectedCameraId, setSelectedCameraId] = useState<string>(() => {
    try {
      return window.localStorage.getItem(PREFERRED_CAMERA_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [activeCameraLabel, setActiveCameraLabel] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [torchOn, setTorchOn] = useState(false);
  const [torchNotice, setTorchNotice] = useState<string | null>(null);

  // Modos del escáner
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [hapticsEnabled, setHapticsEnabled] = useState(true);
  const [burstMode, setBurstMode] = useState(true);
  const [inspectMode, setInspectMode] = useState(false);
  const [holdingResult, setHoldingResult] = useState(false);

  // Estado de red, caché offline cifrada y sincronización
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [offlineBundle, setOfflineBundle] = useState<OfflineBundle | null>(null);
  const [downloadingCache, setDownloadingCache] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncConflicts, setSyncConflicts] = useState<
    OfflineSyncSummary['summary']['conflicts']
  >([]);

  // Entrada manual / pistola USB-Bluetooth & búsqueda de respaldo en puerta
  const [manualCode, setManualCode] = useState('');
  const [validatingManual, setValidatingManual] = useState(false);
  const [usbPistolAutoFocus, setUsbPistolAutoFocus] = useState<boolean>(codeFormat === 'barcode');
  const [backupQuery, setBackupQuery] = useState('');
  const [backupResults, setBackupResults] = useState<Attendee[]>([]);
  const [searchingBackup, setSearchingBackup] = useState(false);

  // Resultado e historial
  const [validatingCamera, setValidatingCamera] = useState(false);
  const [lastResult, setLastResult] = useState<ScanResponse | null>(null);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const [activeCooldownMs, setActiveCooldownMs] = useState(BURST_COOLDOWN_MS);
  const [history, setHistory] = useState<ScanHistoryItem[]>([]);
  const [undoingCode, setUndoingCode] = useState<string | null>(null);
  const [undoNotice, setUndoNotice] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);
  useEffect(() => {
    hapticsEnabledRef.current = hapticsEnabled;
  }, [hapticsEnabled]);
  useEffect(() => {
    burstModeRef.current = burstMode;
    if (burstMode) {
      holdUntilDismissRef.current = false;
      setHoldingResult(false);
    }
  }, [burstMode]);
  useEffect(() => {
    inspectModeRef.current = inspectMode;
  }, [inspectMode]);
  useEffect(() => {
    offlineBundleRef.current = offlineBundle;
  }, [offlineBundle]);

  // Cargar snapshot offline cifrado existente y cola pendiente al entrar al evento
  useEffect(() => {
    let cancelled = false;
    Promise.all([loadEncryptedSnapshot(eventSlug), getPendingOfflineOps(eventSlug)])
      .then(([snap, ops]) => {
        if (cancelled) return;
        setOfflineBundle(snap);
        setPendingCount(ops.length);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [eventSlug]);

  const handleDownloadOfflineCache = useCallback(async () => {
    setDownloadingCache(true);
    setSyncMessage(null);
    try {
      const bundle = await fetchOfflineBundle(eventSlug);
      await saveEncryptedSnapshot(eventSlug, bundle);
      if (isMountedRef.current) {
        setOfflineBundle(bundle);
        onScanCompleted(bundle.stats);
        setSyncMessage(
          `Caché cifrada (AES-256-GCM) lista con ${bundle.attendees.length} entrada(s) y clave pública ES256.`
        );
      }
    } catch (err) {
      if (isMountedRef.current) {
        setSyncMessage(
          err instanceof Error
            ? err.message
            : 'No se pudo descargar la caché offline. Comprueba tu conexión.'
        );
      }
    } finally {
      if (isMountedRef.current) setDownloadingCache(false);
    }
  }, [eventSlug, onScanCompleted]);

  const handleSyncOfflineNow = useCallback(async () => {
    const ops = await getPendingOfflineOps(eventSlug);
    if (ops.length === 0) {
      setPendingCount(0);
      return;
    }
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await syncOfflineScans(eventSlug, ops);
      await removeSyncedOfflineOps(ops.map((o) => o.client_op_id));
      const remaining = await getPendingOfflineOps(eventSlug);
      if (!isMountedRef.current) return;
      setPendingCount(remaining.length);
      onScanCompleted(res.stats);
      setSyncConflicts(res.summary.conflicts || []);
      setSyncMessage(
        `Sincronización completada: ${res.summary.applied} aplicada(s), ${res.summary.skippedDuplicates} ya registrada(s)` +
          (res.summary.conflicts.length > 0
            ? `, ${res.summary.conflicts.length} conflicto(s) detectado(s).`
            : '.')
      );
      // Refrescar snapshot cifrado con los datos actualizados del servidor
      const fresh = await fetchOfflineBundle(eventSlug).catch(() => null);
      if (fresh && isMountedRef.current) {
        await saveEncryptedSnapshot(eventSlug, fresh);
        setOfflineBundle(fresh);
      }
    } catch (err) {
      if (isMountedRef.current) {
        setSyncMessage(
          err instanceof Error ? err.message : 'Error al sincronizar. Se reintentará automáticamente.'
        );
      }
    } finally {
      if (isMountedRef.current) setSyncing(false);
    }
  }, [eventSlug, onScanCompleted]);

  // Escuchar cambios de conectividad online/offline para sincronización automática
  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      void handleSyncOfflineNow();
    };
    const onOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [handleSyncOfflineNow]);

  const triggerCooldown = useCallback((ms: number) => {
    const until = Date.now() + ms;
    cooldownUntilRef.current = until;
    setActiveCooldownMs(ms);
    setCooldownRemaining(ms);
  }, []);

  useEffect(() => {
    if (cooldownRemaining <= 0) return;
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, cooldownUntilRef.current - Date.now());
      setCooldownRemaining(remaining);
      if (remaining === 0) {
        window.clearInterval(interval);
      }
    }, 100);
    return () => window.clearInterval(interval);
  }, [cooldownRemaining]);

  const playFeedbackForStatus = useCallback((status: ScanResponse['status']) => {
    const sound = soundEnabledRef.current;
    const haptics = hapticsEnabledRef.current;
    if (!sound && !haptics) return;

    if (status === 'ALLOWED') {
      if (sound) playSuccessBeep(haptics);
      else playSuccessBeep(true);
    } else if (status === 'INSPECT') {
      if (sound) playInspectBeep(haptics);
    } else if (
      status === 'ALREADY_USED' ||
      status === 'ANTI_PASSBACK' ||
      status === 'OUT_OF_TIME_WINDOW'
    ) {
      if (sound) playDuplicateWarningBeep(haptics);
    } else {
      if (sound) playErrorBeep(haptics);
    }
  }, []);

  const executeValidation = useCallback(
    async (rawCode: string, fromCamera: boolean) => {
      const trimmed = rawCode.trim();
      if (!trimmed) return;

      if (fromCamera) {
        const now = Date.now();
        if (isProcessingRef.current) return;
        if (holdUntilDismissRef.current) return;
        if (now < cooldownUntilRef.current) return;
      }

      isProcessingRef.current = true;
      if (fromCamera && isMountedRef.current) {
        setValidatingCamera(true);
      }

      try {
        const inspectOnly = inspectModeRef.current;
        let result: ScanResponse;

        const runOffline = async (): Promise<ScanResponse> => {
          const snap = offlineBundleRef.current;
          if (!snap) {
            throw new Error(
              'Sin conexión a internet y sin caché offline descargada. Pulsa "Descargar caché cifrada" cuando tengas conexión.'
            );
          }
          const out = await validateScanOffline(snap, trimmed, {
            inspectOnly,
            deviceId: deviceIdRef.current,
          });
          if (out.updatedBundle !== snap) {
            setOfflineBundle(out.updatedBundle);
            await saveEncryptedSnapshot(eventSlug, out.updatedBundle);
          }
          if (out.queuedOp) {
            await enqueueOfflineOp(out.queuedOp);
            const ops = await getPendingOfflineOps(eventSlug);
            setPendingCount(ops.length);
          }
          return out.response;
        };

        if (!navigator.onLine) {
          result = await runOffline();
        } else {
          try {
            result = await scanCode(eventSlug, trimmed, {
              inspectOnly,
              deviceId: deviceIdRef.current,
              clientOpId: createClientOpId(),
            });
          } catch (networkErr) {
            // Si falló la red y tenemos caché offline cifrada, validamos localmente sin parar la puerta
            if (offlineBundleRef.current && networkErr instanceof TypeError) {
              setIsOnline(false);
              result = await runOffline();
            } else {
              throw networkErr;
            }
          }
        }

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
          ...prev.slice(0, 14),
        ]);

        playFeedbackForStatus(result.status);

        if (fromCamera) {
          if (burstModeRef.current) {
            triggerCooldown(BURST_COOLDOWN_MS);
          } else {
            holdUntilDismissRef.current = true;
            setHoldingResult(true);
            triggerCooldown(NORMAL_COOLDOWN_MS);
          }
        }
      } catch (err) {
        if (!isMountedRef.current) return;
        setCameraError(
          err instanceof Error ? err.message : 'Error de conexión al validar el código.'
        );
      } finally {
        isProcessingRef.current = false;
        if (isMountedRef.current) {
          setValidatingCamera(false);
        }
      }
    },
    [eventSlug, onScanCompleted, playFeedbackForStatus, triggerCooldown]
  );

  const refreshCameraDevices = useCallback(async () => {
    setLoadingCameras(true);
    try {
      let list: Array<{ id: string; label: string }> = [];

      if (navigator.mediaDevices?.enumerateDevices) {
        const mediaDevices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = mediaDevices.filter((d) => d.kind === 'videoinput' && d.deviceId);
        list = videoInputs.map((d, idx) => ({
          id: d.deviceId,
          label: d.label?.trim() || `Cámara ${idx + 1}`,
        }));
      }

      if (list.length === 0) {
        const devices = await Html5Qrcode.getCameras();
        if (Array.isArray(devices)) {
          list = devices.map((d, idx) => ({
            id: d.id,
            label: d.label?.trim() || `Cámara ${idx + 1}`,
          }));
        }
      }

      // Deduplicar por deviceId conservando el orden
      const seen = new Set<string>();
      const unique = list.filter((c) => {
        if (!c.id || seen.has(c.id)) return false;
        seen.add(c.id);
        return true;
      });

      if (isMountedRef.current) {
        setCameras(unique);
      }
      return unique;
    } catch {
      return [];
    } finally {
      if (isMountedRef.current) {
        setLoadingCameras(false);
      }
    }
  }, []);

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
        instance.clear();
      } catch {
        // ignore
      }
      scannerRef.current = null;
    }
    if (isMountedRef.current) {
      setCameraActive(false);
      setTorchOn(false);
      setActiveCameraLabel('');
    }
  }, []);

  const startCamera = useCallback(
    async (preferredCameraId?: string, overrideFacing?: 'environment' | 'user') => {
      unlockAudio();
      setCameraError(null);
      setTorchNotice(null);
      setCameraStarting(true);

      await stopCamera();

      // Motor optimizado: SOLO QR_CODE + BarcodeDetector nativo (hardware) + 20 FPS + fotograma completo sin recorte
      const scanConfig = {
        fps: 20,
        disableFlip: false,
      };

      try {
        const container = document.getElementById(SCANNER_ELEMENT_ID);
        if (!container) {
          throw new Error('Contenedor del escáner no disponible.');
        }

        const html5QrCode = new Html5Qrcode(SCANNER_ELEMENT_ID, {
          formatsToSupport: isBarcodeEvent
            ? [Html5QrcodeSupportedFormats.CODE_128, Html5QrcodeSupportedFormats.QR_CODE]
            : [Html5QrcodeSupportedFormats.QR_CODE],
          useBarCodeDetectorIfSupported: true,
          verbose: false,
        });
        scannerRef.current = html5QrCode;

        const targetFacing = overrideFacing || facingMode;
        const explicitId = preferredCameraId?.trim() || '';

        const onDecoded = (decodedText: string) => {
          void executeValidation(decodedText, true);
        };

        const hdConstraint = {
          width: { ideal: 1280 },
          height: { ideal: 720 },
        };

        const startWithFallback = async (
          camCfg: string | MediaTrackConstraints
        ) => {
          try {
            await html5QrCode.start(
              camCfg,
              {
                ...scanConfig,
                videoConstraints:
                  typeof camCfg === 'string'
                    ? { deviceId: { exact: camCfg }, ...hdConstraint }
                    : { ...camCfg, ...hdConstraint },
              },
              onDecoded,
              () => {}
            );
          } catch {
            // Fallback sin resolución HD si la webcam antigua no soporta 720p
            await html5QrCode.start(camCfg, scanConfig, onDecoded, () => {});
          }
        };

        try {
          const cameraConfig = explicitId
            ? { deviceId: { exact: explicitId } }
            : { facingMode: targetFacing };
          await startWithFallback(cameraConfig);
        } catch (firstErr) {
          // Si la cámara USB/guardada ya no está conectada, hacemos fallback automático a facingMode
          if (explicitId) {
            try {
              window.localStorage.removeItem(PREFERRED_CAMERA_STORAGE_KEY);
            } catch {
              // ignore
            }
            if (isMountedRef.current) setSelectedCameraId('');
            await startWithFallback({ facingMode: targetFacing });
          } else {
            throw firstErr;
          }
        }

        // Tras conceder permiso de cámara, re-enumeramos para obtener los nombres reales de todas las cámaras conectadas
        const detected = await refreshCameraDevices();

        const videoEl = document.querySelector(
          `#${SCANNER_ELEMENT_ID} video`
        ) as HTMLVideoElement | null;
        const stream = videoEl?.srcObject as MediaStream | null;
        const activeTrack = stream?.getVideoTracks()?.[0];

        // Activar autoenfoque continuo cuando la cámara lo soporte (mejora mucho lectura en móvil y webcams USB)
        if (activeTrack?.applyConstraints) {
          activeTrack
            .applyConstraints({
              advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
            })
            .catch(() => {});
        }

        const activeDeviceId = activeTrack?.getSettings?.()?.deviceId || explicitId;
        const matched = detected.find((c) => c.id === activeDeviceId);

        if (isMountedRef.current) {
          setCameraActive(true);
          setActiveCameraLabel(matched?.label || activeTrack?.label || '');
          if (explicitId && matched) {
            setSelectedCameraId(matched.id);
          }
        }
      } catch (err) {
        if (!isMountedRef.current) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('notallowed')) {
          setCameraError(
            'Permiso de cámara denegado. Autoriza el acceso en tu navegador o usa la búsqueda manual abajo.'
          );
        } else if (msg.toLowerCase().includes('secure') || msg.toLowerCase().includes('https')) {
          setCameraError('El navegador requiere HTTPS para activar la cámara.');
        } else {
          setCameraError(
            'No se pudo iniciar la cámara automáticamente. Selecciona otra cámara conectada, pulsa "Activar cámara" o usa la validación manual.'
          );
        }
        setCameraActive(false);
      } finally {
        if (isMountedRef.current) {
          setCameraStarting(false);
        }
      }
    },
    [executeValidation, facingMode, refreshCameraDevices, stopCamera]
  );

  useEffect(() => {
    isMountedRef.current = true;
    if (isBarcodeEvent) {
      // En eventos de código de barras priorizamos pistola USB/Bluetooth + entrada manual (cámara activable en 1 clic)
      void refreshCameraDevices();
      window.setTimeout(() => manualInputRef.current?.focus(), 80);
    } else {
      void startCamera(selectedCameraId || undefined);
    }

    const handleDeviceChange = () => {
      void refreshCameraDevices();
    };
    navigator.mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);

    return () => {
      isMountedRef.current = false;
      navigator.mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
      void stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isBarcodeEvent]);

  // En modo pistola USB, devuelve el foco automáticamente al input para lecturas continuas sin tocar el ratón
  useEffect(() => {
    if (!usbPistolAutoFocus) return;
    const timer = window.setTimeout(() => {
      const active = document.activeElement;
      if (!active || active === document.body || active === manualInputRef.current) {
        manualInputRef.current?.focus();
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [usbPistolAutoFocus, lastResult]);

  function handleSelectCamera(nextId: string) {
    setSelectedCameraId(nextId);
    try {
      if (nextId) {
        window.localStorage.setItem(PREFERRED_CAMERA_STORAGE_KEY, nextId);
      } else {
        window.localStorage.removeItem(PREFERRED_CAMERA_STORAGE_KEY);
      }
    } catch {
      // ignore
    }
    void startCamera(nextId || undefined);
  }

  // Control real de linterna / flash
  async function handleToggleTorch() {
    setTorchNotice(null);
    const videoEl = document.querySelector(`#${SCANNER_ELEMENT_ID} video`) as HTMLVideoElement | null;
    const stream = videoEl?.srcObject as MediaStream | null;
    const track = stream?.getVideoTracks()?.[0];
    if (!track) {
      setTorchNotice('Activa la cámara primero para encender la linterna.');
      return;
    }

    try {
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchNotice('Esta cámara o navegador no permite controlar el flash desde la web.');
    }
  }

  // Cambio rápido de cámara: si hay varias cámaras conectadas rota entre ellas; si no, alterna trasera ↔ frontal
  async function handleQuickSwitchCamera() {
    if (cameras.length >= 2) {
      const videoEl = document.querySelector(
        `#${SCANNER_ELEMENT_ID} video`
      ) as HTMLVideoElement | null;
      const stream = videoEl?.srcObject as MediaStream | null;
      const currentId =
        selectedCameraId || stream?.getVideoTracks()?.[0]?.getSettings?.()?.deviceId || '';
      const currentIdx = cameras.findIndex((c) => c.id === currentId);
      const nextCam = cameras[(currentIdx + 1) % cameras.length];
      if (nextCam) {
        handleSelectCamera(nextCam.id);
        return;
      }
    }

    const nextFacing: 'environment' | 'user' =
      facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextFacing);
    setSelectedCameraId('');
    try {
      window.localStorage.removeItem(PREFERRED_CAMERA_STORAGE_KEY);
    } catch {
      // ignore
    }
    await startCamera(undefined, nextFacing);
  }

  async function handleUndoCheckIn(attendee: Attendee) {
    const codeKey = attendee.codigo_unico.toUpperCase();
    setUndoingCode(codeKey);
    setUndoNotice(null);
    try {
      let nextStats: Stats | null = null;
      let usedOffline = false;

      if (navigator.onLine) {
        try {
          const res = await undoAttendeeCheckIn(eventSlug, attendee.id);
          nextStats = res.stats;
          if (offlineBundleRef.current) {
            const { updatedBundle } = await undoOfflineAttendeeEntry(
              eventSlug,
              offlineBundleRef.current,
              attendee.codigo_unico
            );
            setOfflineBundle(updatedBundle);
            const ops = await getPendingOfflineOps(eventSlug);
            setPendingCount(ops.length);
          }
        } catch (err) {
          if (offlineBundleRef.current) {
            const { updatedBundle } = await undoOfflineAttendeeEntry(
              eventSlug,
              offlineBundleRef.current,
              attendee.codigo_unico
            );
            setOfflineBundle(updatedBundle);
            nextStats = updatedBundle.stats;
            const ops = await getPendingOfflineOps(eventSlug);
            setPendingCount(ops.length);
            usedOffline = true;
          } else {
            throw err;
          }
        }
      } else if (offlineBundleRef.current) {
        const { updatedBundle } = await undoOfflineAttendeeEntry(
          eventSlug,
          offlineBundleRef.current,
          attendee.codigo_unico
        );
        setOfflineBundle(updatedBundle);
        nextStats = updatedBundle.stats;
        const ops = await getPendingOfflineOps(eventSlug);
        setPendingCount(ops.length);
        usedOffline = true;
      } else {
        throw new Error('Sin conexión y sin caché offline descargada para deshacer este acceso.');
      }

      if (nextStats) {
        onScanCompleted(nextStats);
      }

      // Actualizar historial instantáneo y búsqueda manual
      setHistory((prev) =>
        prev.map((item) =>
          item.result.status === 'ALLOWED' &&
          item.result.attendee?.codigo_unico.toUpperCase() === codeKey
            ? { ...item, undone: true }
            : item
        )
      );
      setBackupResults((prev) =>
        prev.map((a) =>
          a.codigo_unico.toUpperCase() === codeKey
            ? { ...a, ha_entrado: 'NO', hora_entrada: '', entered_at_ts: null, last_scan_ts: null }
            : a
        )
      );
      setLastResult((prev) => {
        if (
          prev &&
          prev.status === 'ALLOWED' &&
          prev.attendee?.codigo_unico.toUpperCase() === codeKey
        ) {
          holdUntilDismissRef.current = false;
          setHoldingResult(false);
          return null;
        }
        return prev;
      });

      const fullName = `${attendee.nombre} ${attendee.apellidos}`.trim();
      setUndoNotice({
        type: 'success',
        message: `Acceso deshecho: ${fullName} (${attendee.codigo_unico}) vuelve a estar PENDIENTE${
          usedOffline ? ' (offline)' : ''
        }.`,
      });
    } catch (err) {
      setUndoNotice({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo deshacer el acceso.',
      });
    } finally {
      setUndoingCode(null);
      if (usbPistolAutoFocus) {
        window.setTimeout(() => manualInputRef.current?.focus(), 30);
      }
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    unlockAudio();
    const code = manualCode.trim();
    if (!code) return;
    setManualCode('');
    setValidatingManual(true);
    try {
      await executeValidation(code, false);
    } finally {
      setValidatingManual(false);
      if (usbPistolAutoFocus) {
        window.setTimeout(() => manualInputRef.current?.focus(), 30);
      }
    }
  }

  // Búsqueda manual de respaldo (nombre, correo, DNI o código) — funciona online y offline
  useEffect(() => {
    const q = backupQuery.trim();
    if (q.length < 2) {
      setBackupResults([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchingBackup(true);
      try {
        if (!navigator.onLine && offlineBundleRef.current) {
          const local = searchOfflineBundle(offlineBundleRef.current, q);
          if (!cancelled) setBackupResults(local);
        } else {
          try {
            const res = await doorSearchAttendees(eventSlug, q);
            if (!cancelled) setBackupResults(res.attendees);
          } catch {
            if (offlineBundleRef.current && !cancelled) {
              setBackupResults(searchOfflineBundle(offlineBundleRef.current, q));
            }
          }
        }
      } finally {
        if (!cancelled) setSearchingBackup(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [backupQuery, eventSlug, lastResult]);

  // Mapa de tonos para etiquetas visuales grandes al escanear
  const tagToneMap = new Map<string, string>();
  for (const t of customTags) {
    tagToneMap.set(t.nombre.toUpperCase(), t.tone);
  }

  const alertColors =
    lastResult?.status === 'ALLOWED'
      ? 'border-[#15803D] bg-[#16A34A] text-white'
      : lastResult?.status === 'INSPECT'
        ? 'border-[#002B75] bg-[#003DA5] text-white'
        : lastResult?.status === 'ANTI_PASSBACK' || lastResult?.status === 'OUT_OF_TIME_WINDOW'
          ? 'border-[#B45309] bg-[#D97706] text-white'
          : 'border-[#B91C1C] bg-[#DC2626] text-white';

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {/* Barra de estado Offline / Caché Cifrada / Sincronización */}
      <section className="rounded-2xl border border-line bg-surface p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                isOnline
                  ? 'border-sem-valid/35 bg-sem-valid/12 text-sem-valid'
                  : 'border-sem-warn/40 bg-sem-warn/15 text-sem-warn'
              }`}
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {isOnline ? 'En línea' : 'Modo sin conexión'}
            </span>

            {offlineBundle ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-line bg-bg px-2.5 py-1 text-[11px] font-semibold text-muted">
                <ShieldCheck className="h-3.5 w-3.5 text-brand-accent" />
                Caché cifrada: {offlineBundle.attendees.length} entradas (
                {new Date(offlineBundle.downloadedAt).toLocaleTimeString('es-ES', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                )
              </span>
            ) : (
              <span className="text-xs text-muted">Sin caché offline descargada</span>
            )}

            {antiPassbackMinutes > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-brand-accent/30 bg-brand-soft px-2.5 py-1 text-[11px] font-bold text-brand-accent">
                <ShieldAlert className="h-3 w-3" />
                Anti-passback: {antiPassbackMinutes} min
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!isOnline || downloadingCache}
              onClick={() => void handleDownloadOfflineCache()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-bg px-3 py-1.5 text-xs font-bold text-ink transition hover:bg-brand-soft disabled:opacity-45"
            >
              <DownloadCloud className="h-3.5 w-3.5 text-brand-accent" />
              {downloadingCache
                ? 'Descargando...'
                : offlineBundle
                  ? 'Actualizar caché offline'
                  : 'Descargar caché cifrada'}
            </button>

            {pendingCount > 0 && (
              <button
                type="button"
                disabled={!isOnline || syncing}
                onClick={() => void handleSyncOfflineNow()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-1.5 text-xs font-bold text-on-brand hover:bg-brand-hover disabled:opacity-45"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                {syncing ? 'Sincronizando...' : `Sincronizar (${pendingCount})`}
              </button>
            )}
          </div>
        </div>

        {syncMessage && (
          <p className="mt-2 rounded-xl border border-line bg-bg px-3 py-2 text-xs font-medium text-ink">
            {syncMessage}
          </p>
        )}

        {syncConflicts.length > 0 && (
          <div className="mt-2 space-y-1 rounded-xl border border-sem-warn/40 bg-sem-warn/10 p-3 text-xs text-ink">
            <p className="font-bold text-sem-warn">
              Incidencias detectadas durante la sincronización offline:
            </p>
            <ul className="list-disc space-y-0.5 pl-4">
              {syncConflicts.map((c, i) => (
                <li key={`${c.codigo_unico}-${i}`}>
                  <strong className="font-mono">{c.codigo_unico}</strong>
                  {c.attendee ? ` (${c.attendee})` : ''}: {c.message}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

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

      {/* Aviso visible si el Modo Consulta está activado */}
      {inspectMode && (
        <div className="flex items-center justify-between gap-2 rounded-2xl border border-brand-accent/40 bg-brand-soft px-4 py-3 text-xs font-bold text-brand-accent">
          <span className="flex items-center gap-2">
            <Eye className="h-4 w-4 shrink-0" />
            MODO CONSULTA ACTIVO: los escaneos muestran los datos y etiquetas SIN quemar ni marcar
            la entrada como usada.
          </span>
          <button
            type="button"
            onClick={() => setInspectMode(false)}
            className="shrink-0 rounded-lg bg-brand px-2.5 py-1 text-[11px] font-bold text-on-brand"
          >
            Desactivar
          </button>
        </div>
      )}

      {/* ALERTA VISUAL GRANDE DE RESULTADO + ETIQUETAS GRANDES + TRAZABILIDAD */}
      {lastResult && (
        <section
          role="alert"
          aria-live="assertive"
          className={`rounded-3xl border-4 p-6 shadow-lg transition-all ${alertColors}`}
        >
          {/* Etiquetas visuales grandes (VIP, MENOR DE EDAD, CON CONSUMICIÓN, PRENSA, personalizadas...) */}
          {lastResult.attendee?.etiquetas && lastResult.attendee.etiquetas.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
              {lastResult.attendee.etiquetas.map((tag) => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1.5 rounded-2xl border-2 border-white bg-black/30 px-4 py-1.5 text-sm font-black tracking-wider text-white uppercase shadow-sm sm:text-base"
                >
                  <Tag className="h-4 w-4" />
                  {tag}
                </span>
              ))}
            </div>
          )}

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
                {lastResult.signed && (
                  <span className="rounded-xl bg-white/20 px-3 py-1.5 text-xs font-bold">
                    ✓ Firma ES256
                  </span>
                )}
                {lastResult.offline && (
                  <span className="rounded-xl bg-black/30 px-3 py-1.5 text-xs font-bold">
                    Offline (pendiente sync)
                  </span>
                )}
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  disabled={undoingCode === lastResult.attendee.codigo_unico.toUpperCase()}
                  onClick={() => void handleUndoCheckIn(lastResult.attendee!)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/40 bg-black/25 px-4 py-2 text-xs font-bold text-white transition hover:bg-black/40 disabled:opacity-50"
                >
                  <RotateCcw
                    className={`h-3.5 w-3.5 ${
                      undoingCode === lastResult.attendee.codigo_unico.toUpperCase()
                        ? 'animate-spin'
                        : ''
                    }`}
                  />
                  {undoingCode === lastResult.attendee.codigo_unico.toUpperCase()
                    ? 'Deshaciendo acceso...'
                    : '¿Error al escanear? Deshacer este acceso'}
                </button>
              </div>
            </div>
          )}

          {lastResult.status === 'INSPECT' && lastResult.attendee && (
            <div className="space-y-3 text-center">
              <div className="flex items-center justify-center gap-2">
                <Eye className="h-8 w-8 shrink-0" />
                <h2 className="text-xl font-black tracking-wide uppercase sm:text-2xl">
                  CONSULTA SIN QUEMAR ENTRADA
                </h2>
              </div>
              <p className="text-2xl font-extrabold sm:text-3xl">
                {lastResult.attendee.nombre} {lastResult.attendee.apellidos}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 text-sm font-bold">
                <span className="rounded-xl bg-white/20 px-3.5 py-1.5">
                  {lastResult.attendee.tipo_entrada}
                </span>
                <span className="rounded-xl bg-black/25 px-3.5 py-1.5 font-mono">
                  {lastResult.attendee.codigo_unico}
                </span>
                <span className="rounded-xl bg-white/20 px-3.5 py-1.5">
                  Estado:{' '}
                  {lastResult.attendee.revoked
                    ? 'ANULADA'
                    : lastResult.attendee.ha_entrado === 'SÍ'
                      ? `USADA (${lastResult.attendee.hora_entrada})`
                      : 'PENDIENTE (VÁLIDA)'}
                </span>
              </div>
              {lastResult.attendee.email && (
                <p className="text-xs text-white/85">{lastResult.attendee.email}</p>
              )}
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
                  Entró a las{' '}
                  <span className="font-mono text-xl underline decoration-white/70 underline-offset-4">
                    {lastResult.attendee.hora_entrada || 'Hora no registrada'}
                  </span>
                </p>
                {formatMinutesAgo(lastResult.minutes_ago) && (
                  <p className="mt-1 text-sm font-extrabold uppercase">
                    ({formatMinutesAgo(lastResult.minutes_ago)})
                  </p>
                )}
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

          {lastResult.status === 'ANTI_PASSBACK' && lastResult.attendee && (
            <div className="space-y-3 text-center">
              <div className="flex items-center justify-center gap-2.5">
                <ShieldAlert className="h-10 w-10 shrink-0" />
                <h2 className="text-2xl font-black tracking-wide uppercase sm:text-3xl">
                  BLOQUEO ANTI-PASSBACK
                </h2>
              </div>
              <p className="text-2xl font-extrabold">
                {lastResult.attendee.nombre} {lastResult.attendee.apellidos}
              </p>
              <p className="text-sm font-bold">
                Este QR ya se escaneó recientemente (ventana de {lastResult.anti_passback_minutes}{' '}
                min). Espera{' '}
                <span className="font-mono text-base underline">
                  {lastResult.retry_after_seconds}s
                </span>{' '}
                antes de volver a leerlo.
              </p>
            </div>
          )}

          {lastResult.status === 'INVALID_SIGNATURE' && (
            <div className="space-y-2.5 text-center">
              <div className="flex items-center justify-center gap-2.5">
                <XCircle className="h-10 w-10 shrink-0" />
                <h2 className="text-2xl font-black tracking-wide uppercase sm:text-3xl">
                  {lastResult.reason === 'WRONG_EVENT'
                    ? 'ENTRADA DE OTRO EVENTO'
                    : 'FIRMA QR INVÁLIDA / FALSIFICADA'}
                </h2>
              </div>
              <p className="text-sm font-semibold text-white/90">
                {lastResult.reason === 'WRONG_EVENT'
                  ? 'La firma criptográfica pertenece a otro evento distinto al actual.'
                  : 'La verificación criptográfica ES256 ha rechazado este código QR.'}
              </p>
            </div>
          )}

          {lastResult.status === 'REVOKED' && lastResult.attendee && (
            <div className="space-y-2.5 text-center">
              <div className="flex items-center justify-center gap-2.5">
                <XCircle className="h-10 w-10 shrink-0" />
                <h2 className="text-2xl font-black tracking-wide uppercase sm:text-3xl">
                  ENTRADA ANULADA
                </h2>
              </div>
              <p className="text-xl font-extrabold">
                {lastResult.attendee.nombre} {lastResult.attendee.apellidos}
              </p>
              {lastResult.attendee.revoked_reason && (
                <p className="text-sm font-semibold text-white/90">
                  Motivo: {lastResult.attendee.revoked_reason}
                </p>
              )}
            </div>
          )}

          {lastResult.status === 'BLACKLISTED' && lastResult.attendee && (
            <div className="space-y-2.5 text-center">
              <div className="flex items-center justify-center gap-2.5">
                <ShieldAlert className="h-10 w-10 shrink-0" />
                <h2 className="text-2xl font-black tracking-wide uppercase sm:text-3xl">
                  ACCESO DENEGADO · LISTA NEGRA
                </h2>
              </div>
              <p className="text-2xl font-extrabold">
                {lastResult.attendee.nombre} {lastResult.attendee.apellidos}
              </p>
              <div className="mx-auto max-w-md rounded-2xl bg-black/25 px-4 py-2.5 text-sm font-bold">
                <p>
                  Coincidencia bloqueada por{' '}
                  <span className="uppercase underline">
                    {lastResult.blacklist_match?.field_type || 'registro'}
                  </span>
                </p>
                {lastResult.blacklist_match?.reason && (
                  <p className="mt-1 text-xs font-medium text-white/90">
                    Motivo: {lastResult.blacklist_match.reason}
                  </p>
                )}
              </div>
            </div>
          )}

          {lastResult.status === 'OUT_OF_TIME_WINDOW' && lastResult.attendee && (
            <div className="space-y-2.5 text-center">
              <div className="flex items-center justify-center gap-2.5">
                <Clock className="h-10 w-10 shrink-0" />
                <h2 className="text-2xl font-black tracking-wide uppercase sm:text-3xl">
                  FUERA DE FRANJA HORARIA
                </h2>
              </div>
              <p className="text-2xl font-extrabold">
                {lastResult.attendee.nombre} {lastResult.attendee.apellidos}
              </p>
              <div className="mx-auto max-w-md rounded-2xl bg-black/25 px-4 py-3 text-sm font-bold">
                <p>
                  Modalidad <span className="underline">{lastResult.attendee.tipo_entrada}</span>:{' '}
                  {lastResult.time_window?.hora_inicio && lastResult.time_window?.hora_limite
                    ? `válida solo entre las ${lastResult.time_window.hora_inicio} y las ${lastResult.time_window.hora_limite}`
                    : lastResult.time_window?.hora_limite
                      ? `válida solo hasta las ${lastResult.time_window.hora_limite}`
                      : `válida a partir de las ${lastResult.time_window?.hora_inicio}`}
                </p>
                <p className="mt-1 font-mono text-xs text-white/90">
                  Hora actual: {lastResult.time_window?.current_time}
                </p>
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
              <p className="font-mono text-base font-bold text-white/90">
                Código leído: {lastResult.code}
              </p>
            </div>
          )}

          {/* Botón continuar en modo manual (no ráfaga) o barra de pausa en modo ráfaga */}
          {holdingResult && !burstMode ? (
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() => {
                  holdUntilDismissRef.current = false;
                  setHoldingResult(false);
                  cooldownUntilRef.current = 0;
                  setCooldownRemaining(0);
                }}
                className="rounded-xl bg-white px-5 py-2.5 text-sm font-extrabold text-[#0B1F44] shadow-sm hover:opacity-95"
              >
                Siguiente lectura →
              </button>
            </div>
          ) : (
            cooldownRemaining > 0 && (
              <div className="mt-4">
                <div className="mb-1 flex items-center justify-between text-xs font-bold text-white/90">
                  <span>
                    {burstMode
                      ? 'Modo ráfaga: siguiente lectura automática'
                      : 'Pausa antiduplicado activa'}
                  </span>
                  <span>{(cooldownRemaining / 1000).toFixed(1)} s</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-black/25">
                  <div
                    className="h-full bg-white transition-all duration-100"
                    style={{ width: `${(cooldownRemaining / activeCooldownMs) * 100}%` }}
                  />
                </div>
              </div>
            )
          )}
        </section>
      )}

      {/* BLOQUE DESTACADO: Lector de pistola USB / Bluetooth y Entrada Manual directa */}
      <section className="rounded-2xl border-2 border-brand/35 bg-surface p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-brand-soft p-2 text-brand-accent">
              {isBarcodeEvent ? <Barcode className="h-5 w-5" /> : <Keyboard className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-ink sm:text-base">
                Lector de pistola USB / Bluetooth o código manual
              </h2>
              <p className="text-xs text-muted">
                {isBarcodeEvent
                  ? 'Evento en formato Código de Barras (Code 128). Dispara con tu pistola lectora o escribe el código y pulsa Enter.'
                  : 'Compatible con pistolas lectoras USB/Bluetooth o tecleando el código manualmente (Enter para validar).'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setUsbPistolAutoFocus((prev) => {
                const next = !prev;
                if (next) window.setTimeout(() => manualInputRef.current?.focus(), 30);
                return next;
              });
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
              usbPistolAutoFocus
                ? 'border-brand bg-brand text-on-brand'
                : 'border-line bg-bg text-muted hover:text-ink'
            }`}
          >
            {isBarcodeEvent ? <Barcode className="h-3.5 w-3.5" /> : <QrCode className="h-3.5 w-3.5" />}
            Auto-foco pistola {usbPistolAutoFocus ? 'ON' : 'OFF'}
          </button>
        </div>

        <form onSubmit={handleManualSubmit} className="flex flex-col gap-2 sm:flex-row">
          <input
            ref={manualInputRef}
            id="manual-code-input"
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder="Escanea con pistola USB/Bluetooth o escribe el código (ej. EVT-8F3K9A)..."
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className="flex-1 rounded-xl border-2 border-line bg-bg px-4 py-3 font-mono text-base font-bold text-ink uppercase placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:normal-case placeholder:text-muted/70 focus:border-brand focus:ring-2 focus:ring-brand/25 focus:outline-none"
          />
          <button
            type="submit"
            disabled={validatingManual || !manualCode.trim()}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-brand px-6 py-3 text-sm font-bold text-on-brand transition hover:bg-brand-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {validatingManual ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
                Validando...
              </>
            ) : (
              'Validar código'
            )}
          </button>
        </form>
      </section>

      {/* Panel de Cámara + Controles profesionales */}
      <section className="overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <BrandLogo src={logoUrl} alt={eventTitle || 'Logo organizador'} size="sm" />
            <div className="min-w-0">
              <h2 className="truncate text-base font-bold text-ink">Escáner Profesional QR</h2>
              {eventTitle && (
                <p className="truncate text-xs text-muted">Puerta · {eventTitle}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {cameraActive ? (
              <button
                type="button"
                onClick={() => void stopCamera()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-sem-invalid px-3 py-2 text-xs font-bold text-white hover:opacity-90"
              >
                <CameraOff className="h-4 w-4" />
                Detener
              </button>
            ) : (
              <button
                type="button"
                disabled={cameraStarting}
                onClick={() => void startCamera(selectedCameraId || undefined)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand px-3 py-2 text-xs font-bold text-on-brand hover:bg-brand-hover disabled:opacity-60"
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

        {/* Barra de modos y controles prácticos: Ráfaga, Consulta, Linterna, Cambio rápido cámara, Sonido, Vibración */}
        <div className="flex flex-wrap items-center gap-2 border-b border-line bg-bg px-4 py-2.5 text-xs">
          <button
            type="button"
            onClick={() => setBurstMode((p) => !p)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-bold transition ${
              burstMode
                ? 'border-brand bg-brand text-on-brand'
                : 'border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            Ráfaga {burstMode ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() => setInspectMode((p) => !p)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-bold transition ${
              inspectMode
                ? 'border-brand-accent bg-brand-soft text-brand-accent'
                : 'border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Consulta {inspectMode ? 'ON' : 'OFF'}
          </button>

          <button
            type="button"
            onClick={() => void handleToggleTorch()}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-bold transition ${
              torchOn
                ? 'border-sem-warn bg-sem-warn/15 text-sem-warn'
                : 'border-line bg-surface text-muted hover:text-ink'
            }`}
          >
            <Flashlight className="h-3.5 w-3.5" />
            Linterna
          </button>

          <button
            type="button"
            onClick={() => void handleQuickSwitchCamera()}
            title={
              cameras.length >= 2
                ? 'Rotar a la siguiente cámara conectada'
                : 'Alternar cámara trasera / frontal (modo tótem)'
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 font-bold text-ink hover:bg-brand-soft"
          >
            <SwitchCamera className="h-3.5 w-3.5 text-brand-accent" />
            {cameras.length >= 2
              ? 'Cambiar cámara'
              : facingMode === 'environment'
                ? 'Trasera'
                : 'Frontal'}
          </button>

          <button
            type="button"
            onClick={() => {
              unlockAudio();
              setSoundEnabled((p) => !p);
            }}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 font-bold transition ${
              soundEnabled
                ? 'border-brand-accent/30 bg-brand-soft text-brand-accent'
                : 'border-line bg-surface text-muted'
            }`}
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            Sonido
          </button>

          <button
            type="button"
            onClick={() => setHapticsEnabled((p) => !p)}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 font-bold transition ${
              hapticsEnabled
                ? 'border-brand-accent/30 bg-brand-soft text-brand-accent'
                : 'border-line bg-surface text-muted'
            }`}
          >
            <Vibrate className="h-3.5 w-3.5" />
            Vibración
          </button>
        </div>

        {torchNotice && (
          <div className="border-b border-line bg-sem-warn/10 px-4 py-2 text-xs font-medium text-ink">
            {torchNotice}
          </div>
        )}

        {/* Selector de cámara conectada (webcam integrada, USB externa, iPhone Continuity, trasera/frontal) */}
        <div className="flex flex-col gap-2 border-b border-line bg-bg px-4 py-2.5 text-xs sm:flex-row sm:items-center">
          <label
            htmlFor="camera-select"
            className="inline-flex shrink-0 items-center gap-1.5 font-bold text-ink"
          >
            <Camera className="h-3.5 w-3.5 text-brand-accent" />
            Cámara conectada
            {cameras.length > 0 && (
              <span className="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-bold text-brand-accent">
                {cameras.length}
              </span>
            )}
          </label>
          <div className="flex flex-1 items-center gap-2">
            <select
              id="camera-select"
              value={selectedCameraId}
              disabled={cameraStarting}
              onChange={(e) => handleSelectCamera(e.target.value)}
              className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none disabled:opacity-60"
            >
              <option value="">
                Automática ({facingMode === 'environment' ? 'trasera' : 'frontal'}
                {activeCameraLabel && !selectedCameraId ? ` · ${activeCameraLabel}` : ''})
              </option>
              {cameras.map((cam) => (
                <option key={cam.id} value={cam.id}>
                  {cam.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={loadingCameras}
              onClick={() => void refreshCameraDevices()}
              title="Volver a detectar cámaras conectadas por USB o Bluetooth"
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-line bg-surface px-2.5 py-1.5 font-bold text-muted transition hover:bg-brand-soft hover:text-ink disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingCameras ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Detectar</span>
            </button>
          </div>
        </div>

        {/* Prueba rápida de tonos y vibración */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-bg px-4 py-2 text-xs">
          <span className="font-semibold text-muted">Probar sonido + vibración:</span>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playSuccessBeep(hapticsEnabled);
              }}
              className="rounded-lg border border-sem-valid/35 bg-sem-valid/10 px-2.5 py-1 font-bold text-sem-valid hover:bg-sem-valid/20"
            >
              ✓ Válida
            </button>
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playDuplicateWarningBeep(hapticsEnabled);
              }}
              className="rounded-lg border border-sem-warn/35 bg-sem-warn/10 px-2.5 py-1 font-bold text-sem-warn hover:bg-sem-warn/20"
            >
              ⚠ Duplicada
            </button>
            <button
              type="button"
              onClick={() => {
                unlockAudio();
                playErrorBeep(hapticsEnabled);
              }}
              className="rounded-lg border border-sem-invalid/35 bg-sem-invalid/10 px-2.5 py-1 font-bold text-sem-invalid hover:bg-sem-invalid/20"
            >
              ✕ Inválida
            </button>
          </div>
        </div>

        {/* Visor de cámara */}
        <div className="relative bg-[#0A0F1A] p-3 sm:p-4">
          <div
            id={SCANNER_ELEMENT_ID}
            className="mx-auto min-h-[260px] w-full max-w-md overflow-hidden rounded-xl bg-[#121A2B]"
          />

          {cameraActive && validatingCamera && (
            <div className="pointer-events-none absolute top-6 left-1/2 -translate-x-1/2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#003DA5]/95 px-3.5 py-1.5 text-xs font-bold text-white shadow-md">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                QR detectado · Validando...
              </span>
            </div>
          )}

          {!cameraActive && !cameraStarting && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-[#CBD5E1]">
              <Camera className="h-12 w-12 text-[#526480]" />
              <p className="mt-2 text-sm font-semibold text-white">Cámara en pausa</p>
              <p className="mt-1 text-xs text-[#CBD5E1]">
                {isBarcodeEvent
                  ? 'Usa tu pistola lectora USB arriba o pulsa "Activar cámara" si prefieres leer con cámara.'
                  : 'Pulsa "Activar cámara" para escanear códigos QR en tiempo real.'}
              </p>
            </div>
          )}
        </div>

        {cameraError && (
          <div className="border-t border-sem-warn/30 bg-sem-warn/10 px-4 py-3 text-xs font-medium text-ink">
            {cameraError}
          </div>
        )}
      </section>

      {/* Búsqueda manual de respaldo en puerta (sin batería / pantalla rota) */}
      <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
          <Search className="h-4 w-4 text-brand-accent" />
          Búsqueda manual de respaldo en puerta (nombre, correo, DNI o código)
        </h3>
        <p className="mt-0.5 text-xs text-muted">
          Si un asistente se queda sin batería o tiene la pantalla rota, localízalo aquí y valídalo
          en un toque (funciona online y offline).
        </p>

        <div className="relative mt-3">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={backupQuery}
            onChange={(e) => setBackupQuery(e.target.value)}
            placeholder="Escribe nombre, apellidos, email, DNI o código..."
            className="w-full rounded-xl border border-line bg-bg py-2.5 pr-4 pl-10 text-sm text-ink placeholder:text-muted/70 focus:border-brand-accent focus:ring-2 focus:ring-brand-accent/25 focus:outline-none"
          />
        </div>

        {searchingBackup && (
          <p className="mt-2.5 text-xs text-muted">Buscando coincidencias...</p>
        )}

        {backupQuery.trim().length >= 2 && !searchingBackup && backupResults.length === 0 && (
          <p className="mt-2.5 text-xs text-muted">
            No se encontraron asistentes que coincidan con &quot;{backupQuery.trim()}&quot;.
          </p>
        )}

        {backupResults.length > 0 && (
          <ul className="mt-3 divide-y divide-line rounded-xl border border-line bg-bg">
            {backupResults.map((a) => {
              const entered = a.ha_entrado === 'SÍ';
              return (
                <li
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-ink">
                      {a.nombre} {a.apellidos}{' '}
                      <span className="font-mono text-xs text-brand-accent">{a.codigo_unico}</span>
                    </p>
                    <p className="text-xs text-muted">
                      {a.tipo_entrada}
                      {a.email ? ` · ${a.email}` : ''}
                      {a.dni ? ` · DNI ${a.dni}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {entered ? (
                      <>
                        <span className="rounded-full bg-sem-valid/15 px-2.5 py-1 text-xs font-bold text-sem-valid">
                          Dentro ({a.hora_entrada})
                        </span>
                        <button
                          type="button"
                          disabled={undoingCode === a.codigo_unico.toUpperCase()}
                          onClick={() => void handleUndoCheckIn(a)}
                          title="Deshacer acceso y devolver a Pendiente"
                          className="inline-flex items-center gap-1 rounded-xl border border-sem-warn/40 bg-sem-warn/12 px-2.5 py-1.5 text-xs font-bold text-sem-warn transition hover:bg-sem-warn/20 disabled:opacity-50"
                        >
                          <RotateCcw
                            className={`h-3.5 w-3.5 ${
                              undoingCode === a.codigo_unico.toUpperCase() ? 'animate-spin' : ''
                            }`}
                          />
                          Deshacer
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          unlockAudio();
                          void executeValidation(a.codigo_unico, false);
                        }}
                        className="rounded-xl bg-brand px-3 py-1.5 text-xs font-bold text-on-brand hover:bg-brand-hover"
                      >
                        {inspectMode ? 'Consultar' : 'Validar acceso'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Aviso tras deshacer un acceso */}
      {undoNotice && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-semibold ${
            undoNotice.type === 'success'
              ? 'border-brand-accent/35 bg-brand-soft text-brand-accent'
              : 'border-sem-invalid/35 bg-sem-invalid/10 text-sem-invalid'
          }`}
        >
          <span className="flex items-center gap-2">
            <RotateCcw className="h-4 w-4 shrink-0" />
            {undoNotice.message}
          </span>
          <button
            type="button"
            onClick={() => setUndoNotice(null)}
            className="rounded-lg px-2 py-1 text-xs font-bold opacity-80 hover:opacity-100"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Historial instantáneo de últimos escaneos en puerta */}
      {history.length > 0 && (
        <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold tracking-wider text-muted uppercase">
              Historial instantáneo en este dispositivo ({history.length})
            </h3>
            <span className="text-[11px] text-muted">
              Pulsa «Deshacer» si escaneaste alguna entrada por error
            </span>
          </div>
          <ul className="mt-3 divide-y divide-line">
            {history.map((item) => {
              const attendee = item.result.attendee;
              const canUndo =
                item.result.status === 'ALLOWED' && Boolean(attendee) && !item.undone;
              const isUndoingThis =
                Boolean(attendee) && undoingCode === attendee!.codigo_unico.toUpperCase();

              return (
                <li
                  key={item.id}
                  className={`flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm ${
                    item.undone ? 'opacity-65' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    {item.result.status === 'ALLOWED' && item.undone && (
                      <span className="rounded-full border border-line bg-bg px-2.5 py-0.5 text-xs font-extrabold text-muted">
                        DESHECHO
                      </span>
                    )}
                    {item.result.status === 'ALLOWED' && !item.undone && (
                      <span className="rounded-full bg-sem-valid/15 px-2.5 py-0.5 text-xs font-extrabold text-sem-valid">
                        PERMITIDO
                      </span>
                    )}
                    {item.result.status === 'INSPECT' && (
                      <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-extrabold text-brand-accent">
                        CONSULTA
                      </span>
                    )}
                    {(item.result.status === 'ALREADY_USED' ||
                      item.result.status === 'ANTI_PASSBACK' ||
                      item.result.status === 'OUT_OF_TIME_WINDOW') && (
                      <span className="rounded-full bg-sem-warn/15 px-2.5 py-0.5 text-xs font-extrabold text-sem-warn">
                        {item.result.status === 'ANTI_PASSBACK'
                          ? 'ANTI-PASSBACK'
                          : item.result.status === 'OUT_OF_TIME_WINDOW'
                            ? 'FUERA HORARIO'
                            : 'DUPLICADO'}
                      </span>
                    )}
                    {(item.result.status === 'NOT_FOUND' ||
                      item.result.status === 'INVALID_SIGNATURE' ||
                      item.result.status === 'REVOKED' ||
                      item.result.status === 'BLACKLISTED') && (
                      <span className="rounded-full bg-sem-invalid/15 px-2.5 py-0.5 text-xs font-extrabold text-sem-invalid">
                        {item.result.status === 'INVALID_SIGNATURE'
                          ? 'FIRMA INVÁLIDA'
                          : item.result.status === 'REVOKED'
                            ? 'ANULADA'
                            : item.result.status === 'BLACKLISTED'
                              ? 'LISTA NEGRA'
                              : 'NO VÁLIDO'}
                      </span>
                    )}
                    <span
                      className={`font-semibold text-ink ${item.undone ? 'line-through' : ''}`}
                    >
                      {attendee ? `${attendee.nombre} ${attendee.apellidos}` : 'Código desconocido'}
                    </span>
                    {item.result.offline && (
                      <span className="rounded bg-bg px-1.5 py-0.5 text-[10px] font-bold text-muted">
                        OFFLINE
                      </span>
                    )}
                    {attendee?.etiquetas?.map((tg) => (
                      <span
                        key={tg}
                        className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                          tagToneMap.get(tg) === 'warn'
                            ? 'bg-sem-warn/15 text-sem-warn'
                            : tagToneMap.get(tg) === 'invalid'
                              ? 'bg-sem-invalid/15 text-sem-invalid'
                              : 'bg-brand-soft text-brand-accent'
                        }`}
                      >
                        {tg}
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2.5 font-mono text-xs text-muted">
                    <span className="font-bold text-ink">{item.result.code}</span>
                    <span>{item.timestamp}</span>
                    {canUndo && attendee && (
                      <button
                        type="button"
                        disabled={isUndoingThis}
                        onClick={() => void handleUndoCheckIn(attendee)}
                        title="Deshacer este acceso y devolver la entrada a Pendiente"
                        className="inline-flex items-center gap-1 rounded-lg border border-sem-warn/40 bg-sem-warn/12 px-2.5 py-1 font-sans text-[11px] font-bold text-sem-warn transition hover:bg-sem-warn/20 disabled:opacity-50"
                      >
                        <RotateCcw
                          className={`h-3 w-3 ${isUndoingThis ? 'animate-spin' : ''}`}
                        />
                        {isUndoingThis ? '...' : 'Deshacer'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
};
