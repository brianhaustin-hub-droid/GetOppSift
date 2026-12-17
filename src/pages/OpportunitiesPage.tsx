import React, { useCallback, useEffect, useState } from 'react';
import { Briefcase, RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { Button, LinkButton } from '../components/buttons/Button';
import { EmptyState, ErrorState, LoadingState } from '../components/feedback/FeedbackStates';
import { PageLayout } from '../components/layout/PageLayout';
import { OpportunityCard } from '../components/opportunities/OpportunityCard';
import { PLATFORM_CAPABILITIES } from '../data/platformContent';
import { fetchPublishedOpportunities } from '../services/opportunitiesService';
import {
  CompensationModel,
  ExperienceLevel,
  OpportunityFilterState,
  PaginatedOpportunitiesResponse,
} from '../types/opportunity';

const INITIAL_FILTERS: OpportunityFilterState = {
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
};

export function OpportunitiesPage() {
  const [filters, setFilters] = useState<OpportunityFilterState>(INITIAL_FILTERS);
  const [searchInput, setSearchInput] = useState('');
  const [showFilters, setShowFilters] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PaginatedOpportunitiesResponse>({
    items: [],
    total: 0,
    page: 1,
    pageSize: 12,
    totalPages: 0,
    availableCategories: [],
    availableExpertise: [],
    availableCountries: [],
  });

  const loadOpportunities = useCallback(async (activeFilters: OpportunityFilterState) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchPublishedOpportunities(activeFilters);
      setData(res);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load published opportunities right now.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOpportunities(filters);
  }, [filters, loadOpportunities]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFilters((prev) => ({ ...prev, search: searchInput, page: 1 }));
  };

  const resetFilters = () => {
    setSearchInput('');
    setFilters(INITIAL_FILTERS);
  };

  const hasActiveFilters =
    Boolean(filters.search) ||
    Boolean(filters.category) ||
    Boolean(filters.expertise) ||
    filters.remoteOnly ||
    Boolean(filters.country) ||
    Boolean(filters.compensationModel) ||
    Boolean(filters.experienceLevel) ||
    Boolean(filters.minPay) ||
    Boolean(filters.maxPay);

  const categoryOptions =
    data.availableCategories.length > 0
      ? data.availableCategories
      : PLATFORM_CAPABILITIES.map((c) => c.title);

  return (
    <PageLayout
      title="Opportunities Directory"
      description="Browse, filter, and search verified public AI training, data annotation, and model evaluation roles on OppSift without authentication."
    >
      {/* Directory Header */}
      <section className="oppsift-ambient-hero pt-12 pb-10 border-b border-[#ECECF5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold text-[#3B63F5]">
                Public Opportunities Directory
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#192448] text-balance">
                Explore AI training and evaluation roles
              </h1>
              <p className="text-[15px] text-[#737B91] leading-relaxed">
                Browse, search, and inspect published opportunities without signing
                in. Compensation models, country eligibility rules, and qualification
                requirements are disclosed per listing.
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <LinkButton to="/register/contributor" variant="primary" size="sm">
                Become a Contributor
              </LinkButton>
            </div>
          </div>

          {/* Search Bar & Filter Toggle */}
          <form
            onSubmit={handleSearchSubmit}
            className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center"
          >
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-[#737B91] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by role title, skill, programming language, or domain..."
                aria-label="Search opportunities"
                className="w-full min-h-[46px] pl-11 pr-4 py-2.5 rounded-xl bg-white border border-[#ECECF5] text-[15px] text-[#18213F] placeholder:text-[#737B91]/70 focus-visible:outline-none focus-visible:border-[#4055F5] focus-visible:ring-2 focus-visible:ring-[#4055F5]/20"
              />
            </div>

            <div className="flex items-center gap-2.5">
              <Button type="submit" variant="primary" size="md">
                Search
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="md"
                onClick={() => setShowFilters((prev) => !prev)}
                aria-expanded={showFilters}
              >
                <SlidersHorizontal className="w-4 h-4" />
                Filters
              </Button>
            </div>
          </form>

          {/* Filter Grid */}
          {showFilters && (
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-4 sm:p-5 space-y-4 shadow-[0_6px_24px_-12px_rgba(24,33,63,0.06)]">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label
                    htmlFor="filter-category"
                    className="block text-xs font-medium text-[#737B91] mb-1"
                  >
                    Category
                  </label>
                  <select
                    id="filter-category"
                    value={filters.category}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        category: e.target.value,
                        page: 1,
                      }))
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white border border-[#ECECF5] text-sm text-[#18213F] focus-visible:outline-none focus-visible:border-[#4055F5]"
                  >
                    <option value="">All Categories</option>
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="filter-expertise"
                    className="block text-xs font-medium text-[#737B91] mb-1"
                  >
                    Expertise
                  </label>
                  <input
                    id="filter-expertise"
                    type="text"
                    value={filters.expertise}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        expertise: e.target.value,
                        page: 1,
                      }))
                    }
                    placeholder="e.g. Python, Calculus, Spanish"
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white border border-[#ECECF5] text-sm text-[#18213F] placeholder:text-[#737B91]/70 focus-visible:outline-none focus-visible:border-[#4055F5]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="filter-country"
                    className="block text-xs font-medium text-[#737B91] mb-1"
                  >
                    Country Eligibility
                  </label>
                  <input
                    id="filter-country"
                    type="text"
                    value={filters.country}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        country: e.target.value,
                        page: 1,
                      }))
                    }
                    placeholder="e.g. Global, US, UK, Canada"
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white border border-[#ECECF5] text-sm text-[#18213F] placeholder:text-[#737B91]/70 focus-visible:outline-none focus-visible:border-[#4055F5]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="filter-experience"
                    className="block text-xs font-medium text-[#737B91] mb-1"
                  >
                    Experience Level
                  </label>
                  <select
                    id="filter-experience"
                    value={filters.experienceLevel}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        experienceLevel: e.target.value as '' | ExperienceLevel,
                        page: 1,
                      }))
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white border border-[#ECECF5] text-sm text-[#18213F] focus-visible:outline-none focus-visible:border-[#4055F5]"
                  >
                    <option value="">Any Level</option>
                    <option value="entry">Foundational</option>
                    <option value="intermediate">Intermediate</option>
                    <option value="senior">Senior</option>
                    <option value="specialist">Domain Specialist</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="filter-model"
                    className="block text-xs font-medium text-[#737B91] mb-1"
                  >
                    Compensation Model
                  </label>
                  <select
                    id="filter-model"
                    value={filters.compensationModel}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        compensationModel: e.target.value as '' | CompensationModel,
                        page: 1,
                      }))
                    }
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white border border-[#ECECF5] text-sm text-[#18213F] focus-visible:outline-none focus-visible:border-[#4055F5]"
                  >
                    <option value="">Hourly &amp; Task-Based</option>
                    <option value="hourly">Hourly</option>
                    <option value="task_based">Task-Based</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="filter-min-pay"
                    className="block text-xs font-medium text-[#737B91] mb-1"
                  >
                    Minimum Rate (USD)
                  </label>
                  <input
                    id="filter-min-pay"
                    type="number"
                    min="0"
                    value={filters.minPay}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        minPay: e.target.value,
                        page: 1,
                      }))
                    }
                    placeholder="Min"
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white border border-[#ECECF5] text-sm font-mono-data text-[#18213F] focus-visible:outline-none focus-visible:border-[#4055F5]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="filter-max-pay"
                    className="block text-xs font-medium text-[#737B91] mb-1"
                  >
                    Maximum Rate (USD)
                  </label>
                  <input
                    id="filter-max-pay"
                    type="number"
                    min="0"
                    value={filters.maxPay}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        maxPay: e.target.value,
                        page: 1,
                      }))
                    }
                    placeholder="Max"
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-white border border-[#ECECF5] text-sm font-mono-data text-[#18213F] focus-visible:outline-none focus-visible:border-[#4055F5]"
                  />
                </div>

                <div className="flex items-end justify-between gap-3 pb-1">
                  <label className="inline-flex items-center gap-2 text-sm text-[#18213F] cursor-pointer select-none min-h-[40px]">
                    <input
                      type="checkbox"
                      checked={filters.remoteOnly}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          remoteOnly: e.target.checked,
                          page: 1,
                        }))
                      }
                      className="w-4 h-4 rounded border-[#ECECF5] text-[#4055F5] focus:ring-[#4055F5]"
                    />
                    <span>Remote only</span>
                  </label>

                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4055F5] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Results Area */}
      <section className="py-12 sm:py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4 mb-6 text-xs text-[#737B91]">
            <span className="font-mono-data">
              {loading
                ? 'Checking published roles...'
                : `${data.total} published ${data.total === 1 ? 'opportunity' : 'opportunities'}`}
            </span>
            <span>
              Only published and approved records are displayed
            </span>
          </div>

          {loading ? (
            <LoadingState label="Loading published opportunities..." />
          ) : error ? (
            <ErrorState
              message={error}
              onRetry={() => loadOpportunities(filters)}
            />
          ) : data.items.length === 0 ? (
            <EmptyState
              icon={<Briefcase className="w-6 h-6" />}
              title={
                hasActiveFilters
                  ? 'No published opportunities match your filters'
                  : 'No published opportunities are live yet'
              }
              description={
                hasActiveFilters
                  ? 'Try adjusting or clearing your search filters to check all published opportunities.'
                  : 'OppSift only displays verified, approved roles once they are published to the directory. Create a contributor account to prepare your profile ahead of upcoming catalog releases, or check back soon.'
              }
              action={
                <>
                  {hasActiveFilters && (
                    <Button variant="secondary" size="md" onClick={resetFilters}>
                      Clear All Filters
                    </Button>
                  )}
                  <LinkButton to="/register/contributor" variant="primary" size="md">
                    Create Contributor Account
                  </LinkButton>
                  <LinkButton to="/for-contributors" variant="secondary" size="md">
                    How Qualification Works
                  </LinkButton>
                </>
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {data.items.map((item) => (
                  <OpportunityCard key={item.id} opportunity={item} />
                ))}
              </div>

              {data.totalPages > 1 && (
                <nav
                  aria-label="Opportunities pagination"
                  className="mt-10 pt-6 border-t border-[#ECECF5] flex items-center justify-between gap-4"
                >
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={data.page <= 1}
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        page: Math.max(1, prev.page - 1),
                      }))
                    }
                  >
                    Previous
                  </Button>
                  <span className="text-xs font-mono-data text-[#737B91]">
                    Page {data.page} of {data.totalPages}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={data.page >= data.totalPages}
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        page: Math.min(data.totalPages, prev.page + 1),
                      }))
                    }
                  >
                    Next
                  </Button>
                </nav>
              )}
            </>
          )}
        </div>
      </section>
    </PageLayout>
  );
}
