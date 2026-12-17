import React from 'react';
import { PageLayout } from '../components/layout/PageLayout';

export function TermsPage() {
  return (
    <PageLayout title="Terms of Service">
      <section className="py-14 sm:py-20 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="space-y-3 border-b border-[#ECECF5] pb-6">
            <p className="text-xs font-semibold text-[#4055F5]">Legal &amp; Governance</p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#18213F]">
              Terms of Service
            </h1>
            <p className="text-sm text-[#737B91]">
              Effective Date: December 16, 2026
            </p>
          </div>

          <div className="space-y-6 text-[15px] leading-relaxed text-[#737B91]">
            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold text-[#18213F]">
                1. Platform Scope &amp; Corporate Ownership
              </h2>
              <p>
                OppSift is owned and operated by Orvantis Group LLC. The platform
                connects organizations developing artificial intelligence with
                independent human contributors for AI training, data annotation,
                model evaluation, and domain review. Registering an account does not
                guarantee project availability, assessment passage, or ongoing
                compensation.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold text-[#18213F]">
                2. Account Accuracy &amp; Eligibility
              </h2>
              <p>
                Users must provide accurate registration information and maintain
                verified email access. Opportunity eligibility may vary by country,
                language proficiency, qualification assessment results, and
                verification status. Attempting to misrepresent identity or bypass
                role boundaries is prohibited.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold text-[#18213F]">
                3. Assessments &amp; Project Integrity
              </h2>
              <p>
                Qualification assessments must be completed independently without
                unauthorized sharing of restricted questions, answers, or client
                project instructions.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold text-[#18213F]">
                4. Compensation Disclosure
              </h2>
              <p>
                Applicable compensation rates, currencies, and payment models
                (hourly or task-based) are disclosed prior to project acceptance.
                Hourly assignments are calculated from authorized and approved
                working time; task-based assignments are calculated from accepted
                deliverables.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold text-[#18213F]">
                5. Third-Party Trademarks
              </h2>
              <p>
                Any third-party technology company names or marks displayed in
                ecosystem sections remain the property of their respective owners and
                do not imply endorsement or partnership.
              </p>
            </section>
          </div>
        </div>
      </section>
    </PageLayout>
  );
}
