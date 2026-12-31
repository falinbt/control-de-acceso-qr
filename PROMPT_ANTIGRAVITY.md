# 🚀 Prompt Maestro para crear "Control de Acceso QR y Códigos de Barras" en Antigravity

Copia y pega todo el bloque siguiente en una conversación nueva de **Antigravity**. El asistente te hará primero unas **preguntas reglamentarias de personalización y funcionalidad** antes de empezar a programar, para adaptar la aplicación 100 % a tu gusto manteniendo todas las pantallas, funciones y calidad profesional.

---

```text
Actúa como un arquitecto de software e ingeniero full-stack senior especializado en aplicaciones web de control de accesos y ticketing con códigos QR y códigos de barras.

Quiero que crees una aplicación web completa, moderna, responsiva y profesional de gestión y control de acceso a eventos con entradas en Código QR y Código de barras (inspirada en "Control de Acceso QR").

====================================================================
REGLA OBLIGATORIA ANTES DE EMPEZAR (PREGUNTAS REGLAMENTARIAS)
====================================================================
ANTES de crear archivos o escribir una sola línea de código, DETENTE y hazme obligatoriamente el siguiente cuestionario de personalización y funcionalidad (de forma clara y ordenada, ofreciéndome los valores recomendados por defecto para que pueda aceptar rápido lo que quiera). NO empieces a programar hasta recibir mis respuestas.

### BLOQUE A — Identidad visual y marca
1. **Nombre de la aplicación:** ¿Cómo quieres que se llame tu plataforma? *(Recomendado: "Control de Acceso QR")*
2. **Idioma principal:** ¿Español u otro idioma? *(Recomendado: Español)*
3. **Paleta de colores y modo oscuro:** ¿Quieres mantener la estética corporativa minimalista en **azul institucional (`#003DA5`) y blanco** con **Modo Oscuro (`#0A0F1A` / `#121A2B`)** y selector Claro/Oscuro/Automático, o prefieres otros colores de marca?
4. **Logo:** ¿Vas a subir tu propio logo inicial o genero/uso uno minimalista por defecto? ¿Quieres permitir además **marca blanca** (que el administrador y cada organizador puedan subir su propio logo para la web, las entradas y el centro del QR)? *(Recomendado: Sí)*

### BLOQUE B — Entorno, base de datos y acceso inicial
5. **Dónde la vas a usar:**
   - Opción 1 *(Recomendada)*: Lista para publicar gratis en internet con **Turso (libSQL)** + **Vercel** (y también ejecutable en local por Wi-Fi con HTTPS).
   - Opción 2: 100 % local en tu ordenador con **SQLite** local sin servicios externos.
6. **Credenciales iniciales del Administrador principal:** ¿Qué usuario y contraseña iniciales deseas configurar (en tus variables de entorno, modificables después desde el panel)?
7. **Correo de contacto / solicitudes / privacidad:** ¿Qué email quieres mostrar para recibir solicitudes de nuevos organizadores y para los textos legales? *(Ej. tu correo de organización o dejar un marcador editable).*

### BLOQUE C — Formatos de entrada, escáner y puerta
8. **Formatos de código:** ¿Quieres poder elegir al crear cada evento entre **Código QR** (compacto, lectura ultrarrápida y con logo) y **Código de barras (Code 128)** compatible con **pistolas lectoras USB/Bluetooth**? *(Recomendado: Sí, ambos)*
9. **Tipos de entrada predeterminados:** ¿Cuáles quieres que vengan por defecto? *(Recomendado: `Familia`, `Personal`, `VIP`, `Menor de edad`, `Con consumición`, `Prensa`, más la opción de que cada organizador cree sus propias etiquetas permanentes y escriba "Otro").*
10. **Funciones avanzadas en puerta:** Confirma cuáles quieres activar *(Recomendado: todas)*:
    - Escaneo sin internet (caché offline cifrada con sincronización automática).
    - Selector de múltiples cámaras (trasera, frontal y cámaras USB conectadas al ordenador) + linterna.
    - Modo pistola USB/Bluetooth con auto-foco permanente + entrada de código manual + búsqueda manual por nombre/correo/DNI.
    - Modo ráfaga (escaneo continuo sin cerrar alertas), modo consulta (ver datos sin quemar la entrada) y control anti-passback configurable.
    - Feedback sonoro y vibración claramente diferenciados (acceso válido, duplicado con hora exacta y "hace X minutos", e inválido/anulado).

