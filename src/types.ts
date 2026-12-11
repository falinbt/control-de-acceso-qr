export interface Attendee {
  id: number;
  nombre: string;
  apellidos: string;
  email: string;
  tipo_entrada: string;
  codigo_unico: string;
  ha_entrado: 'SÍ' | 'NO';
  hora_entrada: string;
}

export interface Stats {
  total: number;
  entered: number;
  pending: number;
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
  ubicacion: string;
}

export type TabId = 'gestion' | 'imprimir' | 'escaner';
export type StatusFilter = 'all' | 'pending' | 'entered';
