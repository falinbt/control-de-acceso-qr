import React from 'react';
import type { LegalPageId } from '../types';

interface LegalFooterProps {
  onOpenLegal: (page: LegalPageId) => void;
}

export const LegalFooter: React.FC<LegalFooterProps> = ({ onOpenLegal }) => {
  const links: Array<{ id: LegalPageId; label: string; href: string }> = [
    { id: 'privacidad', label: 'Política de Privacidad', href: '/privacidad' },
    { id: 'terminos', label: 'Términos y Condiciones', href: '/terminos' },
    { id: 'cookies', label: 'Política de Cookies', href: '/cookies' },
    { id: 'aviso-legal', label: 'Aviso Legal', href: '/aviso-legal' },
  ];

  return (
    <footer className="no-print w-full border-t border-line bg-surface px-4 py-5 text-center text-xs text-muted">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-5 gap-y-2">
        {links.map((item) => (
          <a
            key={item.id}
            href={item.href}
            onClick={(e) => {
              e.preventDefault();
              onOpenLegal(item.id);
            }}
            className="font-semibold text-muted underline-offset-4 transition hover:text-brand-accent hover:underline"
          >
            {item.label}
          </a>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-muted/80">
        Entrada · Gestión QR · Cumplimiento RGPD / LOPDGDD / LSSI-CE · Solo cookie técnica de sesión
      </p>
    </footer>
  );
};
