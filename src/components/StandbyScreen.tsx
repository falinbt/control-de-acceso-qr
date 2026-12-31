import React from 'react';
import { PauseCircle, RefreshCw, LogOut } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { ThemeToggle } from './ThemeToggle';
import { LegalFooter } from './LegalFooter';
import type { LegalPageId } from '../types';
import type { ThemePreference } from '../utils/theme';

interface StandbyScreenProps {
  message: string;
  title?: string;
  inline?: boolean;
  logoUrl?: string;
  themePreference?: ThemePreference;
  onThemeChange?: (next: ThemePreference) => void;
  onRetry?: () => void;
  onLogout?: () => void;
  onOpenLegal?: (page: LegalPageId) => void;
}

export const StandbyScreen: React.FC<StandbyScreenProps> = ({
  message,
  title = 'Aplicación en mantenimiento temporal',
  inline = false,
  logoUrl,
  themePreference,
  onThemeChange,
  onRetry,
  onLogout,
  onOpenLegal,
}) => {
  if (inline) {
    return (
      <div className="mx-auto my-8 max-w-xl rounded-2xl border border-sem-warn/40 bg-surface p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-sem-warn/15 text-sem-warn">
          <PauseCircle className="h-8 w-8" />
        </div>
        <h2 className="mt-4 text-xl font-bold text-ink">{title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">{message}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-on-brand hover:bg-brand-hover"
          >
            <RefreshCw className="h-4 w-4" />
            Comprobar disponibilidad
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      <header className="border-b border-line bg-bg/95">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <BrandLogo src={logoUrl} size="sm" />
            <span className="text-sm font-extrabold tracking-tight text-ink">
              Control de Acceso QR
            </span>
          </div>
          <div className="flex items-center gap-2">
            {themePreference && onThemeChange && (
              <ThemeToggle preference={themePreference} onChange={onThemeChange} compact />
            )}
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-bold text-ink hover:bg-brand-soft"
              >
                <LogOut className="h-3.5 w-3.5 text-muted" />
                Salir
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center p-4 sm:p-8">
        <div className="w-full max-w-lg rounded-3xl border border-sem-warn/40 bg-surface p-7 text-center shadow-sm sm:p-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-sem-warn/15 text-sem-warn">
            <PauseCircle className="h-9 w-9" />
          </div>
          <span className="mt-4 inline-flex rounded-full bg-sem-warn/15 px-3 py-1 text-xs font-bold tracking-wider text-sem-warn uppercase">
            Modo Standby Activo
          </span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink">{title}</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">{message}</p>

          <div className="mt-7 flex flex-col justify-center gap-2.5 sm:flex-row">
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-5 py-3 text-sm font-bold text-on-brand hover:bg-brand-hover"
              >
                <RefreshCw className="h-4 w-4" />
                Comprobar si ya volvió
              </button>
            )}
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-bg px-5 py-3 text-sm font-bold text-ink hover:bg-brand-soft"
              >
                <LogOut className="h-4 w-4 text-muted" />
                Cerrar sesión
              </button>
            )}
          </div>
        </div>
      </main>

      {onOpenLegal && <LegalFooter onOpenLegal={onOpenLegal} />}
    </div>
  );
};
