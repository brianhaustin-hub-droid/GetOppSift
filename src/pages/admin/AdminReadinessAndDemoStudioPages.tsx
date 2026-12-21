import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Cpu,
  EyeOff,
  Lock,
  Play,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { AdminShell } from '../../components/admin/AdminShell';
import { Button } from '../../components/buttons/Button';
import { LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import {
  EnterpriseReadinessItem,
  Part5CommercialWorkspace,
  ReadinessStatus,
} from '../../types/part5Commercial';

const READINESS_STATUS_LABELS: Record<ReadinessStatus, string> = {
  not_started: 'Not Started',
  policy_drafted: 'Policy Drafted',
  intended_architecture: 'Intended Control',
  internally_tested: 'Internally Tested',
  external_review_pending: 'External Review Pending',
  not_applicable: 'N/A',
};

export function AdminEnterpriseReadinessPage({
  section = 'overview',
}: {
  section?:
    | 'overview'
    | 'security'
    | 'privacy'
    | 'legal'
    | 'procurement'
    | 'questionnaires'
    | 'risks';
}) {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [ws, setWs] = useState<Part5CommercialWorkspace | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await platformApiFetch<{ workspace: Part5CommercialWorkspace }>(
        '/api/v1/admin/part5/workspace',
        { token: sessionToken },
      );
      if (!cancelled && res.ok && res.data?.workspace) setWs(res.data.workspace);
      if (!cancelled) setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  const updateItemStatus = async (id: string, status: ReadinessStatus) => {
    const res = await platformApiFetch<{ item: EnterpriseReadinessItem }>(
      `/api/v1/admin/part5/enterprise-readiness/${id}`,
      { method: 'PATCH', token: sessionToken, body: { status } },
    );
    if (res.ok && res.data?.item) {
      setWs((prev) =>
        prev
          ? {
              ...prev,
              enterpriseReadiness: prev.enterpriseReadiness.map((it) =>
                it.id === id ? res.data!.item : it,
              ),
            }
          : prev,
      );
      pushToast({ tone: 'success', title: 'Readiness control updated' });
    }
  };

  const items = (ws?.enterpriseReadiness || []).filter((item) => {
    if (section === 'overview' || section === 'questionnaires') return true;
    if (section === 'security') return item.category === 'Security';
    if (section === 'privacy') return item.category === 'Privacy';
    if (section === 'legal') return item.category === 'Legal & IP';
    if (section === 'procurement') return item.category === 'Procurement';
    if (section === 'risks') return item.category === 'Risk Register';
    return true;
  });

  return (
    <AdminShell
      title="Enterprise Procurement & Security Readiness"
      subtitle="17-topic diligence tracker distinguishing written policies, intended architecture, and internally tested codebase controls. Strictly omits unverified compliance certifications."
    >
      <nav className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white border border-[#ECECF5]">
        {[
          { key: 'overview', label: 'All 17 Controls', to: '/admin/enterprise-readiness' },
          { key: 'security', label: 'Security', to: '/admin/enterprise-readiness/security' },
          { key: 'privacy', label: 'Privacy', to: '/admin/enterprise-readiness/privacy' },
          { key: 'legal', label: 'Legal & IP', to: '/admin/enterprise-readiness/legal' },
          { key: 'procurement', label: 'Procurement', to: '/admin/enterprise-readiness/procurement' },
          { key: 'questionnaires', label: 'SIG/CAIQ Q&A', to: '/admin/enterprise-readiness/questionnaires' },
          { key: 'risks', label: 'Risk Register', to: '/admin/enterprise-readiness/risks' },
        ].map((n) => (
          <NavLink
            key={n.key}
            to={n.to}
            end={n.key === 'overview'}
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-xl text-xs font-medium ${
                isActive || section === n.key
                  ? 'oppsift-primary-gradient text-white'
                  : 'text-[#737B91] hover:text-[#192448]'
              }`
            }
          >
            {n.label}
          </NavLink>
        ))}
      </nav>

      <div className="rounded-2xl bg-amber-50 border border-amber-200 px-5 py-3.5 text-xs text-amber-950 flex items-start gap-3">
        <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <strong>Compliance Truthfulness Standard:</strong> OppSift does NOT claim completed SOC 2
          Type I/II, ISO 27001, HIPAA, or GDPR external audit certifications in this pre-production
          phase. Use this table to answer buyer SIG/CAIQ questionnaires accurately.
        </div>
      </div>

      {loading || !ws ? (
        <LoadingState label="Loading 17 enterprise procurement controls..." />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-white border border-[#ECECF5] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-data text-xs font-bold text-[#3B63F5]">
                    #{String(item.topicNumber).padStart(2, '0')}
                  </span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#F8F8FF] border border-[#ECECF5] text-[#475577]">
                    {item.category}
                  </span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#F0EBFF] text-[#7143EC]">
                    {item.claimLayer}
                  </span>
                </div>
                <h2 className="font-display text-sm sm:text-base font-bold text-[#192448]">
                  {item.topic}
                </h2>
                <p className="text-xs text-[#737B91] leading-relaxed">{item.honestSummary}</p>
                <div className="text-[11px] font-mono-data text-[#475577]">
                  Owner: {item.owner} · Ref: {item.artifactLink}
                </div>
              </div>

              <select
                aria-label={`Status for ${item.topic}`}
                value={item.status}
                onChange={(e) => updateItemStatus(item.id, e.target.value as ReadinessStatus)}
                className="px-3 py-2 rounded-xl border border-[#ECECF5] text-xs font-semibold bg-[#F8F8FF] text-[#192448] shrink-0"
              >
                {(Object.keys(READINESS_STATUS_LABELS) as ReadinessStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {READINESS_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}
    </AdminShell>
  );
}

export function AdminTechnicalReadinessPage({
  section = 'overview',
}: {
  section?:
    | 'overview'
    | 'architecture'
    | 'api'
    | 'security'
    | 'testing'
    | 'integrations'
    | 'deployment';
}) {
  const { sessionToken } = usePlatformSession();
  const [loading, setLoading] = useState(true);
  const [ws, setWs] = useState<Part5CommercialWorkspace | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      const res = await platformApiFetch<{ workspace: Part5CommercialWorkspace }>(
        '/api/v1/admin/part5/workspace',
        { token: sessionToken },
      );
      if (!cancelled && res.ok && res.data?.workspace) setWs(res.data.workspace);
      if (!cancelled) setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  return (
    <AdminShell
      title="Technical Pre-Production Readiness Centre"
      subtitle="Architectural inventory, Express API boundaries, security posture, automated QA tests, and external service Unconfigured status prior to Part 6 production activation."
    >
      <nav className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white border border-[#ECECF5]">
        {[
          { key: 'overview', label: 'System Overview', to: '/admin/technical-readiness' },
          { key: 'architecture', label: 'Architecture', to: '/admin/technical-readiness/architecture' },
          { key: 'api', label: 'API Specs', to: '/admin/technical-readiness/api' },
          { key: 'security', label: 'Security & RBAC', to: '/admin/technical-readiness/security' },
          { key: 'testing', label: 'QA Suite', to: '/admin/technical-readiness/testing' },
          { key: 'integrations', label: 'Unconfigured Providers', to: '/admin/technical-readiness/integrations' },
          { key: 'deployment', label: 'Launch Checklist', to: '/admin/technical-readiness/deployment' },
        ].map((n) => (
          <NavLink
            key={n.key}
            to={n.to}
            end={n.key === 'overview'}
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-xl text-xs font-medium ${
                isActive || section === n.key
                  ? 'oppsift-primary-gradient text-white'
                  : 'text-[#737B91] hover:text-[#192448]'
              }`
            }
          >
            {n.label}
          </NavLink>
        ))}
      </nav>

      {loading || !ws ? (
        <LoadingState label="Loading technical readiness telemetry..." />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
              <Cpu className="w-5 h-5 text-[#3B63F5]" />
              <div className="text-sm font-bold text-[#192448]">Frontend &amp; BFF Stack</div>
              <p className="text-xs text-[#737B91]">
                React 19 + TypeScript + Vite SPA paired with Express 4 `/api/v1/*` and strict Zod
                validation.
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
              <Lock className="w-5 h-5 text-[#7143EC]" />
              <div className="text-sm font-bold text-[#192448]">Tenant &amp; Role Isolation</div>
              <p className="text-xs text-[#737B91]">
                Bearer tokens held strictly in memory; non-self-approval enforced on server QA
                decisions (`403`).
              </p>
            </div>
            <div className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5">
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
              <div className="text-sm font-bold text-[#192448]">Automated E2E Suite</div>
              <p className="text-xs text-[#737B91]">
                Executed via `npm test` covering public routes, role APIs, tenant isolation, and
                financial formulas.
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-[#ECECF5] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[#192448]">
                  External Production Providers (Explicitly Unconfigured)
                </h2>
                <p className="text-xs text-[#737B91]">
                  No cloud database, KYC vendor, payment gateway, object bucket, or email relay is
                  activated until explicit founder sign-off after Part 5.
                </p>
              </div>
              <span className="text-xs font-mono-data font-bold px-3 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200">
                {ws.unconfiguredProviders.length} Unconfigured
              </span>
            </div>

            <div className="divide-y divide-[#ECECF5]">
              {ws.unconfiguredProviders.map((prov) => (
                <div
                  key={prov.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-bold text-[#192448]">
                      {prov.providerCategory} → {prov.recommendedTarget}
                    </div>
                    <div className="text-[#737B91]">{prov.activationRule}</div>
                    <div className="font-mono-data text-[11px] text-[#475577]">
                      Required Keys: {prov.envVarsRequired.join(', ')}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold shrink-0">
                    {prov.configurationStatus}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </AdminShell>
  );
}

const DEMO_MODES = [
  {
    id: 'mode_a',
    title: 'Mode A: Enterprise Customer Demo (8 min)',
    audience: 'AI Product Leads, Engineering VPs, Data Ops Buyers',
    safeToShowExternally: true,
    steps: [
      { label: '1. Public Positioning & Dual Model', route: '/solutions', talkTrack: 'Introduce Model A (Managed Pilots) vs Model B (Self-Service Project Studio) and 15 evaluation capabilities.' },
      { label: '2. Watermarked Sample Deliverables', route: '/demonstrations', talkTrack: 'Show 10 synthetic JSONL/CSV/QA report schemas so buyers inspect exact output quality upfront.' },
      { label: '3. Interactive Product Tour', route: '/product-tour/company', talkTrack: 'Walk through the 5-modality interactive workspace and rubric evaluation bar without requiring login.' },
      { label: '4. Managed Pilot Scoping Flow', route: '/request-pilot', talkTrack: 'Demonstrate transparent pilot scoping submission with zero invented pricing.' },
    ],
  },
  {
    id: 'mode_b',
    title: 'Mode B: Synthetic 12-Stage Pilot Walkthrough (5 min)',
    audience: 'Technical Design Partners & Operations Reviewers',
    safeToShowExternally: true,
    steps: [
      { label: '1. Synthetic Financial Pilot Governance', route: '/admin/managed-pilots', talkTrack: 'Walk through stages 01–12 on the synthetic 250-item Financial Evaluation Pilot (92.4% IAA, 6 revisions).' },
      { label: '2. Sample Deliverable Payloads', route: '/admin/demonstrations/deliverables', talkTrack: 'Show SFT JSONL, RLHF comparison logs, dual-reviewer consensus, and schema manifest.' },
    ],
  },
  {
    id: 'mode_c',
    title: 'Mode C: Contributor Experience Demo (5 min)',
    audience: 'University Partners, Specialist Communities & Advisors',
    safeToShowExternally: true,
    steps: [
      { label: '1. Contributor Destination & Honest Notices', route: '/for-contributors', talkTrack: 'Show clear work expectations, transparent pay disclosure, and zero covert monitoring guarantee.' },
      { label: '2. Interactive Contributor Workbench', route: '/product-tour/contributor', talkTrack: 'Preview Skills Passport, qualification assessments, explicit work timer, and ledger stages.' },
    ],
  },
  {
    id: 'mode_d',
    title: 'Mode D: Trust, Quality & Privacy Architecture (4 min)',
    audience: 'Enterprise Procurement, Legal & Security Reviewers',
    safeToShowExternally: true,
    steps: [
      { label: '1. Public Trust & Quality Centre', route: '/trust/quality', talkTrack: 'Explain 8-stage QA pipeline, strict non-self-approval rule, and verification separation.' },
      { label: '2. Procurement Readiness Matrix', route: '/admin/enterprise-readiness', talkTrack: 'Present Policy vs Intended Control vs Internally Tested Control without claiming fake SOC 2/ISO badges.' },
    ],
  },
  {
    id: 'mode_e',
    title: 'Mode E: Founder & Investor Presentation Walkthrough (7 min)',
    audience: 'Pre-Seed / Seed Investors & Strategic Partners (Confidential)',
    safeToShowExternally: false,
    steps: [
      { label: '1. 20-Section Pitch & Evidence Registry', route: '/admin/funding-readiness/pitch-deck', talkTrack: 'Walk through claim-classified narrative distinguishing Verified Facts from Planning Assumptions.' },
      { label: '2. Multi-Scenario Financial Sandbox', route: '/admin/funding-readiness/financial-model', talkTrack: 'Adjust revenue levers across Conservative/Base/Growth cases and validate 100% Use of Funds.' },
      { label: '3. Corporate Data Room & Honest Traction', route: '/admin/funding-readiness/data-room', talkTrack: 'Inspect Orvantis Group LLC 13-folder governance checklist and verified non-fabricated traction ledger.' },
    ],
  },
];

export function AdminDemoStudioPage() {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [safePresentationOnly, setSafePresentationOnly] = useState(true);
  const [activeModeId, setActiveModeId] = useState('mode_a');

  const visibleModes = safePresentationOnly
    ? DEMO_MODES.filter((m) => m.safeToShowExternally)
    : DEMO_MODES;
  const activeMode = visibleModes.find((m) => m.id === activeModeId) || visibleModes[0];

  const handleResetDemo = async () => {
    const res = await platformApiFetch('/api/v1/admin/part5/reset-demo', {
      method: 'POST',
      token: sessionToken,
    });
    if (res.ok) {
      pushToast({ tone: 'success', title: 'Synthetic demo pilot & deliverables reset cleanly' });
    }
  };

  return (
    <AdminShell
      title="Founder Guided Demonstration Studio"
      subtitle="Run live customer, partner, or investor walkthroughs with scripted Mode A–E flows and safe presentation guardrails hiding private financial models when sharing externally."
      actions={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSafePresentationOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
              safePresentationOnly
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            <EyeOff className="w-3.5 h-3.5" />
            {safePresentationOnly
              ? 'Safe External Screen-Share ON (Financials Hidden)'
              : 'Confidential Mode Unlocked (All Slides Visible)'}
          </button>
          <Button variant="secondary" size="sm" onClick={handleResetDemo}>
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo Data
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 space-y-2">
          {visibleModes.map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => setActiveModeId(mode.id)}
              className={`w-full text-left rounded-2xl border p-4 cursor-pointer space-y-1 transition-colors ${
                activeMode.id === mode.id
                  ? 'bg-[#F0EBFF]/70 border-[#7143EC]'
                  : 'bg-white border-[#ECECF5] hover:bg-[#F8F8FF]'
              }`}
            >
              <div className="text-xs font-bold text-[#192448]">{mode.title}</div>
              <div className="text-[11px] text-[#737B91]">{mode.audience}</div>
            </button>
          ))}
        </div>

        <div className="lg:col-span-8 rounded-3xl bg-white border border-[#ECECF5] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3B63F5]">
                <Play className="w-3.5 h-3.5" />
                Active Walkthrough Script
              </span>
              <h2 className="font-display text-xl font-bold text-[#192448]">
                {activeMode.title}
              </h2>
              <p className="text-xs text-[#737B91]">Target Audience: {activeMode.audience}</p>
            </div>
          </div>

          <div className="space-y-3">
            {activeMode.steps.map((step) => (
              <div
                key={step.route}
                className="rounded-2xl bg-[#F8F8FF] border border-[#ECECF5] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="text-sm font-bold text-[#192448]">{step.label}</div>
                  <p className="text-xs text-[#475577] leading-relaxed">{step.talkTrack}</p>
                </div>
                <Link
                  to={step.route}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl oppsift-primary-gradient text-white text-xs font-semibold shrink-0"
                >
                  Open View
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AdminShell>
  );
}
