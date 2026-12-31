export interface Stats {
  total: number;
  entered: number;
  pending: number;
  revoked?: number;
}

export type LegalPageId = 'privacidad' | 'terminos' | 'cookies' | 'aviso-legal';

export type AuthRole = 'admin' | 'manager' | 'event' | 'user' | null;

export interface ManagerAccount {
  id: number;
  username: string;
  display_name: string;
  email: string;
  logo_data_url: string;
  active: boolean;
  token_version: number;
  must_change_password: boolean;
  max_events: number;
  expires_at: string;
  is_expired: boolean;
  events_count: number;
  created_at: string;
}

export type StandbyFeatureKey =
  | 'user_portal'
  | 'user_registration'
  | 'organizer_panel'
  | 'door_scanner'
  | 'ticket_printing'
  | 'password_resets';

export type StandbyDisabledFeatures = Record<StandbyFeatureKey, boolean>;

export interface StandbyPublicState {
  enabled: boolean;
  message: string;
  disabled_features: StandbyDisabledFeatures;
  isExempt?: boolean;
}

export interface StandbySettings {
  enabled: boolean;
  message: string;
  disabled_features: StandbyDisabledFeatures;
  exempt_managers: string[];
  exempt_users: string[];
  updated_at?: string;
}

export interface AuthState {
  authenticated: boolean;
  role: AuthRole;
  allowedSlug: string | null;
  userEmail: string | null;
  emailVerified?: boolean;
  manager?: ManagerAccount | null;
  standby?: StandbyPublicState;
}

export type TagTone = 'brand' | 'valid' | 'warn' | 'invalid';

export interface CustomTag {
  id: number;
  owner_manager_id: number | null;
  nombre: string;
  tone: TagTone;
  is_default: boolean;
  created_at?: string;
}

export type CodeFormat = 'qr' | 'barcode';

export interface EventItem {
  id: number;
  slug: string;
  titulo: string;
  fecha: string;
  event_date: string;
  resolved_date: string;
  ubicacion: string;
  logo_data_url?: string;
  effective_logo_url?: string;
  owner_manager_id?: number | null;
  owner_username?: string;
  organizer_username?: string;
  organizer_name?: string;
  anti_passback_minutes?: number;
  code_format?: CodeFormat;
  created_at: string;
  has_password?: boolean;
  access_password?: string;
  stats: Stats;
}

export interface Attendee {
  id: number;
  event_id: number;
  nombre: string;
  apellidos: string;
  email: string;
  dni?: string;
  telefono?: string;
  tipo_entrada: string;
  etiquetas?: string[];
  codigo_unico: string;
  qr_token?: string;
  ha_entrado: 'SÍ' | 'NO';
  hora_entrada: string;
  entered_at_ts?: number | null;
  last_scan_ts?: number | null;
  revoked?: boolean;
  revoked_reason?: string;
}

export interface AttendeesResponse {
  attendees: Attendee[];
  stats: Stats;
}

export interface UploadResponse {
  ok: boolean;
  processed: number;
  generatedCodes: number;
  inserted: number;
  updated: number;
  blockedBlacklist?: Array<{
    nombre: string;
    apellidos: string;
    email: string;
    field_type: string;
    reason: string;
  }>;
  stats: Stats;
}

export type BlacklistFieldType = 'email' | 'telefono' | 'dni';

export interface BlacklistEntry {
  id: number;
  owner_manager_id: number | null;
  event_id: number | null;
  field_type: BlacklistFieldType;
  normalized_value: string;
  reason: string;
  created_at?: string;
}

export interface TimeWindowRule {
  id: number;
  event_id: number;
  nombre: string;
  hora_inicio: string;
  hora_limite: string;
  activa: boolean;
}

export type ScanStatus =
  | 'ALLOWED'
  | 'ALREADY_USED'
  | 'NOT_FOUND'
  | 'INVALID_SIGNATURE'
  | 'REVOKED'
  | 'BLACKLISTED'
  | 'OUT_OF_TIME_WINDOW'
  | 'ANTI_PASSBACK'
  | 'INSPECT';

export interface ScanResponse {
  status: ScanStatus;
  code: string;
  signed?: boolean;
  reason?: string;
  offline?: boolean;
  minutes_ago?: number | null;
  retry_after_seconds?: number;
  anti_passback_minutes?: number;
  blacklist_match?: {
    field_type: string;
    value?: string;
    reason: string;
    scope?: string;
  };
  time_window?: {
    hora_inicio: string;
    hora_limite: string;
    current_time: string;
  };
  attendee?: Attendee;
  stats: Stats;
}

export interface OfflineBundle {
  event: {
    id: number;
    slug: string;
    titulo: string;
    fecha: string;
    ubicacion: string;
    anti_passback_minutes: number;
  };
  publicKeyJwk: JsonWebKey;
  downloadedAt: number;
  stats: Stats;
  attendees: Attendee[];
  blacklistHashes?: Array<{
    hash: string;
    field_type: string;
    reason: string;
  }>;
  timeWindowRules?: TimeWindowRule[];
}

export interface PendingOfflineOp {
  client_op_id: string;
  slug: string;
  op_type: 'ENTRY';
  codigo_unico: string;
  scanned_at_ts: number;
  device_id: string;
}

