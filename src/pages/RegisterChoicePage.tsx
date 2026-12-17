import React from 'react';
import { ArrowRight, Building2, UserCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageLayout } from '../components/layout/PageLayout';

export function RegisterChoicePage() {
  return (
    <PageLayout title="Get Started">
      <section className="oppsift-ambient-hero py-14 sm:py-24">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto space-y-3 mb-12">
            <p className="text-xs font-semibold text-[#4055F5]">Create an Account</p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#18213F] text-balance">
              Choose how you want to use OppSift
            </h1>
            <p className="text-[15px] text-[#737B91]">
              Select your account type to continue to registration.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Link
              to="/register/contributor"
              className="group rounded-3xl bg-white border border-[#ECECF5] hover:border-[#4055F5] p-7 sm:p-8 shadow-[0_14px_40px_-16px_rgba(24,33,63,0.08)] hover:shadow-[0_20px_50px_-16px_rgba(64,85,245,0.22)] transition-all duration-200 flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-[#F0EBFF] text-[#4055F5] inline-flex items-center justify-center">
                  <UserCheck className="w-6 h-6" />
                </div>
                <div className="space-y-2">
                  <h2 className="font-display text-2xl font-bold text-[#18213F]">
                    I&apos;m here to contribute
                  </h2>
                  <p className="text-sm leading-relaxed text-[#737B91]">
                    Apply your coding, STEM, language, writing, or analytical
                    expertise to AI training and evaluation projects.
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#4055F5] group-hover:gap-3 transition-all">
                Continue as a Contributor
                <ArrowRight className="w-4 h-4" />
              </span>
            </Link>

            <Link
              to="/register/company"
              className="group rounded-3xl bg-white border border-[#ECECF5] hover:border-[#713CEB] p-7 sm:p-8 shadow-[0_14px_40px_-16px_rgba(24,33,63,0.08)] hover:shadow-[0_20px_50px_-16px_rgba(113,60,235,0.22)] transition-all duration-200 flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-[#F0EBFF] text-[#713CEB] inline-flex items-center justify-center">
                  <Building2 className="w-6 h-6" />
                </div>
                <div className="space-y-2">
                  <h2 className="font-display text-2xl font-bold text-[#18213F]">
                    I&apos;m here to hire talent
                  </h2>
                  <p className="text-sm leading-relaxed text-[#737B91]">
                    Commission structured AI data annotation, model evaluation,
                    prompt testing, and specialist domain review for your organization.
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#713CEB] group-hover:gap-3 transition-all">
                Continue as a Company
                <ArrowRight className="w-4 h-4" />
              </span>
            </Link>
          </div>

          <p className="mt-8 text-center text-sm text-[#737B91]">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-[#4055F5] hover:underline">
              Log in to your account
            </Link>
          </p>
        </div>
      </section>
    </PageLayout>
  );
}
