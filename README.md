# 🎟️ Control de Acceso QR y Códigos de Barras

![100% Gratis](https://img.shields.io/badge/Coste-100%25_Gratis-003da5?style=for-the-badge)
![En Español](https://img.shields.io/badge/Idioma-Espa%C3%B1ol-16a34a?style=for-the-badge)
![Sin saber programar](https://img.shields.io/badge/Nivel-Para_todos_los_p%C3%BAblicos-d97706?style=for-the-badge)
![Licencia Libre MIT](https://img.shields.io/badge/Licencia-Libre_MIT-0b1f44?style=for-the-badge)

¿Organizas una comida, un concierto, una fiesta, un acto del colegio o un evento de tu asociación y quieres **controlar quién entra** usando entradas en el móvil o impresas en papel?

**Control de Acceso QR** es una página web **100 % gratuita** que te permite crear entradas con **Código QR** o **Código de barras**, enviarlas a tus invitados y validarlas en la puerta con un móvil, un ordenador o una pistola lectora… **sin saber nada de informática**.

🌐 **Ver la web en directo:** [https://control-de-acceso-qr.vercel.app](https://control-de-acceso-qr.vercel.app)

[![Crear mi propia copia gratis en Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Ffalinbt%2Fcontrol-de-acceso-qr&env=TURSO_DATABASE_URL,TURSO_AUTH_TOKEN,APP_USERNAME,APP_PASSWORD,SESSION_SECRET&envDescription=Pega%20tu%20enlace%20y%20llave%20gratis%20de%20Turso%2C%20el%20usuario%20y%20contrase%C3%B1a%20que%20quieras%20para%20entrar%2C%20y%20una%20frase%20secreta%20larga)

> ⭐ **¿Te ha ayudado esta herramienta?** Pulsa la estrellita (**Star**) arriba a la derecha en GitHub para que más personas puedan encontrarla gratis.

---

## 🧭 ¿Por dónde empiezo? (Índice rápido)

Elige la parte que necesites ahora mismo:

1. [¿Qué puede hacer esta web? (Resumen sin palabras raras)](#-qué-puede-hacer-esta-web-resumen-sin-palabras-raras)
2. [Parte 1: Cómo usar la web paso a paso (con imágenes)](#-parte-1-cómo-usar-la-web-paso-a-paso)
   * [Paso 1: Entrar en la web](#paso-1-entrar-en-la-web)
   * [Paso 2: Crear tu evento y elegir QR o Código de barras](#paso-2-crear-tu-evento-y-elegir-qr-o-código-de-barras)
   * [Paso 3: Añadir invitados (con Excel o uno por uno)](#paso-3-añadir-invitados-con-excel-o-uno-por-uno)
   * [Paso 4: Imprimir entradas en papel o mandarlas por WhatsApp](#paso-4-imprimir-entradas-en-papel-o-mandarlas-por-whatsapp)
   * [Paso 5: Validar entradas en la puerta](#paso-5-validar-entradas-en-la-puerta)
   * [Paso 6: Cómo ven sus entradas los asistentes](#paso-6-cómo-ven-sus-entradas-los-asistentes)
   * [Panel del Administrador Principal (opciones extra)](#panel-del-administrador-principal-opciones-extra)
3. [Parte 2: Cómo tener TU PROPIA web gratis en internet (en 5 minutos)](#-parte-2-cómo-tener-tu-propia-web-gratis-en-internet-en-5-minutos)
4. [Parte 3: Cómo abrirla solo en tu ordenador (sin internet público)](#-parte-3-cómo-abrirla-solo-en-tu-ordenador-sin-internet-público)
5. [Parte 4: Preguntas frecuentes (dudas normales)](#-parte-4-preguntas-frecuentes)

---

## ✨ ¿Qué puede hacer esta web? (Resumen sin palabras raras)

Esta web está pensada para tres tipos de personas. Así funciona para cada una:

### 🙋 1. Para los asistentes (las personas que van a tu evento)
* Entran con su correo electrónico y su contraseña (y pueden editar su nombre visible o cambiar su contraseña cuando quieran desde **Mi cuenta y seguridad**).
* Ven arriba sus **Próximas entradas activas** (con tarjeta destacada de su próximo evento, cuenta atrás, buscador y filtros), y al final del listado sus **Entradas usadas y expiradas** (marcadas como **USADA** con la hora exacta o **EXPIRADA** al día siguiente del evento).
* Pueden copiar su código en 1 toque, **añadir el evento al calendario (`.ics`)**, abrir **Cómo llegar** en Google Maps, compartir el resumen o descargar la entrada en PNG.
* Al tocar **Ampliar QR / barras**, el código se hace **gigante sobre fondo blanco brillante** (manteniendo la pantalla encendida) y, si llevan varias entradas juntas (por ejemplo, de una familia), pueden pasar entre ellas con flechas sin cerrar la pantalla.

### 📋 2. Para los organizadores y el personal de puerta
* **Elige el formato de entrada:** puedes crear cada evento con **Código QR** (rápido y sencillo, con tu logo en el centro) o con **Código de barras** (ideal si tienes pistolas lectoras USB o Bluetooth como las de un supermercado).
* **Sube tu lista de Excel o añade a mano:** puedes importar una hoja de Excel entera o apuntar a una persona en 5 segundos. Además, puedes crear **varias entradas distintas de golpe** para la misma persona (por ejemplo, 4 entradas para una misma familia, cada una con su propio código único) y también dar de alta **cuentas completas de usuarios asistentes por Excel** con su propia plantilla descargable.
* **Imprime o manda por WhatsApp:** genera folios A4 listos para imprimir y recortar, o descarga una carpeta `.zip` con **todas las entradas completas en foto** (con nombre, evento, fecha, lugar, tu logo y el código) para mandarlas por WhatsApp.
* **Escanea como quieras en la puerta:**
  * Con la cámara de cualquier **móvil o tablet**.
  * Con cualquier **cámara conectada al ordenador** (la del portátil o una cámara USB externa).
  * Con una **pistola lectora de códigos de barras** conectada al ordenador o tablet.
  * Escribiendo el código a mano o **buscando al invitado por nombre, correo o DNI** si se quedó sin batería.
* **Funciona aunque se vaya internet:** antes de abrir puertas pulsas un botón para guardar la lista en el móvil y puedes seguir escaneando sin cobertura; cuando vuelve internet, se actualiza todo solo.
* **Deshacer escaneos al instante desde el escáner:** si escaneas una entrada por error, puedes deshacerla en 1 toque desde la tarjeta verde, desde el historial instantáneo de últimos escaneos o desde la búsqueda manual (tanto con internet como sin conexión).
* **Antifraude y control total:** códigos protegidos contra falsificaciones, alertas con sonidos distintos si alguien intenta entrar dos veces, **lista negra** para bloquear correos/teléfonos/DNI conflictivos, botón para **anular una entrada perdida en 1 clic** y **horarios límite** (por ejemplo, «entrada válida solo hasta la 01:00»).
* **Tu propio diseño:** pon tu **propio logo** (aparece en la web, en las entradas y dentro del QR), crea tus propias **etiquetas** (VIP, Familia, Menor, Personal o las que tú quieras) y elige entre **Modo Claro y Modo Oscuro**.

### 👑 3. Para el Administrador principal (el dueño de la web)
* Cambia su propio **usuario y contraseña** desde la propia web.
* Crea cuentas para **otros organizadores** (con opción de ponerles un límite de eventos o una fecha de caducidad, cambiarles el nombre de usuario o pausarlos al instante sin borrar sus datos).
* **Alta masiva con Plantilla Excel Maestra:** sube una sola hoja de Excel con nombres de usuario y contraseñas para crear de golpe decenas de cuentas de asistentes u organizadores.
* **Gestión directa de usuarios:** puede ver todos los usuarios registrados, verificar cuentas en 1 clic y **regenerar contraseñas en pantalla** al instante sin depender de que llegue un correo.
* **Modo Standby (Pausa temporal):** un botón para poner la web en descanso temporal mientras haces cambios, pudiendo elegir **qué partes se apagan y cuáles siguen activas**, e incluso elegir qué personas concretas pueden seguir entrando durante el mantenimiento.

---

# 📖 Parte 1: Cómo usar la web paso a paso

No hace falta instalar nada en el móvil ni en el ordenador. Todo funciona abriendo el enlace en cualquier navegador (Chrome, Safari, Edge…).

---

### Paso 1: Entrar en la web

Al abrir la web verás una **única pantalla de acceso** muy sencilla para todo el mundo:

![Pantalla principal de acceso](docs/screenshots/01-pantalla-acceso.png)

* **Si eres Asistente, Organizador o Administrador:** escribe tu **correo electrónico o usuario** y tu **contraseña**, y pulsa **Entrar**.
  * *¿Tienes cuenta de asistente y también cuenta de organizador?* La web lo detecta automáticamente y te pregunta con dos botones grandes **«¿Cómo quieres entrar ahora?»** para que elijas.
* **Si solo vas a ayudar en la puerta con un código de evento:** pulsa la pestaña **Código de evento** y escribe la contraseña corta que te ha dado el organizador. Entrarás directo a ese evento sin ver los demás.
* **Si es tu primera vez:**
  * Los asistentes pueden pulsar **Crear cuenta** para registrarse con su correo y ver sus entradas.
  * Quien quiera ser organizador puede pulsar **Solicitar acceso como organizador**, donde se explica cómo pedir cuenta al administrador.
* **Si olvidaste tu contraseña:** pulsa **¿Has olvidado tu contraseña?** y te explicará paso a paso cómo pedir una nueva al administrador del evento.

> 💡 **Si acabas de instalar tu propia copia:** inicia sesión con el usuario y la contraseña que configuraste al crear tu web (en tus variables de entorno `APP_USERNAME` y `APP_PASSWORD`). Luego podrás cambiarlos en cualquier momento desde el panel de administrador.

---

### Paso 2: Crear tu evento y elegir QR o Código de barras

Cuando entras como Administrador u Organizador llegas a tu menú de eventos:

![Menú principal de eventos](docs/screenshots/02-menu-eventos.png)

Para crear un evento nuevo, pulsa **Crear nuevo evento** y rellena unos pocos datos:
1. **Nombre del evento** (por ejemplo: *Comida de Navidad 2026*).
2. **Fecha y lugar** (opcional, pero queda genial impreso en las entradas).
3. **Contraseña de puerta del evento** (una clave fácil para dársela a los compañeros que vayan a escanear en la puerta).
4. **Formato de los códigos:** elige entre:
   * 🔳 **Código QR** — el cuadrado clásico, rápido de leer con cualquier móvil y con tu logo en el centro.
   * ▌║ **Código de barras** — barras verticales clásicas, perfecto si usas **pistolas lectoras profesionales** conectadas al ordenador o tablet.

Desde esta misma pantalla también puedes pulsar **Personalizar logo y etiquetas** para subir el logotipo de tu asociación/empresa y crear tus propias etiquetas de entrada (además de las que ya vienen: *Familia*, *Personal*, *VIP*, *Menor de edad*, *Con consumición*, *Prensa*), y descargar la **plantilla de Excel para crear cuentas completas de usuarios asistentes** de golpe.

---

### Paso 3: Añadir invitados (con Excel o uno por uno)

Al abrir tu evento verás 3 pestañas arriba. La primera es **Gestión y Excel**:

![Pestaña de Gestión y Excel](docs/screenshots/03-gestion-excel.png)

Tienes dos maneras muy fáciles de meter a tu gente (y puedes combinar ambas):

#### Opción A — Subir una lista de Excel (si tienes muchas personas)
1. Pulsa **Descargar plantilla Excel** para bajar un archivo de ejemplo ya preparado.
2. Ábrelo con Excel, Google Sheets o LibreOffice y rellena una fila por persona:

| Columna | ¿Qué se escribe aquí? | ¿Es obligatorio? |
| :--- | :--- | :---: |
| **Nombre** | El nombre de la persona | Sí |
| **Apellidos** | Sus apellidos | Opcional |
| **Email** | Su correo (si lo pones, verá su entrada en «Mis Entradas») | Opcional |
| **Tipo_Entrada** | Por ejemplo: *Familia*, *VIP*, *Personal*… | Opcional |
| **Cantidad** | Cuántas entradas distintas crearle a esa persona (ej. `3` genera 3 entradas con 3 códigos distintos). Si lo dejas vacío, crea `1`. | Opcional |
| **Codigo_Unico** | Déjalo **vacío** y la web inventará un código único seguro para cada entrada | Opcional |
| **Ha_Entrado** | Déjalo vacío (la web pondrá `NO` automáticamente) | Opcional |
| **Hora_Entrada** | Déjalo vacío (se rellena solo cuando entren en la puerta) | Opcional |

3. Guarda el archivo y súbelo pulsando **Subir Excel (.xlsx)**. ¡Listo!

#### Opción B — Añadir a mano (si se apunta alguien tarde o quieres crear varias entradas rápidas)
1. Rellena el pequeño formulario de **Añadir asistente manualmente**.
2. En **Nº de entradas (códigos distintos)** elige si quieres crearle `1`, `2`, `3`, `4`, `5` o las que necesites (hasta 200 de golpe). Todas llevarán su nombre pero cada una tendrá su propio QR o código de barras único.
3. Pulsa **Añadir**.

#### Qué más puedes hacer desde esta pestaña:
* **Ver contadores en directo:** cuántas entradas hay en total, cuántas han entrado y cuántas faltan.
* **Deshacer un escaneo por error:** pulsa el botón `SÍ / NO` en la fila de cualquier persona.
* **Anular una entrada perdida o robada:** pulsa **Anular** en su fila; desde ese segundo, esa entrada quedará bloqueada aunque intenten usarla.
* **Lista negra y horarios permitidos:** puedes bloquear un correo, teléfono o DNI para que no pueda entrar, o decir que un tipo de entrada solo vale dentro de una franja horaria (por ejemplo, de `18:00` a `21:00`).
* **Descargar Excel actualizado:** al final del evento descargas tu archivo de Excel con quién vino y la hora exacta a la que entró cada persona.

---

### Paso 4: Imprimir entradas en papel o mandarlas por WhatsApp

Ve a la segunda pestaña: **Entradas para Imprimir**.

![Pestaña de entradas para imprimir](docs/screenshots/04-entradas-imprimir.png)

Aquí puedes comprobar el título, fecha, lugar, tu logo y elegir si quieres que las entradas se muestren con **QR** o con **Código de barras**. Luego tienes dos botones grandes:

1. **🖨️ Imprimir / Guardar en PDF:** abre el papel en formato folio A4 con las entradas bien colocadas y **líneas de puntos para recortarlas** con tijeras (sin menús ni botones molestos).
2. **📦 Descargar todas las entradas (.zip):** te descarga una carpeta comprimida con **una foto individual por cada entrada**, lista para enviársela a cada invitado por WhatsApp o correo:

<p align="center">
  <img src="docs/screenshots/05-entrada-completa-zip.png" alt="Ejemplo de entrada individual descargada" width="380" />
</p>

---

### Paso 5: Validar entradas en la puerta

Llega el día del evento. Ve a la tercera pestaña: **Lector de Acceso (Escáner)**.

![Escáner de acceso en puerta](docs/screenshots/06-escaner-qr.png)

Tienes **3 formas muy cómodas** de comprobar una entrada:

1. **🔫 Con pistola lectora de códigos de barras (USB o Bluetooth) o escribiendo el código:**
   * En la parte superior verás el recuadro **Lector de pistola USB / código manual**.
   * Si usas una pistola lectora (como las de una tienda), deja encendido el botón **Auto-foco pistola: ON**. Solo tienes que apuntar con la pistola al código de barras y pulsar el gatillo: la web la valida y suena al instante, lista para la siguiente persona sin tocar el teclado.
   * Si prefieres escribir el código a mano, escríbelo ahí y pulsa `Enter`.
2. **📷 Con cámara (móvil, tablet o cámara USB del ordenador):**
   * Pulsa **Activar cámara**.
   * Si estás en un ordenador con varias cámaras (la del portátil + una cámara USB externa, o el iPhone conectado), elige la que quieras en el desplegable **Cámara conectada**.
   * Si está oscuro, pulsa el botón de **Linterna**.
3. **🔎 Si un invitado se quedó sin batería o tiene la pantalla rota:**
   * Usa la **Búsqueda manual de respaldo** justo debajo: escribe su nombre, apellidos, correo o DNI y valídalo en un toque.

#### ¿Qué significan los colores y pitidos al escanear?
* 🟢 **VERDE + pitido agradable — «ACCESO PERMITIDO»:** la entrada es auténtica y válida. Aparecen en grande el nombre y sus etiquetas (*VIP*, *Menor*, etc.) y queda marcada como usada con la hora exacta.
* 🟠 **NARANJA + doble aviso — «ENTRADA YA UTILIZADA»:** alguien ya pasó con ese código antes. Te muestra **a qué hora entró y hace cuántos minutos** para evitar copias o reenvíos.
* 🔴 **ROJO + tono grave — «ACCESO DENEGADO»:** el código no existe, está anulado, la persona está en la lista negra o está intentando entrar fuera de su horario permitido.

#### 3 botones muy prácticos para el personal de puerta:
* ⚡ **Modo ráfaga:** valida personas una detrás de otra sin tener que cerrar ninguna ventana entre entrada y entrada (ideal cuando hay cola).
* 👁️ **Modo consulta:** te deja leer una entrada para ver de quién es y qué etiquetas tiene **sin gastarla**.
* 📶 **Descargar para usar sin internet:** púlsalo antes de abrir las puertas si en el local hay poca cobertura. Aunque te quedes sin Wi-Fi ni datos, podrás seguir escaneando y detectando duplicados; en cuanto vuelva la señal, todo se sincronizará solo.

---

### Paso 6: Cómo ven sus entradas los asistentes

Cuando un invitado entra con su correo electrónico y contraseña, ve directamente su apartado **Mis Entradas**:

* Arriba aparecen sus **Próximas entradas activas** (con tarjeta destacada de su próximo evento, cuenta atrás, buscador y filtros).
* Cada entrada activa incluye botones rápidos para **Añadir al calendario (`.ics`)**, **Cómo llegar (Google Maps)**, **Copiar código**, **Compartir** y **Descargar PNG**.
* Al pulsar **Ampliar QR / barras**, el código ocupa toda la pantalla sobre fondo blanco brillante (manteniendo la pantalla encendida) y permite pasar entre varias entradas seguidas con flechas (`← 1 / N →`).
* En cuanto una entrada se escanea en la puerta o pasa el día del evento, baja automáticamente al final de su pantalla en la sección **Entradas usadas y expiradas** (marcada claramente como **USADA** con la hora de entrada o **EXPIRADA**).
* Desde la pestaña **Mi cuenta y seguridad** puede editar su nombre visible, cambiar su propia contraseña, descargar una copia de sus datos o borrar su cuenta cuando quiera.

---

### Panel del Administrador Principal (opciones extra)

Si entras con la cuenta de **Administrador principal**, en el menú de eventos tendrás además estas herramientas exclusivas:

* **🔑 Cambiar mi usuario y contraseña:** modifica tu nombre de administrador y tu clave sin tocar archivos ni código.
* **👥 Cuentas de Organizadores:** crea cuentas para que otras personas gestionen sus propios eventos. Puedes:
  * Elegir su nombre de usuario (y cambiarlo más adelante si lo necesitas).
  * Ponerles un **límite máximo de eventos** o una **fecha de caducidad** (y cambiarlos cuando quieras sin borrarles la cuenta).
  * Copiar un **mensaje de bienvenida** listo para pegar y mandarles por correo o WhatsApp.
  * **Pausar o revocar** su acceso al instante.
  * **Cambiar el dueño de un evento** si quieres pasárselo a otro organizador.
* **📥 Alta masiva de usuarios por Excel (Plantilla Maestra):** descarga la plantilla de Excel especial de usuarios, escribe una lista con usuarios y contraseñas (tanto asistentes normales como organizadores) y súbela para crear todas las cuentas de una sola vez.
* **👤 Usuarios registrados:** busca a cualquier asistente, verifica su cuenta en 1 clic si no le llegó el correo, o **regenérale una contraseña nueva en pantalla** (sin enviar correos) para dársela directamente.
* **📋 Reportes de actividad (organizadores y usuarios básicos):** desde cualquier organizador o usuario registrado puedes abrir y descargar en **Excel (.xlsx)** un reporte completo de todos sus movimientos (eventos creados, usuarios registrados por Excel **sin contraseñas**, entradas, escaneos en puerta, **errores que les haya dado la app** y **todos los cambios que haya hecho el administrador** sobre su cuenta).
* **⏸️ Modo Standby (Pausa temporal):** si vas a hacer cambios o pruebas en la web, activa el Modo Standby, escribe un mensaje explicativo, marca con casillas **qué funciones quieres pausar y cuáles dejar activas**, y añade si quieres a las personas (organizadores o usuarios) que **sí podrán seguir entrando** mientras tanto. Tú como administrador principal nunca te quedas bloqueado.

---

# 🌐 Parte 2: Cómo tener TU PROPIA web gratis en internet (en 5 minutos)

Si quieres tener **tu propia página web privada** con tu propio enlace para usarla desde cualquier móvil del mundo (sin pagar ni un euro), solo tienes que seguir estos pasos. **No hace falta saber programar nada.**

### 📚 Mini diccionario de 3 palabras (para no perderse)
Para publicar una web gratis en internet usamos 3 páginas gratuitas muy famosas:
1. **GitHub** → Es como una carpeta pública donde ya está guardado este programa listo para copiar.
2. **Turso** → Es el **archivador gratuito en internet** donde se guardarán tus eventos y listas de invitados para que no se borren nunca.
3. **Vercel** → Es el **encendedor gratuito** que pone tu web en marcha y te regala un enlace tipo `https://tus-eventos.vercel.app`.

---

### Paso A: Crear tu archivador gratuito (Turso) — 2 minutos

1. Entra en **[turso.tech](https://turso.tech)** y pulsa **Sign Up** (puedes entrar con tu cuenta de Google o de GitHub).
2. Una vez dentro, pulsa **Create Database** (Crear base de datos):
   * Ponle el nombre que quieras, por ejemplo `mis-eventos`.
   * Elige una ubicación cercana (por ejemplo, Europa / Fráncfort o Londres) y pulsa **Create**.
3. Ahora necesitas copiar **dos textos** (son la dirección y la llave de tu archivador):
   * Pulsa sobre tu base de datos y copia la dirección que empieza por `libsql://...` → Guárdala en un bloc de notas.
   * Pulsa el botón **Create Token** (Crear llave), elige **Read & Write** (Lectura y escritura) y **Never expire** (No caduca), y copia el código largo que aparece → Guárdalo también en el bloc de notas.

> ⚠️ **Consejo:** guarda esos dos textos solo para ti; son la llave de tu lista de invitados.

---

### Paso B: Encender tu web gratis (Vercel) — 2 minutos

1. Haz clic en este botón azul/negro:

   [![Crear mi web gratis en Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Ffalinbt%2Fcontrol-de-acceso-qr&env=TURSO_DATABASE_URL,TURSO_AUTH_TOKEN,APP_USERNAME,APP_PASSWORD,SESSION_SECRET&envDescription=Rellena%20los%205%20datos%20siguiendo%20la%20tabla%20de%20abajo)

2. Inicia sesión en Vercel con tu cuenta de **GitHub** (si no tienes cuenta de GitHub, créala gratis en 30 segundos en [github.com](https://github.com)).
3. Ponle un nombre a tu copia (por ejemplo `entradas-mi-asociacion`) y pulsa **Create**.
4. Te saldrán **5 casillas** para rellenar. Rellénalas así:

| Nombre de la casilla | ¿Qué debes pegar o escribir aquí? |
| :--- | :--- |
| `TURSO_DATABASE_URL` | El primer texto que copiaste de Turso (empieza por `libsql://...`) |
| `TURSO_AUTH_TOKEN` | El código largo que copiaste de Turso al pulsar *Create Token* |
| `APP_USERNAME` | El nombre de usuario que quieras elegir para ti (ejemplo: `tu_usuario`) |
| `APP_PASSWORD` | Una contraseña segura que solo sepas tú (ejemplo: `MiEvento2026!`) |
| `SESSION_SECRET` | Escribe una frase larga y secreta inventada de al menos 35 letras/números (ejemplo: `mi-frase-super-secreta-para-eventos-2026-xyz987`) |

5. Pulsa el botón **Deploy** y espera 1 minuto mientras se enciende todo automáticamente.

🎉 **¡ENHORABUENA!** Cuando termine verás confeti en pantalla y un enlace como `https://entradas-mi-asociacion.vercel.app`. Ya puedes abrirlo desde cualquier ordenador o móvil del mundo.

---

# 💻 Parte 3: Cómo abrirla solo en tu ordenador (sin subirla a internet)

Si prefieres encender la web únicamente en tu ordenador (y conectarte desde tu móvil usando el Wi-Fi de casa), sigue estos 5 pasos sencillos:

### 1. Instala Node.js (solo se hace una vez en la vida)
Entra en **[nodejs.org](https://nodejs.org)**, descarga el botón verde que dice **LTS** e instálalo dando a *Siguiente → Siguiente → Finalizar* como cualquier programa normal.

### 2. Descarga esta web a tu ordenador
1. Arriba a la derecha de esta página de GitHub, pulsa el botón verde **`<> Code`** y luego **Download ZIP**.
2. Descomprime el archivo descargado (haz doble clic en Mac, o clic derecho → *Extraer todo* en Windows).

### 3. Crea el archivo de llaves `.env`
Dentro de la carpeta descomprimida, crea un archivo de texto llamado exactamente **`.env`** (con el punto delante y sin `.txt` al final) y pega dentro tus datos (puedes copiarlos del archivo `.env.example` que ya viene incluido):

```env
TURSO_DATABASE_URL="libsql://pega-aqui-tu-direccion-de-turso.turso.io"
TURSO_AUTH_TOKEN="pega-aqui-tu-llave-larga-de-turso"
APP_USERNAME="elige-tu-usuario"
APP_PASSWORD="elige-una-contrasena-segura"
SESSION_SECRET="escribe-aqui-una-frase-larga-inventada-de-35-caracteres-o-mas"
```

### 4. Enciende la web
Abre la ventana de comandos dentro de esa carpeta:
* **En Windows:** abre la carpeta, haz clic arriba en la barra de dirección, escribe `cmd` y pulsa `Enter`.
* **En Mac:** haz clic derecho sobre la carpeta → *Servicios* → *Nueva terminal en la carpeta*.

Ahora escribe estas dos órdenes (pulsando `Enter` después de cada una):

```bash
npm install
```
*(Espera 1 minuto mientras descarga lo necesario; esto solo hace falta la primera vez).*

```bash
npm run dev
```

### 5. ¡Ábrela en tu navegador!
Al instante verás los enlaces en la pantalla:
* **En tu propio ordenador:** abre `http://localhost:3001`
* **En tu móvil (conectado al mismo Wi-Fi):** abre el enlace `https://192.168.X.X:3000` que te mostrará la propia ventana *(la primera vez el móvil te avisará de que es una página local de tu ordenador; pulsa «Avanzado» → «Continuar» para que te deje usar la cámara).*

---

# ❓ Parte 4: Preguntas frecuentes

### 💰 ¿De verdad es 100 % gratis?
**Sí.** Tanto esta aplicación como los planes gratuitos de GitHub, Turso y Vercel son gratuitos y te dan margen de sobra para miles de entradas y decenas de eventos sin meter tarjeta bancaria.

### 🔐 ¿Cuál es el usuario y contraseña al entrar por primera vez?
El usuario y contraseña que configuraste tú mismo en `APP_USERNAME` y `APP_PASSWORD` al instalar tu copia. Una vez dentro, puedes cambiarlos cuando quieras desde el botón **Mi acceso** en el panel de administrador.

### 📶 ¿Qué pasa si en el local donde hago el evento no hay cobertura ni Wi-Fi?
Antes de empezar el evento (cuando todavía tengas Wi-Fi), entra en la pestaña del **Escáner** y pulsa **Descargar para usar sin internet**. Así el móvil guarda la lista protegida en su memoria y podrás seguir escaneando entradas sin internet. Cuando recuperes cobertura, se actualiza todo automáticamente.

### 📱 ¿Pueden escanear varias personas a la vez en distintas puertas?
**Sí.** Puedes dar la contraseña corta del evento a 2, 5 o 10 compañeros. Todos escanean a la vez y se sincronizan al segundo: si alguien entra por la Puerta 1, un segundo después la Puerta 2 ya sabe que esa entrada se ha usado.

### 🔫 ¿Puedo usar una pistola de códigos de barras o una cámara USB conectada al portátil?
**¡Sí!**
* Para **pistolas lectoras USB o Bluetooth:** al crear el evento elige **Código de barras**, abre el escáner, deja activado **Auto-foco pistola: ON** y simplemente dispara a las entradas.
* Para **cámaras externas USB o webcams:** abre el escáner y elige tu cámara en el menú desplegable **Cámara conectada**.

### 🔑 ¿Qué hago si a un asistente se le olvida la contraseña o no le llega el correo?
Como Administrador principal, entra en **Usuarios registrados**, busca a la persona y pulsa **Regenerar contraseña** (te muestra una clave nueva en pantalla al instante sin necesidad de enviar correos) o **Verificar cuenta** si tenía el correo sin confirmar.

### ⏸️ ¿Cómo puedo cerrar la web un rato mientras preparo novedades?
En el panel de Administrador pulsa **Modo Standby**. Podrás activar un aviso temporal, elegir qué apartados se pausan y cuáles no, y añadir en la lista de excepciones a las personas que sí puedan seguir entrando mientras haces tus cambios.

### ↩️ ¿Qué hago si alguien escanea una entrada por accidente?
No hace falta salir del escáner: puedes pulsar **Deshacer este acceso** directamente en la tarjeta verde que acaba de aparecer, en el botón **Deshacer** junto a cualquiera de los últimos asistentes en el **Historial instantáneo** del escáner, o desde la búsqueda manual de puerta (y también sigue disponible en **Gestión y Excel**). La entrada vuelve al instante a estado **Pendiente**.

### 🔇 ¿Por qué no suena el pitido cuando escaneo con el móvil?
Comprueba que el móvil no tenga activado el modo silencio y pulsa el botón de probar sonido dentro del escáner para darle permiso al navegador a reproducir audio.

---

## 🤝 Comparte y licencia

Este proyecto es de **código abierto bajo licencia libre MIT** ([LICENSE](LICENSE)). Puedes usarlo gratis para tus eventos personales, asociaciones, colegios o empresas, y adaptarlo libremente.

* ⭐ Si te ha servido, **dale una estrella (Star)** arriba en GitHub.
* 🤖 ¿Quieres crear tu propia versión personalizada desde cero con **Antigravity**? Usa el prompt listo para copiar y pegar en [PROMPT_ANTIGRAVITY.md](PROMPT_ANTIGRAVITY.md).
* 💬 ¿Tienes una sugerencia o encontraste algún fallo? Abre un comentario en la pestaña **Issues** de GitHub.
