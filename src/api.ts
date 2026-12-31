import type {
  AttendeesResponse,
  AuthState,
  BlacklistEntry,
  BlacklistFieldType,
  CustomTag,
  EventItem,
  EventSettings,
  ManagerAccount,
  MasterUsersBulkResult,
  OfflineBundle,
  OfflineSyncSummary,
  PendingOfflineOp,
  ScanResponse,
  StandbyPublicState,
  StandbySettings,
  StatusFilter,
  Stats,
  AdminRegisteredUser,
  ManagerActivityReport,
  UserActivityReport,
  Attendee,
  TagTone,
  TimeWindowRule,
  UnifiedLoginChoice,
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

// --- AUTH ORGANIZADOR / GESTOR / EVENTO ---

export async function fetchAuthStatus(): Promise<AuthState> {
  const res = await fetch('/api/auth/status', { credentials: 'same-origin' });
  return handleJson<AuthState>(res);
}

export async function unifiedLogin(
  identifier: string,
  password: string,
  preferredRole?: 'admin' | 'manager' | 'user'
): Promise<
  AuthState & {
    ok: boolean;
    requiresRoleChoice?: boolean;
    choices?: UnifiedLoginChoice[];
  }
> {
  const res = await fetch('/api/auth/unified-login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: identifier.trim(),
      password,
      ...(preferredRole ? { preferredRole } : {}),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Usuario, correo o contraseña incorrectos.');
  }
  return data;
}

export async function loginWithPassword(
  password: string,
  username?: string
): Promise<AuthState & { ok: boolean }> {
  const payload: { password: string; username?: string } = { password };
  if (username && username.trim()) {
    payload.username = username.trim();
  }
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Credenciales incorrectas.');
  }
  return data;
}

export async function logoutSession(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
  });
}

// --- CUENTAS DE GESTORES (ADMIN) Y AJUSTES DEL GESTOR ---

export async function fetchManagers(): Promise<{ managers: ManagerAccount[] }> {
  const res = await fetch('/api/admin/managers', { credentials: 'same-origin' });
  return handleJson(res);
}

