import ExcelJS from 'exceljs';

export const EXCEL_COLUMNS = [
  'Nombre',
  'Apellidos',
  'Email',
  'Tipo_Entrada',
  'Codigo_Unico',
  'Ha_Entrado',
  'Hora_Entrada',
];

function normalizeHeaderKey(value) {
  return String(value ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '_')
    .toLowerCase();
}

function cellValueToString(val, isTimeColumn = false) {
  if (val === null || val === undefined) return '';

  if (val instanceof Date) {
    if (isTimeColumn) {
      const hh = String(val.getUTCHours()).padStart(2, '0');
      const mm = String(val.getUTCMinutes()).padStart(2, '0');
      const ss = String(val.getUTCSeconds()).padStart(2, '0');
      return `${hh}:${mm}:${ss}`;
    }
    return val.toISOString();
  }

  if (typeof val === 'object') {
    if (Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text || '').join('').trim();
    }
    if (typeof val.text === 'string') {
      return val.text.trim();
    }
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return cellValueToString(val.result, isTimeColumn);
    }
    return String(val).trim();
  }

  return String(val).trim();
}

export async function parseExcelBuffer(buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new Error('El archivo Excel no contiene ninguna hoja de cálculo.');
  }

  const headerRow = worksheet.getRow(1);
  const columnMap = new Map();

  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const normalized = normalizeHeaderKey(cellValueToString(cell.value));
    if (normalized) {
      columnMap.set(normalized, colNumber);
    }
  });

  const requiredMap = {
    nombre: 'Nombre',
    apellidos: 'Apellidos',
    email: 'Email',
    tipo_entrada: 'Tipo_Entrada',
    codigo_unico: 'Codigo_Unico',
    ha_entrado: 'Ha_Entrado',
    hora_entrada: 'Hora_Entrada',
  };

  const missingColumns = [];
  for (const [normKey, displayName] of Object.entries(requiredMap)) {
    if (!columnMap.has(normKey)) {
      missingColumns.push(displayName);
    }
  }

  if (missingColumns.length > 0) {
    throw new Error(
      `Faltan columnas obligatorias en el Excel: ${missingColumns.join(', ')}. ` +
        `Columnas requeridas: ${EXCEL_COLUMNS.join(', ')}.`
    );
  }

  const dniCol = columnMap.get('dni') || columnMap.get('documento') || null;
  const telCol = columnMap.get('telefono') || columnMap.get('movil') || null;
  const tagsCol = columnMap.get('etiquetas') || columnMap.get('tags') || null;
  const qtyCol =
    columnMap.get('cantidad') ||
    columnMap.get('entradas') ||
    columnMap.get('num_entradas') ||
    columnMap.get('numero_entradas') ||
    null;

  const rows = [];
  for (let rowIndex = 2; rowIndex <= worksheet.rowCount; rowIndex++) {
    const row = worksheet.getRow(rowIndex);

    const nombre = cellValueToString(row.getCell(columnMap.get('nombre')).value);
    const apellidos = cellValueToString(row.getCell(columnMap.get('apellidos')).value);
    const email = cellValueToString(row.getCell(columnMap.get('email')).value);
    const tipo_entrada = cellValueToString(row.getCell(columnMap.get('tipo_entrada')).value);
    const codigo_unico = cellValueToString(row.getCell(columnMap.get('codigo_unico')).value);
    const ha_entrado = cellValueToString(row.getCell(columnMap.get('ha_entrado')).value);
    const hora_entrada = cellValueToString(
      row.getCell(columnMap.get('hora_entrada')).value,
      true
    );
    const dni = dniCol ? cellValueToString(row.getCell(dniCol).value) : '';
    const telefono = telCol ? cellValueToString(row.getCell(telCol).value) : '';
    const etiquetas = tagsCol ? cellValueToString(row.getCell(tagsCol).value) : '';
    const rawQty = qtyCol ? cellValueToString(row.getCell(qtyCol).value) : '';
    const parsedQty = Number.parseInt(rawQty, 10);
    const cantidad =
      Number.isFinite(parsedQty) && parsedQty >= 1 ? Math.min(200, parsedQty) : 1;

    if (!nombre && !apellidos && !email && !tipo_entrada && !codigo_unico) {
      continue;
    }

    for (let copyIdx = 0; copyIdx < cantidad; copyIdx++) {
      const resolvedCode =
        cantidad === 1
          ? codigo_unico
          : codigo_unico
            ? `${codigo_unico}-${copyIdx + 1}`
            : '';

      rows.push({
        nombre,
        apellidos,
        email,
        dni,
        telefono,
        tipo_entrada,
        etiquetas,
        codigo_unico: resolvedCode,
        ha_entrado: copyIdx === 0 ? ha_entrado : 'NO',
        hora_entrada: copyIdx === 0 ? hora_entrada : '',
      });
    }
  }

  if (rows.length === 0) {
    throw new Error('El archivo Excel no contiene filas de asistentes.');
  }

  return rows;
}