### BLOQUE D — Roles, usuarios y gestión avanzada
11. **Roles y portal de asistentes:** Confirma si quieres incluir *(Recomendado: todo)*:
    - **Pantalla de acceso unificada** (un solo login para asistentes, organizadores y admin, más pestaña de código corto de evento para personal de puerta; si alguien tiene cuenta de organizador y de asistente a la vez, la app le pregunta cómo desea entrar).
    - **Portal completo de Asistentes ("Mis Entradas"):** ver entradas próximas/hoy/caducadas, tarjeta destacada de próximo evento, buscador y filtros, pase ampliado a pantalla completa sobre blanco puro con Wake Lock y flechas Anterior/Siguiente para varias entradas seguidas, descarga PNG, copiar código, añadir al calendario (`.ics`), enlace a Google Maps ("Cómo llegar"), compartir, perfil editable y cambio de contraseña.
    - **Multi-organizador:** el admin puede crear, editar (usuario, límite de eventos, caducidad), pausar/revocar cuentas de organizadores (mostrándoles un error genérico que les indique contactar con el administrador, nunca la palabra "revocada") y reasignar eventos.
    - **Alta masiva por Excel:** plantilla para importar invitados con columna `Cantidad` (crear varias entradas con códigos distintos a nombre de la misma persona de 1 sola tirada) + plantilla de usuarios completos para que tanto el admin como los organizadores puedan crear cuentas de usuarios masivamente.
    - **Modo Standby (Mantenimiento):** botón exclusivo del admin para pausar temporalmente funciones concretas de la web con mensaje personalizado y lista de usuarios/organizadores exentos (sin bloquear nunca al admin).

### BLOQUE E — Antifraude, correo y cumplimiento legal
12. **Reglas antifraude:** ¿Quieres incluir lista negra (email, teléfono, DNI), anulación de entradas en 1 clic, restricciones por franja horaria y mitigación contra capturas de pantalla en el pase digital? *(Recomendado: Sí)*
13. **Recuperación de contraseñas y correos:** ¿Prefieres gestión directa de contraseñas en pantalla por el admin (sin depender de servidor de correo), envío por Gmail SMTP, o ambos? *(Recomendado: Ambos, con modo directo sin correo como principal).*
14. **Cumplimiento legal (RGPD / LOPDGDD España-UE):** ¿La vas a publicar para usuarios en España/UE y necesitas páginas legales públicas (Privacidad, Términos, Cookies, Aviso Legal), casillas de consentimiento desmarcadas por defecto, confirmación de edad mínima 14+, exportación de datos JSON y borrado definitivo de cuenta? *(Recomendado: Sí)*

====================================================================
ESPECIFICACIÓN TÉCNICA Y DE INTERFACES A IMPLEMENTAR (TRAS MIS RESPUESTAS)
====================================================================
Una vez responda a las preguntas anteriores, construye la aplicación siguiendo estas especificaciones (adaptando lo que yo haya personalizado):

### 1. Stack técnico y arquitectura
- **Frontend:** React + TypeScript + Vite + Tailwind CSS + `lucide-react`.
- **Backend:** Node.js + Express (compatible con ejecución local HTTP/HTTPS por Wi-Fi en `0.0.0.0` y con despliegue serverless en Vercel mediante `api/index.js`).
- **Base de datos:** Turso (`@libsql/client`) con creación automática de esquema y migraciones seguras (`CREATE TABLE IF NOT EXISTS` + columnas incrementales), o SQLite si elegí modo solo local.
- **Procesamiento en memoria:** Todas las lecturas/generaciones de Excel (`exceljs`), imágenes PNG de entradas completas, códigos QR (`qrcode`), códigos de barras (`jsbarcode` Code 128) y archivos `.zip` (`jszip`) deben procesarse en memoria (`Buffer`) sin archivos temporales en disco.
- **Seguridad:** Sesiones firmadas en cookies `HttpOnly; SameSite=Lax`, hashing seguro de contraseñas (`scrypt`), protección contra fórmulas maliciosas en Excel, cabeceras HTTP de seguridad, rate limiting, control estricto anti-IDOR y firma criptográfica en los códigos QR.

