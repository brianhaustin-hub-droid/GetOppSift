import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  Handshake,
  Layers,
  ShieldCheck,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { Button, LinkButton } from '../components/buttons/Button';
import { TextareaField, TextField } from '../components/forms/FormField';
import { PageLayout } from '../components/layout/PageLayout';
import { LogoConceptsExplorer } from '../components/logos/LogoConceptsExplorer';
import { OppSiftLogo } from '../components/logos/OppSiftLogo';
import { useToast } from '../hooks/useToast';
import { isValidEmail } from '../lib/security';
import { submitContactEnquiry } from '../services/contactService';

export type AboutSectionKey =
  | 'overview'
  | 'company'
  | 'mission'
  | 'approach'
  | 'partners'
  | 'investors';

const ABOUT_NAV: Array<{ key: AboutSectionKey; label: string; to: string }> = [
  { key: 'overview', label: 'Overview', to: '/about' },
  { key: 'company', label: 'Orvantis Group LLC', to: '/about/company' },
  { key: 'mission', label: 'Mission', to: '/about/mission' },
  { key: 'approach', label: 'Approach & Brand', to: '/about/approach' },
  { key: 'partners', label: 'Partners', to: '/partners' },
  { key: 'investors', label: 'Investors', to: '/investors' },
];

