import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Database,
  EyeOff,
  FileCheck2,
  Lock,
  Scale,
  Shield,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { LinkButton } from '../components/buttons/Button';
import { PageLayout } from '../components/layout/PageLayout';

export type TrustSectionKey =
  | 'overview'
  | 'quality'
  | 'security'
  | 'data-handling'
  | 'responsible-work'
  | 'contributor-standards'
  | 'company-standards'
  | 'verification'
  | 'appeals';

const TRUST_NAV: Array<{ key: TrustSectionKey; label: string; to: string }> = [
  { key: 'overview', label: 'Trust Overview', to: '/trust' },
  { key: 'quality', label: 'Quality Framework', to: '/trust/quality' },
  { key: 'security', label: 'Security Architecture', to: '/trust/security' },
  { key: 'data-handling', label: 'Data Handling', to: '/trust/data-handling' },
  { key: 'responsible-work', label: 'Responsible Work', to: '/trust/responsible-work' },
  { key: 'verification', label: 'Verification Clarity', to: '/trust/verification' },
  { key: 'contributor-standards', label: 'Contributor Standards', to: '/trust/contributor-standards' },
  { key: 'company-standards', label: 'Company Standards', to: '/trust/company-standards' },
  { key: 'appeals', label: 'Appeals Process', to: '/trust/appeals' },
];

const QUALITY_STAGES = [
  {
    num: '01',
    title: 'Contributor Eligibility',
    detail: 'Verify account region, country rules, and language requirements before task matching.',
  },
  {
    num: '02',
    title: 'Skill Assessment',
    detail: 'Evaluate core rubric comprehension, factual verification, and reasoning under structured prompts.',
  },
  {
    num: '03',
    title: 'Project-Specific Qualification',
    detail: 'Review specialized guidelines, edge cases, and calibration examples specific to a customer brief.',
  },
  {
    num: '04',
    title: 'Task Instruction Review',
    detail: 'Ensure prompt definitions, labeling taxonomies, and acceptance bars are explicit prior to work.',
  },
  {
    num: '05',
    title: 'Task Execution',
    detail: 'Contributors complete structured annotations or evaluations inside an isolated task workspace.',
  },
  {
    num: '06',
    title: 'Human Quality Review',
    detail: 'Independent reviewers evaluate deliverables against rubric criteria (contributors never self-approve).',
  },
  {
    num: '07',
    title: 'Revision & Correction',
    detail: 'Actionable feedback flags specific defects so submissions can be corrected transparently.',
  },
  {
    num: '08',
    title: 'Delivery Approval',
    detail: 'Approved datasets finalize into customer deliverables and verified contributor compensation entries.',
  },
];

