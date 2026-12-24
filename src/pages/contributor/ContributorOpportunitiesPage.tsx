import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Briefcase,
  CheckCircle2,
  Compass,
  MapPin,
  Search,
} from 'lucide-react';
import { Button, LinkButton } from '../../components/buttons/Button';
import { ContributorShell } from '../../components/contributor/ContributorShell';
import { StatusTag } from '../../components/contributor/StatusTag';
import { ErrorState, LoadingState } from '../../components/feedback/FeedbackStates';
import { useContributorSession } from '../../hooks/useContributorSession';
import { countryFilterLabel } from '../../data/contributorConstants';
import { Opportunity, OpportunityFilterState } from '../../types/opportunity';
import {
  formatCompensationModel,
  formatCompensationRange,
  formatExperienceLevel,
  formatInternationalDate,
} from '../../utils/formatters';

export function ContributorOpportunitiesPage() {
  const { adapter } = useContributorSession();
  const [filters, setFilters] = useState<OpportunityFilterState>({
    search: '',
    category: '',
    expertise: '',
    remoteOnly: false,
    country: '',
    compensationModel: '',
    experienceLevel: '',
    minPay: '',
    maxPay: '',
    page: 1,
    pageSize: 12,
  });
  const [sortBy, setSortBy] = useState<'relevance' | 'newest'>('relevance');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<Opportunity[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [countries, setCountries] = useState<string[]>([]);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [interestIds, setInterestIds] = useState<string[]>([]);
  const [profileSkills, setProfileSkills] = useState<string[]>([]);
  const [feedbackMessage, setFeedbackMessage] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [oppRes, saved, profRes] = await Promise.all([
          adapter.opportunities.searchContributorOpportunities(filters),
          adapter.opportunities.getSavedOpportunityIds(),
          adapter.profile.getProfile(),
        ]);
        if (cancelled) return;
        setItems(oppRes.items || []);
        setCategories(oppRes.availableCategories || []);
        setCountries(oppRes.availableCountries || []);
        setSavedIds(saved || []);
        if (profRes.data) {
          setProfileSkills(profRes.data.skills.map((s) => s.name.toLowerCase()));
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load opportunities.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [adapter, filters]);

  const sortedItems = useMemo(() => {
    const copy = [...items];
    if (sortBy === 'newest') {
      copy.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
    } else if (profileSkills.length > 0) {
      copy.sort((a, b) => {
        const scoreA = a.requiredSkills.filter((s) =>
          profileSkills.includes(s.toLowerCase()),
        ).length;
        const scoreB = b.requiredSkills.filter((s) =>
          profileSkills.includes(s.toLowerCase()),
        ).length;
        return scoreB - scoreA;
      });
    }
    return copy;
  }, [items, sortBy, profileSkills]);

  async function handleToggleSave(id: string) {
    const updated = await adapter.opportunities.toggleSavedOpportunity(id);
    setSavedIds(updated);
  }

  async function handleExpressInterest(opp: Opportunity) {
    setFeedbackMessage(null);
    const res = await adapter.opportunities.expressInterest(opp);
    if (!res.ok) {
      setFeedbackMessage(
        res.error?.message || 'Submitting interest requires a connected backend service.',
      );
      return;
    }
    setInterestIds((prev) => (prev.includes(opp.id) ? prev : [...prev, opp.id]));
    setFeedbackMessage(`Interest recorded for "${opp.title}" in this preview session.`);
  }

  return (
    <ContributorShell
      title="Opportunities"
      breadcrumbs={[
        { label: 'Contributor', href: '/contributor/dashboard' },
        { label: 'Opportunities' },
      ]}
    >
      <div className="space-y-6">
        <section className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-[#192448]">
                Discover AI Training Opportunities
              </h2>
              <p className="text-sm text-[#737B91] mt-1">
                Filter published specialist roles matched to your skills, location eligibility, and preferred compensation structure.
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <label className="text-xs font-medium text-[#737B91]">Sort</label>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'relevance' | 'newest')}
                className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-xs font-medium text-[#192448]"
              >
                <option value="relevance">Relevance to Profile</option>
                <option value="newest">Newest Published</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative sm:col-span-2">
              <Search className="w-4 h-4 text-[#737B91] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
                placeholder="Search title, skill, or domain..."
                className="w-full rounded-xl border border-[#ECECF5] bg-[#F8F8FF] pl-9 pr-3 py-2 text-sm text-[#192448] focus:outline-none focus:border-[#3B63F5]"
              />
            </div>

            <select
              value={filters.category}
              onChange={(e) => setFilters((f) => ({ ...f, category: e.target.value, page: 1 }))}
              className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
            >
              <option value="">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              value={filters.country}
              onChange={(e) => setFilters((f) => ({ ...f, country: e.target.value, page: 1 }))}
              className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
            >
              <option value="">All Eligible Countries</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {countryFilterLabel(c)}
                </option>
              ))}
            </select>

            <select
              value={filters.compensationModel}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  compensationModel: e.target.value as OpportunityFilterState['compensationModel'],
                  page: 1,
                }))
              }
              className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
            >
              <option value="">Hourly or Task-Based</option>
              <option value="hourly">Hourly</option>
              <option value="task_based">Task-based</option>
            </select>

            <select
              value={filters.experienceLevel}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  experienceLevel: e.target.value as OpportunityFilterState['experienceLevel'],
                  page: 1,
                }))
              }
              className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
            >
              <option value="">All Expertise Levels</option>
              <option value="entry">Foundational</option>
              <option value="intermediate">Intermediate</option>
              <option value="senior">Senior</option>
              <option value="specialist">Domain Specialist</option>
            </select>

            <input
              type="number"
              value={filters.minPay}
              onChange={(e) => setFilters((f) => ({ ...f, minPay: e.target.value, page: 1 }))}
              placeholder="Min rate"
              className="rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448]"
            />

            <label className="flex items-center gap-2 rounded-xl border border-[#ECECF5] bg-[#F8F8FF] px-3 py-2 text-sm text-[#192448] cursor-pointer">
              <input
                type="checkbox"
                checked={filters.remoteOnly}
                onChange={(e) =>
                  setFilters((f) => ({ ...f, remoteOnly: e.target.checked, page: 1 }))
                }
              />
              <span>Remote only</span>
            </label>
          </div>
        </section>

        {feedbackMessage && (
          <div className="rounded-xl bg-[#F0EBFF] border border-[#7143EC]/25 px-4 py-3 text-xs text-[#192448]">
            {feedbackMessage}
          </div>
        )}

        {loading ? (
          <LoadingState label="Searching published opportunities..." />
        ) : error ? (
          <ErrorState message={error} />
        ) : sortedItems.length === 0 ? (
          <section className="rounded-2xl bg-white border border-[#ECECF5] p-10 text-center space-y-3">
            <Compass className="w-8 h-8 text-[#7143EC] mx-auto" />
            <h3 className="font-display text-lg font-bold text-[#192448]">
              No published opportunities available right now
            </h3>
            <p className="text-sm text-[#737B91] max-w-lg mx-auto">
              OppSift lists only active, approved contributor roles here. Complete your onboarding profile, skills, and verification so you are prepared when matching roles open.
            </p>
            <div className="pt-2">
              <LinkButton to="/contributor/onboarding" variant="secondary" size="sm">
                Complete Contributor Profile
              </LinkButton>
            </div>
          </section>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {sortedItems.map((opp) => {
              const saved = savedIds.includes(opp.id);
              const expressed = interestIds.includes(opp.id);
              return (
                <article
                  key={opp.id}
                  className="rounded-2xl bg-white border border-[#ECECF5] p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-xs font-semibold text-[#7143EC]">
                          {opp.category}
                        </span>
                        <h3 className="font-display text-lg font-bold text-[#192448] mt-1">
                          {opp.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleSave(opp.id)}
                        aria-label={saved ? 'Unsave opportunity' : 'Save opportunity'}
                        className={`p-2 rounded-xl border transition-colors ${
                          saved
                            ? 'bg-[#F0EBFF] text-[#7143EC] border-[#7143EC]/30'
                            : 'bg-[#F8F8FF] text-[#737B91] border-[#ECECF5] hover:text-[#192448]'
                        }`}
                      >
                        <Bookmark className="w-4 h-4" />
                      </button>
                    </div>

                    <p className="text-sm text-[#737B91] leading-relaxed">
                      {opp.description}
                    </p>

                    <div className="text-xs text-[#4C5570] space-y-1">
                      <div className="font-semibold text-[#192448]">
                        {formatCompensationRange(
                          opp.compensationMin,
                          opp.compensationMax,
                          opp.currency,
                          opp.compensationModel,
                        )}{' '}
                        · {formatCompensationModel(opp.compensationModel)} ·{' '}
                        {formatExperienceLevel(opp.experienceLevel)}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[#737B91]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          {opp.isRemote ? 'Remote' : 'Regional'} ·{' '}
                          {opp.eligibleCountries.slice(0, 3).join(', ') || 'International'}
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Briefcase className="w-3.5 h-3.5" />
                          {opp.timeCommitment || 'Flexible commitment'}
                        </span>
                        <span>·</span>
                        <span>Published {formatInternationalDate(opp.publishedAt)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#ECECF5]">
                    <LinkButton
                      to={`/opportunities/${opp.slug}`}
                      variant="secondary"
                      size="sm"
                    >
                      View Details
                      <ArrowRight className="w-4 h-4" />
                    </LinkButton>

                    {expressed ? (
                      <StatusTag label="Interest recorded" tone="success" />
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleExpressInterest(opp)}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Apply / Express Interest
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </ContributorShell>
  );
}