export async function createManagerAccount(payload: {
  username: string;
  display_name: string;
  email: string;
  password: string;
  max_events: number;
  expires_at: string;
  must_change_password: boolean;
}): Promise<{ ok: boolean; manager: ManagerAccount; welcomeMessage: string }> {
  const res = await fetch('/api/admin/managers', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function updateAdminCredentials(payload: {
  currentPassword: string;
  newUsername?: string;
  newPassword?: string;
}): Promise<{
  ok: boolean;
  username: string;
  usernameChanged: boolean;
  passwordChanged: boolean;
  manager: ManagerAccount;
}> {
  const res = await fetch('/api/admin/credentials', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function updateManagerAccount(
  id: number,
  payload: Partial<{
    username: string;
    active: boolean;
    display_name: string;
    email: string;
    max_events: number;
    expires_at: string;
  }>
): Promise<{
  ok: boolean;
  manager: ManagerAccount;
  usernameChanged?: boolean;
  noticeMessage?: string;
}> {
  const res = await fetch(`/api/admin/managers/${id}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function resetManagerAccountPassword(
  id: number,
  password: string,
  mustChange = true
): Promise<{ ok: boolean; manager: ManagerAccount; welcomeMessage: string }> {
  const res = await fetch(`/api/admin/managers/${id}/reset-password`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password, must_change_password: mustChange }),
  });
  return handleJson(res);
}

export async function deleteManagerAccount(id: number): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/admin/managers/${id}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  return handleJson(res);
}

export async function changeManagerPassword(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; manager: ManagerAccount }> {
  const res = await fetch('/api/manager/change-password', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  return handleJson(res);
}

export async function uploadManagerBrandLogo(
  file: File
): Promise<{ ok: boolean; logoUrl: string; hasCustomLogo: boolean; manager: ManagerAccount }> {
  const fd = new FormData();
  fd.append('logo', file);
  const res = await fetch('/api/manager/logo', {
    method: 'POST',
    credentials: 'same-origin',
    body: fd,
  });
  return handleJson(res);
}

export async function resetManagerBrandLogo(): Promise<{
  ok: boolean;
  logoUrl: string;
  hasCustomLogo: boolean;
  manager: ManagerAccount;
}> {
  const res = await fetch('/api/manager/logo', {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  return handleJson(res);
}

// --- ETIQUETAS PERSONALIZADAS PERMANENTES ---

export async function fetchCustomTags(): Promise<{ tags: CustomTag[] }> {
  const res = await fetch('/api/tags', { credentials: 'same-origin' });
  return handleJson(res);
}

export async function createCustomTag(
  nombre: string,
  tone: TagTone = 'brand'
): Promise<{ ok: boolean; tag: CustomTag }> {
  const res = await fetch('/api/tags', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nombre, tone }),
  });
  return handleJson(res);
}

export async function deleteCustomTag(id: number): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/tags/${id}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  return handleJson(res);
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

export async function verifyEmailByTicketCode(
  code: string
): Promise<{ ok: boolean; emailVerified: boolean }> {
  const res = await fetch('/api/user-auth/verify-by-code', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  return handleJson(res);
}

export const verifyUserWithTicketCode = verifyEmailByTicketCode;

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
): Promise<{ valid: boolean; email?: string; error?: string }> {
  const res = await fetch(
    `/api/user-auth/verify-reset-token?token=${encodeURIComponent(token)}`,
    { credentials: 'same-origin' }
  );
  const data = await res.json().catch(() => ({ valid: false }));
  return data;
}

export async function completePasswordReset(
  token: string,
  password: string
): Promise<AuthState & { ok: boolean }> {
  const res = await fetch('/api/user-auth/reset-password', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token, password }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'No se pudo restablecer la contraseña.');
  }
  return data;
}

export const resetUserPassword = completePasswordReset;

export async function fetchMyTickets(): Promise<UserTicketsResponse> {
  const res = await fetch('/api/user/tickets', { credentials: 'same-origin' });
  return handleJson<UserTicketsResponse>(res);
}

export const fetchUserTickets = fetchMyTickets;

export async function deleteMyAccountAndData(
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

export const deleteUserAccount = deleteMyAccountAndData;

export async function updateUserProfile(displayName: string): Promise<{
  ok: boolean;
  displayName: string;
  message: string;
}> {
  const res = await fetch('/api/user/profile', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ displayName }),
  });
  return handleJson(res);
}

export async function changeUserPassword(
  currentPassword: string,
  newPassword: string
): Promise<{
  ok: boolean;
  message: string;
}> {
  const res = await fetch('/api/user/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  return handleJson(res);
}

export async function fetchSmtpStatus(): Promise<{ configured: boolean; sender: string }> {
  const res = await fetch('/api/admin/smtp-status', { credentials: 'same-origin' });
  return handleJson(res);
}

export async function uploadMasterUsersExcel(
  file: File,
  updateExistingPassword = false
): Promise<MasterUsersBulkResult> {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('updateExistingPassword', updateExistingPassword ? 'true' : 'false');
  const res = await fetch('/api/admin/users/bulk-upload', {
    method: 'POST',
    credentials: 'same-origin',
    body: fd,
  });
  return handleJson<MasterUsersBulkResult>(res);
}

export async function fetchAdminUsers(
  search = ''
): Promise<{ users: AdminRegisteredUser[] }> {
  const params = new URLSearchParams();
  if (search.trim()) params.set('search', search.trim());
  const qs = params.toString();
  const res = await fetch(`/api/admin/users${qs ? `?${qs}` : ''}`, {
    credentials: 'same-origin',
  });
  return handleJson(res);
}

export async function adminVerifyUserEmail(userId: number): Promise<{
  ok: boolean;
  user: AdminRegisteredUser;
  message: string;
}> {
  const res = await fetch(`/api/admin/users/${userId}/verify`, {
    method: 'POST',
    credentials: 'same-origin',
  });
  return handleJson(res);
}

export async function fetchManagerReport(
  managerId: number
): Promise<{ ok: boolean; report: ManagerActivityReport }> {
  const res = await fetch(`/api/admin/managers/${managerId}/report`, {
    credentials: 'same-origin',
  });
  return handleJson(res);
}

export async function fetchUserReport(
  userId: number
): Promise<{ ok: boolean; report: UserActivityReport }> {
  const res = await fetch(`/api/admin/users/${userId}/report`, {
    credentials: 'same-origin',
  });
  return handleJson(res);
}

export function getActivityReportExportUrl(kind: 'manager' | 'user', id: number): string {
  return kind === 'manager'
    ? `/api/admin/managers/${id}/report/export`
    : `/api/admin/users/${id}/report/export`;
}

export async function adminRegenerateUserPassword(
  email: string,
  password = ''
): Promise<{
  ok: boolean;
  email: string;
  newPassword: string;
  shareMessage: string;
  message: string;
}> {
  const res = await fetch('/api/admin/regenerate-user-password', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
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

export async function fetchStandbyStatus(): Promise<StandbyPublicState> {
  const res = await fetch('/api/standby/status', { credentials: 'same-origin' });
  return handleJson<StandbyPublicState>(res);
}

export async function fetchAdminStandby(): Promise<{ standby: StandbySettings }> {
  const res = await fetch('/api/admin/standby', { credentials: 'same-origin' });
  return handleJson(res);
}

export async function updateAdminStandby(
  payload: Partial<StandbySettings>
): Promise<{ ok: boolean; standby: StandbySettings }> {
  const res = await fetch('/api/admin/standby', {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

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

export async function reassignEventOwner(
  slug: string,
  ownerManagerId: number | null
): Promise<{ ok: boolean; event: EventItem }> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}/owner`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ owner_manager_id: ownerManagerId }),
  });
  return handleJson(res);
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
    dni?: string;
    telefono?: string;
    tipo_entrada: string;
    etiquetas?: string[];
    codigo_unico: string;
    cantidad?: number;
  }
): Promise<{
  ok: boolean;
  attendee: Attendee;
  attendees?: Attendee[];
  createdCount?: number;
  stats: Stats;
}> {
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

export async function undoAttendeeCheckIn(
  slug: string,
  id: number
): Promise<{ ok: boolean; attendee: Attendee; stats: Stats }> {
  const res = await fetch(
    `/api/events/${encodeURIComponent(slug)}/attendees/${id}/toggle`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ status: 'NO' }),
    }
  );
  return handleJson(res);
}