export function TrustCentrePage({ section = 'overview' }: { section?: TrustSectionKey }) {
  const [selectedStage, setSelectedStage] = useState(0);

  return (
    <PageLayout
      title="Trust and Quality Centre"
      description="Explore OppSift's quality assurance framework, data handling principles, verification separation, responsible work standards, and transparent appeals process."
    >
      <section className="oppsift-ambient-hero pt-12 pb-8 border-b border-[#ECECF5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-semibold text-[#3B63F5]">
              OppSift Trust, Quality &amp; Governance
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#192448] text-balance">
              Transparent standards for organizations and contributors
            </h1>
            <p className="text-sm sm:text-[15px] text-[#737B91] leading-relaxed">
              This Trust Centre explains how OppSift designs evaluation quality, contributor
              protection, and data boundaries—explicitly distinguishing planned governance controls
              from independent external certifications.
            </p>
          </div>

          <nav
            aria-label="Trust centre sections"
            className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white border border-[#ECECF5]"
          >
            {TRUST_NAV.map((item) => (
              <NavLink
                key={item.key}
                to={item.to}
                end={item.to === '/trust'}
                className={({ isActive }) =>
                  `px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          {/* Truthfulness Banner */}
          <div className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#3B63F5] shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-[#475577] leading-relaxed">
              <strong className="text-[#192448]">Transparency Commitment:</strong> OppSift is
              owned and operated by Orvantis Group LLC. We do not display unverified compliance
              stamps or claim external SOC 2 / ISO 27001 audits unless independently completed and
              published.
            </div>
          </div>

          {section === 'overview' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  icon: ClipboardCheck,
                  title: 'Quality Framework',
                  desc: '8-stage rubric design, calibration checkpoints, and multi-reviewer escalation.',
                  to: '/trust/quality',
                },
                {
                  icon: Database,
                  title: 'Data Handling',
                  desc: 'Data minimization, project-scoped visibility, and retention/deletion principles.',
                  to: '/trust/data-handling',
                },
                {
                  icon: EyeOff,
                  title: 'Responsible Work',
                  desc: 'Upfront rates, explicit time sessions, and no hidden webcam/mic monitoring.',
                  to: '/trust/responsible-work',
                },
                {
                  icon: UserCheck,
                  title: 'Verification Clarity',
                  desc: 'Why identity, profile review, assessments, and project eligibility are separate.',
                  to: '/trust/verification',
                },
                {
                  icon: Lock,
                  title: 'Security Architecture',
                  desc: 'Role isolation, token boundaries, and server-verified workflow design.',
                  to: '/trust/security',
                },
                {
                  icon: ShieldCheck,
                  title: 'Contributor Standards',
                  desc: 'Original human authorship, rubric compliance, and privacy expectations.',
                  to: '/trust/contributor-standards',
                },
                {
                  icon: Building2,
                  title: 'Company Standards',
                  desc: 'Lawful training data permissions, clear briefs, and fair review obligations.',
                  to: '/trust/company-standards',
                },
                {
                  icon: Scale,
                  title: 'Appeals & Disputes',
                  desc: 'How contributors challenge disputed task rejections or calculation discrepancies.',
                  to: '/trust/appeals',
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.to}
                    className="rounded-2xl bg-white border border-[#ECECF5] p-6 flex flex-col justify-between gap-5"
                  >
                    <div className="space-y-3">
                      <Icon className="w-5 h-5 text-[#3B63F5]" />
                      <h2 className="font-display text-lg font-bold text-[#192448]">{card.title}</h2>
                      <p className="text-xs leading-relaxed text-[#737B91]">{card.desc}</p>
                    </div>
                    <LinkButton to={card.to} variant="secondary" size="sm" className="w-fit">
                      Read Standard
                      <ArrowRight className="w-3.5 h-3.5" />
                    </LinkButton>
                  </div>
                );
              })}
            </div>
          )}

          {section === 'quality' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                <div className="lg:col-span-5 space-y-2">
                  <h2 className="font-display text-2xl font-bold text-[#192448] mb-3">
                    Eight-Stage Quality Lifecycle
                  </h2>
                  {QUALITY_STAGES.map((st, idx) => (
                    <button
                      key={st.num}
                      type="button"
                      onClick={() => setSelectedStage(idx)}
                      className={`w-full text-left rounded-xl border px-4 py-3 transition-colors cursor-pointer flex items-center gap-3 ${
                        selectedStage === idx
                          ? 'bg-[#F0EBFF] border-[#7143EC] text-[#192448]'
                          : 'bg-[#F8F8FF] border-[#ECECF5] text-[#475577] hover:bg-white'
                      }`}
                    >
                      <span className="font-mono-data text-xs font-bold text-[#3B63F5]">
                        {st.num}
                      </span>
                      <span className="text-sm font-semibold">{st.title}</span>
                    </button>
                  ))}
                </div>
                <div className="lg:col-span-7 space-y-6">
                  <div className="rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-6 sm:p-8 space-y-3">
                    <span className="font-mono-data text-xs font-semibold text-[#7143EC]">
                      Stage {QUALITY_STAGES[selectedStage].num} of 08
                    </span>
                    <h3 className="font-display text-2xl font-bold text-[#192448]">
                      {QUALITY_STAGES[selectedStage].title}
                    </h3>
                    <p className="text-sm leading-relaxed text-[#475577]">
                      {QUALITY_STAGES[selectedStage].detail}
                    </p>
                  </div>

                  <div className="rounded-3xl bg-white border border-[#ECECF5] p-6 sm:p-8 space-y-4">
                    <h3 className="font-display text-xl font-bold text-[#192448]">
                      Rubrics, Multi-Reviewer Calibration &amp; Escalation
                    </h3>
                    <p className="text-sm text-[#737B91] leading-relaxed">
                      Structured rubrics decompose subjective human judgment into verifiable criteria
                      such as instruction adherence, factual grounding, completeness, and safety. For
                      higher-stakes datasets (coding, medical, legal, safety red-teaming), projects
                      support dual-reviewer calibration and independent adjudication before final
                      delivery approval.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {section === 'security' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[
                {
                  title: 'Application Security Architecture',
                  items: [
                    'Strict RBAC isolation separating contributor, company tenant, and administrator actions.',
                    'Server-side input validation (Zod) and CSV formula-injection sanitization.',
                    'Session tokens retained strictly in memory rather than exposed in localStorage.',
                    'Audit logging across administrative and quality review state transitions.',
                  ],
                },
                {
                  title: 'Status of External Certifications',
                  items: [
                    'OppSift is currently in MVP development under Orvantis Group LLC.',
                    'Third-party audits (such as SOC 2 Type II or ISO 27001) are not claimed as active until formal attestation is completed.',
                    'Identity verification runs on OppSift\'s own first-party workflow with encrypted private evidence storage where configured; regulated payment onboarding is not active yet.',
                  ],
                },
              ].map((block) => (
                <div
                  key={block.title}
                  className="rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-6 sm:p-8 space-y-4"
                >
                  <Shield className="w-5 h-5 text-[#3B63F5]" />
                  <h2 className="font-display text-xl font-bold text-[#192448]">{block.title}</h2>
                  <ul className="space-y-2.5 text-sm text-[#475577]">
                    {block.items.map((pt) => (
                      <li key={pt} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#3B63F5] shrink-0 mt-0.5" />
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}

          {section === 'data-handling' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {[
                [
                  'Data Minimization',
                  'Collect only account, qualification, and project metadata needed for matching, quality verification, and compliance.',
                ],
                [
                  'Project-Specific Access',
                  'Contributors only view task batches for projects they are qualified and approved to access.',
                ],
                [
                  'Client Confidentiality',
                  'Customer prompts, evaluation datasets, and internal guidelines remain isolated per organization tenant.',
                ],
                [
                  'Sensitive Credential Isolation',
                  'Identity documents and payment instruments are never stored in browser storage or public client profiles.',
                ],
                [
                  'Data Ownership Clarity',
                  'Approved project deliverables belong to the commissioning customer according to active commercial terms.',
                ],
                [
                  'Retention & Deletion Workflows',
                  'Account privacy settings support structured data export and deletion workflow requests.',
                ],
              ].map(([title, body]) => (
                <div
                  key={title}
                  className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-6 space-y-2"
                >
                  <h2 className="font-display text-base font-bold text-[#192448]">{title}</h2>
                  <p className="text-xs leading-relaxed text-[#737B91]">{body}</p>
                </div>
              ))}
            </div>
          )}

          {section === 'responsible-work' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[
                [
                  'No Hidden Surveillance',
                  'OppSift explicitly forbids silent background webcam capture, microphone recording, or covert screen scraping.',
                ],
                [
                  'Contributor-Controlled Time',
                  'Hourly work sessions start, pause, resume, and end at the contributor’s explicit action.',
                ],
                [
                  'Transparent Compensation Rules',
                  'Rate ranges, hourly vs task-based rules, and currency are disclosed prior to project opt-in.',
                ],
                [
                  'Fair Review & Non-Discrimination',
                  'Work allocations depend on objective skills, verified language proficiency, and legal country eligibility.',
                ],
              ].map(([title, body]) => (
                <div
                  key={title}
                  className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-2"
                >
                  <CheckCircle2 className="w-5 h-5 text-[#7143EC]" />
                  <h2 className="font-display text-lg font-bold text-[#192448]">{title}</h2>
                  <p className="text-sm text-[#737B91] leading-relaxed">{body}</p>
                </div>
              ))}
            </div>
          )}

          {section === 'verification' && (
            <div className="overflow-x-auto rounded-2xl border border-[#ECECF5]">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#F8F8FF] border-b border-[#ECECF5] text-xs font-semibold text-[#192448]">
                  <tr>
                    <th className="py-3.5 px-4">Verification Layer</th>
                    <th className="py-3.5 px-4">What It Confirms</th>
                    <th className="py-3.5 px-4">What It Does Not Grant Automatically</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECECF5] text-sm">
                  {[
                    [
                      '01. Identity Verification',
                      'Confirms real-person identity via authorized document verification provider.',
                      'Does not prove domain mastery or grant immediate task allocation.',
                    ],
                    [
                      '02. Professional Profile Review',
                      'Checks declared work history, education, and consent-based public LinkedIn ownership.',
                      'Does not substitute for government ID or hands-on rubric testing.',
                    ],
                    [
                      '03. Skill Assessment',
                      'Measures objective reasoning, coding, language, or rubric evaluation accuracy.',
                      'Passing general calibration tests does not guarantee project availability.',
                    ],
                    [
                      '04. Project Qualification',
                      'Confirms project-specific training completion, NDA acceptance, and calibration batch alignment.',
                      'Scoped solely to the matching customer project.',
                    ],
                  ].map(([layer, confirms, limits]) => (
                    <tr key={layer} className="bg-white">
                      <td className="py-4 px-4 font-bold text-[#192448] whitespace-nowrap">
                        {layer}
                      </td>
                      <td className="py-4 px-4 text-[#475577]">{confirms}</td>
                      <td className="py-4 px-4 text-[#737B91]">{limits}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {section === 'contributor-standards' && (
            <div className="rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-6 sm:p-8 space-y-4">
              <FileCheck2 className="w-6 h-6 text-[#3B63F5]" />
              <h2 className="font-display text-2xl font-bold text-[#192448]">
                Contributor Quality &amp; Conduct Expectations
              </h2>
              <ul className="space-y-2.5 text-sm text-[#475577]">
                <li>• Submit genuine, human-authored evaluation and reasoning without undisclosed automated copy-pasting.</li>
                <li>• Represent credentials, degrees, country of residence, and language fluency truthfully.</li>
                <li>• Respect confidentiality of proprietary customer prompts, rubrics, and datasets.</li>
                <li>• Report ambiguous task instructions cleanly through review comments rather than guessing criteria.</li>
              </ul>
            </div>
          )}

          {section === 'company-standards' && (
            <div className="rounded-3xl bg-[#F8F8FF] border border-[#ECECF5] p-6 sm:p-8 space-y-4">
              <Building2 className="w-6 h-6 text-[#7143EC]" />
              <h2 className="font-display text-2xl font-bold text-[#192448]">
                Company Project &amp; Ethical Data Standards
              </h2>
              <ul className="space-y-2.5 text-sm text-[#475577]">
                <li>• Commission only lawful prompts and datasets for which appropriate rights and permissions exist.</li>
                <li>• Provide clear evaluation rubrics, calibrated examples, and safety guidance prior to contributor execution.</li>
                <li>• Evaluate contributor deliverables fairly against documented acceptance rules—rejections require written criteria feedback.</li>
                <li>• Cooperate cleanly with dispute adjudication when contributor time or acceptance decisions are contested.</li>
              </ul>
            </div>
          )}

          {section === 'appeals' && (
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {[
                ['01. Feedback Inspection', 'Review specific rubric defect notes returned during quality review.'],
                ['02. Revision or Dispute', 'Submit factual evidence or clarification referencing project guidelines.'],
                ['03. Independent Escalation', 'An independent reviewer outside the initial decision inspects the dispute.'],
                ['04. Auditable Resolution', 'Outcome and any ledger adjustment are recorded permanently in the audit log.'],
              ].map(([step, desc]) => (
                <div
                  key={step}
                  className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-5 space-y-2"
                >
                  <div className="text-xs font-mono-data font-bold text-[#3B63F5]">{step}</div>
                  <p className="text-xs text-[#475577] leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </PageLayout>
  );
}
