import React from 'react';
import { ArrowRight, CheckCircle2, ClipboardCheck, Layers, SlidersHorizontal } from 'lucide-react';
import { LinkButton } from '../components/buttons/Button';
import { PageLayout } from '../components/layout/PageLayout';
import { VisualCardImage } from '../components/sections/VisualCardImage';
import { COMPANY_JOURNEY_STEPS, PLATFORM_CAPABILITIES } from '../data/platformContent';

export function ForCompaniesPage() {
  return (
    <PageLayout title="For Companies">
      <section className="oppsift-ambient-hero pt-14 pb-16 sm:pt-20 sm:pb-24 border-b border-[#ECECF5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-5">
              <p className="text-xs font-semibold text-[#713CEB]">
                For AI Organizations &amp; Enterprise Teams
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-extrabold text-[#18213F] leading-tight text-balance">
                Scale AI development with{' '}
                <span className="oppsift-gradient-text">specialist human review</span>
              </h1>
              <p className="text-base sm:text-lg text-[#737B91] leading-relaxed">
                Commission structured data annotation, model response evaluation,
                coding verification, and domain expert feedback with transparent
                project workflows and quality review checkpoints.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <LinkButton to="/register/company" variant="primary" size="md">
                  Build Your AI Team
                  <ArrowRight className="w-4 h-4" />
                </LinkButton>
                <LinkButton to="/demonstrations" variant="secondary" size="md">
                  Sample Deliverables
                </LinkButton>
                <LinkButton to="/request-pilot" variant="ghost" size="md">
                  Request Managed Pilot
                </LinkButton>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="rounded-3xl bg-white border border-[#ECECF5] p-3 shadow-[0_20px_50px_-20px_rgba(113,60,235,0.2)]">
                <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#F8F8FF]">
                  <VisualCardImage
                    src="/src/assets/images/company_intelligence_visual_1797463157510.jpg"
                    alt="Enterprise AI data annotation and evaluation workflow illustration"
                    fallbackTitle="Company AI Evaluation Workflow"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 sm:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#F0EBFF] text-[#4055F5] inline-flex items-center justify-center">
                <SlidersHorizontal className="w-5 h-5" />
              </div>
              <h2 className="font-display text-lg font-semibold text-[#18213F]">
                Custom Qualification Criteria
              </h2>
              <p className="text-sm text-[#737B91] leading-relaxed">
                Define required skills, language fluency, country eligibility, and
                assessment calibration standards before contributors enter your
                project.
              </p>
            </div>

            <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#F0EBFF] text-[#713CEB] inline-flex items-center justify-center">
                <ClipboardCheck className="w-5 h-5" />
              </div>
              <h2 className="font-display text-lg font-semibold text-[#18213F]">
                Structured Deliverable Review
              </h2>
              <p className="text-sm text-[#737B91] leading-relaxed">
                Inspect task submissions, request revisions, and approve work against
                explicit project rubrics before final invoice reconciliation.
              </p>
            </div>

            <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#F0EBFF] text-[#4055F5] inline-flex items-center justify-center">
                <Layers className="w-5 h-5" />
              </div>
              <h2 className="font-display text-lg font-semibold text-[#18213F]">
                Flexible Compensation Models
              </h2>
              <p className="text-sm text-[#737B91] leading-relaxed">
                Structure engagements around hourly specialist review or fixed
                per-task deliverables, with clear audit trails for both options.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 sm:py-20 bg-[#F8F8FF] border-y border-[#ECECF5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#18213F]">
              Service Categories Available to Organizations
            </h2>
            <p className="text-sm text-[#737B91] mt-2">
              Commission work across foundational annotation, model testing, and
              specialized STEM or professional domains.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {PLATFORM_CAPABILITIES.map((cap) => (
              <div
                key={cap.id}
                className="rounded-2xl bg-white border border-[#ECECF5] p-5 flex items-start gap-3"
              >
                <CheckCircle2 className="w-4 h-4 text-[#4055F5] shrink-0 mt-1" />
                <div>
                  <h3 className="font-display text-sm font-semibold text-[#18213F]">
                    {cap.title}
                  </h3>
                  <p className="text-xs text-[#737B91] mt-1 leading-relaxed">
                    {cap.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 sm:py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#18213F]">
                Company Journey
              </h2>
              <p className="text-sm text-[#737B91] mt-1">
                From organization registration to deliverable sign-off and invoicing.
              </p>
            </div>
            <LinkButton to="/register/company" variant="primary" size="sm">
              Register an Organization
            </LinkButton>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {COMPANY_JOURNEY_STEPS.map((step, index) => (
              <div
                key={step}
                className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-3"
              >
                <span className="font-mono-data text-xs font-semibold text-[#713CEB]">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <p className="text-sm font-semibold text-[#18213F]">{step}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </PageLayout>
  );
}
