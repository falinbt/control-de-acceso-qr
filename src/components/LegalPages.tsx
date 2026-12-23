import React from 'react';
import { ArrowLeft, ShieldCheck, FileText, Cookie, Scale } from 'lucide-react';
import type { LegalPageId } from '../types';
import type { ThemePreference } from '../utils/theme';
import { ThemeToggle } from './ThemeToggle';

interface LegalPagesProps {
  page: LegalPageId;
  themePreference: ThemePreference;
  onThemeChange: (next: ThemePreference) => void;
  onNavigateLegal: (page: LegalPageId) => void;
  onBack: () => void;
}

export const LegalPages: React.FC<LegalPagesProps> = ({
  page,
  themePreference,
  onThemeChange,
  onNavigateLegal,
  onBack,
}) => {
  const navItems: Array<{ id: LegalPageId; label: string; icon: React.ReactNode }> = [
    { id: 'privacidad', label: 'Privacidad', icon: <ShieldCheck className="h-4 w-4" /> },
    { id: 'terminos', label: 'Términos', icon: <FileText className="h-4 w-4" /> },
    { id: 'cookies', label: 'Cookies', icon: <Cookie className="h-4 w-4" /> },
    { id: 'aviso-legal', label: 'Aviso Legal', icon: <Scale className="h-4 w-4" /> },
  ];

  return (
    <div className="min-h-screen bg-bg text-ink">
      <header className="sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-bold text-ink hover:bg-brand-soft"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a la aplicación
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <nav className="flex flex-wrap items-center gap-1.5">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigateLegal(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition ${
                    page === item.id
                      ? 'bg-brand text-on-brand'
                      : 'bg-surface text-muted hover:bg-brand-soft hover:text-ink'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              ))}
            </nav>
            <ThemeToggle preference={themePreference} onChange={onThemeChange} compact />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <article className="space-y-6 rounded-3xl border border-line bg-surface p-6 sm:p-10 [&_h1]:text-ink [&_h2]:text-ink [&_p]:text-muted [&_li]:text-muted [&_strong]:text-ink">
          {page === 'privacidad' && (
            <>
              <div className="border-b border-line pb-5">
                <p className="text-xs font-bold tracking-wider text-brand-accent uppercase">
                  RGPD (UE 2016/679) y LOPDGDD (LO 3/2018)
                </p>
                <h1 className="mt-1 text-2xl font-black text-ink sm:text-3xl">
                  Política de Privacidad
                </h1>
                <p className="mt-2 text-xs text-muted">
                  Última actualización: 23 de diciembre de 2026 · Versión 2026-12-23
                </p>
              </div>

              <section className="space-y-2 text-sm leading-relaxed text-muted">
                <h2 className="text-lg font-extrabold text-ink">
                  1. Responsable del tratamiento
                </h2>
                <ul className="list-disc space-y-1 pl-5">
                  <li>
                    <strong>Titular / Responsable:</strong>{' '}
                    <code className="rounded bg-sem-warn/15 px-1.5 py-0.5 text-xs font-bold text-sem-warn">
                      [COMPLETAR_TITULAR: NOMBRE_COMPLETO_O_ASOCIACION]
                    </code>
                  </li>
                  <li>
                    <strong>NIF / CIF:</strong>{' '}
                    <code className="rounded bg-sem-warn/15 px-1.5 py-0.5 text-xs font-bold text-sem-warn">
                      [COMPLETAR_TITULAR: NIF_O_CIF]
                    </code>
                  </li>
                  <li>
                    <strong>Domicilio:</strong>{' '}
                    <code className="rounded bg-sem-warn/15 px-1.5 py-0.5 text-xs font-bold text-sem-warn">
                      [COMPLETAR_TITULAR: DIRECCION_POSTAL]
                    </code>
                  </li>
                  <li>
                    <strong>Email de contacto y privacidad:</strong>{' '}
                    <code className="rounded bg-sem-warn/15 px-1.5 py-0.5 text-xs font-bold text-sem-warn">
                      [COMPLETAR_TITULAR: EMAIL_PRIVACIDAD]
                    </code>
                  </li>
                </ul>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-muted">
                <h2 className="text-lg font-extrabold text-ink">
                  2. Qué datos personales tratamos y con qué finalidad
                </h2>
                <p>
                  <strong>Control de Acceso QR</strong> trata únicamente los datos estrictamente
                  necesarios para emitir entradas con código QR, controlar el acceso en la puerta de
                  los eventos y permitir a cada asistente consultar sus propias entradas:
                </p>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Datos de asistentes cargados por el organizador:</strong> nombre,
                    apellidos, correo electrónico, DNI/teléfono opcionales, tipo de entrada (por ejemplo <em>Familia</em>,{' '}
                    <em>Personal</em> u otro), etiquetas visuales, código único QR firmado, estado de
                    acceso (<code>SÍ</code>/<code>NO</code>) y hora exacta de entrada (
                    <code>HH:MM:SS</code>).
                  </li>
                  <li>
                    <strong>Datos de cuenta del portal de usuario:</strong> correo electrónico,
                    contraseña cifrada mediante <code>scrypt</code> (nunca se almacena en texto
                    plano), estado de verificación del correo y registro de fecha/versión del
                    consentimiento y declaración de edad.
                  </li>
                  <li>
                    <strong>Cámara del dispositivo (solo organizadores/puerta):</strong> el escáner
                    QR procesa el vídeo exclusivamente en memoria local del navegador;{' '}
                    <strong>no se graban ni se envían imágenes ni vídeo</strong> a ningún servidor.
                  </li>
                  <li>
                    <strong>Sin analítica, publicidad ni IA:</strong> esta aplicación no utiliza
                    Google Analytics, píxeles publicitarios ni modelos de inteligencia artificial.
                  </li>
                </ul>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-muted">
                <h2 className="text-lg font-extrabold text-ink">
                  3. Base jurídica del tratamiento (Art. 6 RGPD)
                </h2>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Ejecución del servicio / gestión del evento (Art. 6.1.b RGPD):</strong>{' '}
                    emisión y validación de las entradas solicitadas por los asistentes y control de
                    aforo y entradas duplicadas.
                  </li>
                  <li>
                    <strong>Consentimiento expreso (Art. 6.1.a RGPD):</strong> creación de la cuenta
                    de usuario en el portal &quot;Mis Entradas&quot; y verificación de correo
                    electrónico.
                  </li>
                </ul>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-muted">
                <h2 className="text-lg font-extrabold text-ink">
                  4. Menores de edad (Art. 7 LOPDGDD)
                </h2>
                <p>
                  En España, solo las personas <strong>mayores de 14 años</strong> pueden prestar
                  consentimiento propio para crear una cuenta en servicios digitales. Si eres menor
                  de 14 años, la cuenta y consulta de entradas debe realizarla tu madre, padre o
                  tutor legal.
                </p>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-muted">
                <h2 className="text-lg font-extrabold text-ink">
                  5. Proveedores tecnológicos (Encargados del tratamiento) y transferencias
                </h2>
                <p>
                  No vendemos ni cedemos datos a terceros con fines comerciales. Solo utilizamos los
                  siguientes proveedores técnicos imprescindibles para el funcionamiento de la web:
                </p>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Vercel Inc. (EE. UU. / Red Edge):</strong> alojamiento web y ejecución
                    del servidor API (bajo garantías de Cláusulas Contractuales Tipo y EU-US Data
                    Privacy Framework).
                  </li>
                  <li>
                    <strong>Turso / ChiselStrike Inc.:</strong> base de datos en la nube donde se
                    almacenan eventos, asistentes y cuentas.{' '}
                    <em>
                      Nota técnica del titular: verificar que la región activa sea europea (ej.
                      Irlanda/Fráncfort) o contar con Cláusulas Contractuales Tipo aplicables.
                    </em>
                  </li>
                  <li>
                    <strong>Google LLC (Gmail SMTP):</strong> únicamente para el envío de correos
                    transaccionales de verificación de cuenta y restablecimiento de contraseña
                    (adherido al EU-US Data Privacy Framework).
                  </li>
                </ul>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-muted">
                <h2 className="text-lg font-extrabold text-ink">
                  6. Plazo de conservación
                </h2>
                <p>
                  Los datos de cada evento se conservan mientras el evento permanezca activo y hasta
                  que el organizador limpie/elimine el evento o el usuario solicite la supresión de
                  su cuenta. Los enlaces de verificación (24 h) y restablecimiento de contraseña (1
                  h) caducan automáticamente y son de un solo uso.
                </p>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-muted">
                <h2 className="text-lg font-extrabold text-ink">
                  7. Tus derechos (RGPD Arts. 15 a 22)
                </h2>
                <p>
                  Puedes ejercer en cualquier momento tus derechos de{' '}
                  <strong>
                    acceso, rectificación, supresión, limitación, portabilidad y oposición
                  </strong>
                  :
                </p>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Directamente desde tu portal &quot;Mis Entradas&quot;:</strong> dispones
                    de botones para <strong>Descargar tus datos personales (JSON)</strong> y para{' '}
                    <strong>Eliminar tu cuenta y todos tus datos asociados</strong> de forma
                    inmediata.
                  </li>
                  <li>
                    <strong>Por correo electrónico:</strong> escribiendo a{' '}
                    <code className="rounded bg-sem-warn/15 px-1.5 py-0.5 text-xs font-bold text-sem-warn">
                      [COMPLETAR_TITULAR: EMAIL_PRIVACIDAD]
                    </code>
                    .
                  </li>
                  <li>
                    <strong>Autoridad de control:</strong> tienes derecho a presentar una
                    reclamación ante la Agencia Española de Protección de Datos (
                    <a
                      href="https://www.aepd.es"
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-brand-accent underline"
                    >
                      www.aepd.es
                    </a>
                    ).
                  </li>
                </ul>
              </section>
            </>
          )}

          {page === 'terminos' && (
            <>
              <div className="border-b border-line pb-5">
                <p className="text-xs font-bold tracking-wider text-brand-accent uppercase">
                  Condiciones de Servicio
                </p>
                <h1 className="mt-1 text-2xl font-black text-ink sm:text-3xl">
                  Términos y Condiciones de Uso
                </h1>
                <p className="mt-2 text-xs text-muted">
                  Última actualización: 23 de diciembre de 2026 · Versión 2026-12-23
                </p>
              </div>

              <section className="space-y-2 text-sm leading-relaxed text-muted">
                <h2 className="text-lg font-extrabold text-ink">1. Objeto del servicio</h2>
                <p>
                  <strong>Control de Acceso QR</strong> es una plataforma web gratuita para la
                  gestión de listados de asistentes, emisión de entradas con código QR y validación
                  de accesos a eventos organizados por{' '}
                  <code className="rounded bg-sem-warn/15 px-1.5 py-0.5 text-xs font-bold text-sem-warn">
                    [COMPLETAR_TITULAR: NOMBRE_COMPLETO_O_ASOCIACION]
                  </code>
                  .
                </p>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-muted">
                <h2 className="text-lg font-extrabold text-ink">
                  2. Uso correcto de las cuentas y entradas QR
                </h2>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    Cada código QR es <strong>personal e intransferible</strong> (de un solo acceso
                    por evento, salvo validación manual del organizador).
                  </li>
                  <li>
                    El usuario se compromete a proporcionar un correo electrónico veraz y del que
                    sea titular, a custodiar su contraseña y a no intentar acceder a cuentas, eventos
                    o entradas ajenas.
                  </li>
                  <li>
                    Los organizadores que suban listados Excel son responsables de contar con base
                    legítima para tratar los datos personales de los asistentes incluidos en dichos
                    archivos.
                  </li>
                </ul>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-muted">
                <h2 className="text-lg font-extrabold text-ink">
                  3. Cancelación y eliminación de cuenta
                </h2>
                <p>
                  Cualquier usuario puede eliminar su cuenta y los datos personales asociados en
                  cualquier momento desde el botón{' '}
                  <strong>&quot;Eliminar mi cuenta y mis datos&quot;</strong> dentro de su portal.
                  Ten en cuenta que al eliminar tus datos antes de un evento futuro, tus entradas QR
                  vinculadas a ese correo también dejarán de existir en la lista del evento.
                </p>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-muted">
                <h2 className="text-lg font-extrabold text-ink">
                  4. Limitación de responsabilidad
                </h2>
                <p>
                  La aplicación se ofrece de forma gratuita (&quot;tal cual&quot; /{' '}
                  <em>as is</em>). Aunque se aplican buenas prácticas técnicas y de seguridad, el
                  titular no garantiza la disponibilidad ininterrumpida del servicio ni asume
                  responsabilidad por fallos de conectividad móvil, cortes de proveedores externos
                  (Vercel, Turso, Gmail), errores tipográficos en los archivos Excel subidos o daños
                  indirectos derivados del uso de la plataforma. Se recomienda a los organizadores
                  exportar una copia de seguridad en Excel antes de cada evento.
                </p>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-muted">
                <h2 className="text-lg font-extrabold text-ink">
                  5. Propiedad intelectual y ley aplicable
                </h2>
                <p>
                  El código fuente de Control de Acceso QR se distribuye bajo licencia abierta{' '}
                  <strong>MIT</strong>. Estos términos se rigen por la legislación española y de la
                  Unión Europea.
                </p>
              </section>
            </>
          )}

          {page === 'cookies' && (
            <>
              <div className="border-b border-line pb-5">
                <p className="text-xs font-bold tracking-wider text-brand-accent uppercase">
                  LSSI-CE (Art. 22.2) y Guía de Cookies AEPD
                </p>
                <h1 className="mt-1 text-2xl font-black text-ink sm:text-3xl">
                  Política de Cookies
                </h1>
                <p className="mt-2 text-xs text-muted">
                  Última actualización: 23 de diciembre de 2026
                </p>
              </div>

              <section className="space-y-3 text-sm leading-relaxed text-muted">
                <p>
                  Esta aplicación web utiliza <strong>únicamente una cookie estrictamente técnica</strong>{' '}
                  imprescindible para mantener tu sesión iniciada de forma segura.{' '}
                  <strong>
                    No utilizamos cookies de analítica, seguimiento, publicidad ni terceros.
                  </strong>
                </p>
                <p>
                  De acuerdo con el artículo 22.2 de la Ley 34/2002 (LSSI-CE) y las directrices de
                  la AEPD, las cookies estrictamente necesarias para prestar el servicio solicitado
                  por el usuario están exentas de consentimiento previo, aunque informamos de ellas
                  con total transparencia:
                </p>

                <div className="overflow-x-auto rounded-xl border border-line">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-bg font-bold text-ink">
                        <th className="px-3.5 py-2.5">Nombre</th>
                        <th className="px-3.5 py-2.5">Tipo</th>
                        <th className="px-3.5 py-2.5">Finalidad</th>
                        <th className="px-3.5 py-2.5">Duración</th>
                        <th className="px-3.5 py-2.5">Seguridad</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line bg-surface">
                      <tr>
                        <td className="px-3.5 py-2.5 font-mono font-bold text-ink">
                          acceso_qr_session
                        </td>
                        <td className="px-3.5 py-2.5">Propia · Técnica</td>
                        <td className="px-3.5 py-2.5">
                          Identifica la sesión autenticada (asistente, organizador o puerta de
                          evento).
                        </td>
                        <td className="px-3.5 py-2.5">7 días (o hasta pulsar Salir)</td>
                        <td className="px-3.5 py-2.5 font-mono">
                          HttpOnly, SameSite=Lax, Secure (HTTPS), firmada HMAC-SHA256
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2.5 font-mono font-bold text-ink">
                          entrada_qr_theme
                        </td>
                        <td className="px-3.5 py-2.5">LocalStorage · Preferencia UI</td>
                        <td className="px-3.5 py-2.5">
                          Recuerda tu elección de tema visual (Claro, Oscuro o Automático).
                        </td>
                        <td className="px-3.5 py-2.5">Persistente en navegador</td>
                        <td className="px-3.5 py-2.5 font-mono">Solo local (sin envío a red)</td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2.5 font-mono font-bold text-ink">
                          entrada_qr_offline_v1
                        </td>
                        <td className="px-3.5 py-2.5">IndexedDB · Solo puerta offline</td>
                        <td className="px-3.5 py-2.5">
                          Caché cifrada con AES-256-GCM descargada voluntariamente por personal de
                          puerta para validar accesos sin internet.
                        </td>
                        <td className="px-3.5 py-2.5">Hasta cerrar sesión</td>
                        <td className="px-3.5 py-2.5 font-mono">Cifrado AES-256-GCM en dispositivo</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <p>
                  Puedes eliminar esta cookie en cualquier momento pulsando el botón{' '}
                  <strong>Salir</strong> en la barra superior o borrando las cookies desde los
                  ajustes de tu navegador (Chrome, Safari, Firefox o Edge).
                </p>
              </section>
            </>
          )}

          {page === 'aviso-legal' && (
            <>
              <div className="border-b border-line pb-5">
                <p className="text-xs font-bold tracking-wider text-brand-accent uppercase">
                  Ley 34/2002 (LSSI-CE, Art. 10)
                </p>
                <h1 className="mt-1 text-2xl font-black text-ink sm:text-3xl">
                  Aviso Legal
                </h1>
              </div>

              <section className="space-y-3 text-sm leading-relaxed text-muted">
                <p>
                  En cumplimiento del artículo 10 de la Ley 34/2002, de 11 de julio, de Servicios de
                  la Sociedad de la Información y de Comercio Electrónico (LSSI-CE), se ponen a
                  disposición los datos identificativos del titular de esta aplicación web:
                </p>
                <ul className="list-disc space-y-1.5 pl-5">
                  <li>
                    <strong>Titular / Entidad responsable:</strong>{' '}
                    <code className="rounded bg-sem-warn/15 px-1.5 py-0.5 text-xs font-bold text-sem-warn">
                      [COMPLETAR_TITULAR: NOMBRE_COMPLETO_O_ASOCIACION]
                    </code>
                  </li>
                  <li>
                    <strong>NIF / CIF:</strong>{' '}
                    <code className="rounded bg-sem-warn/15 px-1.5 py-0.5 text-xs font-bold text-sem-warn">
                      [COMPLETAR_TITULAR: NIF_O_CIF]
                    </code>
                  </li>
                  <li>
                    <strong>Domicilio:</strong>{' '}
                    <code className="rounded bg-sem-warn/15 px-1.5 py-0.5 text-xs font-bold text-sem-warn">
                      [COMPLETAR_TITULAR: DIRECCION_FISCAL_O_SOCIAL]
                    </code>
                  </li>
                  <li>
                    <strong>Correo electrónico de contacto:</strong>{' '}
                    <code className="rounded bg-sem-warn/15 px-1.5 py-0.5 text-xs font-bold text-sem-warn">
                      [COMPLETAR_TITULAR: EMAIL_CONTACTO]
                    </code>
                  </li>
                  <li>
                    <strong>Datos registrales (si aplica a asociación/empresa):</strong>{' '}
                    <code className="rounded bg-sem-warn/15 px-1.5 py-0.5 text-xs font-bold text-sem-warn">
                      [COMPLETAR_TITULAR: REGISTRO_ASOCIACIONES_O_MERCANTIL_SI_PROCEDE]
                    </code>
                  </li>
                </ul>
                <p>
                  Esta web se ofrece de forma gratuita y sin ánimo de lucro para la gestión de
                  entradas QR en eventos. Para cualquier consulta o incidencia legal, contacta en el
                  correo electrónico indicado arriba.
                </p>
              </section>
            </>
          )}
        </article>
      </main>
    </div>
  );
};
