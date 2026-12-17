import React from 'react';
import { PageLayout } from '../layout/PageLayout';
import { OppSiftLogo } from '../logos/OppSiftLogo';

export function AuthCardLayout({
  title,
  eyebrow,
  subtitle,
  children,
  wide = false,
}: {
  title: string;
  eyebrow?: string;
  subtitle: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <PageLayout
      title={title}
      description={`${title} on OppSift — access contributor assessments, organization projects, and structured AI training workflows.`}
    >
      <section className="oppsift-ambient-hero py-12 sm:py-20">
        <div className={`${wide ? 'max-w-3xl' : 'max-w-lg'} mx-auto px-4 sm:px-6`}>
          <div className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-9 shadow-[0_24px_60px_-20px_rgba(25,36,72,0.1)] space-y-6">
            <div className="flex justify-center pb-1">
              <OppSiftLogo size="md" showSlogan />
            </div>

            <div className="space-y-2 text-center">
              {eyebrow && (
                <p className="text-xs font-semibold text-[#3B63F5]">{eyebrow}</p>
              )}
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#192448]">
                {title}
              </h1>
              <p className="text-sm text-[#737B91] leading-relaxed">{subtitle}</p>
            </div>

            {children}
          </div>
        </div>
      </section>
    </PageLayout>
  );
}
