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

export async function buildMasterUsersTemplateBuffer({ allowManagers = true } = {}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Control de Acceso QR';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Usuarios');
  if (allowManagers) {
    sheet.columns = [
      { header: 'Usuario_o_Email', key: 'identifier', width: 30 },
      { header: 'Contrasena', key: 'password', width: 20 },
      { header: 'Tipo', key: 'tipo', width: 16 },
      { header: 'Nombre', key: 'nombre', width: 24 },
      { header: 'Email_Contacto', key: 'email_contacto', width: 28 },
      { header: 'Limite_Eventos', key: 'limite_eventos', width: 16 },
      { header: 'Caducidad', key: 'caducidad', width: 16 },
    ];
  } else {
    sheet.columns = [
      { header: 'Email', key: 'identifier', width: 32 },
      { header: 'Contrasena', key: 'password', width: 22 },
      { header: 'Nombre', key: 'nombre', width: 28 },
    ];
  }

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF003DA5' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
  headerRow.height = 24;

  if (allowManagers) {
    const samples = [
      {
        identifier: 'ana.garcia@ejemplo.es',
        password: 'ClaveUser2026',
        tipo: 'Usuario',
        nombre: 'Ana García',
        email_contacto: '',
        limite_eventos: '',
        caducidad: '',
      },
      {
        identifier: 'carlos.lopez@ejemplo.es',
        password: '',
        tipo: 'Usuario',
        nombre: 'Carlos López',
        email_contacto: '',
        limite_eventos: '',
        caducidad: '',
      },
      {
        identifier: 'sala_central',
        password: 'ClaveOrg2026',
        tipo: 'Organizador',
        nombre: 'Sala Central SL',
        email_contacto: 'ana.garcia@ejemplo.es',
        limite_eventos: 5,
        caducidad: '2027-12-31',
      },
    ];

    for (const row of samples) {
      const added = sheet.addRow(row);
      added.getCell('tipo').alignment = { horizontal: 'center' };
      added.getCell('limite_eventos').alignment = { horizontal: 'center' };
    }
    sheet.autoFilter = 'A1:G1';
  } else {
    const samples = [
      {
        identifier: 'ana.garcia@ejemplo.es',
        password: 'ClaveUser2026',
        nombre: 'Ana García',
      },
      {
        identifier: 'carlos.lopez@ejemplo.es',
        password: '',
        nombre: 'Carlos López',
      },
    ];
    for (const row of samples) {
      sheet.addRow(row);
    }
    sheet.autoFilter = 'A1:C1';
  }

  const guide = workbook.addWorksheet('Instrucciones');
  guide.columns = [
    { header: 'Columna', key: 'col', width: 22 },
    { header: 'Descripción', key: 'desc', width: 78 },
  ];
  guide.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  guide.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF003DA5' } };

  if (allowManagers) {
    guide.addRows([
      {
        col: 'Usuario_o_Email *',
        desc: 'Obligatorio. Correo electrónico si es Usuario asistente, o nombre de usuario (3-32 caracteres) si es Organizador.',
      },
      {
        col: 'Contrasena',
        desc: 'Mínimo 6 caracteres. Si se deja vacía, la app generará una contraseña segura automáticamente y te la mostrará al subir el Excel.',
      },
      {
        col: 'Tipo',
        desc: 'Opcional: escribe "Usuario" (asistente) u "Organizador" (gestor de puertas). Si se deja vacío, cualquier correo con @ se crea como Usuario y cualquier texto sin @ como Organizador.',
      },
      {
        col: 'Nombre',
        desc: 'Opcional. Nombre visible de la persona (Usuario) o nombre/empresa (Organizador).',
      },
      {
        col: 'Email_Contacto',
        desc: 'Opcional (solo Organizador). Si coincide con el correo de un Usuario asistente, al iniciar sesión la app le preguntará si quiere entrar como Organizador o como Usuario.',
      },
      {
        col: 'Limite_Eventos',
        desc: 'Opcional (solo Organizador). Número máximo de eventos permitidos (0 o vacío = ilimitado).',
      },
      {
        col: 'Caducidad',
        desc: 'Opcional (solo Organizador). Fecha límite de acceso en formato AAAA-MM-DD (ej. 2027-12-31).',
      },
    ]);
  } else {
    guide.addRows([
      {
        col: 'Email *',
        desc: 'Obligatorio. Correo electrónico del asistente (se creará una cuenta completa ya verificada lista para entrar en "Mis Entradas").',
      },
      {
        col: 'Contrasena',
        desc: 'Opcional (mínimo 6 caracteres). Si se deja vacía, la aplicación creará una contraseña segura automáticamente y te la mostrará al subir el archivo.',
      },
      {
        col: 'Nombre',
        desc: 'Opcional. Nombre visible del asistente en su portal personal de entradas.',
      },
    ]);
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function parseMasterUsersExcelBuffer(buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new Error('El archivo Excel no contiene ninguna hoja de cálculo.');
  }

  const headerRow = worksheet.getRow(1);
  const columnMap = new Map();
  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const norm = normalizeHeaderKey(cellValueToString(cell.value));
    if (norm) columnMap.set(norm, colNumber);
  });

  const idCol =
    columnMap.get('usuario_o_email') ||
    columnMap.get('usuario') ||
    columnMap.get('email') ||
    columnMap.get('correo') ||
    columnMap.get('username') ||
    null;

  if (!idCol) {
    throw new Error(
      'Falta la columna obligatoria "Usuario_o_Email" (o "Usuario" / "Email") en la primera fila.'
    );
  }

  const passCol =
    columnMap.get('contrasena') ||
    columnMap.get('password') ||
    columnMap.get('clave') ||
    columnMap.get('pass') ||
    null;
  const tipoCol =
    columnMap.get('tipo') ||
    columnMap.get('rol') ||
    columnMap.get('cuenta') ||
    columnMap.get('role') ||
    null;
  const nombreCol =
    columnMap.get('nombre') ||
    columnMap.get('organizacion') ||
    columnMap.get('display_name') ||
    null;
  const contactEmailCol =
    columnMap.get('email_contacto') || columnMap.get('correo_contacto') || null;
  const maxEventsCol =
    columnMap.get('limite_eventos') ||
    columnMap.get('max_events') ||
    columnMap.get('limite') ||
    null;
  const expiresCol =
    columnMap.get('caducidad') ||
    columnMap.get('expires_at') ||
    columnMap.get('fecha_caducidad') ||
    null;

  const rows = [];
  for (let rowIndex = 2; rowIndex <= worksheet.rowCount; rowIndex++) {
    const row = worksheet.getRow(rowIndex);
    const identifier = cellValueToString(row.getCell(idCol).value);
    const password = passCol ? cellValueToString(row.getCell(passCol).value) : '';
    const tipo = tipoCol ? cellValueToString(row.getCell(tipoCol).value) : '';
    const nombre = nombreCol ? cellValueToString(row.getCell(nombreCol).value) : '';
    const email_contacto = contactEmailCol
      ? cellValueToString(row.getCell(contactEmailCol).value)
      : '';
    const limite_eventos = maxEventsCol
      ? cellValueToString(row.getCell(maxEventsCol).value)
      : '';
    let caducidad = '';
    if (expiresCol) {
      const rawExp = row.getCell(expiresCol).value;
      if (rawExp instanceof Date) {
        caducidad = rawExp.toISOString().slice(0, 10);
      } else {
        caducidad = cellValueToString(rawExp);
      }
    }

    if (!identifier && !password && !nombre) continue;

    rows.push({
      rowNumber: rowIndex,
      identifier,
      password,
      tipo,
      nombre,
      email_contacto,
      limite_eventos,
      caducidad,
    });
  }

  if (rows.length === 0) {
    throw new Error('El archivo Excel no contiene filas de usuarios para importar.');
  }

  return rows;
}