### 2. Identidad visual y sistema de tema
- **Modo Claro:** Fondo `#FFFFFF`, superficies `#F7F9FC`, azul primario `#003DA5` (hover `#002B75`), azul suave `#EAF1FB`, bordes `#DCE4F2`, texto principal `#0B1F44`, texto secundario `#526480`.
- **Modo Oscuro:** Fondo `#0A0F1A`, superficies `#121A2B`, azul marca `#003DA5`, acento legible `#2E6BE6`, bordes `#1E2B45`, texto principal `#FFFFFF`, texto secundario `#CBD5E1`.
- **Logo adaptable:** Transparente/limpio (azul en modo claro, blanco en modo oscuro), sin caja de fondo innecesaria; en códigos QR siempre sobre fondo blanco puro `#FFFFFF` con corrección **Nivel H (30%)**, logo central ≤ 18% y *quiet zone* generosa.
- **Colores semánticos exclusivos del control de accesos:** Verde `#16A34A` (válida), Rojo `#DC2626` (inválida / anulada / bloqueada) y Ámbar `#D97706` (duplicada / aviso / fuera de horario).

### 3. Interfaces obligatorias y flujo completo

#### A. Pantalla de Acceso Unificada (`LoginScreen`)
- Un único formulario principal para correo/usuario + contraseña (detecta automáticamente si es Administrador principal, Organizador o Usuario asistente).
- Si unas credenciales coinciden con una cuenta de Organizador/Admin y también con una cuenta de Usuario asistente, mostrar un selector limpio: **"¿Cómo quieres acceder ahora?"**.
- Pestaña secundaria **"Código de evento"** para entrar directamente a un único evento con su contraseña de puerta.
- Botón **"¿Has olvidado tu contraseña?"** (informa de acudir al administrador/organizador del evento para restablecerla).
- Enlace de registro para asistentes (con casillas de consentimiento desmarcadas por defecto y confirmación de edad 14+) y pantalla de solicitud de acceso para nuevos organizadores indicando el correo de contacto.
- **Regla de discreción:** Si una cuenta de organizador ha sido revocada/desactivada, nunca mostrar la palabra "revocada"; mostrar únicamente un error genérico: *"Se ha producido un error al iniciar sesión. Por favor, comunícate con el administrador."*

#### B. Menú Principal de Eventos y Panel de Control (`EventsMenu`)
- Listado de eventos en tarjetas limpias con fecha, lugar, formato (QR / Código de barras), contador de accesos, enlace directo, contraseña de puerta copiable y botón de entrada.
- Formulario de creación de evento: título, fecha, ubicación, contraseña de puerta, minutos anti-passback y **selector de formato (`Código QR` o `Código de barras Code 128`)**.
- **Personalización de marca** (subir logo propio con vista previa en barra + QR y botón restaurar) y **gestor de etiquetas permanentes propias**.
- **Alta masiva de usuarios por Excel:**
  - Disponible tanto para **Admin** (Plantilla Maestra para `Usuario` y `Organizador`, con opción de actualizar contraseñas existentes) como para **Organizadores** (Plantilla de usuarios asistentes: `Email`, `Contrasena`, `Nombre`, creando cuentas completas ya verificadas sin permitir crear organizadores ni pisar contraseñas de usuarios ya existentes).
  - Muestra tabla de credenciales generadas (incluyendo claves automáticas si se dejaron vacías) y botón para copiarlas en 1 clic.
- **Secciones exclusivas del Administrador principal:**
  - Cambiar su propio usuario y contraseña.
  - Gestión de Organizadores: crear, editar usuario/límite de eventos/caducidad sin eliminar, revocar/reactivar al instante (`token_version`), restablecer clave y botón **"Copiar mensaje de bienvenida"**.
  - Reasignar el propietario de cualquier evento.
  - Directorio buscable de usuarios asistentes: verificar cuentas en 1 clic y **regenerar contraseñas directamente en pantalla** sin enviar correos (más opción opcional de enlace/correo SMTP).
  - **Reportes de actividad (para organizadores y usuarios básicos):** visor y exportación en **Excel (.xlsx)** de todos sus movimientos (eventos creados, usuarios creados por Excel **sin contraseñas**, entradas, escaneos en puerta, **errores devueltos por la app** y **todos los cambios realizados por el administrador** sobre su cuenta).
  - **Modo Standby (Pausa temporal):** activar/desactivar mantenimiento con mensaje personalizado, interruptores independientes por módulo (portal usuarios, registro, panel organizadores, escáner, impresión, restablecimientos) y lista de usuarios/organizadores excluidos del bloqueo (el admin principal nunca se bloquea).

