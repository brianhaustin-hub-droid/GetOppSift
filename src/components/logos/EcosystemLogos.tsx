import React from 'react';

export interface EcosystemBrand {
  name: string;
  mark: React.ReactNode;
}

export const ECOSYSTEM_BRANDS: EcosystemBrand[] = [
  {
    name: 'OpenAI',
    mark: (
      <div className="inline-flex items-center gap-2.5 text-[#18213F]/80 hover:text-[#18213F] transition-colors">
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="currentColor" aria-hidden="true">
          <path d="M22.282 9.821a5.985 5.985 0 0 0-.516-4.91 6.046 6.046 0 0 0-6.51-2.9A6.065 6.065 0 0 0 4.981 4.18a5.985 5.985 0 0 0-3.998 2.9 6.046 6.046 0 0 0 .743 7.097 5.98 5.98 0 0 0 .51 4.911 6.051 6.051 0 0 0 6.515 2.9A5.985 5.985 0 0 0 13.26 24a6.056 6.056 0 0 0 5.772-4.206 5.99 5.99 0 0 0 3.997-2.9 6.056 6.056 0 0 0-.747-7.073zM13.26 22.43a4.476 4.476 0 0 1-2.876-1.04l.141-.081 4.779-2.758a.795.795 0 0 0 .392-.681v-6.737l2.02 1.168a.071.071 0 0 1 .038.052v5.583a4.504 4.504 0 0 1-4.494 4.494zM3.6 18.304a4.47 4.47 0 0 1-.535-3.014l.142.085 4.783 2.759a.771.771 0 0 0 .78 0l5.843-3.369v2.332a.08.08 0 0 1-.033.062L9.74 19.95a4.5 4.5 0 0 1-6.14-1.646zM2.34 7.896a4.485 4.485 0 0 1 2.366-1.973V11.6a.766.766 0 0 0 .388.676l5.815 3.355-2.02 1.168a.076.076 0 0 1-.071 0l-4.83-2.786A4.504 4.504 0 0 1 2.34 7.896zm16.597 3.855l-5.843-3.369 2.02-1.168a.076.076 0 0 1 .071 0l4.83 2.786a4.494 4.494 0 0 1-.676 8.105v-5.678a.79.79 0 0 0-.402-.676zm2.01-3.023l-.141-.085-4.774-2.782a.776.776 0 0 0-.785 0L9.409 9.23V6.897a.066.066 0 0 1 .028-.061l4.83-2.787a4.5 4.5 0 0 1 6.68 4.66zm-12.64 4.135l-2.02-1.164a.08.08 0 0 1-.038-.057V6.075a4.5 4.5 0 0 1 7.375-3.453l-.142.08L8.704 5.46a.795.795 0 0 0-.393.681zm1.097-2.365l2.602-1.5 2.607 1.5v2.999l-2.597 1.5-2.607-1.5z" />
        </svg>
        <span className="font-display font-semibold text-[15px] tracking-tight whitespace-nowrap">
          OpenAI
        </span>
      </div>
    ),
  },
  {
    name: 'Anthropic',
    mark: (
      <div className="inline-flex items-center gap-2.5 text-[#18213F]/80 hover:text-[#18213F] transition-colors">
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="currentColor" aria-hidden="true">
          <path d="M13.827 3.52h3.603L24 20h-3.603l-6.57-16.48zm-7.258 0h3.767L16.906 20h-3.674l-1.343-3.461H5.017L3.674 20H0L6.57 3.522zm1.04 3.74L5.69 13.73h5.49L8.46 7.26z" />
        </svg>
        <span className="font-display font-semibold text-[15px] tracking-tight whitespace-nowrap">
          Anthropic
        </span>
      </div>
    ),
  },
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
    name: 'NVIDIA',
    mark: (
      <div className="inline-flex items-center gap-2.5 text-[#18213F]/80 hover:text-[#18213F] transition-colors">
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" fill="#76B900" aria-hidden="true">
          <path d="M8.948 8.798v-1.43a6.7 6.7 0 0 1 .424-.018c3.922-.124 6.493 3.374 6.493 3.374s-2.774 3.851-5.75 3.851c-.412 0-.796-.074-1.167-.193v-4.294c1.54.186 1.852.866 2.778 2.41l2.062-1.74s-1.505-1.973-4.045-1.973c-.276 0-.542.02-.795.013zm0-4.736v2.138l.424-.027c5.45-.184 9.01 4.47 9.01 4.47s-4.088 4.964-8.338 4.964c-.378 0-.744-.036-1.096-.098v1.318c.3.04.607.064.922.064 3.963 0 6.826-2.022 9.6-4.415.46.368 2.345 1.266 2.732 1.66-2.64 2.214-8.794 4-12.286 4-.346 0-.68-.022-1.01-.055v1.87H24V4.062H8.948zm0 11.445v1.298c-3.776-.676-4.828-4.614-4.828-4.614s1.815-2.01 4.828-2.344v1.454h-.013c-1.576-.19-2.805 1.284-2.805 1.284s.688 2.48 2.818 2.922zM2.323 11.985S4.55 8.704 8.948 8.374V6.2C3.876 6.605 0 10.903 0 10.903s2.34 6.768 8.948 7.392v-1.49C4.11 16.212 2.323 11.985 2.323 11.985z" />
        </svg>
        <span className="font-display font-semibold text-[15px] tracking-tight whitespace-nowrap">
          NVIDIA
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
];