function styleReportHeader(sheet) {
  const row = sheet.getRow(1);
  row.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF003DA5' } };
  row.alignment = { vertical: 'middle', horizontal: 'left' };
  row.height = 24;
}

function appendTimelineSheet(workbook, sheetName, items) {
  const sheet = workbook.addWorksheet(sheetName);
  sheet.columns = [
    { header: 'Fecha_UTC', key: 'created_at', width: 22 },
    { header: 'Nivel', key: 'level', width: 10 },
    { header: 'Categoría', key: 'category', width: 16 },
    { header: 'Acción', key: 'action', width: 28 },
    { header: 'Actor', key: 'actor', width: 24 },
    { header: 'Descripción', key: 'summary', width: 64 },
    { header: 'Detalles', key: 'details', width: 44 },
  ];
  styleReportHeader(sheet);

  for (const item of items) {
    const detailsText =
      item.metadata && Object.keys(item.metadata).length > 0
        ? JSON.stringify(item.metadata)
        : '';
    sheet.addRow({
      created_at: sanitizeExcelCellValue(item.created_at),
      level: sanitizeExcelCellValue(item.level),
      category: sanitizeExcelCellValue(item.category),
      action: sanitizeExcelCellValue(item.action),
      actor: sanitizeExcelCellValue(
        item.actor_identifier
          ? `${item.actor_role} (${item.actor_identifier})`
          : item.actor_role
      ),
      summary: sanitizeExcelCellValue(item.summary),
      details: sanitizeExcelCellValue(detailsText),
    });
  }
  sheet.autoFilter = 'A1:G1';
}

