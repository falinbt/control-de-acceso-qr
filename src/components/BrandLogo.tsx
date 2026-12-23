import React, { useEffect, useState } from 'react';

interface BrandLogoProps {
  src?: string | null;
  alt?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const DEFAULT_LOGO_URL = '/logo.png';

/**
 * Logo corporativo adaptable a logos horizontales, cuadrados o verticales.
 * En modo oscuro utiliza un soporte blanco sutil para mantener nitidez y contraste.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  src,
  alt = 'Entrada Gestión QR',
  size = 'md',
  className = '',
}) => {
  const [imgSrc, setImgSrc] = useState(src || DEFAULT_LOGO_URL);

  useEffect(() => {
    setImgSrc(src || DEFAULT_LOGO_URL);
  }, [src]);

  const sizeClasses =
    size === 'sm'
      ? 'h-9 max-w-[116px] p-1 rounded-xl'
      : size === 'lg'
        ? 'h-20 max-w-[220px] p-2.5 rounded-2xl'
        : 'h-11 max-w-[148px] p-1.5 rounded-xl';

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center border border-line bg-white shadow-2xs ${sizeClasses} ${className}`}
    >
      <img
        src={imgSrc}
        alt={alt}
        onError={() => {
          if (imgSrc !== DEFAULT_LOGO_URL) {
            setImgSrc(DEFAULT_LOGO_URL);
          }
        }}
        className="h-full w-auto max-w-full object-contain"
      />
    </div>
  );
};