export interface OfflineSyncSummary {
  ok: boolean;
  summary: {
    processed: number;
    applied: number;
    skippedDuplicates: number;
    conflicts: Array<{
      codigo_unico: string;
      attendee?: string;
      reason: string;
      message: string;
    }>;
  };
  stats: Stats;
}

export interface EventSettings {
  titulo: string;
  fecha: string;
  event_date: string;
  ubicacion: string;
  anti_passback_minutes?: number;
  code_format?: CodeFormat;
}

export interface UserTicket {
  id: number;
  event_id: number;
  nombre: string;
  apellidos: string;
  email: string;
  dni?: string;
  telefono?: string;
  tipo_entrada: string;
  etiquetas?: string[];
  codigo_unico: string;
  qr_token?: string;
  ha_entrado: 'SÍ' | 'NO';
  hora_entrada: string;
  revoked?: boolean;
  revoked_reason?: string;
  time_window?: {
    hora_inicio: string;
    hora_limite: string;
  } | null;
  is_expired: boolean;
  is_today: boolean;
  lifecycle_status?: 'ACTIVE' | 'USED' | 'EXPIRED' | 'REVOKED';
  event: {
    id: number;
    slug: string;
    titulo: string;
    fecha: string;
    event_date: string;
    resolved_date: string;
    ubicacion: string;
    code_format?: CodeFormat;
    organizer_username?: string;
    organizer_name?: string;
    logo_url?: string;
  };
}

export interface UserTicketsResponse {
  email: string;
  displayName?: string;
  memberSince?: string;
  emailVerified: boolean;
  smtpConfigured?: boolean;
  today: string;
  upcoming: UserTicket[];
  expired: UserTicket[];
  counts: {
    total: number;
    upcoming: number;
    expired: number;
    entered: number;
    archived?: number;
  };
}

export interface UnifiedLoginChoice {
  role: 'admin' | 'manager' | 'user';
  label: string;
  subtitle: string;
}

export interface MasterUsersBulkResult {
  ok: boolean;
  processed: number;
  createdUsers: number;
  createdManagers: number;
  updated: number;
  skipped: Array<{ row: number; identifier: string; reason: string }>;
  errors: Array<{ row: number; identifier: string; reason: string }>;
  credentials: Array<{
    tipo: 'Usuario' | 'Organizador';
    identifier: string;
    password: string;
    displayName?: string;
    action: 'created' | 'updated';
    autoGenerated: boolean;
  }>;
}

export interface AdminRegisteredUser {
  id: number;
  email: string;
  email_verified: boolean;
  created_at: string;
  tickets_count: number;
}

export interface ActivityLogItem {
  id: number;
  actor_role: string;
  actor_id: number | null;
  actor_identifier: string;
  target_type: string;
  target_id: number | null;
  target_identifier: string;
  category: string;
  action: string;
  level: 'INFO' | 'WARN' | 'ERROR' | string;
  summary: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface ManagerActivityReport {
  kind: 'manager';
  generatedAt: string;
  subject: {
    id: number;
    username: string;
    display_name: string;
    email: string;
    active: boolean;
    is_expired: boolean;
    max_events: number;
    expires_at: string;
    must_change_password: boolean;
    created_at: string;
  };
  summary: {
    eventsCount: number;
    totalAttendeesAcrossEvents: number;
    totalEnteredAcrossEvents: number;
    totalActivities: number;
    adminChangesCount: number;
    errorsCount: number;
    bulkUsersCreatedCount: number;
  };
  events: Array<{
    id: number;
    slug: string;
    titulo: string;
    fecha: string;
    event_date: string;
    ubicacion: string;
    code_format: CodeFormat;
    created_at: string;
    total_attendees: number;
    entered_count: number;
    revoked_count: number;
  }>;
  adminChanges: ActivityLogItem[];
  errors: ActivityLogItem[];
  timeline: ActivityLogItem[];
}

export interface UserActivityReport {
  kind: 'user';
  generatedAt: string;
  subject: {
    id: number;
    email: string;
    display_name: string;
    email_verified: boolean;
    privacy_accepted_at: string;
    consent_version: string;
    age_confirmed: boolean;
    created_at: string;
  };
  summary: {
    totalTickets: number;
    activeTickets: number;
    usedTickets: number;
    expiredTickets: number;
    revokedTickets: number;
    totalActivities: number;
    adminChangesCount: number;
    errorsCount: number;
    doorScansCount: number;
  };
  tickets: Array<{
    id: number;
    event_titulo: string;
    event_slug: string;
    event_fecha: string;
    event_ubicacion: string;
    organizer_username: string;
    nombre: string;
    tipo_entrada: string;
    codigo_unico: string;
    ha_entrado: 'SÍ' | 'NO';
    hora_entrada: string;
    revoked: boolean;
    revoked_reason: string;
    lifecycle_status: 'ACTIVE' | 'USED' | 'EXPIRED' | 'REVOKED';
  }>;
  adminChanges: ActivityLogItem[];
  errors: ActivityLogItem[];
  timeline: ActivityLogItem[];
}

export type ActivityReport = ManagerActivityReport | UserActivityReport;

export type TabId = 'gestion' | 'imprimir' | 'escaner';
export type StatusFilter = 'all' | 'pending' | 'entered';
