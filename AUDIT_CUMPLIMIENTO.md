# Auditoría de Seguridad, Privacidad y Cumplimiento Legal (`AUDIT_CUMPLIMIENTO.md`)

**Proyecto analizado:** Control de Acceso QR (`control-de-acceso-qr`)  
**Marco normativo:** RGPD (UE 2016/679), LOPDGDD (LO 3/2018 España), LSSI-CE (Ley 34/2002) y Reglamento de IA de la UE (AI Act 2024/1689)  
**Fecha de auditoría:** 23 de diciembre de 2026  
**Alcance:** Análisis estático completo de solo lectura sobre todo el código fuente (`src/`, `server/`, `api/`, `scripts/`), configuración (`vercel.json`, `.gitignore`, `.env.example`), bundle compilado (`dist/`), árbol de dependencias (`node_modules/`) e historial de Git.

> **Nota sobre el contexto pendiente de confirmar antes de la Fase 2:**  
> En el prompt quedaron sin rellenar los campos de contexto. Según el código auditado, la aplicación es una **Web gratuita de código abierto (MIT)** desplegada en Vercel (`https://control-de-acceso-qr.vercel.app`). Antes de redactar los textos legales definitivos en la Fase 2 conviene confirmar:  
> 1. **Email de contacto y privacidad** (`[COMPLETAR_TITULAR: EMAIL_PRIVACIDAD]`).  
> 2. **Público objetivo respecto a menores de 14 años** (en España, Art. 7 LOPDGDD fija los 14 años como edad mínima de consentimiento autónomo; los tipos de entrada incluyen `Familia`, `Jefe`, `Jefa`, `Rover`, lo que sugiere uso en grupos scouts/familiares).  
> 3. **Si existe o no actividad económica/monetización** (para determinar la obligatoriedad del Aviso Legal LSSI-CE).

---

## 1. Seguridad y Secretos Expuestos