/** Neutraliza inyección de fórmulas en Excel (OWASP CSV/Excel Injection) */
export function sanitizeExcelCellValue(value) {
  const str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

export async function buildExcelBuffer(attendees) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Control de Acceso QR';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Asistentes');

  sheet.columns = [
    { header: 'Nombre', key: 'nombre', width: 20 },
    { header: 'Apellidos', key: 'apellidos', width: 24 },
    { header: 'Email', key: 'email', width: 28 },
    { header: 'Tipo_Entrada', key: 'tipo_entrada', width: 18 },
    { header: 'Codigo_Unico', key: 'codigo_unico', width: 18 },
    { header: 'Ha_Entrado', key: 'ha_entrado', width: 14 },
    { header: 'Hora_Entrada', key: 'hora_entrada', width: 16 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF003DA5' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
  headerRow.height = 24;

  for (const a of attendees) {
    const addedRow = sheet.addRow({
      nombre: sanitizeExcelCellValue(a.nombre),
      apellidos: sanitizeExcelCellValue(a.apellidos),
      email: sanitizeExcelCellValue(a.email),
      tipo_entrada: sanitizeExcelCellValue(a.tipo_entrada),
      codigo_unico: sanitizeExcelCellValue(a.codigo_unico),
      ha_entrado: a.ha_entrado,
      hora_entrada: sanitizeExcelCellValue(a.hora_entrada),
    });

    const statusCell = addedRow.getCell('ha_entrado');
    statusCell.alignment = { horizontal: 'center' };
    if (a.ha_entrado === 'SÍ') {
      statusCell.font = { bold: true, color: { argb: 'FF16A34A' } };
    } else {
      statusCell.font = { color: { argb: 'FF526480' } };
    }
  }

  sheet.autoFilter = 'A1:G1';

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function buildTemplateBuffer() {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Control de Acceso QR';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Asistentes');

  sheet.columns = [
    { header: 'Nombre', key: 'nombre', width: 20 },
    { header: 'Apellidos', key: 'apellidos', width: 24 },
    { header: 'Email', key: 'email', width: 28 },
    { header: 'Tipo_Entrada', key: 'tipo_entrada', width: 18 },
    { header: 'Cantidad', key: 'cantidad', width: 12 },
    { header: 'Codigo_Unico', key: 'codigo_unico', width: 18 },
    { header: 'Ha_Entrado', key: 'ha_entrado', width: 14 },
    { header: 'Hora_Entrada', key: 'hora_entrada', width: 16 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF003DA5' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
  headerRow.height = 24;

  const sampleRows = [
    {
      nombre: 'Laura',
      apellidos: 'Martínez Gómez',
      email: 'laura.martinez@ejemplo.es',
      tipo_entrada: 'Familia',
      cantidad: 3,
      codigo_unico: '',
      ha_entrado: '',
      hora_entrada: '',
    },
    {
      nombre: 'Carlos',
      apellidos: 'Rodríguez Silva',
      email: 'carlos.rodriguez@ejemplo.es',
      tipo_entrada: 'Personal',
      cantidad: 1,
      codigo_unico: 'EVT-DEMO01',
      ha_entrado: 'NO',
      hora_entrada: '',
    },
    {
      nombre: 'Elena',
      apellidos: 'Fernández López',
      email: 'elena.fernandez@ejemplo.es',
      tipo_entrada: 'VIP',
      cantidad: 2,
      codigo_unico: '',
      ha_entrado: '',
      hora_entrada: '',
    },
  ];

  for (const row of sampleRows) {
    const added = sheet.addRow(row);
    added.getCell('cantidad').alignment = { horizontal: 'center' };
    added.getCell('ha_entrado').alignment = { horizontal: 'center' };
  }

  sheet.autoFilter = 'A1:H1';

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
