import 'dotenv/config';
import nodemailer from 'nodemailer';

export function isMailerConfigured() {
  return Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
}

export function getMailerSender() {
  return process.env.SMTP_USER?.trim() || '';
}

function createGmailTransport() {
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.replace(/\s+/g, '').trim();

  if (!user || !pass) {
    throw new Error(
      'Faltan las variables SMTP_USER y SMTP_PASS (cuenta Gmail y Contraseña de Aplicación).'
    );
  }

  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user,
      pass,
    },
  });
}

export async function sendPasswordResetEmail({ to, resetUrl }) {
  const transporter = createGmailTransport();
  const fromEmail = process.env.SMTP_USER.trim();

  const html = `
  <!doctype html>
  <html lang="es">
    <body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
      <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
        <tr>
          <td align="center">
            <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:20px;border:1px solid #e2e8f0;overflow:hidden;">
              <tr>
                <td style="background:linear-gradient(135deg,#1e1b4b,#4338ca);padding:28px 32px;color:#ffffff;">
                  <p style="margin:0;font-size:12px;letter-spacing:1.8px;text-transform:uppercase;color:#c7d2fe;font-weight:700;">Control de Acceso QR</p>
                  <h1 style="margin:8px 0 0 0;font-size:22px;font-weight:800;">Restablecer contraseña</h1>
                </td>
              </tr>
              <tr>
                <td style="padding:28px 32px;">
                  <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#334155;">
                    El administrador ha solicitado un enlace para que puedas crear una nueva contraseña y acceder a tus entradas en <strong>Control de Acceso QR</strong>.
                  </p>
                  <table width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;">
                    <tr>
                      <td align="center">
                        <a href="${resetUrl}" style="display:inline-block;background-color:#4f46e5;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 28px;border-radius:12px;">
                          Crear nueva contraseña
                        </a>
                      </td>
                    </tr>
                  </table>
                  <p style="margin:0 0 12px 0;font-size:13px;line-height:1.5;color:#64748b;">
                    Este enlace caduca en <strong>1 hora</strong> y solo puede utilizarse una vez. Si el botón no funciona, copia y pega este enlace en tu navegador:
                  </p>
                  <p style="margin:0;padding:12px;background:#f1f5f9;border-radius:10px;font-family:monospace;font-size:12px;word-break:break-all;color:#1e293b;">
                    ${resetUrl}
                  </p>
                </td>
              </tr>
              <tr>
                <td style="padding:16px 32px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;text-align:center;">
                  Si no solicitaste este cambio, puedes ignorar este correo de forma segura.
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
  </html>
  `.trim();

  const text = [
    'Control de Acceso QR — Restablecer contraseña',
    '',
    'El administrador te ha enviado un enlace para crear una nueva contraseña y acceder a tus entradas.',
    '',
    `Abre este enlace (caduca en 1 hora): ${resetUrl}`,
    '',
    'Si no esperabas este correo, puedes ignorarlo.',
  ].join('\n');

  await transporter.sendMail({
    from: `"Control de Acceso QR" <${fromEmail}>`,
    to,
    subject: 'Restablece tu contraseña — Control de Acceso QR',
    text,
    html,
  });
}

export async function sendEmailVerificationEmail({ to, verifyUrl }) {
  const transporter = createGmailTransport();
  const fromEmail = process.env.SMTP_USER.trim();

  const html = `
  <!doctype html>
  <html lang="es">
    <body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
      <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px;">
        <tr>
          <td align="center">
            <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:20px;border:1px solid #e2e8f0;overflow:hidden;">
              <tr>
                <td style="background:linear-gradient(135deg,#1e1b4b,#4338ca);padding:28px 32px;color:#ffffff;">
                  <p style="margin:0;font-size:12px;letter-spacing:1.8px;text-transform:uppercase;color:#c7d2fe;font-weight:700;">Control de Acceso QR</p>
                  <h1 style="margin:8px 0 0 0;font-size:22px;font-weight:800;">Confirma tu correo electrónico</h1>
                </td>
              </tr>
              <tr>
                <td style="padding:28px 32px;">
                  <p style="margin:0 0 16px 0;font-size:15px;line-height:1.6;color:#334155;">
                    Para proteger tus datos y asegurarnos de que solo tú puedas acceder a tus entradas QR, confirma tu dirección de correo haciendo clic en el botón:
                  </p>
                  <table width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0;">
                    <tr>
                      <td align="center">
                        <a href="${verifyUrl}" style="display:inline-block;background-color:#4f46e5;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 28px;border-radius:12px;">
                          Verificar mi correo y ver mis entradas
                        </a>
                      </td>
                    </tr>
                  </table>
                  <p style="margin:0 0 12px 0;font-size:13px;line-height:1.5;color:#64748b;">
                    Este enlace caduca en <strong>24 horas</strong>. Si el botón no funciona, copia y pega este enlace en tu navegador:
                  </p>
                  <p style="margin:0;padding:12px;background:#f1f5f9;border-radius:10px;font-family:monospace;font-size:12px;word-break:break-all;color:#1e293b;">
                    ${verifyUrl}
                  </p>
                </td>
              </tr>
              <tr>
                <td style="padding:16px 32px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#94a3b8;text-align:center;">
                  Si no creaste esta cuenta, puedes ignorar este mensaje.
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
  </html>
  `.trim();

  const text = [
    'Control de Acceso QR — Confirma tu correo electrónico',
    '',
    'Para proteger tus datos y acceder a tus entradas QR, verifica tu correo en este enlace (caduca en 24 horas):',
    verifyUrl,
    '',
    'Si no creaste esta cuenta, puedes ignorar este mensaje.',
  ].join('\n');

  await transporter.sendMail({
    from: `"Control de Acceso QR" <${fromEmail}>`,
    to,
    subject: 'Confirma tu correo — Control de Acceso QR',
    text,
    html,
  });
}