export function AboutOrvantisPage({ section = 'overview' }: { section?: AboutSectionKey }) {
  const { pushToast } = useToast();
  const [name, setName] = useState('');
  const [org, setOrg] = useState('');
  const [email, setEmail] = useState('');
  const [interestType, setInterestType] = useState<'Strategic Partner' | 'Investor Briefing'>(
    section === 'partners' ? 'Strategic Partner' : 'Investor Briefing',
  );
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const handleInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2 || !isValidEmail(email) || notes.trim().length < 15) {
      pushToast({
        tone: 'error',
        title: 'Missing details',
        description: 'Please include your name, valid email, and inquiry overview.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitContactEnquiry({
        fullName: name.trim(),
        email: email.trim(),
        organizationName: org.trim(),
        topic: 'general',
        country: 'Global / Corporate Inquiry',
        message: `[${interestType.toUpperCase()}]\n${notes.trim()}`,
      });
      setSubmittedRef(res.referenceId);
      pushToast({
        tone: 'success',
        title: 'Inquiry logged',
        description: `Reference ${res.referenceId}`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Unable to submit inquiry',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageLayout
      title={
        section === 'investors'
          ? 'Investors & Corporate Briefing'
          : section === 'partners'
            ? 'Strategic Partners'
            : 'About Orvantis Group LLC & OppSift'
      }
      description="OppSift is owned and operated by Orvantis Group LLC. Explore our platform architecture, dual-sided ecosystem, mission, and corporate governance."
    >
      <section className="oppsift-ambient-hero pt-12 pb-8 border-b border-[#ECECF5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-3xl space-y-3">
              <p className="text-xs font-semibold text-[#3B63F5]">
                Corporate Identity &amp; Governance
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#192448] text-balance">
                OppSift is owned and operated by Orvantis Group LLC.
              </h1>
              <p className="text-sm sm:text-[15px] text-[#737B91] leading-relaxed">
                Orvantis Group LLC operates OppSift as a global AI training, human evaluation, and
                structured data intelligence platform connecting enterprise AI teams with skilled
                contributors.
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 shrink-0">
              <OppSiftLogo size="md" showSlogan />
            </div>
          </div>

          <nav
            aria-label="About section links"
            className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white border border-[#ECECF5] w-fit"
          >
            {ABOUT_NAV.map((item) => (
              <NavLink
                key={item.key}
                to={item.to}
                end={item.to === '/about'}
                className={({ isActive }) =>
                  `px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                    isActive || section === item.key
                      ? 'oppsift-primary-gradient text-white'
                      : 'text-[#737B91] hover:text-[#192448] hover:bg-[#F8F8FF]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </section>

      <section className="py-12 sm:py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
          {(section === 'overview' || section === 'company' || section === 'mission') && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-6 space-y-2.5">
                <Building2 className="w-5 h-5 text-[#3B63F5]" />
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Operating Structure
                </h2>
                <p className="text-xs leading-relaxed text-[#737B91]">
                  Orvantis Group LLC holds legal ownership of the OppSift brand, software platform,
                  governance standards, and commercial pilot operations.
                </p>
              </div>
              <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-6 space-y-2.5">
                <Compass className="w-5 h-5 text-[#7143EC]" />
                <h2 className="font-display text-lg font-bold text-[#192448]">Mission</h2>
                <p className="text-xs leading-relaxed text-[#737B91]">
                  Build dependable infrastructure where skilled human experts evaluate and strengthen
                  AI models with full transparency around rubrics, privacy, and compensation.
                </p>
              </div>
              <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-6 space-y-2.5">
                <ShieldCheck className="w-5 h-5 text-[#A64EDB]" />
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  Governance First
                </h2>
                <p className="text-xs leading-relaxed text-[#737B91]">
                  © 2026 Orvantis Group LLC. All rights reserved. We publish truthful architectural
                  explanations without fabricated commercial metrics, clients, or certifications.
                </p>
              </div>
            </div>
          )}

          {section === 'approach' && (
            <div className="space-y-10">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-7 space-y-3">
                  <Layers className="w-5 h-5 text-[#3B63F5]" />
                  <h2 className="font-display text-xl font-bold text-[#192448]">
                    Architectural Approach
                  </h2>
                  <p className="text-sm text-[#737B91] leading-relaxed">
                    OppSift separates identity verification, qualification testing, task execution,
                    independent QA adjudication, and accounting into distinct, auditable domains.
                  </p>
                </div>
                <div className="rounded-3xl bg-white border border-[#ECECF5] p-7 space-y-3">
                  <Handshake className="w-5 h-5 text-[#7143EC]" />
                  <h2 className="font-display text-xl font-bold text-[#192448]">
                    Visual Symbolism
                  </h2>
                  <p className="text-sm text-[#737B91] leading-relaxed">
                    Our Dual-Faceted O/S Clasp represents contributors and organizations meeting in
                    a unified quality clasp—implemented across monochrome, horizontal, stacked, and
                    app-icon variants.
                  </p>
                </div>
              </div>

              <div className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-8">
                <LogoConceptsExplorer />
              </div>
            </div>
          )}

          {(section === 'investors' || section === 'partners' || section === 'overview') && (
            <div className="space-y-10">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {[
                  [
                    '01. The Problem',
                    'AI labs struggle to source specialist human reasoning with verifiable rubric adherence rather than unvetted crowd clicking.',
                  ],
                  [
                    '02. Human Intelligence Opportunity',
                    'Domain-specific coding, STEM, financial, and multilingual evaluation remains indispensable for frontier model alignment.',
                  ],
                  [
                    '03. Dual Ecosystem',
                    'Equally engineered contributor qualification workflows and enterprise scoping/QA workspaces in one cohesive light-theme platform.',
                  ],
                  [
                    '04. Assessment Infrastructure',
                    'Multi-format evaluation prompts paired with server-isolated rubrics protect qualification fidelity.',
                  ],
                  [
                    '05. Dual Commercial Model',
                    'Model A supports managed AI training pilots upfront; Model B enables self-service workflows as organizations scale.',
                  ],
                  [
                    '06. Responsible Workforce Principles',
                    'Explicit timer controls, transparent compensation rules, and non-self-approval QA foster high contributor retention.',
                  ],
                ].map(([heading, body]) => (
                  <div
                    key={heading}
                    className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-2"
                  >
                    <h3 className="font-display text-sm font-bold text-[#192448]">{heading}</h3>
                    <p className="text-xs leading-relaxed text-[#737B91]">{body}</p>
                  </div>
                ))}
              </div>

              {/* Investor & Strategic Partner Inquiry */}
              <div className="rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                <div className="lg:col-span-5 space-y-3">
                  <p className="text-xs font-semibold text-[#7143EC]">
                    Investor &amp; Strategic Partner Relations
                  </p>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#192448]">
                    Request a corporate or partnership conversation
                  </h2>
                  <p className="text-sm text-[#737B91] leading-relaxed">
                    Connect directly with Orvantis Group LLC regarding strategic partnerships, AI
                    ecosystem collaboration, or investment discussions. Public pages omit
                    non-public financial metrics and unannounced fundraising figures.
                  </p>
                  <div className="pt-2">
                    <LinkButton to="/product-tour" variant="secondary" size="sm">
                      Explore Interactive Product Tour
                    </LinkButton>
                  </div>
                </div>

                <div className="lg:col-span-7 rounded-2xl bg-white border border-[#ECECF5] p-6 sm:p-7">
                  {submittedRef ? (
                    <div className="py-5 text-center space-y-3">
                      <CheckCircle2 className="w-9 h-9 text-[#3B63F5] mx-auto" />
                      <h3 className="font-display text-lg font-bold text-[#192448]">
                        Corporate Inquiry Logged
                      </h3>
                      <p className="text-xs text-[#737B91]">
                        Reference ID: <span className="font-mono-data">{submittedRef}</span>
                      </p>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSubmittedRef(null);
                          setNotes('');
                        }}
                      >
                        Submit Another Inquiry
                      </Button>
                    </div>
                  ) : (
                    <form onSubmit={handleInquiry} className="space-y-4">
                      <div className="flex gap-2">
                        {(['Investor Briefing', 'Strategic Partner'] as const).map((t) => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setInterestType(t)}
                            className={`px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                              interestType === t
                                ? 'oppsift-primary-gradient text-white border-transparent'
                                : 'bg-[#F8F8FF] border-[#ECECF5] text-[#475577]'
                            }`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <TextField
                          label="Full Name"
                          required
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Full Name"
                        />
                        <TextField
                          label="Firm or Organization"
                          value={org}
                          onChange={(e) => setOrg(e.target.value)}
                          placeholder="Fund / Partner Name"
                        />
                      </div>
                      <TextField
                        label="Email Address"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="contact@organization.com"
                      />
                      <TextareaField
                        label="Inquiry Overview"
                        required
                        rows={4}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Share focus areas, partnership scope, or briefing preferences..."
                      />
                      <Button type="submit" loading={submitting} size="md">
                        Send Corporate Inquiry
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </PageLayout>
  );
}
