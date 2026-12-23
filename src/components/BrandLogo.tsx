import React, { useEffect, useState } from 'react';

interface BrandLogoProps {
  src?: string | null;
  alt?: string;
  size?: 'sm' | 'md' | 'lg';
  /**
   * - 'auto': se adapta al tema de la interfaz (azul sobre fondo claro, blanco sobre fondo oscuro, sin caja de fondo).
   * - 'light': siempre sobre fondo blanco puro (ej. vista ampliada del QR).
   * - 'brand': sobre cabecera azul institucional (#003DA5) -> blanco para el logo oficial.
   */
  surface?: 'auto' | 'light' | 'brand';
  className?: string;
}

export const DEFAULT_LOGO_URL = '/logo.png';

/**
 * Logo corporativo sin fondo:
 * - En modo claro: azul institucional (#003DA5) directo sobre el fondo de la interfaz.
 * - En modo oscuro: blanco puro (#FFFFFF) directo sobre el fondo oscuro de la interfaz.
 * - Si una empresa sube su propio logo, se adapta con object-fit: contain sin deformarse.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  src,
  alt = 'Entrada Gestión QR',
  size = 'md',
  surface = 'auto',
  className = '',
}) => {
  const [imgSrc, setImgSrc] = useState(src || DEFAULT_LOGO_URL);

  useEffect(() => {
    setImgSrc(src || DEFAULT_LOGO_URL);
  }, [src]);

  const isDefaultLogo = imgSrc === DEFAULT_LOGO_URL;

  const sizeClasses =
    size === 'sm'
      ? 'h-9 max-w-[116px]'
      : size === 'lg'
        ? 'h-24 max-w-[240px]'
        : 'h-11 max-w-[148px]';

  // Para el logo oficial transparente: sin fondo alguno; en oscuro o sobre azul se invierte a blanco puro.
  // Para logos personalizados subidos por empresas sobre cabecera azul, añade un soporte limpio para legibilidad.
  const wrapperExtra =
    !isDefaultLogo && surface === 'brand'
      ? 'rounded-xl bg-white/95 p-1'
      : '';

  const imgFilter = isDefaultLogo
    ? surface === 'brand'
      ? 'brightness-0 invert'
      : surface === 'auto'
        ? 'dark:brightness-0 dark:invert'
        : ''
    : '';

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center ${sizeClasses} ${wrapperExtra} ${className}`}
    >
      <img
        src={imgSrc}
        alt={alt}
        onError={() => {
          if (imgSrc !== DEFAULT_LOGO_URL) {
            setImgSrc(DEFAULT_LOGO_URL);
          }
        }}
        className={`h-full w-auto max-w-full object-contain transition-[filter] duration-150 ${imgFilter}`}
      />
    </div>
  );
};
