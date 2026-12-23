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
  UserTicketsResponse,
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

// --- AUTH ORGANIZADOR / GENERAL ---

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

// --- AUTH ASISTENTES (REGISTRO RGPD + VERIFICACIÓN + LOGIN + RESTABLECER) ---

export async function registerUserAccount(payload: {
  email: string;
  password: string;
  acceptPrivacy: boolean;
  acceptTerms: boolean;
  confirmAge: boolean;
}): Promise<AuthState & { ok: boolean; verificationEmailSent?: boolean }> {
  const res = await fetch('/api/user-auth/register', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo crear la cuenta.');
  }
  return data;
}

export async function verifyUserEmailToken(
  token: string
): Promise<AuthState & { ok: boolean }> {
  const res = await fetch('/api/user-auth/verify-email', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token }),
  });
  return handleJson(res);
}

export async function resendUserVerification(): Promise<{
  ok: boolean;
  sent?: boolean;
  alreadyVerified?: boolean;
  message: string;
}> {
  const res = await fetch('/api/user-auth/resend-verification', {
    method: 'POST',
    credentials: 'same-origin',
  });
  return handleJson(res);
}

export async function verifyUserWithTicketCode(
  code: string
): Promise<{ ok: boolean; emailVerified: boolean; userEmail: string }> {
  const res = await fetch('/api/user-auth/verify-with-code', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  return handleJson(res);
}

export async function deleteUserAccount(
  password: string
): Promise<{ ok: boolean; email: string; deletedTickets: number }> {
  const res = await fetch('/api/user/account', {
    method: 'DELETE',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  return handleJson(res);
}

export async function loginUserAccount(
  email: string,
  password: string
): Promise<AuthState & { ok: boolean }> {
  const res = await fetch('/api/user-auth/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Correo o contraseña incorrectos.');
  }
  return data;
}

export async function verifyResetToken(
  token: string
): Promise<{ valid: boolean; email?: string }> {
  const res = await fetch(
    `/api/user-auth/reset-token?token=${encodeURIComponent(token)}`,
    { credentials: 'same-origin' }
  );
  return handleJson(res);
}

export async function resetUserPassword(
  token: string,
  password: string
): Promise<AuthState & { ok: boolean }> {
  const res = await fetch('/api/user-auth/reset-password', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, password }),
  });
  return handleJson(res);
}

// --- PORTAL DE ENTRADAS DEL USUARIO ---

export async function fetchUserTickets(): Promise<UserTicketsResponse> {
  const res = await fetch('/api/user/tickets', { credentials: 'same-origin' });
  return handleJson<UserTicketsResponse>(res);
}

// --- ADMIN: RESTABLECER CONTRASEÑAS DE USUARIOS ---

export async function fetchSmtpStatus(): Promise<{
  configured: boolean;
  sender: string;
}> {
  const res = await fetch('/api/admin/smtp-status', {
    credentials: 'same-origin',
  });
  return handleJson(res);
}

export async function adminSendPasswordReset(email: string): Promise<{
  ok: boolean;
  sent: boolean;
  email: string;
  message: string;
  resetUrl?: string;
}> {
  const res = await fetch('/api/admin/send-password-reset', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  return handleJson(res);
}

// --- MARCA PERSONALIZADA (WHITE-LABEL) ---

export async function fetchGlobalBrand(): Promise<{
  logoUrl: string;
  hasCustomLogo: boolean;
}> {
  const res = await fetch('/api/brand', { credentials: 'same-origin' });
  return handleJson(res);
}

export async function uploadGlobalBrandLogo(
  file: File
): Promise<{ ok: boolean; logoUrl: string; hasCustomLogo: boolean }> {
  const fd = new FormData();
  fd.append('logo', file);
  const res = await fetch('/api/brand/logo', {
    method: 'POST',
    credentials: 'same-origin',
    body: fd,
  });
  return handleJson(res);
}

export async function resetGlobalBrandLogo(): Promise<{
  ok: boolean;
  logoUrl: string;
  hasCustomLogo: boolean;
}> {
  const res = await fetch('/api/brand/logo', {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  return handleJson(res);
}

export async function uploadEventLogo(
  slug: string,
  file: File
): Promise<{ ok: boolean; event: EventItem }> {
  const fd = new FormData();
  fd.append('logo', file);
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}/logo`, {
    method: 'POST',
    credentials: 'same-origin',
    body: fd,
  });
  return handleJson(res);
}

export async function resetEventLogo(
  slug: string
): Promise<{ ok: boolean; event: EventItem }> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}/logo`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  return handleJson(res);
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
