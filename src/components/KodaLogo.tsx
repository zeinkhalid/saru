import React from 'react';
import saruIcon from '../assets/saru-icon.png';

interface KodaLogoProps {
  className?: string;
}

export const KodaLogo: React.FC<KodaLogoProps> = ({ className = 'h-7 w-7' }) => {
  return (
    <img
      src={saruIcon}
      alt="Saru"
      draggable={false}
      className={`${className} select-none object-contain`}
    />
  );
};
