import React from 'react';
import { ECOSYSTEM_BRANDS } from '../logos/EcosystemLogos';

export function EcosystemMarquee() {
  return (
    <section
      aria-labelledby="ecosystem-heading"
      className="border-y border-[#ECECF5] bg-white py-10 sm:py-12 overflow-hidden"
    >
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-6 mb-7">
        <div className="h-px flex-1 bg-gradient-to-r from-transparent via-[#E2E4F0] to-[#E2E4F0]" />
        <h2
          id="ecosystem-heading"
          className="font-display text-sm sm:text-[15px] font-bold tracking-tight text-[#192448] whitespace-nowrap"
        >
          Built for the AI Ecosystem
        </h2>
        <div className="h-px flex-1 bg-gradient-to-l from-transparent via-[#E2E4F0] to-[#E2E4F0]" />
      </div>

      {/* Continuous Left-to-Right Marquee */}
      <div className="oppsift-marquee-wrapper relative overflow-hidden py-3">
        <div
          className="pointer-events-none absolute inset-y-0 left-0 w-12 sm:w-28 bg-gradient-to-r from-white to-transparent z-10"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-y-0 right-0 w-12 sm:w-28 bg-gradient-to-l from-white to-transparent z-10"
          aria-hidden="true"
        />

        <div className="oppsift-marquee-track items-center">
          {/* Set 1 */}
          <div className="flex items-center gap-12 sm:gap-16 px-6 sm:px-8">
            {ECOSYSTEM_BRANDS.map((brand) => (
              <div
                key={`primary-${brand.name}`}
                className="flex items-center justify-center min-w-[120px]"
              >
                {brand.mark}
              </div>
            ))}
          </div>

          {/* Duplicate Set for Seamless Left-to-Right Loop */}
          <div
            className="oppsift-marquee-duplicate flex items-center gap-12 sm:gap-16 px-6 sm:px-8"
            aria-hidden="true"
          >
            {ECOSYSTEM_BRANDS.map((brand) => (
              <div
                key={`dup-${brand.name}`}
                className="flex items-center justify-center min-w-[120px]"
              >
                {brand.mark}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 mt-6 text-center space-y-1.5">
        <p className="text-xs font-bold tracking-wide uppercase text-[#192448]">
          Organizations across the AI ecosystem
        </p>
        <p className="text-[11px] leading-relaxed text-[#737B91]">
          Logos are shown for ecosystem context only. Their presence does not imply partnership,
          endorsement, or a customer relationship with OppSift.
        </p>
      </div>
    </section>
  );
}
