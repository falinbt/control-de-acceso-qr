import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import app from '../api/index.js';
import { getDb, deleteUserByEmail } from '../server/db.js';
import { sanitizeExcelCellValue } from '../server/excel.js';

function scanDistForSecrets(dir) {
  const forbidden = [/libsql:\/\//i, /eyJhbGci/, /TURSO_AUTH_TOKEN/, /SMTP_PASS/, /SESSION_SECRET/];
  const walk = (p) => {
    for (const entry of fs.readdirSync(p, { withFileTypes: true })) {
      const full = path.join(p, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else {
        const text = fs.readFileSync(full, 'utf8');
        for (const rx of forbidden) {
          assert.equal(rx.test(text), false, `Secret pattern ${rx} leaked in ${full}`);
        }
      }
    }
  };
  walk(dir);
}

async function run() {
  console.log('1. Scanning dist/ bundle for leaked secrets...');
  assert.ok(fs.existsSync(path.resolve('dist/index.html')), 'Run npm run build first');
  scanDistForSecrets(path.resolve('dist'));
  console.log('   OK: 0 secrets found in client bundle.');

  console.log('2. Testing Excel Formula Injection protection...');
  assert.equal(sanitizeExcelCellValue('=CMD()'), "'=CMD()");
  assert.equal(sanitizeExcelCellValue('+1+1'), "'+1+1");
  assert.equal(sanitizeExcelCellValue('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(sanitizeExcelCellValue('Laura'), 'Laura');
  console.log('   OK: Excel formula prefixes neutralized.');

  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${srv.address().port}`;

  const u1Email = 'rgpd.test.user1@ejemplo.es';
  const u2Email = 'rgpd.test.user2@ejemplo.es';
  const createdSlugs = [];

  try {
    await deleteUserByEmail(u1Email);
    await deleteUserByEmail(u2Email);

    console.log('3. Checking HTTP security headers & minimal /api/health...');
    const healthRes = await fetch(`${base}/api/health`);
    const health = await healthRes.json();
    assert.equal(healthRes.status, 200);
    assert.equal(health.ok, true);
    assert.equal(health.database, undefined, '/api/health must not expose database name');
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
    assert.equal(healthRes.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(healthRes.headers.get('x-powered-by'), null);
    assert.ok(healthRes.headers.get('strict-transport-security')?.includes('max-age='));
    console.log('   OK: Security headers present and minimal health response.');

    console.log('4. Verifying email enumeration endpoint removed...');
    const enumRes = await fetch(`${base}/api/user-auth/check-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: u1Email }),
    });
    assert.equal(enumRes.status, 404);
    console.log('   OK: /api/user-auth/check-email removed (404).');

    console.log('5. Testing RGPD mandatory consent & 14+ age verification at registration...');
    const noConsent = await fetch(`${base}/api/user-auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: u1Email,
        password: 'password123',
        acceptPrivacy: false,
        acceptTerms: true,
        confirmAge: true,
      }),
    });
    assert.equal(noConsent.status, 400);

    const noAge = await fetch(`${base}/api/user-auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: u1Email,
        password: 'password123',
        acceptPrivacy: true,
        acceptTerms: true,
        confirmAge: false,
      }),
    });
    assert.equal(noAge.status, 400);

    const reg1 = await fetch(`${base}/api/user-auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: u1Email,
        password: 'password123',
        acceptPrivacy: true,
        acceptTerms: true,
        confirmAge: true,
      }),
    });
    assert.equal(reg1.status, 201);
    const u1Cookie = reg1.headers.get('set-cookie').split(';')[0];
    console.log('   OK: Consent & age checkboxes strictly enforced on backend.');

    console.log('6. Testing encrypted event passwords (AES-256-GCM) & staff-only template...');
    const tplAsUser = await fetch(`${base}/api/attendees/template`, {
      headers: { Cookie: u1Cookie },
    });
    assert.equal(tplAsUser.status, 403, 'User role must not download staff template');

    const admRes = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: process.env.APP_PASSWORD || 'admin' }),
    });
    assert.equal(admRes.status, 200);
    const admCookie = admRes.headers.get('set-cookie').split(';')[0];
    const admHJ = { 'Content-Type': 'application/json', Cookie: admCookie };

    const ev = (
      await (
        await fetch(`${base}/api/events`, {
          method: 'POST',
          headers: admHJ,
          body: JSON.stringify({
            titulo: 'Evento Cumplimiento Test',
            event_date: '2027-06-15',
            ubicacion: 'Sala Seguridad',
            access_password: 'puerta-secreta-rgpd',
          }),
        })
      ).json()
    ).event;
    createdSlugs.push(ev.slug);

    const db = getDb();
    const rawPassRow = await db.execute({
      sql: `SELECT access_password FROM events WHERE id = ?`,
      args: [ev.id],
    });
    assert.ok(
      String(rawPassRow.rows[0].access_password).startsWith('enc:v1:'),
      'Event password must be encrypted at rest with AES-256-GCM'
    );

    const doorLogin = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'puerta-secreta-rgpd' }),
    });
    assert.equal(doorLogin.status, 200);
    console.log('   OK: Event password encrypted at rest (enc:v1:) and functional for login.');

    console.log('7. Testing anti-account-takeover (unverified user sees 0 tickets) + verification...');
    const att1 = (
      await (
        await fetch(`${base}/api/events/${ev.slug}/attendees`, {
          method: 'POST',
          headers: admHJ,
          body: JSON.stringify({
            nombre: 'Ana',
            apellidos: 'Privacidad',
            email: u1Email,
            tipo_entrada: 'Familia',
            codigo_unico: '',
          }),
        })
      ).json()
    ).attendee;

    const unverifiedTickets = await (
      await fetch(`${base}/api/user/tickets`, { headers: { Cookie: u1Cookie } })
    ).json();
    assert.equal(unverifiedTickets.emailVerified, false);
    assert.equal(unverifiedTickets.upcoming.length, 0, 'Unverified user must NOT see tickets');

    const unverifiedPng = await fetch(`${base}/api/user/tickets/${att1.id}/png`, {
      headers: { Cookie: u1Cookie },
    });
    assert.equal(unverifiedPng.status, 403, 'Unverified user must NOT download PNG');

    // Verify ownership using ticket code
    const verCodeRes = await fetch(`${base}/api/user-auth/verify-with-code`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: u1Cookie },
      body: JSON.stringify({ code: att1.codigo_unico }),
    });
    assert.equal(verCodeRes.status, 200);

    const verifiedTickets = await (
      await fetch(`${base}/api/user/tickets`, { headers: { Cookie: u1Cookie } })
    ).json();
    assert.equal(verifiedTickets.emailVerified, true);
    assert.equal(verifiedTickets.upcoming.length, 1);

    // Anti-IDOR: User 2 cannot download User 1's ticket PNG
    const reg2 = await fetch(`${base}/api/user-auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: u2Email,
        password: 'password123',
        acceptPrivacy: true,
        acceptTerms: true,
        confirmAge: true,
      }),
    });
    const u2Cookie = reg2.headers.get('set-cookie').split(';')[0];
    await db.execute({ sql: `UPDATE users SET email_verified = 1 WHERE email = ?`, args: [u2Email] });
    const idorPng = await fetch(`${base}/api/user/tickets/${att1.id}/png`, {
      headers: { Cookie: u2Cookie },
    });
    assert.equal(idorPng.status, 404, 'User 2 must NOT download User 1 ticket PNG');
    console.log('   OK: Anti-takeover verification & cross-user anti-IDOR enforced.');

    console.log('8. Testing RGPD Data Export (JSON) & Cascade Account Deletion (Art. 17)...');
    const expRes = await fetch(`${base}/api/user/export-data`, {
      headers: { Cookie: u1Cookie },
    });
    assert.equal(expRes.status, 200);
    const expJson = await expRes.json();
    assert.equal(expJson.cuenta.email, u1Email);
    assert.equal(expJson.cuenta.mayor_de_14_o_autorizado, true);
    assert.equal(expJson.entradas_proximas.length, 1);

    const badDel = await fetch(`${base}/api/user/account`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Cookie: u1Cookie },
      body: JSON.stringify({ password: 'wrongpassword' }),
    });
    assert.equal(badDel.status, 400);

    const okDel = await fetch(`${base}/api/user/account`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Cookie: u1Cookie },
      body: JSON.stringify({ password: 'password123' }),
    });
    assert.equal(okDel.status, 200);
    const delData = await okDel.json();
    assert.equal(delData.ok, true);
    assert.equal(delData.deletedTickets, 1);

    const remUser = await db.execute({ sql: `SELECT id FROM users WHERE email = ?`, args: [u1Email] });
    const remAtt = await db.execute({
      sql: `SELECT id FROM attendees WHERE LOWER(TRIM(email)) = ?`,
      args: [u1Email],
    });
    assert.equal(remUser.rows.length, 0, 'User row must be deleted');
    assert.equal(remAtt.rows.length, 0, 'Associated attendee rows must be deleted in cascade');
    console.log('   OK: Data export & full cascade account deletion verified in Turso.');

    console.log('9. Testing brute-force Rate Limiting (429)...');
    let hit429 = false;
    for (let i = 0; i < 18; i++) {
      const r = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '203.0.113.77',
        },
        body: JSON.stringify({ password: 'wrong-pass-' + i }),
      });
      if (r.status === 429) {
        hit429 = true;
        assert.ok(r.headers.get('retry-after'), '429 must include Retry-After header');
        break;
      }
    }
    assert.equal(hit429, true, 'Rate limiter must trigger 429 on repeated login attempts');
    console.log('   OK: Rate limiter triggered 429 with Retry-After.');

    // Cleanup test event and u2
    for (const slug of createdSlugs) {
      await fetch(`${base}/api/events/${slug}`, {
        method: 'DELETE',
        headers: { Cookie: admCookie },
      });
    }
    await deleteUserByEmail(u2Email);

    console.log('\nALL 9 SECURITY & RGPD/LOPDGDD COMPLIANCE TESTS PASSED 100%!');
  } finally {
    srv.close();
  }
}

run().catch((err) => {
  console.error('COMPLIANCE TEST FAILED:', err);
  process.exit(1);
});