#### C. Interior del Evento (3 pestañas principales + botón "Cambiar de evento" con confirmación)
1. **Pestaña "Gestión y Excel":**
   - Subida de Excel `.xlsx` con columnas `Nombre, Apellidos, Email, Tipo_Entrada, Codigo_Unico, Ha_Entrado, Hora_Entrada` + columna opcional `Cantidad` (para generar varias entradas con códigos distintos para una misma persona de golpe), descarga de plantilla oficial y exportación del Excel actualizado.
   - Formulario manual para añadir asistentes al vuelo con selector de tipo de entrada (predeterminados + etiquetas propias + "Otro") y campo **Nº de entradas (códigos distintos)** (`1` a `200` con botones rápidos `1..5`).
   - Contadores en tiempo real (Total, Han entrado, Pendientes), buscador, filtros por estado, tabla interactiva con cambio manual `SÍ/NO`, anulación/restauración en 1 clic, gestión de **Lista Negra** (email/teléfono/DNI) y **Restricciones por franja horaria** por tipo de entrada, y botón de limpiar lista con confirmación.
2. **Pestaña "Entradas para Imprimir":**
   - Formulario para ajustar título, fecha, ubicación, formato (QR / Código de barras) y logo del evento.
   - Vista optimizada A4 (`@media print`) con tarjetas recortables (líneas discontinuas), QR compacto de alta legibilidad (`Q2` / Nivel H, mínimo 3x3 cm) o código de barras Code 128, texto del código único y organizador.
   - Botón **"Imprimir / Guardar en PDF"** (oculta menús y botones) y botón **"Descargar todas las entradas (.zip)"** generando una imagen PNG de la **entrada completa** (no solo el código) por cada asistente.
3. **Pestaña "Lector de Acceso (Escáner)":**
   - Recuadro superior destacado de **Lector de pistola USB/Bluetooth o código manual** con interruptor **Auto-foco pistola ON/OFF** (activado por defecto en eventos de código de barras).
   - Escáner de cámara optimizado de alta velocidad (`html5-qrcode` + `BarcodeDetector` nativo si está disponible, 20 FPS, HD, enfoque continuo, código QR compacto de baja densidad para lectura instantánea), **desplegable de cámara conectada** (trasera, frontal, webcams USB externas) con botón "Detectar", botón de linterna, modo ráfaga, modo consulta (sin quemar entrada), botón de descarga de caché **Modo Offline** con sincronización automática, historial instantáneo de escaneos y buscador manual de respaldo por nombre/correo/DNI.
   - Alertas grandes de alto contraste con sonidos Web Audio API y vibración diferenciados:
     - **VERDE:** Acceso permitido + nombre + etiquetas grandes + código.
     - **NARANJA:** Entrada ya utilizada + nombre + hora exacta del primer acceso + "hace X minutos".
     - **ROJO:** Código no encontrado / entrada anulada / lista negra / fuera de horario permitido.

#### D. Portal Completo de Asistentes ("Mis Entradas" — `UserPortal`)
- Navegación limpia en 2 pestañas: **"Mis Entradas"** y **"Mi cuenta y seguridad"**.
- Saludo personalizado con nombre visible, correo e insignia de cuenta verificada.
- **Tarjeta destacada "Tu próximo evento"** con cuenta atrás (`¡HOY!`, `Mañana`, `En X días`) y botón directo **"Mostrar pase en puerta"**.
- Contadores interactivos (Total, Listas para usar, Ya accedidas, Caducadas), buscador y filtros rápidos.
- Tarjetas de entrada con estado en tiempo real, etiquetas, franja horaria, botón **Copiar código**, **Añadir al calendario (`.ics`)**, **Cómo llegar (Google Maps)**, **Compartir**, **Ampliar QR / barras** y **Descargar PNG**.
- **Vista ampliada a pantalla completa:** lienzo blanco `#FFFFFF` de máxima luminosidad, `navigator.wakeLock` (mantiene pantalla encendida), mitigación anti-capturas con reloj en vivo, y **carrusel Anterior / Siguiente (`1 / N`)** para enseñar varias entradas seguidas en la puerta sin cerrar.
- **Guía rápida plegable** para el día del evento.
- **Pestaña "Mi cuenta y seguridad":** editar nombre visible, cambiar contraseña propia, y bloque RGPD (exportar datos en JSON + eliminar cuenta y datos en cascada con confirmación).

### 4. Verificación y documentación final
- Verifica que el proyecto compila sin errores TypeScript ni de build, prueba todas las rutas y flujos clave (login unificado, creación de eventos QR y barras, subida Excel con `Cantidad`, alta masiva de usuarios, escaneo válido/duplicado/inválido/anulado/lista negra/horario, portal de usuario y modo standby) y crea un `README.md` en español muy claro para personas sin conocimientos técnicos.
```
