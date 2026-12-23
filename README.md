# 🎟️ Control de Acceso QR

![Licencia MIT](https://img.shields.io/badge/Licencia-MIT-16a34a?style=for-the-badge)
![100% Gratis](https://img.shields.io/badge/Coste-100%25_Gratis-003da5?style=for-the-badge)
![Idioma Español](https://img.shields.io/badge/Idioma-Espa%C3%B1ol-d97706?style=for-the-badge)
![React + Express + Turso](https://img.shields.io/badge/Stack-React_%7C_Express_%7C_Turso-0b1f44?style=for-the-badge)

**Control de Acceso QR** es una plataforma web moderna, segura y **100 % gratuita** (código abierto MIT) para gestionar entradas con código QR en cualquier evento (festivales, conciertos, congresos, asociaciones, colegios, comidas, salas o actos privados), pensada tanto para **organizadores y personal de puerta** como para los **asistentes**.

🌐 **Demo / Web en producción:** [https://control-de-acceso-qr.vercel.app](https://control-de-acceso-qr.vercel.app)

[![Desplegar gratis en Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Ffalinbt%2Fcontrol-de-acceso-qr&env=TURSO_DATABASE_URL,TURSO_AUTH_TOKEN,APP_USERNAME,APP_PASSWORD,SESSION_SECRET&envDescription=Pega%20tu%20URL%20y%20Token%20gratuitos%20de%20Turso%2C%20tus%20credenciales%20de%20administrador%20y%20una%20clave%20secreta%20de%20sesi%C3%B3n)

> ⭐ **¿Te ha resultado útil para tu evento o asociación?** Dale a la estrella (**Star**) arriba a la derecha para ayudar a que más gente encuentre esta herramienta gratuita.

---

## ✨ Qué incluye la aplicación

* 🎨 **Identidad visual minimalista + Modo Claro / Oscuro / Automático:** paleta corporativa azul institucional (`#003DA5`) y blanco, logo transparente adaptable (azul en claro, blanco puro en oscuro) y selector de tema persistente sincronizado con el dispositivo.
* 🏢 **Personalización de marca (White-Label):** sube tu propio logo (global, por organizador o por evento) y se aplica automáticamente en cabeceras, vista del escáner, tarjetas A4, PNG/ZIP y **centrado dentro de cada código QR** (corrección **Nivel H 30 %** sobre fondo blanco puro de máximo contraste).
* 🔐 **Firma criptográfica ES256 y Modo Offline cifrado:** cada entrada QR se firma con **ECDSA P-256 (`ES256`)** para impedir falsificaciones y poder validar entradas incluso **sin conexión a internet** descargando la caché cifrada (`AES-256-GCM` en IndexedDB) con **sincronización automática** al volver la señal.
* 📱 **Escáner profesional en puerta:**
  * **Modo ráfaga (escaneo continuo)** o lectura paso a paso.
  * **Modo consulta (sin quemar la entrada)** para inspeccionar datos y etiquetas sin marcarla como usada.
  * **Control Anti-passback** configurable por evento (en minutos).
  * **Banners visuales grandes** al escanear (`VIP`, `MENOR DE EDAD`, `CON CONSUMICIÓN`, `PRENSA`, `PERSONAL` o cualquier etiqueta permanente creada por el organizador).
  * **Trazabilidad de duplicados** con hora exacta de primera entrada y *"hace X minutos"*.
  * **Feedback sonoro (Web Audio) y háptico (vibración)** claramente diferenciado.
  * **Linterna/flash**, **cambio rápido de cámara (Trasera ↔ Frontal)**, **historial instantáneo** y **búsqueda manual de respaldo** por nombre, correo, DNI o código.
* 👥 **Multi-organizador (`admin` + Gestores autorizados + Códigos de evento):**
  * El administrador principal (`admin` / `admin` por defecto) puede **crear, revocar al instante, reactivar, limitar eventos (`max_events`), establecer caducidad y restablecer claves** a cuentas de organizadores externos, con **mensaje de bienvenida listo para copiar**.
  * Cada gestor tiene su espacio aislado (solo ve sus eventos), su propia marca blanca, sus etiquetas permanentes y cambio obligatorio/voluntario de contraseña.
  * Los solicitantes pueden pedir acceso desde el botón **Crear usuario** del acceso de organizadores.
* 🎫 **Portal de Asistentes ("Mis Entradas"):**
  * Los asistentes entran con su correo y contraseña, verifican su cuenta y consultan sus entradas **Próximas** y **Caducadas** con estado de acceso en tiempo real.
  * **Vista ampliada del QR a pantalla completa** sobre lienzo blanco de alta luminancia con **Screen Wake Lock** para que la pantalla no se apague en la cola.
  * Descarga individual en PNG y botones **¿Has olvidado tu contraseña?** + herramientas **RGPD/LOPDGDD** (exportar datos JSON y eliminar cuenta y datos en cascada).
* 📋 **Excel (`.xlsx`), impresión A4 y descarga ZIP:** plantilla descargable, importación inteligente (añadir/actualizar o reemplazar), generación automática de códigos únicos firmados, impresión limpia en A4 con líneas de corte y descarga masiva de entradas completas en `.zip`.
* 🛡️ **Seguridad y cumplimiento legal España/UE (RGPD, LOPDGDD, LSSI-CE):** páginas públicas `/privacidad`, `/terminos`, `/cookies` y `/aviso-legal`, casillas de consentimiento desmarcadas por defecto, declaración de 14+ años, `scrypt`, cifrado en reposo `AES-256-GCM`, rate limiting y protección contra inyección de fórmulas Excel.

---

## 📑 Índice

1. [Parte 1: Tutorial completo de uso paso a paso (con capturas)](#-parte-1-tutorial-completo-de-uso-paso-a-paso)
   - [Paso 1: Pantalla de inicio (Asistentes, Organizadores y Solicitud de cuenta)](#paso-1-pantalla-de-inicio-asistentes-organizadores-y-solicitud-de-cuenta)
   - [Paso 2: Menú de Eventos, Gestión de Gestores, Marca Blanca y Etiquetas](#paso-2-menú-de-eventos-gestión-de-gestores-marca-blanca-y-etiquetas)
   - [Paso 3: Subir tu Excel o añadir personas a mano (Gestión y Excel)](#paso-3-subir-tu-excel-o-añadir-personas-a-mano-gestión-y-excel)
   - [Paso 4: Imprimir entradas en papel A4 o descargarlas en ZIP](#paso-4-imprimir-entradas-en-papel-a4-o-descargarlas-en-zip)
   - [Paso 5: Escáner profesional en puerta (online y offline)](#paso-5-escáner-profesional-en-puerta-online-y-offline)
   - [Paso 6: Portal de Asistentes ("Mis Entradas") y QR ampliado](#paso-6-portal-de-asistentes-mis-entradas-y-qr-ampliado)
2. [Parte 2: Cómo publicar tu web gratis en internet con Vercel y Turso](#-parte-2-cómo-publicar-tu-web-gratis-en-internet-con-vercel-y-turso)
   - [Mini diccionario para principiantes](#mini-diccionario-para-principiantes-sin-tecnicismos)
   - [Paso A: Crear tu base de datos gratuita en Turso](#paso-a-crear-tu-base-de-datos-gratuita-en-turso)
   - [Paso B: Publicar la web gratis en Vercel](#paso-b-publicar-la-web-gratis-en-vercel)
   - [Paso C: Variables de entorno y cómo cambiar credenciales en Vercel](#paso-c-variables-de-entorno-y-cómo-cambiar-credenciales-en-vercel)
3. [Parte 3: Cómo hacer que funcione en tu propio ordenador (`localhost`)](#-parte-3-cómo-hacer-que-funcione-en-tu-propio-ordenador-localhost)
   - [Paso 1: Instalar Node.js](#paso-1-instalar-nodejs-solo-se-hace-una-vez)
   - [Paso 2: Descargar el proyecto](#paso-2-descargar-el-proyecto-en-tu-ordenador)
   - [Paso 3: Crear el archivo de claves (`.env`)](#paso-3-crear-el-archivo-de-claves-env)
   - [Paso 4: Encender la web desde la Terminal](#paso-4-encender-la-web-desde-la-terminal-mac-y-windows)
   - [Paso 5: Abrir la web en tu ordenador y en tu móvil por Wi-Fi](#paso-5-abrir-la-web-en-tu-ordenador-y-en-tu-móvil-por-wi-fi)
4. [Parte 4: Verificación automática de seguridad y dudas frecuentes](#-parte-4-verificación-automática-de-seguridad-y-dudas-frecuentes)

---

# 📘 Parte 1: Tutorial completo de uso paso a paso

No necesitas instalar nada en el móvil ni en el ordenador para usar la web una vez publicada: solo abre su enlace en Chrome, Safari o Edge. Arriba a la derecha encontrarás siempre el selector **Claro / Oscuro / Auto**.

---

### Paso 1: Pantalla de inicio (Asistentes, Organizadores y Solicitud de cuenta)

![Pantalla de acceso](docs/screenshots/01-pantalla-acceso.png)

Al entrar en la web verás dos modos de acceso:

1. **Asistentes ("Mis Entradas"):**
   * Los invitados entran con su **correo electrónico y contraseña** (o pulsan **Crear cuenta** aceptando la Política de Privacidad, Términos y confirmación de 14+ años).
   * Si olvidan su clave, disponen del botón **¿Has olvidado tu contraseña?**, que les indica que acudan al administrador o al lugar/organización del evento para solicitar un enlace de restablecimiento.
2. **Organizadores / Gestor de Puerta** *(botón inferior)*:
   * **Usuario y clave:** entra como administrador principal (`admin` / `admin` por defecto) o con una cuenta de **gestor autorizado** creada por el administrador.
   * **Código evento:** introduce la contraseña exclusiva de un evento concreto para dar acceso de puerta únicamente a ese evento (sin poder ver otros).
   * **Crear usuario (Solicitar cuenta de organizador):** abre una guía con un botón directo para solicitar acceso por correo electrónico al administrador.

---

### Paso 2: Menú de Eventos, Gestión de Gestores, Marca Blanca y Etiquetas

![Menú de bienvenida y creación de nuevo evento](docs/screenshots/02-menu-eventos.png)

Al entrar como **Administrador** o **Gestor autorizado**, verás tu panel principal:

* **Crear nuevo evento:** define Nombre del Evento, Fecha (calendario y texto), Ubicación, **Anti-passback (minutos)** y una **Contraseña exclusiva de puerta** opcional. Cada evento obtiene automáticamente su propia URL `/evento/nombre-del-evento`.
* **Cuentas de Gestores / Organizadores *(solo admin)*:**
  * Crea cuentas de gestor con usuario, nombre/organización, contraseña inicial, **límite opcional de eventos (`max_events`)**, **fecha de caducidad opcional** y cambio obligatorio de contraseña en el primer acceso.
  * Al crear o restablecer una cuenta, aparece un cuadro con el botón **Copiar mensaje de bienvenida** listo para enviar al solicitante.
  * El botón **Revocar** cierra la sesión activa de ese gestor **al instante** (sin esperar a que caduque su cookie).
* **Etiquetas visuales permanentes:** además de las predeterminadas (`PERSONAL`, `FAMILIA`, `VIP`, `MENOR DE EDAD`, `CON CONSUMICIÓN`, `PRENSA`), puedes crear tus propias etiquetas permanentes (ej. `BACKSTAGE`, `INVITADO`, `SIN ALCOHOL`) eligiendo su color semántico.
* **Personalización de marca (White-Label):** sube tu logo (`PNG`, `JPG`, `WEBP` o `SVG`, máx. 2 MB), comprueba en tiempo real cómo se ve en la cabecera y dentro de un QR de prueba, y restaura el logo oficial cuando quieras. Cada gestor tiene su propio logo por defecto sin pisar al resto.
* **Restablecer contraseña de un asistente *(solo admin)*:** introduce el correo de cualquier asistente para enviarle un enlace seguro de restablecimiento (válido 1 hora) vía Gmail SMTP o copiar el enlace manualmente.

---

### Paso 3: Subir tu Excel o añadir personas a mano (Gestión y Excel)

![Pestaña Gestión y Excel con asistentes y alta manual](docs/screenshots/03-gestion-excel.png)

Dentro de cualquier evento, la pestaña **Gestión y Excel** ofrece:

1. **Contadores en tiempo real:** Total asistentes, Han entrado (con porcentaje y barra verde) y Pendientes.
2. **Control Anti-passback del evento:** ajusta en cualquier momento los minutos de bloqueo tras un escaneo (`0` = desactivado).
3. **Importar y Exportar Excel (`.xlsx`):**
   * Columnas obligatorias: `Nombre`, `Apellidos`, `Email`, `Tipo_Entrada`, `Codigo_Unico`, `Ha_Entrado`, `Hora_Entrada`.
   * Columnas opcionales admitidas: `DNI`, `Telefono`, `Etiquetas` (separadas por comas).
   * Pulsa **Plantilla (.xlsx)** para descargar un archivo listo para rellenar. Si dejas `Codigo_Unico` vacío se genera automáticamente (`EVT-XXXXXX`) y se firma criptográficamente con **ES256**.
   * **Exportar Excel Actualizado (.xlsx):** descarga la lista con los códigos generados, quién ha entrado (`SÍ`/`NO`) y la hora exacta de acceso (con protección anti-inyección de fórmulas Excel).
4. **Añadir asistente manualmente:** añade personas de última hora eligiendo tipo de entrada (**`Familia`**, **`Personal`** o **"Otro"**), DNI/teléfono opcionales y seleccionando sus **etiquetas visuales** con un clic.
5. **Tabla interactiva:** busca por nombre, correo, DNI, etiqueta o código, filtra por estado y corrige cualquier entrada manualmente con **Marcar SÍ / Cambiar a NO**.

---

### Paso 4: Imprimir entradas en papel A4 o descargarlas en ZIP

![Pestaña Entradas para Imprimir con tarjetas y códigos QR](docs/screenshots/04-entradas-imprimir.png)

1. **Personalización de marca del evento:** si este evento tiene un patrocinador o marca concreta, puedes subirle un logo propio aquí mismo (con vista previa en vivo y botón de restaurar).
2. **Encabezado de las entradas:** edita y guarda Título, Fecha y Ubicación.
3. **Imprimir / Guardar en PDF:** abre una vista limpia en **A4** (2 columnas por hoja, siempre sobre fondo blanco puro incluso si navegas en Modo Oscuro) con líneas de corte discontinuas y QR Nivel H (3,4 × 3,4 cm) con el logo incrustado y firma `ES256`.
4. **Descargar entradas completas (.zip):** genera un `.zip` con una entrada PNG individual diseñada por cada asistente (`Nombre_Apellidos.png`), lista para enviar por WhatsApp o correo:

![Ejemplo de entrada completa descargada en el archivo ZIP](docs/screenshots/05-entrada-completa-zip.png)

---

### Paso 5: Escáner profesional en puerta (online y offline)

![Pestaña Lector de Acceso con alerta verde de acceso permitido](docs/screenshots/06-escaner-qr.png)

Diseñado para móvil o tablet en la puerta del evento:

* **Barra Offline y Caché Cifrada:**
  * Pulsa **Descargar caché cifrada** antes de abrir puertas: descarga las entradas y la clave pública `ES256` cifradas con `AES-256-GCM` en el dispositivo.
  * Si falla la cobertura o el Wi-Fi, el escáner sigue validando **sin conexión**, verificando las firmas criptográficas y detectando duplicados locales.
  * Al recuperar internet, **sincroniza automáticamente** los escaneos pendientes y te avisa si hubo algún conflicto entre puertas.
* **Modos y controles prácticos:**
  * **Ráfaga ON/OFF:** escaneo continuo sin cerrar ventanas manualmente vs. confirmación manual paso a paso.
  * **Consulta ON/OFF:** lee el QR y muestra todos los datos y etiquetas **sin quemar la entrada**.
  * **Linterna**, **Trasera / Frontal** (ideal para modo tótem), **Sonido** y **Vibración háptica** independientes.
* **Resultados visuales, etiquetas grandes y sonidos/vibraciones diferenciados:**
  * 🟢 **VERDE (`#16A34A`) — `ACCESO PERMITIDO`:** acorde ascendente + vibración doble corta, sello `✓ Firma ES256` y **banners grandes** con las etiquetas del asistente (`VIP`, `MENOR DE EDAD`, `CON CONSUMICIÓN`, `PRENSA`, personalizadas...).
  * 🔴🟠 **ROJO / ÁMBAR — `ENTRADA YA UTILIZADA`:** doble alerta bitonal + vibración de aviso, mostrando la **hora exacta original** y **hace cuántos minutos entró**.
  * 🟠 **ÁMBAR (`#D97706`) — `BLOQUEO ANTI-PASSBACK`:** indica los segundos restantes de la ventana de bloqueo configurada.
  * 🔴 **ROJO (`#DC2626`) — `FIRMA QR INVÁLIDA / FALSIFICADA` o `CÓDIGO NO ENCONTRADO`:** triple zumbido grave + vibración larga.
* **Búsqueda manual de respaldo:** busca por **nombre, correo, DNI o código** (tanto online como offline) y valida en un toque si un asistente se queda sin batería o tiene la pantalla rota.
* **Historial instantáneo:** muestra los últimos escaneos realizados en ese dispositivo con hora exacta, etiquetas y estado.

---

### Paso 6: Portal de Asistentes ("Mis Entradas") y QR ampliado

* Cada asistente ve sus entradas separadas en **Próximas** y **Caducadas**, con el estado de acceso actualizado (`Válida` / `Ya accediste a las HH:MM:SS`).
* Al pulsar **Mostrar QR en grande** (o tocar el QR), se abre un pase a pantalla completa sobre fondo blanco puro (`#FFFFFF`) de máxima luminancia activando **Screen Wake Lock** para evitar que el móvil se atenúe o bloquee en la puerta.
* Incluye descarga directa de cada entrada en **PNG**, exportación de datos personales (**JSON**, Arts. 15/20 RGPD) y borrado inmediato de cuenta y datos (**Art. 17 RGPD**).

---

# ☁️ Parte 2: Cómo publicar tu web gratis en internet con Vercel y Turso

### Mini diccionario para principiantes (sin tecnicismos)

1. **GitHub** (`github.com`): guarda el código de tu web en la nube.
2. **Turso** (`turso.tech`): base de datos gratuita en la nube (SQLite/libSQL) donde se guardan tus eventos, gestores, asistentes, etiquetas y escaneos.
3. **Vercel** (`vercel.com`): aloja tu web gratis 24/7 con certificado HTTPS automático (`https://tu-web.vercel.app`) para que la cámara del móvil funcione en cualquier lugar.

---

### Paso A: Crear tu base de datos gratuita en Turso

1. Entra en [https://turso.tech](https://turso.tech) y crea tu cuenta gratuita (sin tarjeta).
2. Pulsa **Create Database**, elige un nombre (ej. `control-acceso-qr`) y preferiblemente una región europea (ej. Irlanda/Fráncfort para RGPD).
3. Copia tus 2 credenciales privadas:
   * **Database URL** (`libsql://...`)
   * **Auth Token** (*Create Token* con permisos *Read & Write*).

---

### Paso B: Publicar la web gratis en Vercel

1. Sube o haz *Fork* de este repositorio en GitHub (sin subir nunca tu archivo `.env`).
2. Entra en [https://vercel.com/new](https://vercel.com/new) e importa tu repositorio `control-de-acceso-qr`.
3. Abre **Environment Variables** y configura las variables indicadas en el Paso C.
4. Pulsa **Deploy**. En ~30 segundos tu web estará online y las tablas se crearán automáticamente en Turso.

---

### Paso C: Variables de entorno y cómo cambiar credenciales en Vercel

Consulta el archivo [.env.example](.env.example) del repositorio. Estas son las variables disponibles:

| Variable | Obligatoria | Descripción |
| :--- | :---: | :--- |
| `TURSO_DATABASE_URL` | Sí | URL `libsql://...` de tu base de datos Turso |
| `TURSO_AUTH_TOKEN` | Sí | Token de lectura/escritura de Turso |
| `APP_USERNAME` | Recomendada | Usuario del administrador principal (por defecto `admin`) |
| `APP_PASSWORD` | Sí | Contraseña del administrador principal (en local por defecto `admin`) |
| `SESSION_SECRET` | Recomendada | Cadena aleatoria larga (≥ 32 caracteres) para firmar sesiones y cifrar claves |
| `SMTP_USER` | Opcional | Cuenta Gmail para enviar correos de verificación y restablecimiento |
| `SMTP_PASS` | Opcional | Contraseña de aplicación de 16 caracteres de Gmail |
| `APP_TIMEZONE` | Opcional | Zona horaria para horas de acceso (por defecto `Europe/Madrid`) |
| `QR_SIGNING_PRIVATE_KEY` | Opcional | Clave privada PEM ECDSA P-256 personalizada (si se omite, se deriva determinísticamente de `SESSION_SECRET`) |

Para cambiar cualquier variable en Vercel: **Settings → Environment Variables → Edit → Save**, y luego **Deployments → `...` → Redeploy**.

---

# 💻 Parte 3: Cómo hacer que funcione en tu propio ordenador (`localhost`)

### Paso 1: Instalar Node.js (solo se hace una vez)
Descarga e instala la versión **LTS** desde [https://nodejs.org](https://nodejs.org).

### Paso 2: Descargar el proyecto en tu ordenador
Descarga el ZIP desde el botón verde **`<> Code`** de GitHub (o clona con `git clone`) y descomprímelo en tu carpeta de trabajo.

### Paso 3: Crear el archivo de claves (`.env`)
Copia `.env.example` como **`.env`** y rellena tus valores:

```env
TURSO_DATABASE_URL="libsql://tu-url-de-turso.turso.io"
TURSO_AUTH_TOKEN="tu-token-de-turso"
APP_USERNAME="admin"
APP_PASSWORD="admin"
SESSION_SECRET="cambia-esta-cadena-por-una-larga-y-aleatoria"
```

### Paso 4: Encender la web desde la Terminal (Mac y Windows)
Abre una terminal dentro de la carpeta del proyecto y ejecuta:

```bash
npm install
npm run dev
```

Al arrancar verás en pantalla:
* **PC (HTTP sin aviso):** `http://localhost:3001`
* **PC (HTTPS):** `https://localhost:3000`
* **Móvil en la misma Wi-Fi (HTTPS para cámara):** `https://<TU-IP-LOCAL>:3000`

### Paso 5: Abrir la web en tu ordenador y en tu móvil por Wi-Fi
Abre `http://localhost:3001` en el ordenador o la URL `https://<TU-IP-LOCAL>:3000` desde cualquier móvil en el mismo Wi-Fi (aceptando el certificado autofirmado local la primera vez).

---

# ❓ Parte 4: Verificación automática de seguridad y dudas frecuentes

### Verificación automática de cumplimiento y seguridad
El repositorio incluye una suite automatizada de 9 pruebas de seguridad y RGPD/LOPDGDD (escaneo de secretos en el bundle, anti-inyección Excel, cabeceras HTTP, consentimiento obligatorio y 14+, cifrado en reposo `AES-256-GCM`, anti-IDOR, exportación y borrado en cascada, y rate limiting):

```bash
npm run build
npm run verify:compliance
```

### Dudas frecuentes

* **¿Pueden escanear varios móviles a la vez en distintas puertas?**
  Sí. Todos comparten la misma base de datos Turso en tiempo real; además, si se cae internet en una puerta, la caché offline cifrada sigue validando y sincroniza automáticamente al reconectar detectando posibles conflictos.
* **¿Qué pasa si un gestor autorizado deja de colaborar conmigo?**
  Ve al panel de `admin` → **Cuentas de Gestores** y pulsa **Revocar**. Su sesión activa se invalida de inmediato y ya no podrá entrar ni hacer peticiones a la API.
* **¿Qué hago si se escanea una entrada por error?**
  Ve a **Gestión y Excel**, busca al asistente y pulsa **Cambiar a NO**.
* **¿Por qué no suenan los pitidos o la vibración en mi móvil?**
  Comprueba que el móvil no esté en silencio y pulsa uno de los botones de **Probar sonido + vibración** en el escáner para desbloquear el audio del navegador *(nota: iOS Safari no soporta la API web `navigator.vibrate`, por lo que en iPhone funcionarán los sonidos y alertas visuales)*.

---

## 🤝 Comparte y licencia

Distribuido bajo licencia libre **MIT** ([LICENSE](LICENSE)) · Atribución de dependencias en [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

* ⭐ Si te ayuda a organizar tus eventos, **deja una estrella en GitHub**.
* 💡 Si encuentras un error o quieres proponer mejoras, abre un *Issue* en el repositorio.