export async function setAttendeeRevoked(
  slug: string,
  id: number,
  revoked: boolean,
  reason = ''
): Promise<{ ok: boolean; attendee: Attendee; stats: Stats }> {
  const res = await fetch(
    `/api/events/${encodeURIComponent(slug)}/attendees/${id}/revoke`,
    {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ revoked, reason }),
    }
  );
  return handleJson(res);
}

// --- LISTA NEGRA (GLOBAL Y POR EVENTO) ---

export async function fetchGlobalBlacklist(): Promise<{ entries: BlacklistEntry[] }> {
  const res = await fetch('/api/blacklist', { credentials: 'same-origin' });
  return handleJson(res);
}

export async function addGlobalBlacklistEntry(payload: {
  field_type: BlacklistFieldType;
  value: string;
  reason: string;
}): Promise<{ ok: boolean; entry: BlacklistEntry }> {
  const res = await fetch('/api/blacklist', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function deleteGlobalBlacklistEntry(id: number): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/blacklist/${id}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  return handleJson(res);
}

export async function fetchEventBlacklist(slug: string): Promise<{ entries: BlacklistEntry[] }> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}/blacklist`, {
    credentials: 'same-origin',
  });
  return handleJson(res);
}

export async function addEventBlacklistEntry(
  slug: string,
  payload: { field_type: BlacklistFieldType; value: string; reason: string }
): Promise<{ ok: boolean; entry: BlacklistEntry }> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}/blacklist`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function deleteEventBlacklistEntry(
  slug: string,
  id: number
): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}/blacklist/${id}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  return handleJson(res);
}

// --- FRANJAS HORARIAS ---

export async function fetchTimeWindowRules(
  slug: string
): Promise<{ rules: TimeWindowRule[] }> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}/time-windows`, {
    credentials: 'same-origin',
  });
  return handleJson(res);
}

export async function saveTimeWindowRule(
  slug: string,
  payload: { nombre: string; hora_inicio: string; hora_limite: string }
): Promise<{ ok: boolean; rule: TimeWindowRule }> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}/time-windows`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return handleJson(res);
}

export async function deleteTimeWindowRule(
  slug: string,
  id: number
): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}/time-windows/${id}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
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

// --- ESCÁNER EN PUERTA, BÚSQUEDA DE RESPALDO Y SINCRONIZACIÓN OFFLINE ---

export async function scanCode(
  slug: string,
  code: string,
  options?: { inspectOnly?: boolean; deviceId?: string; clientOpId?: string }
): Promise<ScanResponse> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}/scan`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      inspectOnly: Boolean(options?.inspectOnly),
      deviceId: options?.deviceId || '',
      clientOpId: options?.clientOpId || undefined,
    }),
  });
  return handleJson<ScanResponse>(res);
}

export async function doorSearchAttendees(
  slug: string,
  query: string
): Promise<{ attendees: Attendee[] }> {
  const res = await fetch(
    `/api/events/${encodeURIComponent(slug)}/door-search?q=${encodeURIComponent(query)}`,
    { credentials: 'same-origin' }
  );
  return handleJson(res);
}

export async function fetchOfflineBundle(slug: string): Promise<OfflineBundle> {
  const res = await fetch(
    `/api/events/${encodeURIComponent(slug)}/offline-bundle`,
    { credentials: 'same-origin' }
  );
  return handleJson<OfflineBundle>(res);
}

export async function syncOfflineScans(
  slug: string,
  operations: PendingOfflineOp[]
): Promise<OfflineSyncSummary> {
  const res = await fetch(
    `/api/events/${encodeURIComponent(slug)}/offline-sync`,
    {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operations }),
    }
  );
  return handleJson<OfflineSyncSummary>(res);
}
