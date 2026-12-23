import React from 'react';
import { PageLayout } from '../components/layout/PageLayout';

export function PrivacyPage() {
  return (
    <PageLayout title="Privacy Policy">
      <section className="py-14 sm:py-20 bg-white">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="space-y-3 border-b border-[#ECECF5] pb-6">
            <p className="text-xs font-semibold text-[#4055F5]">Legal &amp; Data Protection</p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#18213F]">
              Privacy Policy
            </h1>
            <p className="text-sm text-[#737B91]">
              Effective Date: December 16, 2026
            </p>
          </div>

          <div className="space-y-6 text-[15px] leading-relaxed text-[#737B91]">
            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold text-[#18213F]">
                1. Operating Entity &amp; Information We Collect
              </h2>
              <p>
                OppSift is owned and operated by Orvantis Group LLC. OppSift collects
                account registration details (such as full name, email address,
                account role, and organization name where applicable) and enquiry
                submissions provided directly by you. Authentication uses encrypted
                identity sessions supporting Google sign-in or email and password
                credentials; OppSift never stores plaintext passwords.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold text-[#18213F]">
                2. Identity Verification Boundaries
              </h2>
              <p>
                Identity verification in contributor workflows runs on OppSift's own
                first-party verification system. OppSift does not use browser local storage
                or session storage for government identity photographs. Where secure
                evidence upload is enabled, evidence is encrypted and stored in private
                server-side storage and is accessible only through authorized server-side
                processes. If encryption configuration is unavailable, secure evidence
                uploads remain disabled. Retention and deletion follow the configured
                policy, and contributors can delete identity data through the Identity Data
                Centre.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold text-[#18213F]">
                3. LinkedIn Profile Verification
              </h2>
              <p>
                OppSift does not offer LinkedIn OAuth authentication and does not
                scrape protected LinkedIn profiles. Any future LinkedIn profile
                verification relies solely on a contributor voluntarily submitting a
                public profile URL, confirming ownership, and granting consent for
                verification review.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold text-[#18213F]">
                4. Transparent Work-Time Recording
              </h2>
              <p>
                Time tracking for hourly project sessions is visible and explicitly
                controlled by the contributor through start, pause, resume, and end
                controls. OppSift does not conduct silent webcam monitoring,
                microphone recording, or hidden background screen capture.
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="font-display text-xl font-semibold text-[#18213F]">
                5. International Users &amp; Data Access
              </h2>
              <p>
                OppSift serves contributors and organizations globally. Role-based
                access rules isolate private contributor records, assessments, and
                company project briefs from unauthorized access. To request account
                updates or data inquiries, contact us through the OppSift Contact page.
              </p>
            </section>
          </div>
        </div>
      </section>
    </PageLayout>
  );
}
