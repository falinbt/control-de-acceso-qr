import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const CERTS_DIR = path.resolve(process.cwd(), 'certs');
const KEY_PATH = path.join(CERTS_DIR, 'key.pem');
const CERT_PATH = path.join(CERTS_DIR, 'cert.pem');
const META_PATH = path.join(CERTS_DIR, 'meta.json');

export function getLocalIPv4Addresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [];

  for (const [name, nets] of Object.entries(interfaces)) {
    if (!nets) continue;
    for (const net of nets) {
      if (net.family === 'IPv4' && !net.internal) {
        addresses.push({ interface: name, address: net.address });
      }
    }
  }

  return addresses;
}

export function ensureSslCerts() {
  fs.mkdirSync(CERTS_DIR, { recursive: true });

  const localIps = getLocalIPv4Addresses().map((i) => i.address).sort();
  let needsRegen = !fs.existsSync(KEY_PATH) || !fs.existsSync(CERT_PATH);

  if (!needsRegen && fs.existsSync(META_PATH)) {
    try {
      const meta = JSON.parse(fs.readFileSync(META_PATH, 'utf8'));
      const prevIps = Array.isArray(meta.ips) ? [...meta.ips].sort() : [];
      if (JSON.stringify(prevIps) !== JSON.stringify(localIps)) {
        needsRegen = true;
      }
    } catch {
      needsRegen = true;
    }
  } else if (!fs.existsSync(META_PATH)) {
    needsRegen = true;
  }

  if (needsRegen) {
    const sanEntries = [
      'DNS:localhost',
      'IP:127.0.0.1',
      ...localIps.map((ip) => `IP:${ip}`),
    ];

    const opensslConfigPath = path.join(CERTS_DIR, 'openssl.cnf');
    const opensslConfig = `
[req]
default_bits = 2048
prompt = no
default_md = sha256
x509_extensions = v3_req
distinguished_name = dn

[dn]
C = ES
ST = Local
L = Local
O = Control de Acceso QR
CN = localhost

[v3_req]
subjectAltName = ${sanEntries.join(', ')}
basicConstraints = CA:FALSE
keyUsage = digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
`.trim();

    fs.writeFileSync(opensslConfigPath, opensslConfig, 'utf8');

    execFileSync(
      'openssl',
      [
        'req',
        '-x509',
        '-newkey',
        'rsa:2048',
        '-nodes',
        '-sha256',
        '-days',
        '365',
        '-keyout',
        KEY_PATH,
        '-out',
        CERT_PATH,
        '-config',
        opensslConfigPath,
      ],
      { stdio: 'pipe' }
    );

    fs.writeFileSync(
      META_PATH,
      JSON.stringify({ generatedAt: new Date().toISOString(), ips: localIps }, null, 2),
      'utf8'
    );
  }

  return {
    key: fs.readFileSync(KEY_PATH),
    cert: fs.readFileSync(CERT_PATH),
    ips: localIps,
  };
}
