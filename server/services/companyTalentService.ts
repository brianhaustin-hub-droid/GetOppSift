import type {
  CompanyContributorProfile,
  ContributorPortfolio,
} from '../../src/types/platformExtended';

/**
 * Build the company-facing contributor profile.
 * Never expose private documents, payout details, internal notes, or private
 * assessment material. Private portfolios return null so the route can
 * respond with a not-found state.
 */
export function buildCompanyContributorProfile(
  portfolio: ContributorPortfolio | null | undefined,
): CompanyContributorProfile | null {
  if (!portfolio) return null;
  if (portfolio.visibility !== 'public' && portfolio.visibility !== 'unlisted') {
    return null;
  }
  return {
    uid: portfolio.uid,
    portfolioSlug: portfolio.slug,
    visibility: portfolio.visibility,
    fullName: portfolio.fullName,
    headline: portfolio.headline,
    country: portfolio.country,
    timezone: portfolio.timezone,
    languagesSummary: portfolio.languagesSummary,
    availabilityStatus: portfolio.availabilityStatus,
    executiveBio: portfolio.executiveBio,
    valueProposition: portfolio.valueProposition,
    focusAreas: portfolio.focusAreas,
    domainTags: portfolio.domainTags,
    aiWorkflowExperience: portfolio.aiWorkflowExperience,
    toolsAndTechnologies: portfolio.toolsAndTechnologies,
    verifiedBadges: portfolio.verifiedBadges.map((b) => ({
      label: b.label,
      category: b.category,
      status: b.status,
    })),
    skills: portfolio.skillsPassport.map((s) => ({
      skillName: s.skillName,
      category: s.category,
      source: s.source,
      proficiencyLevel: s.proficiencyLevel,
      evidenceLabel: s.evidenceLabel,
      verifiedAt: s.verifiedAt,
    })),
    languages: portfolio.languageMatrix.map((l) => ({
      language: l.language,
      reading: l.reading,
      writing: l.writing,
      speaking: l.speaking,
      domainFluency: l.domainFluency,
    })),
    experienceTimeline: portfolio.experienceTimeline.map((e) => ({
      id: e.id,
      role: e.role,
      organization: e.organization,
      period: e.period,
      impactSummary: e.impactSummary,
    })),
    caseStudies: portfolio.caseStudies.map((c) => ({
      id: c.id,
      title: c.title,
      domain: c.domain,
      rolePlayed: c.rolePlayed,
      deliverableSummary: c.deliverableSummary,
      measurableOutcome: c.measurableOutcome,
      skillsApplied: c.skillsApplied,
    })),
    workSamples: portfolio.workSamples.map((w) => ({
      id: w.id,
      title: w.title,
      sampleType: w.sampleType,
      summary: w.summary,
      skills: w.skills,
    })),
    education: portfolio.education.map((e) => ({
      id: e.id,
      institution: e.institution,
      degree: e.degree,
      field: e.field,
      years: e.years,
    })),
    certifications: portfolio.certifications.map((c) => ({
      id: c.id,
      title: c.title,
      issuer: c.issuer,
      year: c.year,
    })),
    preferredEngagementModels: portfolio.preferredEngagementModels,
    weeklyCapacity: portfolio.weeklyCapacity,
    updatedAt: portfolio.updatedAt,
    isPreviewRecord: portfolio.isPreviewRecord,
  };
}
