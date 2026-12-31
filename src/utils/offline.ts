import type { Attendee, OfflineBundle, PendingOfflineOp, ScanResponse, Stats } from '../types';

const DB_NAME = 'entrada_qr_offline_v1';
const DB_VERSION = 1;
const STORE_SNAPSHOTS = 'event_snapshots';
const STORE_QUEUE = 'pending_sync_queue';
const KEY_STORAGE_SLOT = 'entrada_qr_offline_key_v1';
const DEVICE_ID_SLOT = 'entrada_qr_device_id';

export function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_SLOT);
    if (existing) return existing;
    const id = `door-${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(DEVICE_ID_SLOT, id);
    return id;
  } catch {
    return 'door-device';
  }
}

export function createClientOpId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `op-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function base64UrlToUint8Array(b64u: string): Uint8Array<ArrayBuffer> {
  const padLen = (4 - (b64u.length % 4)) % 4;
  const base64 = (b64u + '='.repeat(padLen)).replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
        db.createObjectStore(STORE_SNAPSHOTS, { keyPath: 'slug' });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        const q = db.createObjectStore(STORE_QUEUE, { keyPath: 'client_op_id' });
        q.createIndex('by_slug', 'slug', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('No se pudo abrir IndexedDB.'));
  });
}

async function getOrCreateAesKey(): Promise<CryptoKey> {
  let rawB64 = '';
  try {
    rawB64 = window.sessionStorage.getItem(KEY_STORAGE_SLOT) || window.localStorage.getItem(KEY_STORAGE_SLOT) || '';
  } catch {
    rawB64 = '';
  }

  let rawKeyBytes: Uint8Array<ArrayBuffer>;
  if (rawB64) {
    rawKeyBytes = base64ToUint8Array(rawB64);
  } else {
    rawKeyBytes = new Uint8Array(new ArrayBuffer(32));
    crypto.getRandomValues(rawKeyBytes);
    const encoded = uint8ArrayToBase64(rawKeyBytes);
    try {
      window.localStorage.setItem(KEY_STORAGE_SLOT, encoded);
    } catch {
      // ignore
    }
  }

  return crypto.subtle.importKey('raw', rawKeyBytes, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

/** Guarda el paquete offline del evento cifrado con AES-256-GCM en IndexedDB */
export async function saveEncryptedSnapshot(slug: string, bundle: OfflineBundle): Promise<void> {
  const key = await getOrCreateAesKey();
  const iv = new Uint8Array(new ArrayBuffer(12));
  crypto.getRandomValues(iv);
  const plaintext = new TextEncoder().encode(JSON.stringify(bundle));
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);

  const record = {
    slug,
    iv: uint8ArrayToBase64(iv),
    ciphertext: uint8ArrayToBase64(new Uint8Array(cipherBuf)),
    downloadedAt: bundle.downloadedAt,
    count: bundle.attendees.length,
  };

  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_SNAPSHOTS, 'readwrite');
    tx.objectStore(STORE_SNAPSHOTS).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function loadEncryptedSnapshot(slug: string): Promise<OfflineBundle | null> {
  try {
    const db = await openOfflineDb();
    const record = await new Promise<{
      slug: string;
      iv: string;
      ciphertext: string;
    } | null>((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOTS, 'readonly');
      const req = tx.objectStore(STORE_SNAPSHOTS).get(slug);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();

    if (!record) return null;
    const key = await getOrCreateAesKey();
    const iv = base64ToUint8Array(record.iv);
    const ciphertext = base64ToUint8Array(record.ciphertext);
    const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
    const json = new TextDecoder().decode(plainBuf);
    return JSON.parse(json) as OfflineBundle;
  } catch {
    return null;
  }
}

export async function enqueueOfflineOp(op: PendingOfflineOp): Promise<void> {
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    tx.objectStore(STORE_QUEUE).put(op);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function getPendingOfflineOps(slug: string): Promise<PendingOfflineOp[]> {
  try {
    const db = await openOfflineDb();
    const items = await new Promise<PendingOfflineOp[]>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readonly');
      const idx = tx.objectStore(STORE_QUEUE).index('by_slug');
      const req = idx.getAll(slug);
      req.onsuccess = () => resolve((req.result as PendingOfflineOp[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items.sort((a, b) => a.scanned_at_ts - b.scanned_at_ts);
  } catch {
    return [];
  }
}

export async function removeSyncedOfflineOps(clientOpIds: string[]): Promise<void> {
  if (clientOpIds.length === 0) return;
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, 'readwrite');
    const store = tx.objectStore(STORE_QUEUE);
    for (const id of clientOpIds) {
      store.delete(id);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function undoOfflineAttendeeEntry(
  slug: string,
  bundle: OfflineBundle,
  codigoUnico: string
): Promise<{ updatedBundle: OfflineBundle; removedOpsCount: number }> {
  const norm = String(codigoUnico || '').trim().toUpperCase();
  const nextAttendees = bundle.attendees.map((a) =>
    a.codigo_unico.toUpperCase() === norm
      ? {
          ...a,
          ha_entrado: 'NO' as const,
          hora_entrada: '',
          entered_at_ts: null,
          last_scan_ts: null,
        }
      : a
  );
  const nextStats = computeStatsFromList(nextAttendees);
  const updatedBundle: OfflineBundle = {
    ...bundle,
    attendees: nextAttendees,
    stats: nextStats,
  };

  await saveEncryptedSnapshot(slug, updatedBundle);

  const pendingOps = await getPendingOfflineOps(slug);
  const matchingIds = pendingOps
    .filter((op) => op.op_type === 'ENTRY' && op.codigo_unico.toUpperCase() === norm)
    .map((op) => op.client_op_id);
  if (matchingIds.length > 0) {
    await removeSyncedOfflineOps(matchingIds);
  }

  return { updatedBundle, removedOpsCount: matchingIds.length };
}

export async function clearAllOfflineCache(): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction([STORE_SNAPSHOTS, STORE_QUEUE], 'readwrite');
      tx.objectStore(STORE_SNAPSHOTS).clear();
      tx.objectStore(STORE_QUEUE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
    window.localStorage.removeItem(KEY_STORAGE_SLOT);
  } catch {
    // ignore
  }
}

/**
 * Verifica criptográficamente en el navegador (Web Crypto ES256 / P-256)
 * un código QR firmado QR1.<payload>.<sig> sin necesidad de internet.
 */
export async function verifyQrInputOffline(
  rawInput: string,
  publicKeyJwk: JsonWebKey,
  expectedEventId: number
): Promise<{
  signed: boolean;
  valid: boolean;
  code: string;
  isCompactQ2?: boolean;
  normalizedToken?: string;
  reason?: string;
}> {
  const trimmed = rawInput.trim();
  if (!trimmed) return { signed: false, valid: false, code: '', reason: 'EMPTY' };

  const upper = trimmed.toUpperCase();

  // Formato compacto Q2 / Q2F (QR básico 25×25): verificamos estructura + evento y luego contra el snapshot cifrado
  if (upper.startsWith('Q2:') || upper.startsWith('Q2F:')) {
    const parts = upper.split(':');
    if (parts.length !== 4 || !parts[1] || !parts[2] || !parts[3]) {
      return { signed: true, valid: false, code: trimmed, reason: 'MALFORMED_TOKEN' };
    }
    const [prefix, eventTag, codePart] = parts;
    const eventId = Number.parseInt(eventTag, 36);
    if (!Number.isInteger(eventId) || eventId <= 0) {
      return { signed: true, valid: false, code: trimmed, reason: 'INVALID_PAYLOAD' };
    }
    const code = prefix === 'Q2' ? `EVT-${codePart}` : codePart;
    if (eventId !== Number(expectedEventId)) {
      return { signed: true, valid: false, code, reason: 'WRONG_EVENT' };
    }
    return {
      signed: true,
      valid: true,
      code,
      isCompactQ2: true,
      normalizedToken: upper,
    };
  }

  if (!trimmed.startsWith('QR1.')) {
    return { signed: false, valid: true, code: upper };
  }

  const parts = trimmed.split('.');
  if (parts.length !== 3 || !parts[1] || !parts[2]) {
    return { signed: true, valid: false, code: trimmed, reason: 'MALFORMED_TOKEN' };
  }

  try {
    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      publicKeyJwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );

    const signingInput = new TextEncoder().encode(`QR1.${parts[1]}`);
    const sigBytes = base64UrlToUint8Array(parts[2]);

    const ok = await crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      cryptoKey,
      sigBytes,
      signingInput
    );

    if (!ok) {
      return { signed: true, valid: false, code: trimmed, reason: 'INVALID_SIGNATURE' };
    }

    const payloadBytes = base64UrlToUint8Array(parts[1]);
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as {
      e?: number;
      c?: string;
    };
    const code = String(parsed?.c || '').trim().toUpperCase();
    const eventId = Number(parsed?.e);

    if (!code || !Number.isInteger(eventId)) {
      return { signed: true, valid: false, code: trimmed, reason: 'INVALID_PAYLOAD' };
    }
    if (eventId !== Number(expectedEventId)) {
      return { signed: true, valid: false, code, reason: 'WRONG_EVENT' };
    }

    return { signed: true, valid: true, code };
  } catch {
    return { signed: true, valid: false, code: trimmed, reason: 'CORRUPT_TOKEN' };
  }
}

function computeStatsFromList(list: Attendee[]): Stats {
  let entered = 0;
  let revoked = 0;
  for (const a of list) {
    if (a.ha_entrado === 'SÍ') entered++;
    if (a.revoked) revoked++;
  }
  return {
    total: list.length,
    entered,
    pending: Math.max(0, list.length - entered - revoked),
    revoked,
  };
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function checkOfflineBlacklist(
  bundle: OfflineBundle,
  attendee: Attendee
): Promise<{ field_type: string; reason: string } | null> {
  const hashes = bundle.blacklistHashes || [];
  if (hashes.length === 0) return null;

  const candidates: Array<{ field: string; val: string }> = [];
  const normEmail = (attendee.email || '').trim().toLowerCase();
  const normTel = (attendee.telefono || '').replace(/[^\d]/g, '');
  const normDni = (attendee.dni || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');

  if (normEmail) candidates.push({ field: 'email', val: normEmail });
  if (normTel) candidates.push({ field: 'telefono', val: normTel });
  if (normDni) candidates.push({ field: 'dni', val: normDni });

  for (const c of candidates) {
    const h = await sha256Hex(`bl-v1:${c.field}:${c.val}`);
    const match = hashes.find((entry) => entry.hash === h);
    if (match) {
      return { field_type: match.field_type, reason: match.reason };
    }
  }
  return null;
}

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function checkOfflineTimeWindow(
  bundle: OfflineBundle,
  tipoEntrada: string,
  nowTs: number
): { allowed: boolean; hora_inicio: string; hora_limite: string; current_time: string } | null {
  const rules = (bundle.timeWindowRules || []).filter(
    (r) => r.activa !== false && (r.hora_inicio || r.hora_limite)
  );
  if (rules.length === 0) return null;

  const target = (tipoEntrada || '').trim().toLowerCase();
  const matched =
    rules.find((r) => r.nombre.trim().toLowerCase() === target) ||
    rules.find((r) => r.nombre.trim() === '*' || r.nombre.trim().toLowerCase() === 'todas');
  if (!matched) return null;

  const d = new Date(nowTs);
  const currentHHMM = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const nowMin = hhmmToMinutes(currentHHMM);
  let allowed = true;

  if (matched.hora_inicio && matched.hora_limite) {
    const startMin = hhmmToMinutes(matched.hora_inicio);
    const endMin = hhmmToMinutes(matched.hora_limite);
    allowed = startMin <= endMin ? nowMin >= startMin && nowMin <= endMin : nowMin >= startMin || nowMin <= endMin;
  } else if (matched.hora_inicio) {
    allowed = nowMin >= hhmmToMinutes(matched.hora_inicio);
  } else if (matched.hora_limite) {
    const endMin = hhmmToMinutes(matched.hora_limite);
    allowed = endMin < 360 ? nowMin <= endMin || nowMin >= 18 * 60 : nowMin <= endMin;
  }

  return {
    allowed,
    hora_inicio: matched.hora_inicio,
    hora_limite: matched.hora_limite,
    current_time: currentHHMM,
  };
}

/** Validación 100% offline usando el snapshot cifrado en IndexedDB + verificación ES256 */
export async function validateScanOffline(
  bundle: OfflineBundle,
  rawInput: string,
  options: { inspectOnly: boolean; deviceId: string }
): Promise<{
  response: ScanResponse;
  updatedBundle: OfflineBundle;
  queuedOp: PendingOfflineOp | null;
}> {
  const nowTs = Date.now();
  const verification = await verifyQrInputOffline(
    rawInput,
    bundle.publicKeyJwk,
    bundle.event.id
  );
  const currentStats = computeStatsFromList(bundle.attendees);

  if (!verification.valid) {
    return {
      response: {
        status: verification.signed ? 'INVALID_SIGNATURE' : 'NOT_FOUND',
        reason: verification.reason,
        signed: verification.signed,
        offline: true,
        code: verification.code || rawInput.trim(),
        stats: currentStats,
      },
      updatedBundle: bundle,
      queuedOp: null,
    };
  }

  const idx = bundle.attendees.findIndex(
    (a) => a.codigo_unico.trim().toUpperCase() === verification.code
  );

  if (idx === -1) {
    return {
      response: {
        status: 'NOT_FOUND',
        signed: verification.signed,
        offline: true,
        code: verification.code,
        stats: currentStats,
      },
      updatedBundle: bundle,
      queuedOp: null,
    };
  }

  const attendee = bundle.attendees[idx];

  // Si es token compacto Q2/Q2F, comprobar firma exacta contra el token cifrado descargado del servidor
  if (verification.isCompactQ2) {
    const expectedToken = String(attendee.qr_token || '').trim().toUpperCase();
    if (!expectedToken || verification.normalizedToken !== expectedToken) {
      return {
        response: {
          status: 'INVALID_SIGNATURE',
          reason: 'INVALID_SIGNATURE',
          signed: true,
          offline: true,
          code: verification.code,
          stats: currentStats,
        },
        updatedBundle: bundle,
        queuedOp: null,
      };
    }
  }

  const minutesAgo =
    attendee.entered_at_ts && attendee.entered_at_ts > 0
      ? Math.floor(Math.max(0, nowTs - attendee.entered_at_ts) / 60000)
      : null;

  if (options.inspectOnly) {
    return {
      response: {
        status: 'INSPECT',
        signed: verification.signed,
        offline: true,
        code: attendee.codigo_unico,
        attendee,
        minutes_ago: minutesAgo,
        stats: currentStats,
      },
      updatedBundle: bundle,
      queuedOp: null,
    };
  }

  if (attendee.revoked) {
    return {
      response: {
        status: 'REVOKED',
        signed: verification.signed,
        offline: true,
        code: attendee.codigo_unico,
        attendee,
        stats: currentStats,
      },
      updatedBundle: bundle,
      queuedOp: null,
    };
  }

  const blMatch = await checkOfflineBlacklist(bundle, attendee);
  if (blMatch) {
    return {
      response: {
        status: 'BLACKLISTED',
        signed: verification.signed,
        offline: true,
        code: attendee.codigo_unico,
        attendee,
        blacklist_match: blMatch,
        stats: currentStats,
      },
      updatedBundle: bundle,
      queuedOp: null,
    };
  }

  const twCheck = checkOfflineTimeWindow(bundle, attendee.tipo_entrada, nowTs);
  if (twCheck && !twCheck.allowed) {
    return {
      response: {
        status: 'OUT_OF_TIME_WINDOW',
        signed: verification.signed,
        offline: true,
        code: attendee.codigo_unico,
        attendee,
        time_window: twCheck,
        stats: currentStats,
      },
      updatedBundle: bundle,
      queuedOp: null,
    };
  }

  const apMinutes = Number(bundle.event.anti_passback_minutes || 0);
  if (apMinutes > 0 && attendee.last_scan_ts) {
    const windowMs = apMinutes * 60 * 1000;
    const elapsedMs = nowTs - attendee.last_scan_ts;
    if (elapsedMs >= 0 && elapsedMs < windowMs) {
      return {
        response: {
          status: 'ANTI_PASSBACK',
          signed: verification.signed,
          offline: true,
          code: attendee.codigo_unico,
          attendee,
          minutes_ago: minutesAgo,
          retry_after_seconds: Math.max(1, Math.ceil((windowMs - elapsedMs) / 1000)),
          anti_passback_minutes: apMinutes,
          stats: currentStats,
        },
        updatedBundle: bundle,
        queuedOp: null,
      };
    }
  }

  if (attendee.ha_entrado === 'SÍ') {
    const nextAttendees = [...bundle.attendees];
    nextAttendees[idx] = { ...attendee, last_scan_ts: nowTs };
    const updatedBundle = { ...bundle, attendees: nextAttendees };
    return {
      response: {
        status: 'ALREADY_USED',
        signed: verification.signed,
        offline: true,
        code: attendee.codigo_unico,
        attendee: nextAttendees[idx],
        minutes_ago: minutesAgo,
        stats: currentStats,
      },
      updatedBundle,
      queuedOp: null,
    };
  }

  const hora = new Date(nowTs).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const updatedAttendee: Attendee = {
    ...attendee,
    ha_entrado: 'SÍ',
    hora_entrada: hora,
    entered_at_ts: nowTs,
    last_scan_ts: nowTs,
  };
  const nextAttendees = [...bundle.attendees];
  nextAttendees[idx] = updatedAttendee;
  const nextStats = computeStatsFromList(nextAttendees);
  const updatedBundle: OfflineBundle = {
    ...bundle,
    attendees: nextAttendees,
    stats: nextStats,
  };

  const op: PendingOfflineOp = {
    client_op_id: createClientOpId(),
    slug: bundle.event.slug,
    op_type: 'ENTRY',
    codigo_unico: attendee.codigo_unico,
    scanned_at_ts: nowTs,
    device_id: options.deviceId,
  };

  return {
    response: {
      status: 'ALLOWED',
      signed: verification.signed,
      offline: true,
      code: attendee.codigo_unico,
      attendee: updatedAttendee,
      minutes_ago: 0,
      stats: nextStats,
    },
    updatedBundle,
    queuedOp: op,
  };
}

export function searchOfflineBundle(bundle: OfflineBundle, query: string): Attendee[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return bundle.attendees
    .filter((a) => {
      const full = `${a.nombre} ${a.apellidos}`.toLowerCase();
      return (
        full.includes(q) ||
        (a.email || '').toLowerCase().includes(q) ||
        (a.dni || '').toLowerCase().includes(q) ||
        a.codigo_unico.toLowerCase().includes(q)
      );
    })
    .slice(0, 25);
}
