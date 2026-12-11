import 'dotenv/config';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import express from 'express';
import { app } from './app.js';
import { ensureSslCerts } from './ssl.js';

const PORT = Number(process.env.PORT || 3000);
const HTTP_PORT = Number(process.env.HTTP_PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const { key, cert, ips } = ensureSslCerts();
  const httpsServer = https.createServer({ key, cert }, app);
  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        host: HOST,
        hmr: {
          server: httpsServer,
        },
      },
      appType: 'spa',
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(HTTP_PORT, HOST);

  httpsServer.listen(PORT, HOST, () => {
    const divider = '═'.repeat(64);
    console.log('');
    console.log(`\x1b[36m${divider}\x1b[0m`);
    console.log(`\x1b[1m\x1b[32m  Control de Acceso QR — Servidor HTTPS + Turso activo\x1b[0m`);
    console.log(`\x1b[36m${divider}\x1b[0m`);
    console.log(`  Modo:           ${IS_PROD ? 'Producción' : 'Desarrollo (Vite + Express)'}`);
    console.log(`  Base de datos:  Turso (${process.env.TURSO_DATABASE_URL || 'NO CONFIGURADA'})`);
    console.log(`  PC (HTTPS):     \x1b[1mhttps://localhost:${PORT}\x1b[0m`);
    console.log(`  PC (HTTP):      \x1b[1mhttp://localhost:${HTTP_PORT}\x1b[0m (sin aviso de certificado)`);
    if (ips.length > 0) {
      for (const ip of ips) {
        console.log(`  Móvil (Wi-Fi):  \x1b[1m\x1b[33mhttps://${ip}:${PORT}\x1b[0m`);
      }
    } else {
      console.log(`  Móvil (Wi-Fi):  No se detectó una IP de red local.`);
    }
    console.log('');
    console.log(`  \x1b[2mContraseña de acceso: variable APP_PASSWORD (por defecto: evento2026)\x1b[0m`);
    console.log(`\x1b[36m${divider}\x1b[0m`);
    console.log('');
  });
}

startServer().catch((err) => {
  console.error('Error fatal al iniciar el servidor:', err);
  process.exit(1);
});
