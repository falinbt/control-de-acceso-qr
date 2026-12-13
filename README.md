# 🎟️ Control de Acceso QR

![Licencia MIT](https://img.shields.io/badge/Licencia-MIT-22c55e?style=for-the-badge)
![100% Gratis](https://img.shields.io/badge/Coste-100%25_Gratis-4f46e5?style=for-the-badge)
![Idioma Español](https://img.shields.io/badge/Idioma-Espa%C3%B1ol-f59e0b?style=for-the-badge)
![React + Express + Turso](https://img.shields.io/badge/Stack-React_%7C_Express_%7C_Turso-0f172a?style=for-the-badge)

**Control de Acceso QR** es una aplicación web gratuita y de código abierto pensada para organizar el acceso con entradas QR en cualquier evento (festivales, campamentos, comidas, galas, asociaciones, grupos scouts...) de forma sencilla, rápida y **100 % gratuita**, sin necesidad de saber programar ni pagar programas caros.

[![Desplegar gratis en Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Ffalinbt%2Fcontrol-de-acceso-qr&env=TURSO_DATABASE_URL,TURSO_AUTH_TOKEN,APP_PASSWORD&envDescription=Pega%20tu%20URL%20y%20Token%20gratuitos%20de%20Turso%20y%20elige%20tu%20contrase%C3%B1a%20de%20administrador)

> ⭐ **¿Te ha resultado útil para tu evento o asociación?** Dale a la estrella (**Star**) arriba a la derecha para ayudar a que más gente encuentre esta herramienta gratuita.

Con esta web puedes:
- 📋 Subir una lista de asistentes desde **Excel** (o añadir personas a mano en 5 segundos).
- 🎫 Generar **entradas bonitas con código QR** listas para **imprimir en folios A4** o para **descargar en un archivo `.zip`** y enviarlas por WhatsApp o correo.
- 📱 Usar la **cámara de cualquier móvil** en la puerta del evento para comprobar si una entrada es válida, si ya se usó antes o si es falsa, con **colores gigantes y 3 sonidos muy distintos**.
- 🗂️ Gestionar **varios eventos independientes** a la vez, cada uno con su propia página web y su propia **contraseña exclusiva** para los voluntarios de puerta.

---

## 📑 Índice

1. [Parte 1: Tutorial completo de uso paso a paso (con capturas)](#-parte-1-tutorial-completo-de-uso-paso-a-paso)
   - [Paso 1: Entrar en la web con contraseña](#paso-1-entrar-en-la-web-con-contraseña)
   - [Paso 2: El Menú de Bienvenida y crear un evento nuevo](#paso-2-el-menú-de-bienvenida-y-crear-un-evento-nuevo)
   - [Paso 3: Subir tu Excel o añadir personas a mano (Gestión y Excel)](#paso-3-subir-tu-excel-o-añadir-personas-a-mano-gestión-y-excel)
   - [Paso 4: Imprimir entradas en papel A4 o descargarlas en ZIP](#paso-4-imprimir-entradas-en-papel-a4-o-descargarlas-en-zip)
   - [Paso 5: Escanear entradas en la puerta con el móvil](#paso-5-escanear-entradas-en-la-puerta-con-el-móvil)
   - [Paso 6: Cambiar de evento o cerrar sesión](#paso-6-cambiar-de-evento-o-cerrar-sesión)
2. [Parte 2: Cómo publicar tu web gratis en internet con Vercel y Turso](#-parte-2-cómo-publicar-tu-web-gratis-en-internet-con-vercel-y-turso)
   - [Mini diccionario para principiantes (sin tecnicismos)](#mini-diccionario-para-principiantes-sin-tecnicismos)
   - [Paso A: Crear tu base de datos gratuita en Turso](#paso-a-crear-tu-base-de-datos-gratuita-en-turso)
   - [Paso B: Publicar la web gratis en Vercel](#paso-b-publicar-la-web-gratis-en-vercel)
   - [Paso C: Cómo cambiar tu contraseña de administrador en Vercel](#paso-c-cómo-cambiar-tu-contraseña-de-administrador-en-vercel)
3. [Parte 3: Cómo hacer que funcione en tu propio ordenador (localhost)](#-parte-3-cómo-hacer-que-funcione-en-tu-propio-ordenador-localhost)
   - [¿Qué significa "localhost"?](#qué-significa-localhost)
   - [Paso 1: Instalar Node.js (solo se hace una vez)](#paso-1-instalar-nodejs-solo-se-hace-una-vez)
   - [Paso 2: Descargar el proyecto en tu ordenador](#paso-2-descargar-el-proyecto-en-tu-ordenador)
   - [Paso 3: Crear el archivo de claves (.env)](#paso-3-crear-el-archivo-de-claves-env)
   - [Paso 4: Encender la web desde la Terminal (Mac y Windows)](#paso-4-encender-la-web-desde-la-terminal-mac-y-windows)
   - [Paso 5: Abrir la web en tu ordenador y en tu móvil por Wi-Fi](#paso-5-abrir-la-web-en-tu-ordenador-y-en-tu-móvil-por-wi-fi)
4. [Parte 4: Dudas frecuentes y solución rápida de problemas](#-parte-4-dudas-frecuentes-y-solución-rápida-de-problemas)

---

# 📘 Parte 1: Tutorial completo de uso paso a paso

No necesitas instalar nada en el móvil ni en el ordenador para usar la web una vez publicada: solo tienes que abrir su enlace en el navegador (Chrome, Safari, Edge...).

---

### Paso 1: Entrar en la web con contraseña

Nada más abrir la web verás una pantalla de bloqueo para evitar que personas ajenas puedan ver los nombres de tus invitados o cambiar la lista:

![Pantalla de acceso con contraseña](docs/screenshots/01-pantalla-acceso.png)

Existen **dos tipos de contraseñas** que puedes escribir aquí:
1. **Contraseña de Administrador** *(por defecto es `admin`, aunque puedes cambiarla por la que quieras)*: te da **control total** para ver todos los eventos, crear nuevos, borrarlos y entrar en cualquiera.
2. **Contraseña exclusiva de un evento** *(opcional, la eliges tú al crear cada evento)*: si se la das a un voluntario que va a estar en la puerta escaneando, al escribirla entrará **únicamente a ese evento** y **no podrá ver ni tocar ningún otro evento**.

Escribe la contraseña (puedes pulsar el icono del ojo para ver lo que escribes) y pulsa el botón azul **Entrar**.

---

### Paso 2: El Menú de Bienvenida y crear un evento nuevo

Si has entrado como **Administrador**, llegarás al **Menú de Bienvenida**, donde aparecen todos tus eventos creados y el botón para crear uno nuevo:

![Menú de bienvenida y creación de nuevo evento](docs/screenshots/02-menu-eventos.png)

#### Cómo crear un evento nuevo:
1. Pulsa el botón blanco **Crear nuevo evento** (arriba a la derecha del recuadro azul oscuro).
2. Rellena los campos:
   - **Nombre del Evento \*** *(obligatorio)*: por ejemplo `Festival Scout Primavera 2026`.
   - **Fecha y Hora** *(opcional)*: por ejemplo `18 de Mayo · 18:30h`. Aparecerá impreso en todas las entradas.
   - **Lugar / Ubicación** *(opcional)*: por ejemplo `Auditorio Municipal`. También aparecerá en las entradas.
   - **Contraseña exclusiva de acceso a este evento** *(opcional)*: si escribes aquí una palabra clave (o pulsas **Generar clave** para que la invente automáticamente), cualquier persona que entre con esa clave solo podrá abrir **este evento**.
3. Pulsa **Crear y abrir evento**. Automáticamente se creará una dirección web propia para ese evento (por ejemplo `/evento/festival-scout-primavera-2026`) y entrarás dentro.

#### Qué puedes hacer en cada tarjeta de evento:
- **Abrir evento →**: entra a gestionar las listas, entradas y escáner de ese evento.
- **🔗 Enlace**: copia el enlace web directo de ese evento para enviarlo por WhatsApp a tu equipo.
- **🔑 Clave exclusiva**: pulsa el ojo para ver la contraseña de puerta o el botón de copiar para compartirla fácilmente.
- **🗑️ Papelera**: elimina ese evento y todos sus asistentes (siempre pide confirmación antes de borrar).

---

### Paso 3: Subir tu Excel o añadir personas a mano (Gestión y Excel)

Al abrir un evento entrarás directamente en la primera pestaña: **Gestión y Excel**. Aquí controlas toda la lista de asistentes:

![Pestaña Gestión y Excel con asistentes y alta manual](docs/screenshots/03-gestion-excel.png)

#### 1. Contadores en tiempo real (parte superior)
Siempre verás 3 tarjetas grandes que se actualizan al instante conforme la gente entra por la puerta:
- **Total asistentes**: cuántas personas hay apuntadas.
- **Han entrado**: cuántas personas han pasado ya el QR (con porcentaje y barra verde).
- **Pendientes**: cuántas faltan por llegar.

#### 2. Subir un archivo Excel (`.xlsx`)
Si ya tienes la lista de asistentes en Excel:
1. Tu archivo Excel (`.xlsx`) debe tener exactamente estas **7 columnas en la primera fila**:
   `Nombre` | `Apellidos` | `Email` | `Tipo_Entrada` | `Codigo_Unico` | `Ha_Entrado` | `Hora_Entrada`
   > 💡 **Truco fácil:** si no quieres crear el Excel desde cero, pulsa el botón **Plantilla (.xlsx)** para descargar un archivo de ejemplo ya preparado con esas 7 columnas exactas y rellénalo con tus datos.
2. **No hace falta inventar códigos:** si dejas la columna `Codigo_Unico` vacía, la web inventará automáticamente un código único e irrepetible para cada persona (por ejemplo `EVT-8F3K9A`). Si dejas `Ha_Entrado` vacía, la pondrá automáticamente en `NO`.
3. Arrastra tu archivo al recuadro punteado (o haz clic en él para buscarlo en tu ordenador).
   - Si ya había personas cargadas, puedes elegir entre **Añadir / actualizar asistentes** (no borra a los que ya estaban) o **Reemplazar toda la lista actual**.

#### 3. Añadir personas a mano sin borrar el Excel
¿Se ha apuntado alguien a última hora o se te olvidó meter a una familia en el Excel? Usa la sección **Añadir asistente manualmente**:
1. Escribe su **Nombre** (obligatorio), **Apellidos** y **Email** (opcional).
2. En **Tipo de Entrada**, elige en el desplegable entre **Familia** *(opción predeterminada)*, **Jefe**, **Jefa** o **Rover**.
   - Si necesitas un tipo distinto (por ejemplo `VIP`, `Invitado`, `Prensa`...), pulsa el botón **Otro** al lado del desplegable y escríbelo libremente.
3. Deja el **Código Único** vacío para que se genere automáticamente (o escribe uno personalizado) y pulsa **Añadir asistente**.

#### 4. Buscar, filtrar, corregir errores y exportar el Excel final
- **Buscador y filtros**: escribe cualquier nombre, apellido o código para encontrar a alguien al instante, o filtra por **Todos**, **Pendientes** o **Han entrado**.
- **Corregir un escaneo accidental**: al final de cada fila hay un botón pequeño (**Marcar SÍ** / **Cambiar a NO**) por si alguien escaneó un QR sin querer y necesitas devolverlo a `NO`, o si quieres dar paso manual a alguien que olvidó su entrada.
- **Exportar Excel Actualizado (.xlsx)**: botón verde que descarga un Excel idéntico al original, pero ya completado con todos los códigos QR generados, quién ha entrado (`SÍ`/`NO`) y la hora exacta a la que entró cada persona.
- **Reiniciar lista**: vacía todos los asistentes de ese evento (pide confirmación antes de borrar).

---

### Paso 4: Imprimir entradas en papel A4 o descargarlas en ZIP

Pulsa la segunda pestaña de arriba: **Entradas para Imprimir**. Aquí la web convierte automáticamente a cada asistente en una entrada con su código QR único:

![Pestaña Entradas para Imprimir con tarjetas y códigos QR](docs/screenshots/04-entradas-imprimir.png)

1. **Personalizar el encabezado**: arriba puedes escribir o corregir el **Título del Evento**, la **Fecha y Hora** y la **Ubicación**. Si pulsas **Guardar datos del evento**, quedará guardado para siempre.
2. **Opción A — Imprimir en papel o guardar en PDF**:
   - Pulsa el botón negro **Imprimir / Guardar en PDF**.
   - Se abrirá la ventana de impresión ocultando todos los menús y botones de la web: solo quedarán las entradas limpias en formato **A4** (2 columnas por hoja), con líneas discontinuas para recortar fácilmente con tijeras y un código QR grande (3,4 × 3,4 cm) para lectura ultrarrápida.
3. **Opción B — Descargar todas las entradas completas en `.zip` (ideal para enviar por WhatsApp)**:
   - Pulsa el botón **Descargar entradas completas (.zip)**.
   - Se descargará una carpeta comprimida con una **imagen PNG individual por cada asistente** (nombrada con su `Nombre_Apellidos.png`).
   - Cada imagen incluye la **entrada completa diseñada**: nombre del evento, fecha, lugar, etiqueta de color con su tipo de entrada, nombre y apellidos en grande, código QR grande y código escrito debajo:

![Ejemplo de entrada completa descargada en el archivo ZIP](docs/screenshots/05-entrada-completa-zip.png)

---

### Paso 5: Escanear entradas en la puerta con el móvil

Pulsa la tercera pestaña: **Lector de Acceso (Escáner)**. Esta pantalla está diseñada con botones grandes y colores llamativos para usarla directamente desde uno o varios teléfonos móviles a la vez en la entrada del evento:

![Pestaña Lector de Acceso con alerta verde de acceso permitido](docs/screenshots/06-escaner-qr.png)

1. **Activar la cámara**: la web intenta abrir automáticamente la cámara trasera del móvil (si te pide permiso de cámara, pulsa **Permitir**). También tienes botones para **Activar/Detener cámara** y para cambiar entre cámara trasera y delantera.
2. **Validación manual (por si un papel está arrugado o roto)**: debajo de la cámara hay un cuadro de texto donde puedes escribir el código que aparece debajo del QR (por ejemplo `EVT-8F3K9A`) y pulsar **Enter** o **Validar código**.
3. **Qué ocurre al leer un código QR (3 casos y 3 sonidos distintos)**:
   - 🟢 **VERDE — `ACCESO PERMITIDO`** *(sonido: acorde alegre ascendente de 3 notas)*: la entrada es válida y nunca se había usado. Se marca automáticamente como `SÍ` en la base de datos junto a la hora exacta (`HH:MM:SS`) y muestra el nombre, tipo de entrada y código.
   - 🟠 **NARANJA / ROJO — `ENTRADA YA UTILIZADA`** *(sonido: doble alerta bitonal de aviso)*: alguien está intentando entrar con un QR que ya pasó antes. **No borra ni cambia la hora original** y te avisa claramente mostrando el dueño de la entrada y la **hora exacta a la que ya entró anteriormente**.
   - 🔴 **ROJO — `CÓDIGO NO ENCONTRADO EN LA LISTA`** *(sonido: triple zumbido grave muy distinguible)*: ese código QR no pertenece a este evento o no existe.
4. **Probar los 3 tonos**: justo encima de la cámara tienes 3 botoncitos (**✓ Permitido**, **⚠ Duplicado**, **✕ No encontrado**) para comprobar el volumen del móvil y reconocer cada sonido antes de abrir puertas.
5. **Pausa automática de 2,5 segundos**: tras cada lectura válida o duplicada, el escáner hace una pequeña pausa de 2,5 segundos (verás una barrita blanca bajando) para que puedas retirar la entrada sin que la cámara la lea dos veces por error.

---

### Paso 6: Cambiar de evento o cerrar sesión

- Si eres **Administrador**, en la esquina superior derecha verás el botón **Cambiar de evento** (en móvil aparece como **Eventos**). Al pulsarlo, te pedirá confirmación en una ventana antes de volver al menú principal de todos tus eventos.
- El botón **Salir** bloquea la web inmediatamente y vuelve a pedir contraseña.

---

# ☁️ Parte 2: Cómo publicar tu web gratis en internet con Vercel y Turso

Si quieres tener tu propia copia de esta aplicación **funcionando las 24 horas en internet, gratis y accesible desde cualquier móvil del mundo** (sin encender tu ordenador), solo necesitas seguir estos pasos. No hace falta saber programar.

### Mini diccionario para principiantes (sin tecnicismos)

Para que la web funcione gratis en internet, se usan 3 páginas gratuitas que trabajan juntas como un equipo:
1. **GitHub** (`github.com`): es como un **Google Drive para guardar los archivos de tu web**.
2. **Turso** (`turso.tech`): es la **libreta digital en la nube** donde se guardan tus eventos, los nombres de los asistentes y quién ha entrado (así nunca se borran los datos).
3. **Vercel** (`vercel.com`): es el **escaparate gratuito** que coge los archivos de GitHub, los conecta con Turso y te regala un enlace público seguro con candado HTTPS (como `https://mi-control-qr.vercel.app`) para que la cámara del móvil funcione en cualquier sitio.

---

### Paso A: Crear tu base de datos gratuita en Turso

1. Entra en [https://turso.tech](https://turso.tech) y pulsa **Sign Up** (puedes entrar con tu cuenta de GitHub o Google, es gratis y no pide tarjeta).
2. Una vez dentro de tu panel de Turso, pulsa **Create Database** (Crear base de datos).
3. Ponle un nombre sencillo sin espacios, por ejemplo `control-acceso-qr`, deja la región por defecto y pulsa **Create**.
4. Cuando se cree, entra en esa base de datos y copia **2 datos** en un bloc de notas temporal (los necesitarás en el Paso B):
   - **Database URL**: empieza siempre por `libsql://...` (ejemplo: `libsql://mi-bd-usuario.turso.io`).
   - **Auth Token**: pulsa el botón **Create Token** (permisos *Read & Write* / Lectura y Escritura) y copia el código largo que aparece.
   > 🔒 **Importante:** guarda ese token en un sitio privado y **nunca lo publiques en internet**.

---

### Paso B: Publicar la web gratis en Vercel

1. **Sube este proyecto a tu cuenta de GitHub**:
   - Entra en [https://github.com/new](https://github.com/new), crea un repositorio **Private** (Privado) y sube los archivos de este proyecto (sin subir ningún archivo `.env`).
2. **Entra en Vercel**:
   - Ve a [https://vercel.com/new](https://vercel.com/new) e inicia sesión con tu cuenta de **GitHub** (plan gratuito *Hobby*).
3. **Importa tu repositorio**:
   - En la lista verás tu repositorio `control-de-acceso-qr`. Pulsa el botón negro **Import**.
4. **Añade las 3 claves secretas (Environment Variables)**:
   - En la pantalla de configuración que aparece, busca y abre la sección **Environment Variables** (Variables de entorno).
   - Aquí le decimos a Vercel dónde está tu base de datos de Turso y cuál será tu contraseña de administrador. Añade estas **3 filas** (una en *Key/Name* y su valor en *Value*, pulsando *Add* tras cada una):

   | Name (Nombre exacto) | Value (Qué debes pegar aquí) |
   | :--- | :--- |
   | `TURSO_DATABASE_URL` | La dirección `libsql://...` que copiaste de Turso en el Paso A |
   | `TURSO_AUTH_TOKEN` | El token largo que copiaste de Turso en el Paso A |
   | `APP_PASSWORD` | La contraseña de administrador que tú elijas (por ejemplo `admin` o una clave personal) |

5. **Pulsa el botón azul `Deploy`**:
   - Espera unos 30–60 segundos mientras Vercel construye tu web automáticamente (ya viene configurado todo en `vercel.json`, no tienes que tocar ningún ajuste técnico).
   - Cuando salga la pantalla de confeti (**Congratulations!**), haz clic en la vista previa o en el enlace `https://tu-proyecto.vercel.app`.
   - ¡Listo! Ya puedes abrir ese enlace desde cualquier móvil en 4G/5G o Wi-Fi y empezar a crear tus eventos (las tablas de la base de datos se crean solas la primera vez que entras).

---

### Paso C: Cómo cambiar tu contraseña de administrador en Vercel

Si algún día quieres cambiar la contraseña principal de administrador:
1. Entra en [https://vercel.com](https://vercel.com) y haz clic en tu proyecto `control-de-acceso-qr`.
2. Ve arriba a **Settings** → en el menú izquierdo pulsa **Environment Variables**.
3. Busca `APP_PASSWORD`, pulsa los tres puntitos (`...`) → **Edit**, escribe la nueva contraseña y guarda (**Save**).
4. Ve arriba a **Deployments**, pulsa los tres puntitos (`...`) del último despliegue y elige **Redeploy** para que la nueva contraseña entre en vigor.

---

# 💻 Parte 3: Cómo hacer que funcione en tu propio ordenador (`localhost`)

### ¿Qué significa "localhost"?

Significa que **tu propio ordenador hace de servidor privado**. La web funciona directamente en tu PC o Mac, y cualquier móvil conectado a la **misma red Wi-Fi** que tu ordenador puede conectarse a ella para escanear códigos QR.

---

### Paso 1: Instalar Node.js (solo se hace una vez)

**Node.js** es el motor gratuito que permite ejecutar esta web en tu ordenador (es como instalar Java o un lector de PDF, solo hay que hacerlo una vez):
1. Entra en [https://nodejs.org](https://nodejs.org).
2. Descarga el botón grande verde que dice **LTS** (versión recomendada).
3. Abre el instalador descargado y pulsa **Siguiente / Continuar** hasta terminar la instalación.

---

### Paso 2: Descargar el proyecto en tu ordenador

1. En esta página de GitHub, pulsa el botón verde **`<> Code`** (arriba a la derecha) y elige **Download ZIP**.
2. Descomprime el archivo `.zip` en una carpeta fácil de encontrar (por ejemplo en tu carpeta `Documentos`, dejándola con el nombre `control-de-acceso-qr`).

---

### Paso 3: Crear el archivo de claves (`.env`)

Dentro de la carpeta del proyecto (al mismo nivel donde ves `package.json` y `README.md`):
1. Busca el archivo llamado `.env.example`, haz una copia suya y cámbiale el nombre a **`.env`** *(exactamente un punto seguido de `env`, sin `.txt` al final)*.
2. Ábrelo con un editor de texto sencillo (Bloc de Notas en Windows o TextEdit en Mac) y pega tus 3 datos así:

```env
TURSO_DATABASE_URL="libsql://pega-aqui-tu-url-de-turso.turso.io"
TURSO_AUTH_TOKEN="pega-aqui-tu-token-largo-de-turso"
APP_PASSWORD="admin"
```

3. Guarda el archivo y ciérralo.
   *(Nota: el archivo `.env` está protegido por `.gitignore`, así que nunca se subirá a GitHub si haces cambios).*

---

### Paso 4: Encender la web desde la Terminal (Mac y Windows)

La **Terminal** es simplemente una ventanita donde escribes una orden de texto para arrancar la web.

#### Cómo abrir la Terminal en tu carpeta:
- **En Mac:**
  1. Abre el **Finder** y busca tu carpeta del proyecto (`control-de-acceso-qr`).
  2. Haz **clic derecho sobre la carpeta** → elige **Servicios** → **Nueva terminal en la carpeta** *(o abre la app "Terminal", escribe `cd ` con un espacio detrás, arrastra la carpeta dentro de la ventana y pulsa Enter)*.
- **En Windows:**
  1. Abre la carpeta del proyecto en el Explorador de archivos.
  2. Haz clic en la barra blanca de arriba donde sale la ruta de la carpeta, borra lo que pone, escribe **`cmd`** y pulsa **Enter**.

#### Los 2 únicos comandos que tienes que escribir:
1. **Primera vez (descarga las piezas necesarias de la web):**
   ```bash
   npm install
   ```
   *(Espera ~30 segundos hasta que termine y vuelva a dejarte escribir).*

2. **Para encender la aplicación siempre que quieras usarla:**
   ```bash
   npm run dev
   ```

Cuando arranque verás un recuadro colorido parecido a este:

```text
════════════════════════════════════════════════════════════════
  Control de Acceso QR — Servidor HTTPS + Turso activo
════════════════════════════════════════════════════════════════
  PC (HTTPS):     https://localhost:3000
  PC (HTTP):      http://localhost:3001 (sin aviso de certificado)
  Móvil (Wi-Fi):  https://192.168.1.50:3000

  Contraseña de acceso: variable APP_PASSWORD (por defecto: admin)
════════════════════════════════════════════════════════════════
```

*(Para apagar el servidor cuando termines, simplemente cierra la ventana de la Terminal o pulsa `Ctrl + C`).*

---

### Paso 5: Abrir la web en tu ordenador y en tu móvil por Wi-Fi

- **En tu ordenador:** abre Chrome, Safari o Edge y escribe **`http://localhost:3001`**. ¡Ya puedes usarla!
- **En tu móvil (para escanear con la cámara):**
  1. Asegúrate de que el móvil está conectado al **mismo Wi-Fi** que tu ordenador.
  2. Escribe en el navegador del móvil la dirección exacta que aparece junto a **`Móvil (Wi-Fi)`** en la Terminal (empieza por **`https://`** y termina en **`:3000`**, por ejemplo `https://192.168.1.50:3000`).
  3. **Aviso de seguridad normal (solo la primera vez en local):** como el certificado de seguridad lo crea tu propio ordenador, el móvil preguntará si confías en la conexión:
     - **En iPhone (Safari):** pulsa **Mostrar detalles** → **Visitar este sitio web**.
     - **En Android (Chrome):** pulsa **Configuración avanzada** → **Continuar a 192.168...**.
  4. ¡Listo! Con eso el navegador del móvil permite abrir la cámara sin ningún bloqueo.

> 💡 **Importante:** si cambias de red Wi-Fi (por ejemplo, pasas del Wi-Fi de casa al del local del evento), tu ordenador tendrá una dirección IP nueva. Solo tienes que cerrar la Terminal y volver a ejecutar `npm run dev` para que te muestre la dirección nueva del móvil automáticamente.

---

# ❓ Parte 4: Dudas frecuentes y solución rápida de problemas

- **¿Pueden escanear varias personas con varios móviles a la vez en distintas puertas?**
  ¡Sí! Como todos los móviles se conectan a la misma base de datos en Turso, si alguien entra por la Puerta 1, al segundo siguiente la Puerta 2 ya sabe que esa entrada está usada y la bloqueará si intentan pasarla otra vez.

- **¿Qué pasa si escaneo una entrada dos veces sin querer?**
  La segunda vez saldrá la pantalla naranja/roja de **ENTRADA YA UTILIZADA** indicando la hora original. Si fue un error y necesitas devolverla a pendiente, ve a la pestaña **Gestión y Excel**, busca a la persona y pulsa **Cambiar a NO**.

- **¿Por qué no suenan los pitidos en mi móvil al escanear?**
  Comprueba que el móvil no tenga el interruptor físico de silencio activado (en iPhone) y pulsa una vez alguno de los botones de **Probar tonos de aviso** en la pestaña del escáner para activar el sonido del navegador.

- **Al subir mi Excel me dice que faltan columnas, ¿qué hago?**
  Pulsa el botón **Plantilla (.xlsx)** en la pestaña **Gestión y Excel**. Se descargará un archivo Excel de ejemplo perfecto; solo tienes que copiar tus nombres en ese archivo respetando los 7 títulos de la fila 1 (`Nombre`, `Apellidos`, `Email`, `Tipo_Entrada`, `Codigo_Unico`, `Ha_Entrado`, `Hora_Entrada`).

- **¿Es obligatorio pagar algo en GitHub, Turso o Vercel?**
  No. Los planes gratuitos de los tres servicios sobran con creces para gestionar eventos con miles de asistentes y escaneos.

---

## 🤝 Comparte y contribuye

Este proyecto es **software libre bajo licencia MIT** ([ver LICENSE](LICENSE)): puedes usarlo, copiarlo y adaptarlo libremente para tus eventos, asociaciones, colegios o grupos.

- ⭐ Si te ayuda a organizar tus eventos, **deja una estrella en GitHub** para darle visibilidad.
- 📣 Compártelo con otros organizadores que necesiten un control de entradas QR gratuito y sin complicaciones.
- 💡 Si encuentras un error o quieres proponer una mejora, puedes abrir un *Issue* en este repositorio.
