import {
  CompanyProject,
  ContributorMatchCandidate,
  ContributorPortfolio,
} from '../../src/types/platformExtended';

export function buildMatchCandidateFromPortfolio(
  portfolio: ContributorPortfolio,
  project: CompanyProject | null,
  options: {
    shortlistedUids: Set<string>;
    invitedProjectIdsByUid: Map<string, string[]>;
  },
): ContributorMatchCandidate {
  const verifiedCredentialCount = portfolio.verifiedBadges.filter(
    (b) => b.status === 'verified',
  ).length;
  const assessmentsPassedCount = portfolio.skillsPassport.filter(
    (s) => s.source === 'assessment_tested' || s.source === 'project_qualification',
  ).length;
  const skillNames = portfolio.skillsPassport.map((s) => s.skillName);
  const languageNames = portfolio.languageMatrix.map((l) => l.language);

  const matchReasons: string[] = [];
  const missingCriteria: string[] = [];

  if (project) {
    const matchedSkills = project.requiredSkills.filter((req) =>
      skillNames.some((s) => s.toLowerCase() === req.toLowerCase()),
    );
    if (matchedSkills.length > 0) {
      matchReasons.push(`Matching skills: ${matchedSkills.join(', ')}`);
    } else if (project.requiredSkills.length > 0) {
      missingCriteria.push(
        `Missing declared skills: ${project.requiredSkills.slice(0, 3).join(', ')}`,
      );
    }

    const domainOverlap = project.domains.filter((dom) =>
      portfolio.domainTags.some((tag) => tag.toLowerCase().includes(dom.toLowerCase())),
    );
    if (domainOverlap.length > 0) {
      matchReasons.push(`Domain alignment: ${domainOverlap.join(', ')}`);
    }

    const matchedLangs = project.requiredLanguages.filter((lang) =>
      languageNames.some((l) => l.toLowerCase() === lang.toLowerCase()),
    );
    if (matchedLangs.length > 0) {
      matchReasons.push(`Language fluency: ${matchedLangs.join(', ')}`);
    } else if (project.requiredLanguages.length > 0) {
      missingCriteria.push(`Language requirement: ${project.requiredLanguages.join(', ')}`);
    }

    if (
      project.eligibleCountries.includes('Global (Remote)') ||
      project.eligibleCountries.some(
        (c) => c.toLowerCase() === portfolio.country.toLowerCase(),
      )
    ) {
      matchReasons.push(`Eligible location (${portfolio.country || 'Remote'})`);
    } else {
      missingCriteria.push(`Project restricted to: ${project.eligibleCountries.join(', ')}`);
    }
  } else {
    if (portfolio.domainTags.length > 0) {
      matchReasons.push(`Declared domains: ${portfolio.domainTags.slice(0, 3).join(', ')}`);
    }
    if (verifiedCredentialCount > 0) {
      matchReasons.push(`${verifiedCredentialCount} verified platform badge(s)`);
    } else {
      missingCriteria.push('No verified identity or assessment credentials yet');
    }
  }

  return {
    uid: portfolio.uid,
    displayName: portfolio.fullName,
    portfolioSlug: portfolio.slug,
    headline: portfolio.headline,
    country: portfolio.country,
    languages: languageNames,
    skills: skillNames,
    availabilityStatus: portfolio.availabilityStatus,
    domains: portfolio.domainTags,
    verifiedCredentialCount,
    assessmentsPassedCount,
    matchReasons,
    missingCriteria,
    shortlisted: options.shortlistedUids.has(portfolio.uid),
    invitedToProjectIds: options.invitedProjectIdsByUid.get(portfolio.uid) || [],
    isPreviewRecord: portfolio.isPreviewRecord,
  };
}
