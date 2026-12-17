import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Clock, Globe2, ShieldCheck } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button, LinkButton } from '../components/buttons/Button';
import { EmptyState, ErrorState, LoadingState, Modal } from '../components/feedback/FeedbackStates';
import { PageLayout } from '../components/layout/PageLayout';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { isSafeSlug } from '../lib/security';
import { fetchOpportunityBySlug } from '../services/opportunitiesService';
import { Opportunity } from '../types/opportunity';
import {
  formatCompensationModel,
  formatCompensationRange,
  formatExperienceLevel,
  formatInternationalDate,
} from '../utils/formatters';

export function OpportunityDetailsPage() {
  const { slug = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { pushToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [opportunity, setOpportunity] = useState<Opportunity | null>(null);
  const [authGateOpen, setAuthGateOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!slug || !isSafeSlug(slug)) {
        setOpportunity(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const result = await fetchOpportunityBySlug(slug);
        if (!cancelled) {
          setOpportunity(result);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load opportunity details.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const handleApply = () => {
    if (!user) {
      setAuthGateOpen(true);
      return;
    }
    if (!user.emailVerified) {
      navigate('/verify-email');
      return;
    }
    pushToast({
      tone: 'info',
      title: 'Contributor workflow foundation ready',
      description:
        'Application submission and qualification workflows will unlock in Part 2.',
    });
  };

  return (
    <PageLayout title={opportunity ? opportunity.title : 'Opportunity Details'}>
      <section className="py-12 sm:py-16 bg-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-8">
            <Link
              to="/opportunities"
              className="inline-flex items-center gap-2 text-sm font-medium text-[#737B91] hover:text-[#4055F5] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Opportunities Directory
            </Link>
          </div>

          {loading ? (
            <LoadingState label="Loading opportunity details..." />
          ) : error ? (
            <ErrorState message={error} onRetry={() => navigate(0)} />
          ) : !opportunity ? (
            <EmptyState
              title="Opportunity not found or not published"
              description="This role may not have been published yet, may have closed, or the link may be incorrect. OppSift only renders approved, published records."
              action={
                <LinkButton to="/opportunities" variant="primary" size="md">
                  Browse Published Opportunities
                </LinkButton>
              }
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Main Details */}
              <div className="lg:col-span-8 space-y-8">
                <div className="space-y-3 border-b border-[#ECECF5] pb-6">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#737B91]">
                    <span className="font-semibold text-[#4055F5]">
                      {opportunity.category}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatExperienceLevel(opportunity.experienceLevel)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{opportunity.isRemote ? 'Remote' : 'Location Specific'}</span>
                    <span aria-hidden="true">·</span>
                    <span>Posted {formatInternationalDate(opportunity.publishedAt)}</span>
                  </div>
                  <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#18213F]">
                    {opportunity.title}
                  </h1>
                </div>

                <div className="space-y-3">
                  <h2 className="font-display text-xl font-semibold text-[#18213F]">
                    Role Overview
                  </h2>
                  <p className="text-[15px] leading-relaxed text-[#737B91] whitespace-pre-line">
                    {opportunity.description}
                  </p>
                </div>

                {opportunity.responsibilities.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="font-display text-xl font-semibold text-[#18213F]">
                      Responsibilities
                    </h2>
                    <ul className="space-y-2 text-[15px] text-[#737B91]">
                      {opportunity.responsibilities.map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-[#4055F5] shrink-0 mt-1" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {opportunity.requiredSkills.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="font-display text-xl font-semibold text-[#18213F]">
                      Required Skills
                    </h2>
                    <ul className="space-y-2 text-[15px] text-[#737B91]">
                      {opportunity.requiredSkills.map((skill) => (
                        <li key={skill} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-[#713CEB] shrink-0 mt-1" />
                          <span>{skill}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {opportunity.qualifications.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="font-display text-xl font-semibold text-[#18213F]">
                      Qualifications
                    </h2>
                    <ul className="space-y-2 text-[15px] text-[#737B91]">
                      {opportunity.qualifications.map((q) => (
                        <li key={q} className="flex items-start gap-2.5">
                          <Check className="w-4 h-4 text-[#4055F5] shrink-0 mt-1" />
                          <span>{q}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {(opportunity.applicationRequirements.length > 0 ||
                  opportunity.assessmentRequirements.length > 0) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
                    {opportunity.applicationRequirements.length > 0 && (
                      <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-2">
                        <h3 className="font-display text-sm font-semibold text-[#18213F]">
                          Application Requirements
                        </h3>
                        <ul className="space-y-1.5 text-xs text-[#737B91]">
                          {opportunity.applicationRequirements.map((req) => (
                            <li key={req}>{req}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {opportunity.assessmentRequirements.length > 0 && (
                      <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-2">
                        <h3 className="font-display text-sm font-semibold text-[#18213F]">
                          Assessment Requirements
                        </h3>
                        <ul className="space-y-1.5 text-xs text-[#737B91]">
                          {opportunity.assessmentRequirements.map((req) => (
                            <li key={req}>{req}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Sticky Summary Sidebar */}
              <aside className="lg:col-span-4 rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-6 space-y-5 lg:sticky lg:top-24">
                <div>
                  <p className="text-xs font-medium text-[#737B91] mb-1">
                    Compensation ({formatCompensationModel(opportunity.compensationModel)})
                  </p>
                  <p className="font-display text-2xl font-bold font-mono-data text-[#18213F]">
                    {formatCompensationRange(
                      opportunity.compensationMin,
                      opportunity.compensationMax,
                      opportunity.currency,
                      opportunity.compensationModel,
                    )}
                  </p>
                </div>

                <div className="space-y-3 pt-4 border-t border-[#ECECF5] text-sm">
                  <div className="flex items-start gap-2.5">
                    <Globe2 className="w-4 h-4 text-[#4055F5] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-medium text-[#18213F]">Eligible Countries</div>
                      <div className="text-xs text-[#737B91]">
                        {opportunity.eligibleCountries.length > 0
                          ? opportunity.eligibleCountries.join(', ')
                          : 'Specified in project brief'}
                      </div>
                    </div>
                  </div>

                  {(opportunity.timeCommitment || opportunity.projectDuration) && (
                    <div className="flex items-start gap-2.5">
                      <Clock className="w-4 h-4 text-[#713CEB] shrink-0 mt-0.5" />
                      <div>
                        <div className="font-medium text-[#18213F]">Schedule &amp; Duration</div>
                        <div className="text-xs text-[#737B91]">
                          {[opportunity.timeCommitment, opportunity.projectDuration]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#4055F5] shrink-0 mt-0.5" />
                    <div>
                      <div className="font-medium text-[#18213F]">Transparent Terms</div>
                      <div className="text-xs text-[#737B91]">
                        Full guidelines and scoring criteria are shown prior to
                        assignment acceptance.
                      </div>
                    </div>
                  </div>
                </div>

                <Button
                  variant="primary"
                  size="lg"
                  className="w-full"
                  onClick={handleApply}
                >
                  Apply for Opportunity
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </aside>
            </div>
          )}
        </div>
      </section>

      <Modal
        open={authGateOpen}
        onClose={() => setAuthGateOpen(false)}
        title="Sign in to apply"
      >
        <div className="space-y-4">
          <p className="text-sm text-[#737B91] leading-relaxed">
            Anyone can browse and read opportunities publicly on OppSift. To submit
            an application or begin qualification assessments, sign in or create a
            contributor account.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <LinkButton
              to={`/register/contributor?redirect=${encodeURIComponent(`/opportunities/${slug}`)}`}
              variant="primary"
              className="flex-1"
            >
              Create Contributor Account
            </LinkButton>
            <LinkButton
              to={`/login?redirect=${encodeURIComponent(`/opportunities/${slug}`)}`}
              variant="secondary"
              className="flex-1"
            >
              Log In
            </LinkButton>
          </div>
        </div>
      </Modal>
    </PageLayout>
  );
}
