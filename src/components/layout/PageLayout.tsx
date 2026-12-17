import React, { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ToastContainer } from '../feedback/FeedbackStates';
import { Footer } from './Footer';
import { Navbar } from './Navbar';

export interface PageSeoProps {
  title?: string;
  description?: string;
  ogType?: 'website' | 'article';
  structuredData?: Record<string, unknown> | Array<Record<string, unknown>>;
}

const DEFAULT_DESCRIPTION =
  'OppSift connects organizations with skilled human contributors to support AI training, model evaluation, expert feedback, and high-quality data operations.';

function upsertMeta(selector: string, attrName: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function PageLayout({
  children,
  title,
  description = DEFAULT_DESCRIPTION,
  ogType = 'website',
  structuredData,
}: {
  children: React.ReactNode;
} & PageSeoProps) {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);

  useEffect(() => {
    const fullTitle = title
      ? `${title} — OppSift`
      : 'OppSift — The Human Intelligence Layer for Better AI';
    document.title = fullTitle;

    const canonicalUrl = `${window.location.origin}${pathname}`;
    upsertMeta('meta[name="description"]', 'name', 'description', description);
    upsertMeta('meta[property="og:title"]', 'property', 'og:title', fullTitle);
    upsertMeta('meta[property="og:description"]', 'property', 'og:description', description);
    upsertMeta('meta[property="og:type"]', 'property', 'og:type', ogType);
    upsertMeta('meta[property="og:url"]', 'property', 'og:url', canonicalUrl);
    upsertMeta('meta[name="twitter:title"]', 'name', 'twitter:title', fullTitle);
    upsertMeta('meta[name="twitter:description"]', 'name', 'twitter:description', description);

    let canonicalEl = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute('href', canonicalUrl);

    const existingJsonLd = document.head.querySelector('#oppsift-jsonld');
    if (existingJsonLd) {
      existingJsonLd.remove();
    }

    const baseOrg = {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'OppSift',
      parentOrganization: {
        '@type': 'Organization',
        name: 'Orvantis Group LLC',
      },
      url: window.location.origin,
      slogan: 'Human expertise. Better AI.',
    };

    const payload = structuredData
      ? Array.isArray(structuredData)
        ? [baseOrg, ...structuredData]
        : [baseOrg, structuredData]
      : baseOrg;

    const script = document.createElement('script');
    script.id = 'oppsift-jsonld';
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(payload);
    document.head.appendChild(script);
  }, [title, description, ogType, pathname, structuredData]);

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#192448]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[#3B63F5] focus:text-white focus:text-sm focus:font-medium"
      >
        Skip to main content
      </a>
      <Navbar />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <Footer />
      <ToastContainer />
    </div>
  );
}
