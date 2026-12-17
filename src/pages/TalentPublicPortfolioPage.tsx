import React, { useEffect, useState } from 'react';
import { Globe, Printer, Share2 } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { Button, LinkButton } from '../components/buttons/Button';
import { EmptyState, LoadingState } from '../components/feedback/FeedbackStates';
import { PageLayout } from '../components/layout/PageLayout';
import { useToast } from '../hooks/useToast';
import { platformApiFetch } from '../services/platformApi';
import { ContributorPortfolio } from '../types/platformExtended';
import { PortfolioDocumentView } from './contributor/ContributorPortfolioPages';

export function TalentPublicPortfolioPage() {
  const { slug = '' } = useParams();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [portfolio, setPortfolio] = useState<ContributorPortfolio | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await platformApiFetch<{ portfolio: ContributorPortfolio }>(
        `/api/v1/portfolios/public/${encodeURIComponent(slug)}`,
      );
      if (cancelled) return;
      if (res.ok && res.data?.portfolio) {
        setPortfolio(res.data.portfolio);
        setError(null);
        document.title = `${res.data.portfolio.fullName} — OppSift Expert Portfolio`;
      } else {
        setPortfolio(null);
        setError(res.error?.message || 'This portfolio is private or unavailable.');
      }
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  return (
    <PageLayout title={portfolio ? `${portfolio.fullName} Portfolio` : 'Expert Portfolio'}>
      <section className="py-10 sm:py-16 bg-[#F8F8FF] min-h-[75vh] print:bg-white print:py-4">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          {loading ? (
            <LoadingState label="Loading public contributor portfolio..." />
          ) : error || !portfolio ? (
            <EmptyState
              icon={<Globe className="w-6 h-6" />}
              title="Portfolio not publicly accessible"
              description={
                error ||
                'The requested contributor portfolio is either set to private or does not exist.'
              }
              action={
                <LinkButton to="/opportunities" variant="primary" size="sm">
                  Explore OppSift Opportunities
                </LinkButton>
              }
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
                <span className="text-xs font-semibold text-[#7143EC]">
                  OppSift Verified Talent Showcase
                </span>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(window.location.href);
                      pushToast({ tone: 'success', title: 'Portfolio URL copied' });
                    }}
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Share Link
                  </Button>
                  <Button variant="secondary" size="sm" onClick={() => window.print()}>
                    <Printer className="w-3.5 h-3.5" />
                    Print / PDF
                  </Button>
                  {portfolio.allowCompanyEnquiries && (
                    <LinkButton to="/register/company" variant="primary" size="sm">
                      Invite via Company Account
                    </LinkButton>
                  )}
                </div>
              </div>

              <PortfolioDocumentView portfolio={portfolio} isPublicRoute />
            </>
          )}
        </div>
      </section>
    </PageLayout>
  );
}