export async function buildManagerReportExcelBuffer(report) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Control de Acceso QR';
  workbook.created = new Date();

  const summarySheet = workbook.addWorksheet('Resumen');
  summarySheet.columns = [
    { header: 'Campo', key: 'field', width: 32 },
    { header: 'Valor', key: 'value', width: 52 },
  ];
  styleReportHeader(summarySheet);

  const s = report.subject;
  const c = report.summary;
  summarySheet.addRows([
    { field: 'Tipo de reporte', value: 'Actividad de Organizador (sin contraseñas)' },
    { field: 'Generado en (UTC)', value: report.generatedAt },
    { field: 'Usuario', value: sanitizeExcelCellValue(`@${s.username}`) },
    { field: 'Nombre / Organización', value: sanitizeExcelCellValue(s.display_name || '—') },
    { field: 'Correo de contacto', value: sanitizeExcelCellValue(s.email || '—') },
    {
      field: 'Estado actual',
      value: !s.active ? 'Desactivado / Suspendido' : s.is_expired ? 'Caducado' : 'Activo',
    },
    { field: 'Límite de eventos', value: s.max_events > 0 ? String(s.max_events) : 'Ilimitado' },
    { field: 'Fecha de caducidad', value: s.expires_at || 'Sin caducidad' },
    { field: 'Fecha de alta', value: s.created_at },
    { field: 'Eventos actuales', value: String(c.eventsCount) },
    { field: 'Total entradas en sus eventos', value: String(c.totalAttendeesAcrossEvents) },
    { field: 'Total accesos validados', value: String(c.totalEnteredAcrossEvents) },
    { field: 'Usuarios creados por Excel', value: String(c.bulkUsersCreatedCount) },
    { field: 'Total movimientos registrados', value: String(c.totalActivities) },
    { field: 'Cambios hechos por el administrador', value: String(c.adminChangesCount) },
    { field: 'Errores registrados en la app', value: String(c.errorsCount) },
  ]);

  appendTimelineSheet(workbook, 'Movimientos', report.timeline);
  appendTimelineSheet(workbook, 'Cambios_Admin', report.adminChanges);
  appendTimelineSheet(workbook, 'Errores_App', report.errors);

  const eventsSheet = workbook.addWorksheet('Eventos');
  eventsSheet.columns = [
    { header: 'Título', key: 'titulo', width: 32 },
    { header: 'Slug', key: 'slug', width: 24 },
    { header: 'Fecha', key: 'fecha', width: 20 },
    { header: 'Ubicación', key: 'ubicacion', width: 28 },
    { header: 'Formato', key: 'code_format', width: 14 },
    { header: 'Entradas', key: 'total_attendees', width: 12 },
    { header: 'Han entrado', key: 'entered_count', width: 14 },
    { header: 'Anuladas', key: 'revoked_count', width: 12 },
    { header: 'Creado en', key: 'created_at', width: 22 },
  ];
  styleReportHeader(eventsSheet);
  for (const ev of report.events) {
    eventsSheet.addRow({
      titulo: sanitizeExcelCellValue(ev.titulo),
      slug: sanitizeExcelCellValue(ev.slug),
      fecha: sanitizeExcelCellValue(ev.fecha || ev.event_date),
      ubicacion: sanitizeExcelCellValue(ev.ubicacion),
      code_format: ev.code_format === 'barcode' ? 'Código de barras' : 'Código QR',
      total_attendees: ev.total_attendees,
      entered_count: ev.entered_count,
      revoked_count: ev.revoked_count,
      created_at: sanitizeExcelCellValue(ev.created_at),
    });
  }
  eventsSheet.autoFilter = 'A1:I1';

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function buildUserReportExcelBuffer(report) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Control de Acceso QR';
  workbook.created = new Date();

  const summarySheet = workbook.addWorksheet('Resumen');
  summarySheet.columns = [
    { header: 'Campo', key: 'field', width: 34 },
    { header: 'Valor', key: 'value', width: 52 },
  ];
  styleReportHeader(summarySheet);

  const s = report.subject;
  const c = report.summary;
  summarySheet.addRows([
    { field: 'Tipo de reporte', value: 'Actividad de Usuario Asistente (sin contraseñas)' },
    { field: 'Generado en (UTC)', value: report.generatedAt },
    { field: 'Correo electrónico', value: sanitizeExcelCellValue(s.email) },
    { field: 'Nombre visible', value: sanitizeExcelCellValue(s.display_name || '—') },
    { field: 'Correo verificado', value: s.email_verified ? 'SÍ' : 'NO' },
    { field: 'Fecha de registro', value: sanitizeExcelCellValue(s.created_at) },
    { field: 'Consentimiento RGPD aceptado', value: sanitizeExcelCellValue(s.privacy_accepted_at || '—') },
    { field: 'Versión textos legales', value: sanitizeExcelCellValue(s.consent_version || '—') },
    { field: 'Total entradas asociadas', value: String(c.totalTickets) },
    { field: 'Entradas activas', value: String(c.activeTickets) },
    { field: 'Entradas usadas', value: String(c.usedTickets) },
    { field: 'Entradas expiradas', value: String(c.expiredTickets) },
    { field: 'Entradas anuladas', value: String(c.revokedTickets) },
    { field: 'Escaneos en puerta registrados', value: String(c.doorScansCount) },
    { field: 'Cambios hechos por el administrador', value: String(c.adminChangesCount) },
    { field: 'Errores registrados en la app', value: String(c.errorsCount) },
  ]);

  const ticketsSheet = workbook.addWorksheet('Entradas');
  ticketsSheet.columns = [
    { header: 'Evento', key: 'event_titulo', width: 30 },
    { header: 'Fecha', key: 'event_fecha', width: 18 },
    { header: 'Organizador', key: 'organizer_username', width: 18 },
    { header: 'Titular', key: 'nombre', width: 24 },
    { header: 'Modalidad', key: 'tipo_entrada', width: 16 },
    { header: 'Código', key: 'codigo_unico', width: 16 },
    { header: 'Estado', key: 'lifecycle_status', width: 14 },
    { header: 'Hora entrada', key: 'hora_entrada', width: 14 },
  ];
  styleReportHeader(ticketsSheet);
  for (const t of report.tickets) {
    ticketsSheet.addRow({
      event_titulo: sanitizeExcelCellValue(t.event_titulo),
      event_fecha: sanitizeExcelCellValue(t.event_fecha),
      organizer_username: sanitizeExcelCellValue(t.organizer_username ? `@${t.organizer_username}` : ''),
      nombre: sanitizeExcelCellValue(t.nombre),
      tipo_entrada: sanitizeExcelCellValue(t.tipo_entrada),
      codigo_unico: sanitizeExcelCellValue(t.codigo_unico),
      lifecycle_status: sanitizeExcelCellValue(t.lifecycle_status),
      hora_entrada: sanitizeExcelCellValue(t.hora_entrada || ''),
    });
  }
  ticketsSheet.autoFilter = 'A1:H1';

  appendTimelineSheet(workbook, 'Movimientos', report.timeline);
  appendTimelineSheet(workbook, 'Cambios_Admin', report.adminChanges);
  appendTimelineSheet(workbook, 'Errores_App', report.errors);

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
