import React from 'react';

export interface EcosystemBrand {
  name: string;
  mark: React.ReactNode;
}

export const ECOSYSTEM_BRANDS: EcosystemBrand[] = [
  {
    name: 'Google',
    mark: (
      <div className="inline-flex items-center gap-2.5 text-[#18213F]/80 hover:text-[#18213F] transition-colors">
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
          />
        </svg>
        <span className="font-display font-semibold text-[15px] tracking-tight whitespace-nowrap">
          Google
        </span>
      </div>
    ),
  },
  {
    name: 'Microsoft',
    mark: (
      <div className="inline-flex items-center gap-2.5 text-[#18213F]/80 hover:text-[#18213F] transition-colors">
        <svg viewBox="0 0 24 24" className="w-4.5 h-4.5 shrink-0" aria-hidden="true">
          <rect x="1" y="1" width="10" height="10" fill="#F25022" />
          <rect x="13" y="1" width="10" height="10" fill="#7FBA00" />
          <rect x="1" y="13" width="10" height="10" fill="#00A4EF" />
          <rect x="13" y="13" width="10" height="10" fill="#FFB900" />
        </svg>
        <span className="font-display font-semibold text-[15px] tracking-tight whitespace-nowrap">
          Microsoft
        </span>
      </div>
    ),
  },
  {
    name: 'Meta',
    mark: (
      <div className="inline-flex items-center gap-2.5 text-[#18213F]/80 hover:text-[#18213F] transition-colors">
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="#0668E1" aria-hidden="true">
          <path d="M6.897 4h-.024l-.031.003c-1.46.063-2.75.775-3.797 1.98C1.793 7.42 1 9.61 1 12.165c0 2.133.544 3.854 1.547 4.97.973 1.084 2.341 1.615 3.86 1.615 1.594 0 2.863-.775 4.213-2.61.564-.766 1.178-1.74 1.883-2.927l.378-.639.433.726c.712 1.19 1.353 2.163 1.944 2.917 1.345 1.716 2.57 2.533 4.093 2.533 1.522 0 2.866-.534 3.825-1.617C23.56 16.017 24 14.3 24 12.165c0-2.55-.8-4.74-2.062-6.18C20.885 4.784 19.588 4.064 18.12 4h-.05c-1.36.02-2.612.694-3.733 1.918-.65.71-1.266 1.617-1.917 2.698l-.394.656-.395-.657c-.66-1.092-1.287-2.01-1.947-2.725C8.554 4.666 7.988 4.036 6.897 4zm-.036 2.184c.495.025.936.31 1.484.904.58.627 1.196 1.53 1.883 2.667l.597.992-.568.952c-.693 1.163-1.287 2.094-1.823 2.82-.98 1.33-1.674 1.753-2.463 1.753-.87 0-1.6-.32-2.164-.948-.597-.665-.974-1.787-.974-3.159 0-1.944.576-3.61 1.484-4.654.677-.78 1.49-1.33 2.544-1.327zm11.244 0c1.04.018 1.855.563 2.526 1.33.908 1.043 1.483 2.71 1.483 4.651 0 1.372-.365 2.495-.95 3.16-.543.62-1.258.947-2.123.947-.78 0-1.46-.404-2.43-1.644-.558-.712-1.182-1.653-1.91-2.87l-.567-.948.575-.956c.682-1.132 1.298-2.044 1.872-2.671.564-.614 1.023-.967 1.524-.999z" />
        </svg>
        <span className="font-display font-semibold text-[15px] tracking-tight whitespace-nowrap">
          Meta
        </span>
      </div>
    ),
  },
  {
    name: 'IBM',
    mark: (
      <div className="inline-flex items-center gap-2 text-[#18213F]/80 hover:text-[#18213F] transition-colors">
        <span className="font-display font-black text-base tracking-widest text-[#0062FF]">
          IBM
        </span>
      </div>
    ),
  },
  {
    name: 'Amazon',
    mark: (
      <div className="inline-flex items-center gap-2 text-[#18213F]/80 hover:text-[#18213F] transition-colors">
        <span className="font-display font-bold text-base tracking-tight text-[#FF9900]">
          amazon
        </span>
      </div>
    ),
  },
  {
    name: 'Oracle',
    mark: (
      <div className="inline-flex items-center gap-2 text-[#18213F]/80 hover:text-[#18213F] transition-colors">
        <span className="font-display font-extrabold text-base tracking-tight text-[#C74634]">
          ORACLE
        </span>
      </div>
    ),
  },
];
