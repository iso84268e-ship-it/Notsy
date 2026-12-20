import React from 'react';

interface NotsyLogoProps {
  size?: number;
  className?: string;
}

export const NotsyLogo: React.FC<NotsyLogoProps> = ({ size = 28, className = '' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 96 96"
    width={size}
    height={size}
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="notsy-logo-grad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#4B5BFF" />
        <stop offset="1" stopColor="#1F2BB0" />
      </linearGradient>
    </defs>
    <rect width="96" height="96" rx="22" fill="url(#notsy-logo-grad)" />
    <path d="M24 26h30l14 14v40a4 4 0 0 1-4 4H24a4 4 0 0 1-4-4V30a4 4 0 0 1 4-4z" fill="#fff" />
    <path d="M54 26l14 14H58a4 4 0 0 1-4-4z" fill="#C9D2FF" />
    <rect x="28" y="48" width="32" height="8" rx="4" fill="#FFE04D" />
    <rect x="28" y="62" width="26" height="5" rx="2.5" fill="#B9C6EE" />
    <rect x="28" y="72" width="16" height="5" rx="2.5" fill="#B9C6EE" />
    <path d="M73 12l2.7 6.8 6.8 2.7-6.8 2.7L73 31l-2.7-6.8-6.8-2.7 6.8-2.7z" fill="#FFE04D" />
  </svg>
);