### 1.1 Secretos en código, bundle e historial Git
- **Resultado positivo:** No se han encontrado API keys, tokens de Turso (`eyJhbGci...`), contraseñas SMTP ni URLs `libsql://` en `src/`, `server/`, `api/`, `dist/` ni en el historial completo de Git (`git log --all`).
- **Archivos locales con secretos:** Existen `.env` y `.env.local` en disco, ambos correctamente ignorados por Git (no aparecen en `git ls-files`).
- **Detalle menor en `.gitignore` ([.gitignore](.gitignore#L6-L13)):** `vercel link` añadió `.env*` al final del archivo (línea 13), lo que anula la excepción `!.env.example` de la línea 8 (sin riesgo de fuga de secretos, pero conviene limpiarlo).

### 1.2 Hallazgos críticos y altos de seguridad en el código real

| Severidad | Hallazgo | Ubicación en código | Riesgo real (RGPD Art. 32) |
| :--- | :--- | :--- | :--- |
| **CRÍTICO** | **Registro de usuarios sin verificación de correo electrónico (Suplantación / Acceso a datos ajenos)** | `server/app.js` (`POST /api/user-auth/register`), `server/db.js` (`registerUser`) | Cualquier persona puede introducir el correo electrónico de otro asistente que aún no se haya registrado, elegir una contraseña cualquiera y **entrar inmediatamente a ver su nombre completo, eventos, horarios de acceso y descargar su código QR real** sin demostrar que controla ese correo. |
| **CRÍTICO** | **Contraseña de administrador débil por defecto (`admin`) y fallback hardcodeado** | `server/auth.js` (`getAppPassword`, líneas 6–9) | Si `APP_PASSWORD` no está definida, el servidor acepta `'admin'`. Actualmente en `.env` y en producción se ha usado `'admin'`. En una web pública, permite acceso total a los datos personales de todos los asistentes y eventos. |
| **CRÍTICO** | **Ausencia de Rate Limiting (protección contra fuerza bruta)** | `server/app.js` (`POST /api/auth/login`, `/api/user-auth/login`, `/api/user-auth/register`, `/api/user-auth/check-email`) | No existe límite de intentos fallidos por IP o cuenta. Un atacante puede probar contraseñas de administrador, claves de evento o cuentas de usuario a alta velocidad. |
| **CRÍTICO** | **Enumeración pública de correos registrados** | `server/app.js` (`POST /api/user-auth/check-email`, líneas 254–269) | Endpoint sin autenticación ni límite de peticiones que responde `{ exists: true/false }`, revelando qué correos tienen cuenta creada en la plataforma. |
| **IMPORTANTE** | **Secreto de firma de sesión derivado de `APP_PASSWORD` con fallback estático** | `server/auth.js` (`getSigningSecret`, líneas 11–15) | No existe una variable dedicada `SESSION_SECRET`. Si se ejecuta sin `TURSO_AUTH_TOKEN` usa el salt hardcodeado `'control-acceso-qr-local-salt'`. |
| **IMPORTANTE** | **Contraseñas exclusivas de eventos guardadas en texto plano en DB** | `server/db.js` (`events.access_password`, `createEvent`, `findEventByAccessPassword`) | Las contraseñas de puerta se almacenan sin cifrar ni hashear en Turso y se envían en claro al panel admin. En caso de fuga de la base de datos quedan expuestas. |
| **IMPORTANTE** | **Ausencia de cabeceras HTTP de seguridad** | `server/app.js` y `vercel.json` | Faltan `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` (crítica porque `/restablecer?token=...` transporta el token en la query string) y `Content-Security-Policy`. |
| **MEJORA** | **Posible Excel Formula Injection en exportación `.xlsx`** | `server/excel.js` (`buildExcelBuffer`) | Si un campo importado o escrito manualmente comienza por `=`, `+`, `-` o `@`, Excel podría evaluarlo como fórmula al abrir el archivo exportado. |
| **MEJORA** | **Exposición de metadatos internos en `/api/health` y alcance amplio en `/api/attendees/template`** | `server/app.js` (`/api/health` y `/api/attendees/template`) | `/api/health` expone públicamente `database: 'turso'` y `smtpConfigured`. `/api/attendees/template` permite descarga a usuarios con rol `'user'`. |

### 1.3 Auditoría de control de acceso y prevención de IDOR
- **Puntos sólidos verificados:**
  - Sesiones de usuario hasheadas con `crypto.scryptSync` + salt aleatoria de 16 bytes y comparación en tiempo constante (`crypto.timingSafeEqual`).
  - Cookies de sesión firmadas con HMAC-SHA256, `HttpOnly`, `SameSite=Lax` y `Secure` en HTTPS.
  - Aislamiento entre eventos: `resolveEventMiddleware` verifica `canAccessEvent(req.session, event)` devolviendo `403` si una sesión de evento intenta acceder a otro evento.
  - Aislamiento de administración: `GET/POST /api/events`, `DELETE /api/events/:slug` y `/api/admin/*` protegidos con `requireAdmin` (`403` para usuarios y sesiones de evento).
  - Aislamiento en descarga PNG de usuario: `GET /api/user/tickets/:id/png` filtra estrictamente por `WHERE a.id = ? AND LOWER(TRIM(a.email)) = ?` usando `req.session.userEmail` de la cookie firmada (no modificable por el cliente).
  - Tokens de restablecimiento de contraseña: 32 bytes aleatorios, almacenados solo como hash SHA-256, caducidad de 1 hora y un solo uso (`used = 1`).
- **Brecha IDOR indirecta detectada:** El registro abierto sin verificación de propiedad del correo (detallado en la tabla superior) actúa en la práctica como un vector de acceso no autorizado a las entradas de cualquier asistente cuyo correo todavía no haya sido registrado.

---

## 2. Mapa Real de Datos Personales y Terceros (RGPD)

### 2.1 Inventario de datos personales en el código real

| Tabla / Origen | Datos personales almacenados | Finalidad real | Valoración de minimización (Art. 5.1.c RGPD) |
| :--- | :--- | :--- | :--- |
| `attendees` (subidos por el organizador vía Excel o formulario manual) | `nombre`, `apellidos`, `email`, `tipo_entrada` (ej. *Familia, Jefe, Jefa, Rover*), `codigo_unico`, `ha_entrado` (`SÍ`/`NO`), `hora_entrada` (`HH:MM:SS`), `created_at` | Identificación en puerta, emisión de QR, vinculación con el portal de usuario y control de aforo/antiduplicado. | Adecuados y mínimos. Nota: `tipo_entrada` puede revelar pertenencia a una asociación juvenil/scout; el organizador debe informar previamente a los asistentes al recoger sus datos. |
| `users` (creados por el asistente) | `email`, `password_hash` (`scrypt`), `created_at` | Autenticación en el portal "Mis Entradas". | Mínimo imprescindible. **Falta guardar evidencia del consentimiento** (`privacy_accepted_at`, `terms_version`, `age_confirmed`). |
| `password_reset_tokens` | `user_id`, `token_hash` (SHA-256), `expires_at`, `used`, `created_at` | Restablecimiento seguro de contraseña. | Adecuado. Conviene purgar tokens expirados periódicamente. |
| Cámara del dispositivo (`EscanerTab.tsx`) | Flujo de vídeo local en memoria del navegador (`html5-qrcode`) | Decodificación local del código QR en el dispositivo de puerta. | Excelente minimización: no se graban ni envían imágenes/vídeo al servidor. |
| Capturas públicas en GitHub (`docs/screenshots/02-menu-eventos.png`) | Muestra el título, fecha y ubicación de un evento real (*"Paellas Navideñas Rovers 2026"*, *"Locales del Mafeking"*). | Ilustración del README público. | No muestra nombres ni contraseñas (`••••••••`), pero se recomienda reemplazarla por una captura 100 % ficticia en el repositorio público. |

### 2.2 Proveedores terceros (Encargados del tratamiento — Art. 28 RGPD) y Transferencias Internacionales

| Proveedor | Uso real en el código | Ubicación de servidores | Impacto RGPD |
| :--- | :--- | :--- | :--- |
| **Turso (ChiselStrike Inc.)** | Base de datos principal (`@libsql/client`) con todos los eventos, asistentes y usuarios. | **⚠️ `aws-ap-southeast-1` (Singapur)** (según `TURSO_DATABASE_URL` actual) | **CRÍTICO:** Transferencia internacional de datos personales fuera del EEE a Singapur (sin decisión de adecuación UE). Se recomienda encarecidamente crear/migrar la base de datos en región UE (`aws-eu-west-1` Irlanda o `aws-eu-central-1` Fráncfort) y firmar el DPA de Turso. |
| **Vercel Inc.** | Hosting frontend y ejecución serverless (`api/index.js`). Procesa direcciones IP en logs HTTP y tráfico TLS. | EE. UU. / Edge global | Encargado del tratamiento. Requiere mención en Política de Privacidad (Vercel dispone de DPA y Cláusulas Contractuales Tipo / EU-US DPF). |
| **Google LLC (Gmail SMTP vía `nodemailer`)** | Envío de correos de restablecimiento de contraseña (`server/mailer.js`, cuando `SMTP_USER`/`SMTP_PASS` estén configurados). | EE. UU. / Global | Encargado del tratamiento para el envío de emails transaccionales (adherido al EU-US Data Privacy Framework). Debe figurar en la Política de Privacidad. |
| **GitHub Inc.** | Alojamiento del código fuente público. | EE. UU. | No procesa datos personales de los usuarios de la app (solo código fuente). |

- **Servicios NO presentes en el código (verificado):**
  - ❌ **0 SDKs de IA** (no hay OpenAI, Gemini, Anthropic ni modelos locales) → El **AI Act** no exige avisos de contenido generado por IA en esta app.
  - ❌ **0 analítica ni publicidad** (no hay Google Analytics, Meta Pixel, Hotjar, AdMob ni trackers).
  - ❌ **0 pasarelas de pago** (no hay Stripe, PayPal ni compras integradas).

### 2.3 Cookies y almacenamiento local
- **Única cookie detectada:** `acceso_qr_session` (`HttpOnly`, `SameSite=Lax`, `Secure` en HTTPS, duración 7 días).
- **Naturaleza:** Cookie **estrictamente técnica / necesaria** para mantener la sesión autenticada.
- **Almacenamiento en navegador (`localStorage`/`sessionStorage`):** No se utiliza en el código cliente.
- **Implicación LSSI-CE (Art. 22.2) y Guía AEPD:** No es obligatorio un banner de bloqueo de trackers porque no existen cookies analíticas ni publicitarias, **pero sí es obligatorio informar de esta cookie técnica** en una Política de Cookies / Privacidad accesible sin iniciar sesión.

---

## 3. Licencias Open Source y Activos

### 3.1 Auditoría completa de dependencias (`package.json` + 347 paquetes en `node_modules`)
- **Dependencias directas (21 paquetes):**
  - **Permisivas (`MIT`, `ISC`, `Apache-2.0`, `BSD-2-Clause`, `MIT-0`):** `react`, `react-dom`, `express`, `@libsql/client`, `exceljs`, `multer`, `archiver`, `qrcode`, `nodemailer`, `lucide-react`, `html5-qrcode`, `dotenv`, `tailwindcss`, `vite`, `typescript`, etc.
  - **`@resvg/resvg-js@2.6.2` — Licencia `MPL-2.0` (copyleft débil a nivel de archivo):** Totalmente compatible con uso web, comercial y con licencia MIT del proyecto, siempre que si se modifican archivos internos de `resvg` se publiquen dichas modificaciones (aquí se usa sin modificar como librería).
  - **`@expo-google-fonts/inter@0.4.3` — Licencia `MIT AND OFL-1.1`:** Las fuentes `.ttf` de **Inter** se empaquetan en la función serverless (`vercel.json`). La SIL Open Font License 1.1 permite uso libre y comercial, pero exige conservar el aviso de copyright/licencia de la fuente (no vender la fuente aislada).
- **Dependencias transitivas:**
  - `jszip@3.10.2` (transitiva de `exceljs`): doble licencia `(MIT OR GPL-3.0-or-later)` → Al ser disyuntiva (`OR`), el proyecto se acoge a **MIT** (compatible).
  - `buffers@0.1.1` (transitiva legada de `exceljs`): sin campo `license` en su `package.json` de 2011 (repositorio upstream `substack/node-buffers` publicado bajo MIT/X11).
  - **Resultado:** **0 dependencias exclusivamente GPL o AGPL** en todo el árbol.

### 3.2 Activos, fuentes y atribuciones
- **Falta archivo de atribuciones de terceros:** No existe un archivo `THIRD_PARTY_LICENSES.md` o `NOTICE` que incluya el aviso de licencia **SIL OFL 1.1** de la tipografía Inter (`@expo-google-fonts/inter`), **MPL-2.0** (`@resvg/resvg-js`) y **Apache-2.0** (`html5-qrcode`).

---

## 4. Flujos Obligatorios Ausentes en UI / Backend

| Requisito legal | Estado actual en el código | Detalle |
| :--- | :--- | :--- |
| **Casilla de consentimiento desmarcada por defecto en registro (RGPD Arts. 6, 7 y 13)** | ❌ **AUSENTE** | `LoginScreen.tsx` permite crear cuenta en `POST /api/user-auth/register` sin aceptar la Política de Privacidad ni los Términos de Uso, y `users` no guarda registro de fecha/versión del consentimiento. |
| **Verificación de edad mínima — 14 años en España (Art. 7 LOPDGDD)** | ❌ **AUSENTE** | No existe casilla ni declaración de tener 14 años o más (o contar con autorización de padre/madre/tutor legal) en el flujo de registro. |
| **Eliminar mi cuenta y mis datos (Derecho de Supresión — Art. 17 RGPD)** | ❌ **AUSENTE** | No existe botón en `UserPortal.tsx` ni endpoint `DELETE /api/user/account` para eliminar cuenta, tokens de reset y anonimizar/suprimir datos asociados en `attendees` (ni opción de descargar mis datos personales — Art. 15/20 RGPD). |
| **Aviso de contenido generado por IA (AI Act Art. 50)** | ✅ **NO APLICA** | No se utilizan modelos ni APIs de Inteligencia Artificial en el proyecto. |

---

## 5. Textos y Rutas Legales

| Pantalla / Ruta pública (accesible sin login) | Estado actual |
| :--- | :--- |
| `/privacidad` — Política de Privacidad (RGPD / LOPDGDD) | ❌ **AUSENTE** |
| `/terminos` — Términos y Condiciones de Uso | ❌ **AUSENTE** |
| `/cookies` — Política de Cookies (LSSI-CE Art. 22.2) | ❌ **AUSENTE** |
| `/aviso-legal` — Aviso Legal (LSSI-CE Art. 10) | ❌ **AUSENTE** |
| Pie de página global con enlaces legales visibles antes y después de iniciar sesión | ❌ **AUSENTE** |

---

## 6. Resumen Priorizado y Plan de Acción Propuesto (Fase 2)

### 🔴 PRIORIDAD CRÍTICA (bloqueantes antes de uso real en España/UE)
1. **Cerrar la brecha de suplantación en el registro de usuarios:**
   - Implementar verificación de correo electrónico en el registro (o envío de código/enlace de verificación por Gmail SMTP antes de desbloquear el acceso a las entradas del correo) para impedir que un tercero reclame el email de otro asistente y robe su QR.
2. **Endurecer autenticación y sesiones:**
   - Eliminar el fallback inseguro `'admin'` en producción (exigir `APP_PASSWORD` fuerte y `SESSION_SECRET` propio en variables de entorno, manteniendo aviso claro en desarrollo local).
   - Añadir **Rate Limiting** en todos los endpoints de login, registro y restablecimiento (`/api/auth/login`, `/api/user-auth/*`).
   - Eliminar/proteger el endpoint de enumeración `POST /api/user-auth/check-email` (sustituirlo por pestañas explícitas *"Iniciar sesión"* / *"Crear cuenta"* sin revelar si un correo existe en respuestas de error).
   - Proteger las contraseñas exclusivas de eventos en reposo (cifrado autenticado AES-256-GCM en `events.access_password` o hash si no se requiere mostrarlas en claro).
3. **Flujos obligatorios RGPD / LOPDGDD en el registro y portal de usuario:**
   - Casillas **desmarcadas por defecto** en el registro: (a) aceptación de Política de Privacidad y Términos de Uso, y (b) confirmación de edad mínima de 14 años (o consentimiento parental/tutor), registrando `consent_accepted_at`, `consent_version` y `age_confirmed` en `users`.
   - Botón real **"Eliminar mi cuenta y mis datos"** en `UserPortal.tsx` con diálogo de confirmación (introduciendo contraseña) + endpoint `DELETE /api/user/account` que borra la cuenta (`users`), los tokens (`password_reset_tokens`) y elimina o anonimiza los registros vinculados en `attendees` + opción de exportar copia de datos personales en JSON (Art. 15/20 RGPD).
4. **Rutas legales públicas accesibles sin iniciar sesión (`/privacidad`, `/terminos`, `/cookies`, `/aviso-legal`):**
   - Redactadas a medida en español según el mapa real (Turso, Vercel, Gmail SMTP, cookie técnica `acceso_qr_session`, derechos ante el responsable y la AEPD), usando marcadores visibles `[COMPLETAR_TITULAR: ...]` para cualquier dato legal o fiscal no proporcionado.
5. **Región europea en Turso (acción de infraestructura del titular):**
   - Recomendar y documentar la migración de la base de datos Turso desde `aws-ap-southeast-1` (Singapur) a `aws-eu-west-1` (Irlanda) o `aws-eu-central-1` (Fráncfort) para evitar transferencias internacionales innecesarias fuera del EEE.

### 🟠 PRIORIDAD IMPORTANTE
6. **Cabeceras de seguridad HTTP** en `server/app.js` y `vercel.json`: `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` y `Permissions-Policy`.
7. **Protección contra Excel Formula Injection** en `server/excel.js` al exportar celdas que empiecen por `=`, `+`, `-`, `@`.
8. **Restringir `/api/attendees/template`** a roles `admin`/`event` y reducir `/api/health` a `{ ok: true }`.
9. **Limpiar `.gitignore`** (dejar `!.env.example` después de `.env*`).

### 🟡 PRIORIDAD MEJORA
10. **Crear `THIRD_PARTY_LICENSES.md`** con las atribuciones de la fuente Inter (`OFL-1.1`), `@resvg/resvg-js` (`MPL-2.0`) y `html5-qrcode` (`Apache-2.0`).
11. **Reemplazar la captura `docs/screenshots/02-menu-eventos.png`** si se desea ocultar el nombre del evento real (*"Paellas Navideñas Rovers 2026"*) del repositorio público.
12. **Añadir checklist y script de verificación automatizado** que valide: borrado completo en cascada de cuenta, bloqueo `403`/anti-IDOR entre usuarios y eventos, ausencia de secretos en `dist/`, cabeceras de seguridad y funcionamiento de rate limiting.
