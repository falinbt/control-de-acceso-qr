import React from 'react';
import { Sun, Moon, Monitor } from 'lucide-react';
import type { ThemePreference } from '../utils/theme';

interface ThemeToggleProps {
  preference: ThemePreference;
  onChange: (next: ThemePreference) => void;
  compact?: boolean;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  preference,
  onChange,
  compact = false,
}) => {
  const options: Array<{ id: ThemePreference; label: string; icon: React.ReactNode }> = [
    { id: 'light', label: 'Claro', icon: <Sun className="h-3.5 w-3.5" /> },
    { id: 'dark', label: 'Oscuro', icon: <Moon className="h-3.5 w-3.5" /> },
    { id: 'system', label: 'Auto', icon: <Monitor className="h-3.5 w-3.5" /> },
  ];

  return (
    <div
      role="group"
      aria-label="Selector de tema"
      className="inline-flex items-center gap-0.5 rounded-xl border border-line bg-surface p-0.5"
    >
      {options.map((opt) => {
        const active = preference === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            title={`Tema: ${opt.label}`}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
              active
                ? 'bg-brand text-on-brand shadow-xs'
                : 'text-muted hover:bg-brand-soft hover:text-ink'
            }`}
          >
            {opt.icon}
            {!compact && <span className="hidden sm:inline">{opt.label}</span>}
          </button>
        );
      })}
    </div>
  );
};
