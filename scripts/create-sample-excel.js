import fs from 'node:fs';
import path from 'node:path';
import { buildExcelBuffer } from '../server/excel.js';

const sampleAttendees = [
  {
    nombre: 'Laura',
    apellidos: 'Martínez Gómez',
    email: 'laura.martinez@ejemplo.es',
    tipo_entrada: 'VIP',
    codigo_unico: '',
    ha_entrado: '',
    hora_entrada: '',
  },
  {
    nombre: 'Carlos',
    apellidos: 'Rodríguez Silva',
    email: 'carlos.rodriguez@ejemplo.es',
    tipo_entrada: 'General',
    codigo_unico: 'EVT-TEST01',
    ha_entrado: 'NO',
    hora_entrada: '',
  },
  {
    nombre: 'Elena',
    apellidos: 'Fernández López',
    email: 'elena.fernandez@ejemplo.es',
    tipo_entrada: 'Prensa',
    codigo_unico: '',
    ha_entrado: '',
    hora_entrada: '',
  },
  {
    nombre: 'Javier',
    apellidos: 'Sánchez Ruiz',
    email: 'javier.sanchez@ejemplo.es',
    tipo_entrada: 'Ponente',
    codigo_unico: 'EVT-PON004',
    ha_entrado: 'NO',
    hora_entrada: '',
  },
  {
    nombre: 'Sofía',
    apellidos: 'Navarro Torres',
    email: 'sofia.navarro@ejemplo.es',
    tipo_entrada: 'VIP',
    codigo_unico: '',
    ha_entrado: '',
    hora_entrada: '',
  },
  {
    nombre: 'Miguel',
    apellidos: 'Díaz Moreno',
    email: 'miguel.diaz@ejemplo.es',
    tipo_entrada: 'General',
    codigo_unico: '',
    ha_entrado: '',
    hora_entrada: '',
  },
];

const outPath = path.resolve(process.cwd(), 'asistentes_ejemplo.xlsx');
const buffer = await buildExcelBuffer(sampleAttendees);
fs.writeFileSync(outPath, buffer);
console.log(`Archivo Excel de ejemplo creado en: ${outPath}`);
