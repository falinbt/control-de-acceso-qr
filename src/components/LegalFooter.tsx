import React from 'react';
import type { LegalPageId } from '../types';

interface LegalFooterProps {
  dark?: boolean;
  onOpenLegal: (page: LegalPageId) => void;
}

export const LegalFooter: React.FC<LegalFooterProps> = ({
  dark = false,
  onOpenLegal,
}) => {
  const links: Array<{ id: LegalPageId; label: string; href: string }> = [
    { id: 'privacidad', label: 'Política de Privacidad', href: '/privacidad' },
    { id: 'terminos', label: 'Términos y Condiciones', href: '/terminos' },
    { id: 'cookies', label: 'Política de Cookies', href: '/cookies' },
    { id: 'aviso-legal', label: 'Aviso Legal', href: '/aviso-legal' },
  ];

  return (
    <footer
      className={`no-print w-full px-4 py-5 text-center text-xs ${
        dark
          ? 'text-indigo-200/75'
          : 'border-t border-slate-200/80 bg-white/60 text-slate-500'
      }`}
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-4 gap-y-2">
        {links.map((item) => (
          <a
            key={item.id}
            href={item.href}
            onClick={(e) => {
              e.preventDefault();
              onOpenLegal(item.id);
            }}
            className={`font-semibold underline-offset-4 transition hover:underline ${
              dark ? 'hover:text-white' : 'hover:text-indigo-700'
            }`}
          >
            {item.label}
          </a>
        ))}
      </div>
      <p className={`mt-2 text-[11px] ${dark ? 'text-indigo-200/50' : 'text-slate-400'}`}>
        Control de Acceso QR · Cumplimiento RGPD / LOPDGDD / LSSI-CE · Solo cookie técnica de sesión
      </p>
    </footer>
  );
};
