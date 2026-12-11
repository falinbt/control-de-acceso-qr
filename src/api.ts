import type {
  AttendeesResponse,
  EventSettings,
  ScanResponse,
  StatusFilter,
  Stats,
  Attendee,
  UploadResponse,
} from './types';

export class UnauthorizedError extends Error {
  constructor(message = 'Sesión expirada o no autorizada.') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    throw new UnauthorizedError(data.error || 'No autorizado.');
  }
  if (!res.ok) {
    throw new Error(data.error || `Error del servidor (${res.status})`);
  }
  return data as T;
}

export async function fetchAuthStatus(): Promise<{ authenticated: boolean }> {
  const res = await fetch('/api/auth/status', { credentials: 'same-origin' });
  return handleJson<{ authenticated: boolean }>(res);
}

export async function loginWithPassword(
  password: string
): Promise<{ ok: boolean; authenticated: boolean }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Contraseña incorrecta.');
  }
  return data;
}

export async function logoutSession(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
  });
}

export async function fetchAttendees(
  search = '',
  status: StatusFilter = 'all'
): Promise<AttendeesResponse> {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  if (status !== 'all') params.set('status', status);
  const res = await fetch(`/api/attendees?${params.toString()}`, {
    credentials: 'same-origin',
  });
  return handleJson<AttendeesResponse>(res);
}

export async function uploadExcelFile(
  file: File,
  mode: 'merge' | 'replace' = 'merge'
): Promise<UploadResponse> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('mode', mode);
  const res = await fetch('/api/attendees/upload', {
    method: 'POST',
    credentials: 'same-origin',
    body: formData,
  });
  return handleJson<UploadResponse>(res);
}

export async function createAttendee(payload: {
  nombre: string;
  apellidos: string;
  email: string;
  tipo_entrada: string;
  codigo_unico: string;
}): Promise<{ ok: boolean; attendee: Attendee; stats: Stats }> {
  const res = await fetch('/api/attendees', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function toggleAttendee(
  id: number
): Promise<{ ok: boolean; attendee: Attendee; stats: Stats }> {
  const res = await fetch(`/api/attendees/${id}/toggle`, {
    method: 'PATCH',
    credentials: 'same-origin',
  });
  return handleJson(res);
}

export async function clearAttendees(): Promise<{ ok: boolean; stats: Stats }> {
  const res = await fetch('/api/attendees', {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  return handleJson(res);
}

export async function scanCode(code: string): Promise<ScanResponse> {
  const res = await fetch('/api/scan', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  return handleJson<ScanResponse>(res);
}

export async function fetchEventSettings(): Promise<EventSettings> {
  const res = await fetch('/api/event-settings', { credentials: 'same-origin' });
  return handleJson<EventSettings>(res);
}

export async function updateEventSettings(
  settings: EventSettings
): Promise<EventSettings> {
  const res = await fetch('/api/event-settings', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
  return handleJson<EventSettings>(res);
}
