# Control de Acceso QR

Aplicación web en español para gestionar asistentes desde Excel (`.xlsx`), generar e imprimir entradas con códigos QR en formato A4 y validar accesos en la puerta del evento desde ordenador o teléfono móvil.

Conectada a **Turso (libSQL / SQLite en la nube)**, protegida por contraseña (`APP_PASSWORD`) y lista para desplegar de forma gratuita en **Vercel**.

## Variables de entorno

Copia `.env.example` a `.env` en local o configúralas en **Vercel → Settings → Environment Variables**:

- `TURSO_DATABASE_URL`: URL `libsql://...` de tu base de datos Turso.
- `TURSO_AUTH_TOKEN`: token de autenticación de Turso.
- `APP_PASSWORD`: contraseña de acceso a la aplicación (si no se define, usa `evento2026` por defecto).

## Desarrollo local

```bash
npm install
npm run dev
```

- **Ordenador (HTTP):** `http://localhost:3001`
- **Ordenador (HTTPS):** `https://localhost:3000`
- **Móvil en la misma Wi-Fi:** `https://<TU-IP-LOCAL>:3000`

## Despliegue en Vercel

1. Sube este repositorio a GitHub (`.env` está excluido en `.gitignore`).
2. Importa el repositorio en [Vercel](https://vercel.com/new).
3. Añade las variables de entorno `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` y `APP_PASSWORD`.
4. Pulsa **Deploy**: Vercel construirá automáticamente el frontend (`dist/`) y las funciones serverless (`/api/index.js`) usando [vercel.json](vercel.json), sin escritura de archivos temporales en disco.
