import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { AdminShell } from '../../components/admin/AdminShell';
import { Button } from '../../components/buttons/Button';
import { LoadingState } from '../../components/feedback/FeedbackStates';
import { usePlatformSession } from '../../hooks/usePlatformSession';
import { useToast } from '../../hooks/useToast';
import { platformApiFetch } from '../../services/platformApi';
import {
  CRM_PIPELINE_STAGES,
  CrmContact,
  CrmFollowUp,
  CrmNote,
  CrmOpportunity,
  CrmOrganization,
  CustomerInterviewRecord,
  Part5CommercialWorkspace,
  VALIDATION_EVIDENCE_STAGES,
  ValidationEvidenceItem,
} from '../../types/part5Commercial';

export function AdminCustomerDiscoveryPage({
  tab = 'overview',
}: {
  tab?: 'overview' | 'segments' | 'interviews' | 'evidence';
}) {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [ws, setWs] = useState<Part5CommercialWorkspace | null>(null);

  const [interviewForm, setInterviewForm] = useState({
    segmentId: 'seg-02',
    organizationType: '',
    respondentRole: '',
    region: '',
    researchStatus: 'completed' as CustomerInterviewRecord['researchStatus'],
    consentRecorded: false,
    interviewDate: '',
    problemSeverity: 'high' as CustomerInterviewRecord['problemSeverity'],
    willingnessToEvaluatePilot: 'exploring' as CustomerInterviewRecord['willingnessToEvaluatePilot'],
    currentWorkflow: '',
    qaBottlenecks: '',
    vendorFrustrations: '',
    domainExpertiseNeeds: '',
    securityRequirements: '',
    pricingSensitivity: '',
    keyInsights: '',
  });

  const [evidenceDraft, setEvidenceDraft] = useState({
    hypothesis: '',
    segmentName: '02. Enterprise AI Product Teams',
    stageIndex: 1,
    supportingNote: '',
    evidenceRef: '',
  });

  const load = async () => {
    setLoading(true);
    const res = await platformApiFetch<{ workspace: Part5CommercialWorkspace }>(
      '/api/v1/admin/part5/workspace',
      { token: sessionToken },
    );
    if (res.ok && res.data?.workspace) setWs(res.data.workspace);
    setLoading(false);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionToken]);

  const handleLogInterview = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await platformApiFetch<{ interview: CustomerInterviewRecord }>(
      '/api/v1/admin/part5/discovery/interviews',
      {
        method: 'POST',
        token: sessionToken,
        body: {
          segmentId: interviewForm.segmentId,
          organizationType: interviewForm.organizationType,
          respondentRole: interviewForm.respondentRole,
          region: interviewForm.region,
          researchStatus: interviewForm.researchStatus,
          consentRecorded: interviewForm.consentRecorded,
          interviewDate: interviewForm.interviewDate,
          problemSeverity: interviewForm.problemSeverity,
          willingnessToEvaluatePilot: interviewForm.willingnessToEvaluatePilot,
          answers: {
            currentWorkflow: interviewForm.currentWorkflow,
            qaBottlenecks: interviewForm.qaBottlenecks,
            vendorFrustrations: interviewForm.vendorFrustrations,
            domainExpertiseNeeds: interviewForm.domainExpertiseNeeds,
            securityRequirements: interviewForm.securityRequirements,
            pricingSensitivity: interviewForm.pricingSensitivity,
          },
          keyInsights: interviewForm.keyInsights,
        },
      },
    );
    if (res.ok && res.data?.interview) {
      setWs((prev) =>
        prev ? { ...prev, interviews: [res.data!.interview, ...prev.interviews] } : prev,
      );
      setInterviewForm((f) => ({
        ...f,
        organizationType: '',
        respondentRole: '',
        region: '',
        currentWorkflow: '',
        qaBottlenecks: '',
        keyInsights: '',
      }));
      pushToast({ tone: 'success', title: 'Discovery interview logged cleanly' });
    } else {
      pushToast({ tone: 'error', title: 'Validation check failed', description: res.error?.message });
    }
  };

  const handleAddEvidence = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await platformApiFetch<{ evidence: ValidationEvidenceItem }>(
      '/api/v1/admin/part5/discovery/evidence',
      {
        method: 'POST',
        token: sessionToken,
        body: evidenceDraft,
      },
    );
    if (res.ok && res.data?.evidence) {
      setWs((prev) =>
        prev
          ? { ...prev, validationEvidence: [res.data!.evidence, ...prev.validationEvidence] }
          : prev,
      );
      setEvidenceDraft((d) => ({ ...d, hypothesis: '', supportingNote: '', evidenceRef: '' }));
      pushToast({ tone: 'success', title: 'Gated validation evidence recorded' });
    } else {
      pushToast({
        tone: 'error',
        title: 'Documentation required',
        description: res.error?.message || 'Supporting notes & source reference are required.',
      });
    }
  };

  const navItems = [
    { key: 'overview', label: 'Discovery Overview', to: '/admin/customer-discovery' },
    { key: 'segments', label: '8 Target Segments', to: '/admin/customer-discovery/segments' },
    { key: 'interviews', label: '10-Topic Interview Log', to: '/admin/customer-discovery/interviews' },
    { key: 'evidence', label: '9-Stage Evidence Gate', to: '/admin/customer-discovery/evidence' },
  ];

  return (
    <AdminShell
      title="Customer Discovery & Validation"
      subtitle="Structured market interviews, 8 ICP segments, and gated 9-level commercial validation. Never fabricates completed interviews."
    >
      <nav className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white border border-[#ECECF5]">
        {navItems.map((n) => (
          <NavLink
            key={n.key}
            to={n.to}
            end={n.key === 'overview'}
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-xl text-xs font-medium ${
                isActive || tab === n.key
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
        <LoadingState label="Loading discovery workspace..." />
      ) : (
        <div className="space-y-6">
          {(tab === 'overview' || tab === 'segments') && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {ws.customerSegments.map((seg) => (
                <div
                  key={seg.id}
                  className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-sm font-bold text-[#192448]">{seg.name}</h2>
                    <span className="text-[11px] font-medium text-[#3B63F5]">
                      {seg.idealBuyerTitle}
                    </span>
                  </div>
                  <p className="text-xs text-[#737B91]">Pain: {seg.primaryPainPoint}</p>
                  <p className="text-xs font-medium text-[#192448]">
                    Entry Pilot: {seg.pilotEntryOffer}
                  </p>
                </div>
              ))}
            </div>
          )}

          {(tab === 'overview' || tab === 'interviews') && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleLogInterview}
                className="lg:col-span-5 rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-3"
              >
                <h2 className="font-display text-base font-bold text-[#192448]">
                  Log Discovery Interview (10-Topic Guide)
                </h2>
                <select
                  value={interviewForm.segmentId}
                  onChange={(e) => setInterviewForm((f) => ({ ...f, segmentId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs bg-white text-[#192448]"
                >
                  {ws.customerSegments.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="Organization type"
                    value={interviewForm.organizationType}
                    onChange={(e) =>
                      setInterviewForm((f) => ({ ...f, organizationType: e.target.value }))
                    }
                    className="px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                  />
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="Respondent role"
                    value={interviewForm.respondentRole}
                    onChange={(e) =>
                      setInterviewForm((f) => ({ ...f, respondentRole: e.target.value }))
                    }
                    className="px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="Region (e.g. US / UK)"
                    value={interviewForm.region}
                    onChange={(e) => setInterviewForm((f) => ({ ...f, region: e.target.value }))}
                    className="px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                  />
                  <select
                    value={interviewForm.willingnessToEvaluatePilot}
                    onChange={(e) =>
                      setInterviewForm((f) => ({
                        ...f,
                        willingnessToEvaluatePilot: e.target
                          .value as CustomerInterviewRecord['willingnessToEvaluatePilot'],
                      }))
                    }
                    className="px-2.5 py-2 rounded-xl border border-[#ECECF5] text-xs bg-white"
                  >
                    <option value="undetermined">Pilot Interest: Undetermined</option>
                    <option value="exploring">Pilot Interest: Exploring</option>
                    <option value="yes">Pilot Interest: Yes</option>
                    <option value="no">Pilot Interest: No</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  placeholder="1-3. Current data workflow & QA bottlenecks"
                  value={interviewForm.currentWorkflow}
                  onChange={(e) =>
                    setInterviewForm((f) => ({ ...f, currentWorkflow: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <textarea
                  rows={2}
                  placeholder="4-7. Vendor frustrations, domain expertise & security needs"
                  value={interviewForm.qaBottlenecks}
                  onChange={(e) =>
                    setInterviewForm((f) => ({ ...f, qaBottlenecks: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <textarea
                  rows={2}
                  placeholder="8-10. Pricing sensitivity & verified key insights"
                  value={interviewForm.keyInsights}
                  onChange={(e) =>
                    setInterviewForm((f) => ({ ...f, keyInsights: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <label className="flex items-center gap-2 text-xs text-[#475577]">
                  <input
                    type="checkbox"
                    checked={interviewForm.consentRecorded}
                    onChange={(e) =>
                      setInterviewForm((f) => ({ ...f, consentRecorded: e.target.checked }))
                    }
                  />
                  Participant research consent recorded
                </label>
                <Button type="submit" variant="primary" size="sm" className="w-full">
                  <Plus className="w-3.5 h-3.5" />
                  Save Discovery Interview
                </Button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {ws.interviews.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-[#ECECF5] p-8 text-center space-y-2">
                    <Compass className="w-7 h-7 text-[#3B63F5] mx-auto" />
                    <div className="font-display text-base font-bold text-[#192448]">
                      No completed interviews logged yet
                    </div>
                    <p className="text-xs text-[#737B91]">
                      OppSift strictly keeps interview counts at zero until real founder calls are
                      recorded above.
                    </p>
                  </div>
                ) : (
                  ws.interviews.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-[#192448]">
                          {item.respondentRole} · {item.organizationType}
                        </span>
                        <span className="text-[11px] font-semibold text-[#3B63F5]">
                          {item.region} · Pilot: {item.willingnessToEvaluatePilot}
                        </span>
                      </div>
                      {item.keyInsights && (
                        <p className="text-xs text-[#475577]">{item.keyInsights}</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {(tab === 'overview' || tab === 'evidence') && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleAddEvidence}
                className="lg:col-span-5 rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-3"
              >
                <h2 className="font-display text-base font-bold text-[#192448]">
                  Advance / Record Gated Validation Evidence
                </h2>
                <p className="text-[11px] text-[#737B91]">
                  Gated rule: Advancing validation requires explicit supporting documentation notes
                  (min 8 chars) and source reference.
                </p>
                <input
                  type="text"
                  required
                  minLength={5}
                  placeholder="Hypothesis or claim being validated"
                  value={evidenceDraft.hypothesis}
                  onChange={(e) =>
                    setEvidenceDraft((d) => ({ ...d, hypothesis: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <select
                  value={evidenceDraft.stageIndex}
                  onChange={(e) =>
                    setEvidenceDraft((d) => ({ ...d, stageIndex: Number(e.target.value) }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs bg-white"
                >
                  {VALIDATION_EVIDENCE_STAGES.map((st, idx) => (
                    <option key={st} value={idx}>
                      {st}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  minLength={3}
                  placeholder="Source reference (e.g. Interview #02 notes / Signed LOI ref)"
                  value={evidenceDraft.evidenceRef}
                  onChange={(e) =>
                    setEvidenceDraft((d) => ({ ...d, evidenceRef: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <textarea
                  rows={2}
                  required
                  minLength={8}
                  placeholder="Supporting documentation note (required)"
                  value={evidenceDraft.supportingNote}
                  onChange={(e) =>
                    setEvidenceDraft((d) => ({ ...d, supportingNote: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <Button type="submit" variant="primary" size="sm" className="w-full">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Record Evidence Stage
                </Button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {ws.validationEvidence.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#3B63F5]">
                        {VALIDATION_EVIDENCE_STAGES[ev.stageIndex]}
                      </span>
                      <span className="text-[11px] font-mono-data text-[#737B91]">
                        Ref: {ev.evidenceRef}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-[#192448]">{ev.hypothesis}</div>
                    <p className="text-xs text-[#475577]">{ev.supportingNote}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </AdminShell>
  );
}

export function AdminCrmPage({
  tab = 'opportunities',
}: {
  tab?: 'organizations' | 'contacts' | 'opportunities' | 'notes' | 'followups';
}) {
  const { sessionToken } = usePlatformSession();
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [ws, setWs] = useState<Part5CommercialWorkspace | null>(null);

  const [orgForm, setOrgForm] = useState({
    name: '',
    segment: 'Enterprise AI Product Teams',
    country: '',
    website: '',
    aiFocus: '',
    notes: '',
  });
  const [oppForm, setOppForm] = useState({
    organizationId: '',
    title: '',
    estimatedValueUsd: 0,
    nextAction: '',
  });
  const [fuForm, setFuForm] = useState({
    opportunityId: '',
    dueDate: '',
    taskSummary: '',
  });
  const [contactForm, setContactForm] = useState({
    organizationId: '',
    fullName: '',
    roleTitle: '',
    email: '',
    channel: '',
  });
  const [noteForm, setNoteForm] = useState({
    organizationId: '',
    opportunityId: '',
    noteType: 'internal_note' as CrmNote['noteType'],
    noteText: '',
  });
  const [notes, setNotes] = useState<CrmNote[]>([]);
  const [notesLoading, setNotesLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    const res = await platformApiFetch<{ workspace: Part5CommercialWorkspace }>(
      '/api/v1/admin/part5/workspace',
      { token: sessionToken },
    );
    if (res.ok && res.data?.workspace) {
      setWs(res.data.workspace);
      if (res.data.workspace.crmOrganizations[0]) {
        setOppForm((f) => ({
          ...f,
          organizationId: f.organizationId || res.data!.workspace.crmOrganizations[0].id,
        }));
        setContactForm((f) => ({
          ...f,
          organizationId: f.organizationId || res.data!.workspace.crmOrganizations[0].id,
        }));
        setNoteForm((f) => ({
          ...f,
          organizationId: f.organizationId || res.data!.workspace.crmOrganizations[0].id,
        }));
      }
      if (res.data.workspace.crmOpportunities[0]) {
        setFuForm((f) => ({
          ...f,
          opportunityId: f.opportunityId || res.data!.workspace.crmOpportunities[0].id,
        }));
        setNoteForm((f) => ({
          ...f,
          opportunityId: f.opportunityId || res.data!.workspace.crmOpportunities[0].id,
        }));
      }
    }
    setLoading(false);
  };

  const loadNotes = async () => {
    setNotesLoading(true);
    const res = await platformApiFetch<{ notes: CrmNote[] }>(
      '/api/v1/admin/part5/crm/notes',
      { token: sessionToken },
    );
    if (res.ok && res.data?.notes) setNotes(res.data.notes);
    setNotesLoading(false);
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionToken]);

  useEffect(() => {
    if (tab === 'notes') void loadNotes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, sessionToken]);

  const handleAddOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await platformApiFetch<{ organization: CrmOrganization }>(
      '/api/v1/admin/part5/crm/organizations',
      { method: 'POST', token: sessionToken, body: orgForm },
    );
    if (res.ok && res.data?.organization) {
      const org = res.data.organization;
      setWs((prev) =>
        prev ? { ...prev, crmOrganizations: [org, ...prev.crmOrganizations] } : prev,
      );
      setOppForm((f) => ({ ...f, organizationId: org.id }));
      setOrgForm({
        name: '',
        segment: 'Enterprise AI Product Teams',
        country: '',
        website: '',
        aiFocus: '',
        notes: '',
      });
      pushToast({ tone: 'success', title: 'CRM organization saved' });
    } else {
      pushToast({ tone: 'error', title: 'Error', description: res.error?.message });
    }
  };

  const handleAddOpp = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await platformApiFetch<{ opportunity: CrmOpportunity }>(
      '/api/v1/admin/part5/crm/opportunities',
      { method: 'POST', token: sessionToken, body: oppForm },
    );
    if (res.ok && res.data?.opportunity) {
      const opp = res.data.opportunity;
      setWs((prev) =>
        prev ? { ...prev, crmOpportunities: [opp, ...prev.crmOpportunities] } : prev,
      );
      setFuForm((f) => ({ ...f, opportunityId: opp.id }));
      setOppForm((f) => ({ ...f, title: '', estimatedValueUsd: 0, nextAction: '' }));
      pushToast({ tone: 'success', title: '14-stage pipeline opportunity added' });
    } else {
      pushToast({ tone: 'error', title: 'Unable to add opportunity', description: res.error?.message });
    }
  };

  const handleMoveStage = async (oppId: string, stageIndex: number) => {
    const res = await platformApiFetch<{ opportunity: CrmOpportunity }>(
      `/api/v1/admin/part5/crm/opportunities/${oppId}`,
      { method: 'PATCH', token: sessionToken, body: { stageIndex } },
    );
    if (res.ok && res.data?.opportunity) {
      setWs((prev) =>
        prev
          ? {
              ...prev,
              crmOpportunities: prev.crmOpportunities.map((o) =>
                o.id === oppId ? res.data!.opportunity : o,
              ),
            }
          : prev,
      );
    }
  };

  const handleAddFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await platformApiFetch<{ followUp: CrmFollowUp }>(
      '/api/v1/admin/part5/crm/followups',
      { method: 'POST', token: sessionToken, body: fuForm },
    );
    if (res.ok && res.data?.followUp) {
      setWs((prev) =>
        prev ? { ...prev, crmFollowUps: [res.data!.followUp, ...prev.crmFollowUps] } : prev,
      );
      setFuForm((f) => ({ ...f, taskSummary: '', dueDate: '' }));
      pushToast({ tone: 'success', title: 'Follow-up reminder logged' });
    } else {
      pushToast({ tone: 'error', title: 'Invalid follow-up', description: res.error?.message });
    }
  };

  const handleAddContact = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await platformApiFetch<{ contact: CrmContact }>(
      '/api/v1/admin/part5/crm/contacts',
      { method: 'POST', token: sessionToken, body: contactForm },
    );
    if (res.ok && res.data?.contact) {
      const c = res.data.contact;
      setWs((prev) =>
        prev ? { ...prev, crmContacts: [c, ...prev.crmContacts] } : prev,
      );
      setContactForm((f) => ({ ...f, fullName: '', roleTitle: '', email: '', channel: '' }));
      pushToast({ tone: 'success', title: 'CRM contact saved' });
    } else {
      pushToast({ tone: 'error', title: 'Unable to add contact', description: res.error?.message });
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await platformApiFetch<{ note: CrmNote }>(
      '/api/v1/admin/part5/crm/notes',
      { method: 'POST', token: sessionToken, body: noteForm },
    );
    if (res.ok && res.data?.note) {
      setNotes((prev) => [res.data!.note, ...prev]);
      setNoteForm((f) => ({ ...f, noteText: '' }));
      pushToast({ tone: 'success', title: 'CRM note recorded' });
    } else {
      pushToast({ tone: 'error', title: 'Unable to add note', description: res.error?.message });
    }
  };

  return (
    <AdminShell
      title="Enterprise & Design-Partner CRM"
      subtitle="Manual relationship tracking across the 14-stage pilot sales lifecycle. Zero automated outbound email or contact scraping."
    >
      <nav className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white border border-[#ECECF5]">
        {[
          { key: 'opportunities', label: '14-Stage Pipeline', to: '/admin/crm' },
          { key: 'organizations', label: 'Organizations', to: '/admin/crm/organizations' },
          { key: 'contacts', label: 'Contacts', to: '/admin/crm/contacts' },
          { key: 'notes', label: 'Notes & History', to: '/admin/crm/notes' },
          { key: 'followups', label: 'In-App Follow-Ups', to: '/admin/crm/followups' },
        ].map((n) => (
          <NavLink
            key={n.key}
            to={n.to}
            end={n.key === 'opportunities'}
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-xl text-xs font-medium ${
                isActive || tab === n.key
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
        <LoadingState label="Loading Enterprise CRM..." />
      ) : (
        <div className="space-y-6">
          {tab === 'organizations' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleAddOrg}
                className="lg:col-span-5 rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-3"
              >
                <h2 className="font-display text-base font-bold text-[#192448]">
                  Add Target Organization
                </h2>
                <input
                  type="text"
                  required
                  minLength={2}
                  placeholder="Organization name"
                  value={orgForm.name}
                  onChange={(e) => setOrgForm((f) => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="Country"
                    value={orgForm.country}
                    onChange={(e) => setOrgForm((f) => ({ ...f, country: e.target.value }))}
                    className="px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                  />
                  <input
                    type="text"
                    required
                    minLength={2}
                    placeholder="AI evaluation focus"
                    value={orgForm.aiFocus}
                    onChange={(e) => setOrgForm((f) => ({ ...f, aiFocus: e.target.value }))}
                    className="px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Website (optional)"
                  value={orgForm.website}
                  onChange={(e) => setOrgForm((f) => ({ ...f, website: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <Button type="submit" variant="primary" size="sm" className="w-full">
                  <Plus className="w-3.5 h-3.5" />
                  Save Organization
                </Button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {ws.crmOrganizations.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-[#ECECF5] p-8 text-center space-y-2">
                    <Building2 className="w-7 h-7 text-[#3B63F5] mx-auto" />
                    <div className="text-sm font-bold text-[#192448]">
                      No CRM organizations recorded yet
                    </div>
                  </div>
                ) : (
                  ws.crmOrganizations.map((org) => (
                    <div
                      key={org.id}
                      className="rounded-2xl bg-white border border-[#ECECF5] p-4 space-y-1"
                    >
                      <div className="text-sm font-bold text-[#192448]">{org.name}</div>
                      <div className="text-xs text-[#737B91]">
                        {org.segment} · {org.country} · {org.aiFocus}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'opportunities' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleAddOpp}
                className="lg:col-span-5 rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-3"
              >
                <h2 className="font-display text-base font-bold text-[#192448]">
                  Add Pilot Opportunity
                </h2>
                <select
                  value={oppForm.organizationId}
                  onChange={(e) => setOppForm((f) => ({ ...f, organizationId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs bg-white"
                >
                  <option value="">Select CRM Organization...</option>
                  {ws.crmOrganizations.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  minLength={3}
                  placeholder="Opportunity / Pilot brief title"
                  value={oppForm.title}
                  onChange={(e) => setOppForm((f) => ({ ...f, title: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <input
                  type="text"
                  required
                  minLength={2}
                  placeholder="Next action"
                  value={oppForm.nextAction}
                  onChange={(e) => setOppForm((f) => ({ ...f, nextAction: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Modeled Value (USD)"
                  value={oppForm.estimatedValueUsd}
                  onChange={(e) =>
                    setOppForm((f) => ({
                      ...f,
                      estimatedValueUsd: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  className="w-full"
                  disabled={ws.crmOrganizations.length === 0}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create Opportunity
                </Button>
                {ws.crmOrganizations.length === 0 && (
                  <p className="text-[11px] text-[#737B91]">
                    Add an organization on the Organizations tab first before creating a pipeline deal.
                  </p>
                )}
              </form>

              <div className="lg:col-span-7 space-y-3">
                {ws.crmOpportunities.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-[#ECECF5] p-8 text-center space-y-2">
                    <ClipboardCheck className="w-7 h-7 text-[#3B63F5] mx-auto" />
                    <div className="text-sm font-bold text-[#192448]">
                      Pipeline is honestly empty (0 active customer deals)
                    </div>
                  </div>
                ) : (
                  ws.crmOpportunities.map((opp) => (
                    <div
                      key={opp.id}
                      className="rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-[#192448]">{opp.title}</div>
                          <div className="text-xs text-[#737B91]">Next: {opp.nextAction}</div>
                        </div>
                        <span className="font-mono-data text-xs font-bold text-[#3B63F5]">
                          ${opp.estimatedValueUsd.toLocaleString()}
                        </span>
                      </div>
                      <select
                        value={opp.stageIndex}
                        onChange={(e) => handleMoveStage(opp.id, Number(e.target.value))}
                        className="w-full px-3 py-1.5 rounded-xl border border-[#ECECF5] text-xs bg-[#F8F8FF] text-[#192448]"
                      >
                        {CRM_PIPELINE_STAGES.map((st, idx) => (
                          <option key={st} value={idx}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'followups' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleAddFollowUp}
                className="lg:col-span-5 rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-3"
              >
                <h2 className="font-display text-base font-bold text-[#192448]">
                  Add Manual Follow-Up Reminder
                </h2>
                <select
                  value={fuForm.opportunityId}
                  onChange={(e) => setFuForm((f) => ({ ...f, opportunityId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs bg-white"
                >
                  <option value="">Select Opportunity...</option>
                  {ws.crmOpportunities.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.title}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Due date (YYYY-MM-DD)"
                  value={fuForm.dueDate}
                  onChange={(e) => setFuForm((f) => ({ ...f, dueDate: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <input
                  type="text"
                  required
                  minLength={3}
                  placeholder="Follow-up task summary"
                  value={fuForm.taskSummary}
                  onChange={(e) => setFuForm((f) => ({ ...f, taskSummary: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  className="w-full"
                  disabled={ws.crmOpportunities.length === 0}
                >
                  Save Reminder
                </Button>
              </form>
              <div className="lg:col-span-7 space-y-2">
                {ws.crmFollowUps.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-[#ECECF5] p-8 text-center text-xs text-[#737B91]">
                    No manual follow-ups scheduled.
                  </div>
                ) : (
                  ws.crmFollowUps.map((f) => (
                    <div
                      key={f.id}
                      className="rounded-xl bg-white border border-[#ECECF5] p-4 flex items-center justify-between text-xs"
                    >
                      <span className="font-semibold text-[#192448]">{f.taskSummary}</span>
                      <span className="text-[#3B63F5] font-mono-data">{f.dueDate}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'contacts' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleAddContact}
                className="lg:col-span-5 rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-3"
              >
                <h2 className="font-display text-base font-bold text-[#192448]">
                  Add CRM Contact
                </h2>
                <select
                  value={contactForm.organizationId}
                  onChange={(e) => setContactForm((f) => ({ ...f, organizationId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs bg-white"
                >
                  <option value="">Select CRM Organization...</option>
                  {ws.crmOrganizations.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  minLength={2}
                  placeholder="Full name"
                  value={contactForm.fullName}
                  onChange={(e) => setContactForm((f) => ({ ...f, fullName: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <input
                  type="text"
                  placeholder="Role title"
                  value={contactForm.roleTitle}
                  onChange={(e) => setContactForm((f) => ({ ...f, roleTitle: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <input
                  type="email"
                  placeholder="Email (optional)"
                  value={contactForm.email}
                  onChange={(e) => setContactForm((f) => ({ ...f, email: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <input
                  type="text"
                  placeholder="Channel (e.g. email, LinkedIn)"
                  value={contactForm.channel}
                  onChange={(e) => setContactForm((f) => ({ ...f, channel: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  className="w-full"
                  disabled={ws.crmOrganizations.length === 0}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save Contact
                </Button>
              </form>
              <div className="lg:col-span-7 space-y-3">
                {ws.crmContacts.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-[#ECECF5] p-8 text-center text-xs text-[#737B91]">
                    No CRM contacts recorded yet.
                  </div>
                ) : (
                  ws.crmContacts.map((c) => (
                    <div key={c.id} className="rounded-2xl bg-white border border-[#ECECF5] p-4 space-y-1">
                      <div className="text-sm font-bold text-[#192448]">{c.fullName}</div>
                      <div className="text-xs text-[#737B91]">
                        {c.roleTitle ? `${c.roleTitle} · ` : ''}
                        {c.email || 'no email'}
                        {c.channel ? ` · ${c.channel}` : ''}
                      </div>
                      <div className="text-[11px] text-[#737B91]">
                        Org: {ws.crmOrganizations.find((o) => o.id === c.organizationId)?.name || c.organizationId}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'notes' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleAddNote}
                className="lg:col-span-5 rounded-2xl bg-white border border-[#ECECF5] p-5 space-y-3"
              >
                <h2 className="font-display text-base font-bold text-[#192448]">
                  Record Note / Finding / History
                </h2>
                <select
                  value={noteForm.organizationId}
                  onChange={(e) => setNoteForm((f) => ({ ...f, organizationId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs bg-white"
                >
                  <option value="">Link to organization (optional)</option>
                  {ws.crmOrganizations.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
                <select
                  value={noteForm.opportunityId}
                  onChange={(e) => setNoteForm((f) => ({ ...f, opportunityId: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs bg-white"
                >
                  <option value="">Link to opportunity (optional)</option>
                  {ws.crmOpportunities.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.title}
                    </option>
                  ))}
                </select>
                <select
                  value={noteForm.noteType}
                  onChange={(e) => setNoteForm((f) => ({ ...f, noteType: e.target.value as CrmNote['noteType'] }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs bg-white"
                >
                  <option value="internal_note">Internal note</option>
                  <option value="finding">Finding</option>
                  <option value="relationship_history">Relationship history</option>
                </select>
                <textarea
                  required
                  minLength={3}
                  placeholder="Note text"
                  value={noteForm.noteText}
                  onChange={(e) => setNoteForm((f) => ({ ...f, noteText: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-[#ECECF5] text-xs min-h-[90px]"
                />
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  className="w-full"
                  disabled={!noteForm.organizationId && !noteForm.opportunityId}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Record Note
                </Button>
              </form>
              <div className="lg:col-span-7 space-y-3">
                {notesLoading ? (
                  <LoadingState label="Loading notes..." />
                ) : notes.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-[#ECECF5] p-8 text-center text-xs text-[#737B91]">
                    No CRM notes recorded yet.
                  </div>
                ) : (
                  notes.map((n) => (
                    <div key={n.id} className="rounded-2xl bg-white border border-[#ECECF5] p-4 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-[#3B63F5]">
                          {n.noteType.replace('_', ' ')}
                        </span>
                        <span className="text-[10px] text-[#737B91]">
                          {new Date(n.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-xs text-[#475577] whitespace-pre-wrap">{n.noteText}</p>
                      <div className="text-[11px] text-[#737B91]">
                        {n.organizationId
                          ? `Org: ${ws.crmOrganizations.find((o) => o.id === n.organizationId)?.name || n.organizationId}`
                          : ''}
                        {n.opportunityId
                          ? ` · Opp: ${ws.crmOpportunities.find((o) => o.id === n.opportunityId)?.title || n.opportunityId}`
                          : ''}
                      </div>
                    </div>
                  ))
                )}
                <Button variant="secondary" size="sm" onClick={() => void loadNotes()}>
                  Refresh Notes
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </AdminShell>
  );
}
