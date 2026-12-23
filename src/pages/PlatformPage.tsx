import React from 'react';
import { ArrowRight, Clock, FileCheck2, Lock, ShieldCheck } from 'lucide-react';
import { LinkButton } from '../components/buttons/Button';
import { PageLayout } from '../components/layout/PageLayout';
import { VisualCardImage } from '../components/sections/VisualCardImage';
import { PLATFORM_CAPABILITIES, QUALITY_AND_TRUST_PILLARS } from '../data/platformContent';

export function PlatformPage() {
  return (
    <PageLayout title="Platform">
      {/* Header */}
      <section className="oppsift-ambient-hero pt-14 pb-16 sm:pt-20 sm:pb-20 border-b border-[#ECECF5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs font-semibold text-[#4055F5]">
                OppSift Architecture
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-[#18213F] leading-tight text-balance">
                Purpose-built infrastructure for{' '}
                <span className="oppsift-gradient-text">AI human intelligence</span>
              </h1>
              <p className="text-base sm:text-lg text-[#737B91] leading-relaxed">
                Owned and operated by Orvantis Group LLC, OppSift combines
                structured qualification assessments, role-isolated workspaces,
                transparent work-time tracking, and privacy-first verification
                foundations for global AI teams and contributors.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <LinkButton to="/register" variant="primary" size="md">
                  Get Started
                  <ArrowRight className="w-4 h-4" />
                </LinkButton>
                <LinkButton to="/opportunities" variant="secondary" size="md">
                  Browse Opportunities
                </LinkButton>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-3xl bg-white border border-[#ECECF5] p-3 shadow-[0_20px_50px_-20px_rgba(64,85,245,0.2)]">
                <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#F8F8FF]">
                  <VisualCardImage
                    src="/src/assets/images/hero_oppsift_platform_1797463156491.jpg"
                    alt="OppSift platform evaluation architecture illustration"
                    fallbackTitle="OppSift Platform Architecture"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Platform Pillars */}
      <section className="py-16 sm:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-12">
            <h2 className="font-display text-3xl font-bold text-[#18213F]">
              Foundational system guarantees
            </h2>
            <p className="text-[15px] text-[#737B91] mt-2">
              Every module on OppSift is designed around explicit boundaries between
              authentication, identity verification, project evaluation, and payouts.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-6 sm:p-7 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#F0EBFF] text-[#4055F5] inline-flex items-center justify-center">
                <FileCheck2 className="w-5 h-5" />
              </div>
              <h3 className="font-display text-xl font-semibold text-[#18213F]">
                Purpose-Built Assessments
              </h3>
              <p className="text-sm leading-relaxed text-[#737B91]">
                Qualification modules are structured around general reasoning and
                domain-specific evaluation rubrics—supporting written critiques,
                multiple-choice calibration, coding prompts, and autosaved sessions
                without exposing restricted grading criteria prematurely.
              </p>
            </div>

            <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-6 sm:p-7 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#F0EBFF] text-[#713CEB] inline-flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
              <h3 className="font-display text-xl font-semibold text-[#18213F]">
                Transparent Time &amp; Compensation Tracking
              </h3>
              <p className="text-sm leading-relaxed text-[#737B91]">
                Contributors explicitly start, pause, resume, and end work sessions.
                Hourly assignments are calculated from approved active time, while
                task-based assignments are calculated from accepted deliverables.
                OppSift never uses hidden webcam, microphone, or silent screen capture.
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-7 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#F0EBFF] text-[#4055F5] inline-flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="font-display text-xl font-semibold text-[#18213F]">
                Dedicated Identity &amp; Profile Verification
              </h3>
              <p className="text-sm leading-relaxed text-[#737B91]">
                Government-issued identity verification runs on OppSift's own
                first-party verification system with encrypted, private server-side
                evidence storage where encryption is configured. LinkedIn verification
                is a separate, consent-driven professional-background review workflow,
                never an authentication shortcut or identity-document check.
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-7 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#F0EBFF] text-[#713CEB] inline-flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <h3 className="font-display text-xl font-semibold text-[#18213F]">
                Role Isolation &amp; Global Readiness
              </h3>
              <p className="text-sm leading-relaxed text-[#737B91]">
                Separate contributor, company, and administrator access boundaries
                protect private assessments, organization project briefs, and country
                eligibility rules across international timezones and currencies.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities & Trust Summary */}
      <section className="py-16 sm:py-20 bg-[#F8F8FF] border-t border-[#ECECF5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-12">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#18213F] mb-6">
              Supported AI Training Categories ({PLATFORM_CAPABILITIES.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {PLATFORM_CAPABILITIES.map((cap) => (
                <div
                  key={cap.id}
                  className="rounded-xl bg-white border border-[#ECECF5] p-4"
                >
                  <div className="text-sm font-semibold text-[#18213F]">
                    {cap.title}
                  </div>
                  <div className="text-xs text-[#737B91] mt-1 leading-relaxed">
                    {cap.description}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 className="font-display text-2xl font-bold text-[#18213F] mb-6">
              Quality &amp; Governance Controls
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {QUALITY_AND_TRUST_PILLARS.map((pillar) => (
                <div
                  key={pillar.title}
                  className="rounded-xl bg-white border border-[#ECECF5] p-4"
                >
                  <div className="text-sm font-semibold text-[#18213F]">
                    {pillar.title}
                  </div>
                  <div className="text-xs text-[#737B91] mt-1 leading-relaxed">
                    {pillar.description}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
      {/* Pre-Production Capability Boundaries */}
      <section className="py-12 bg-white border-t border-[#ECECF5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-6 sm:p-8 space-y-4">
            <h2 className="font-display text-xl font-bold text-[#192448]">
              Platform Stage &amp; Capability Transparency
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="rounded-2xl bg-white border border-[#ECECF5] p-4 space-y-1">
                <div className="font-bold text-[#3B63F5]">Live Public &amp; Preview Workflows</div>
                <p className="text-[#475577]">
                  Public opportunities catalogue, pilot scoping briefs, interactive Product Tour, and
                  role-isolated contributor/company/admin workspaces running on development endpoints.
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-[#ECECF5] p-4 space-y-1">
                <div className="font-bold text-[#7143EC]">Synthetic Demonstration Material</div>
                <p className="text-[#475577]">
                  12-stage pilot walkthrough and 10 sample JSONL/CSV/QA deliverables available at{' '}
                  <code>/demonstrations</code>, clearly watermarked as synthetic data.
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-[#ECECF5] p-4 space-y-1">
                <div className="font-bold text-[#192448]">Unconfigured Until Production</div>
                <p className="text-[#475577]">
                  Live payout rails (Stripe/Wise) and SOC 2 / ISO certifications remain explicitly
                  unconfigured in this pre-production phase. Identity verification uses OppSift's
                  first-party system; secure evidence upload depends on configured encryption.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
      {/* Pre-Production Capability Boundaries */}
      <section className="py-12 bg-white border-t border-[#ECECF5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-6 sm:p-8 space-y-4">
            <h2 className="font-display text-xl font-bold text-[#192448]">
              Platform Stage &amp; Capability Transparency
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="rounded-2xl bg-white border border-[#ECECF5] p-4 space-y-1">
                <div className="font-bold text-[#3B63F5]">Live Public &amp; Preview Workflows</div>
                <p className="text-[#475577]">
                  Public opportunities catalogue, pilot scoping briefs, interactive Product Tour, and
                  role-isolated contributor/company/admin workspaces running on development endpoints.
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-[#ECECF5] p-4 space-y-1">
                <div className="font-bold text-[#7143EC]">Synthetic Demonstration Material</div>
                <p className="text-[#475577]">
                  12-stage pilot walkthrough and 10 sample JSONL/CSV/QA deliverables available at{' '}
                  <code>/demonstrations</code>, clearly watermarked as synthetic data.
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-[#ECECF5] p-4 space-y-1">
                <div className="font-bold text-[#192448]">Unconfigured Until Production</div>
                <p className="text-[#475577]">
                  Live payout rails (Stripe/Wise) and SOC 2 / ISO certifications remain explicitly
                  unconfigured in this pre-production phase. Identity verification uses OppSift's
                  first-party system; secure evidence upload depends on configured encryption.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </PageLayout>
  );
}
