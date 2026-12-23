export interface Stats {
  total: number;
  entered: number;
  pending: number;
}

export type LegalPageId = 'privacidad' | 'terminos' | 'cookies' | 'aviso-legal';

export type AuthRole = 'admin' | 'event' | 'user' | null;

export interface AuthState {
  authenticated: boolean;
  role: AuthRole;
  allowedSlug: string | null;
  userEmail: string | null;
  emailVerified?: boolean;
}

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
  tipo_entrada: string;
  codigo_unico: string;
  ha_entrado: 'SÍ' | 'NO';
  hora_entrada: string;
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
  stats: Stats;
}

export interface ScanResponse {
  status: 'ALLOWED' | 'ALREADY_USED' | 'NOT_FOUND';
  code: string;
  attendee?: Attendee;
  stats: Stats;
}

export interface EventSettings {
  titulo: string;
  fecha: string;
  event_date: string;
  ubicacion: string;
}

export interface UserTicket {
  id: number;
  event_id: number;
  nombre: string;
  apellidos: string;
  email: string;
  tipo_entrada: string;
  codigo_unico: string;
  ha_entrado: 'SÍ' | 'NO';
  hora_entrada: string;
  is_expired: boolean;
  is_today: boolean;
  event: {
    id: number;
    slug: string;
    titulo: string;
    fecha: string;
    event_date: string;
    resolved_date: string;
    ubicacion: string;
    logo_url?: string;
  };
}

export interface UserTicketsResponse {
  email: string;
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
  };
}

export type TabId = 'gestion' | 'imprimir' | 'escaner';
export type StatusFilter = 'all' | 'pending' | 'entered';
