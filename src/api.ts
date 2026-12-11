import type {
  AttendeesResponse,
  AuthState,
  EventItem,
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

export class ForbiddenError extends Error {
  constructor(message = 'No tienes permiso para acceder a este recurso.') {
    super(message);
    this.name = 'ForbiddenError';
  }
}

export class NotFoundError extends Error {
  constructor(message = 'Recurso no encontrado.') {
    super(message);
    this.name = 'NotFoundError';
  }
}

async function handleJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    throw new UnauthorizedError(data.error || 'No autorizado.');
  }
  if (res.status === 403) {
    throw new ForbiddenError(data.error || 'Acceso denegado.');
  }
  if (res.status === 404) {
    throw new NotFoundError(data.error || 'No encontrado.');
  }
  if (!res.ok) {
    throw new Error(data.error || `Error del servidor (${res.status})`);
  }
  return data as T;
}

// --- AUTH ---

export async function fetchAuthStatus(): Promise<AuthState> {
  const res = await fetch('/api/auth/status', { credentials: 'same-origin' });
  return handleJson<AuthState>(res);
}

export async function loginWithPassword(
  password: string
): Promise<AuthState & { ok: boolean }> {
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

// --- EVENTOS ---

export async function fetchEvents(): Promise<{ events: EventItem[] }> {
  const res = await fetch('/api/events', { credentials: 'same-origin' });
  return handleJson<{ events: EventItem[] }>(res);
}

export async function fetchEvent(slug: string): Promise<{ event: EventItem }> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}`, {
    credentials: 'same-origin',
  });
  return handleJson<{ event: EventItem }>(res);
}

export async function createEvent(
  payload: EventSettings & { access_password?: string }
): Promise<{ ok: boolean; event: EventItem }> {
  const res = await fetch('/api/events', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson<{ ok: boolean; event: EventItem }>(res);
}

export async function updateEvent(
  slug: string,
  settings: EventSettings
): Promise<{ ok: boolean; event: EventItem }> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
  return handleJson<{ ok: boolean; event: EventItem }>(res);
}

export async function deleteEvent(slug: string): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  return handleJson<{ ok: boolean }>(res);
}

// --- ASISTENTES POR EVENTO ---

export async function fetchAttendees(
  slug: string,
  search = '',
  status: StatusFilter = 'all'
): Promise<AttendeesResponse> {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  if (status !== 'all') params.set('status', status);
  const res = await fetch(
    `/api/events/${encodeURIComponent(slug)}/attendees?${params.toString()}`,
    { credentials: 'same-origin' }
  );
  return handleJson<AttendeesResponse>(res);
}

export async function uploadExcelFile(
  slug: string,
  file: File,
  mode: 'merge' | 'replace' = 'merge'
): Promise<UploadResponse> {
  const formData = new FormData();
  formData.append('file', file);
  formData.append('mode', mode);
  const res = await fetch(
    `/api/events/${encodeURIComponent(slug)}/attendees/upload`,
    {
      method: 'POST',
      credentials: 'same-origin',
      body: formData,
    }
  );
  return handleJson<UploadResponse>(res);
}

export async function createAttendee(
  slug: string,
  payload: {
    nombre: string;
    apellidos: string;
    email: string;
    tipo_entrada: string;
    codigo_unico: string;
  }
): Promise<{ ok: boolean; attendee: Attendee; stats: Stats }> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}/attendees`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function toggleAttendee(
  slug: string,
  id: number
): Promise<{ ok: boolean; attendee: Attendee; stats: Stats }> {
  const res = await fetch(
    `/api/events/${encodeURIComponent(slug)}/attendees/${id}/toggle`,
    {
      method: 'PATCH',
      credentials: 'same-origin',
    }
  );
  return handleJson(res);
}

export async function clearAttendees(
  slug: string
): Promise<{ ok: boolean; stats: Stats }> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}/attendees`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  return handleJson(res);
}

export async function scanCode(
  slug: string,
  code: string
): Promise<ScanResponse> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}/scan`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  return handleJson<ScanResponse>(res);
}
