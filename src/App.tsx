import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LinkButton } from './components/buttons/Button';
import { PageLayout } from './components/layout/PageLayout';
import { AuthProvider } from './hooks/useAuth';
import {
  ContributorRouteGuard,
  ContributorSessionProvider,
} from './hooks/useContributorSession';
import {
  AdminRouteGuard,
  CompanyRouteGuard,
  PlatformSessionProvider,
} from './hooks/usePlatformSession';
import { ToastProvider } from './hooks/useToast';
import { AboutOrvantisPage } from './pages/AboutOrvantisPages';
import { ContactPage } from './pages/ContactPage';
import { ForCompaniesPage } from './pages/ForCompaniesPage';
import { ForContributorsPage } from './pages/ForContributorsPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { HomePage } from './pages/HomePage';
import { HowItWorksPage } from './pages/HowItWorksPage';
import { LoginPage } from './pages/LoginPage';
import { OpportunitiesPage } from './pages/OpportunitiesPage';
import { OpportunityDetailsPage } from './pages/OpportunityDetailsPage';
import { PlatformPage } from './pages/PlatformPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { ProductTourPage } from './pages/ProductTourPages';
import { RegisterChoicePage } from './pages/RegisterChoicePage';
import { RegisterCompanyPage } from './pages/RegisterCompanyPage';
import { RegisterContributorPage } from './pages/RegisterContributorPage';
import { ResourcesPage } from './pages/ResourcesPages';
import { SolutionsPage } from './pages/SolutionsPages';
import { TalentPublicPortfolioPage } from './pages/TalentPublicPortfolioPage';
import { TermsPage } from './pages/TermsPage';
import { TrustCentrePage } from './pages/TrustCentrePages';
import { VerifyEmailPage } from './pages/VerifyEmailPage';
import { AssessmentResultsPage } from './pages/contributor/AssessmentResultsPage';
import { AssessmentsCenterPage } from './pages/contributor/AssessmentsCenterPage';
import { AssessmentWorkspacePage } from './pages/contributor/AssessmentWorkspacePage';
import { ContributorDashboardPage } from './pages/contributor/ContributorDashboardPage';
import { ContributorInvitationsPage } from './pages/contributor/ContributorInvitationsPage';
import { ContributorOnboardingPage } from './pages/contributor/ContributorOnboardingPage';
import { ContributorOpportunitiesPage } from './pages/contributor/ContributorOpportunitiesPage';
import {
  ContributorPortfolioBuilderPage,
  ContributorPortfolioOverviewPage,
  ContributorPortfolioPreviewPage,
  ContributorPortfolioSettingsPage,
} from './pages/contributor/ContributorPortfolioPages';
import { ContributorProfilePage } from './pages/contributor/ContributorProfilePage';
import { ContributorProjectDetailPage } from './pages/contributor/ContributorProjectDetailPage';
import { ContributorProjectsPage } from './pages/contributor/ContributorProjectsPage';
import { ContributorSubmissionsPage } from './pages/contributor/ContributorSubmissionsPage';
import { ContributorTasksPage } from './pages/contributor/ContributorTasksPage';
import { EarningsPage } from './pages/contributor/EarningsPage';
import { NotificationsPage } from './pages/contributor/NotificationsPage';
import { PaymentsPage } from './pages/contributor/PaymentsPage';
import { ProjectOnboardingPage } from './pages/contributor/ProjectOnboardingPage';
import { SettingsPage } from './pages/contributor/SettingsPage';
import { SupportPage } from './pages/contributor/SupportPage';
import { TaskDetailPage } from './pages/contributor/TaskDetailPage';
import { TaskWorkspacePage } from './pages/contributor/TaskWorkspacePage';
import { TimeTrackingPage } from './pages/contributor/TimeTrackingPage';
import {
  IdentityDataCentrePage,
  IdentityVerificationPage,
  IdentityPrivacyCentrePage,
  LinkedInVerificationPage,
  VerificationOverviewPage,
} from './pages/contributor/VerificationPages';
import { CompanyDashboardPage } from './pages/company/CompanyDashboardPage';
import { CompanyOnboardingPage } from './pages/company/CompanyOnboardingPage';
import {
  CompanyBillingPages,
  CompanyOrgPages,
  CompanyQualityPages,
} from './pages/company/CompanyOperationsPages';
import {
  CompanyAnalyticsPage,
  CompanyDataPages,
} from './pages/company/CompanyDataAnalyticsPages';
import { CompanyNotificationsPage } from './pages/company/CompanyNotificationsPage';
import { CompanyPreferencesPage } from './pages/company/CompanyPreferencesPage';
import {
  CompanyProjectDetailPage,
  CompanyProjectsListPage,
  CompanyWorkspaceAndTasksPage,
} from './pages/company/CompanyProjectsPages';
import {
  CompanyInvitationsPage,
  CompanyTalentDetailPage,
  CompanyTalentDiscoveryPage,
} from './pages/company/CompanyTalentPages';
import { ProjectCreationStudioPage } from './pages/company/ProjectCreationStudioPage';
import {
  AdminAssessmentsAndBankPage,
  AdminOpportunitiesPage,
} from './pages/admin/AdminAssessmentsOppsPages';
import {
  AdminCompaniesPage,
  AdminContributorsPage,
  AdminDashboardPage,
  AdminProjectsAndReviewsPage,
  AdminVerificationsPage,
} from './pages/admin/AdminCorePages';
import { AdminFundingReadinessPage } from './pages/admin/AdminFundingReadinessPages';
import { AdminFinancePages, AdminGovernancePages } from './pages/admin/AdminGovernancePages';
import {
  AdminManagedPilotsPage,
  AdminPlatformReadinessPage,
} from './pages/admin/AdminPilotAndReadinessPages';
import { PublicDemonstrationsPage } from './pages/PublicDemonstrationsPage';
import { AdminDemonstrationsPage } from './pages/admin/AdminDemonstrationsPages';
import {
  AdminCrmPage,
  AdminCustomerDiscoveryPage,
} from './pages/admin/AdminDiscoveryAndCrmPages';
import { AdminCommercialPages } from './pages/admin/AdminCommercialPricingPages';
import { AdminContactSubmissionsPage } from './pages/admin/AdminContactSubmissionsPage';
import {
  AdminDemoStudioPage,
  AdminEnterpriseReadinessPage,
  AdminTechnicalReadinessPage,
} from './pages/admin/AdminReadinessAndDemoStudioPages';
import { AdminSupabasePage } from './pages/admin/AdminSupabasePage';
import { AdminIdentityVerificationPage } from './pages/admin/AdminIdentityPages';


function NotFoundPage() {
  return (
    <PageLayout title="Page Not Found">
      <section className="oppsift-ambient-hero py-24">
        <div className="max-w-xl mx-auto px-4 text-center space-y-5">
          <p className="font-mono-data text-sm font-semibold text-[#3B63F5]">404</p>
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-[#192448]">
            Page not found
          </h1>
          <p className="text-[15px] text-[#737B91]">
            The page you requested does not exist or may have moved.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <LinkButton to="/" variant="primary">
              Return Home
            </LinkButton>
            <LinkButton to="/opportunities" variant="secondary">
              Browse Opportunities
            </LinkButton>
          </div>
        </div>
      </section>
    </PageLayout>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <PlatformSessionProvider>
            <ContributorSessionProvider>
              <Routes>
                {/* Part 1–4 Public Marketing, Solutions, Product Tour, Trust, Resources & Auth Routes */}
                <Route path="/" element={<HomePage />} />
                <Route path="/platform" element={<PlatformPage />} />
                <Route path="/for-contributors" element={<ForContributorsPage />} />
                <Route path="/for-companies" element={<ForCompaniesPage />} />
                <Route path="/how-it-works" element={<HowItWorksPage />} />
                <Route path="/opportunities" element={<OpportunitiesPage />} />
                <Route path="/opportunities/:slug" element={<OpportunityDetailsPage />} />
                <Route path="/talent/:slug" element={<TalentPublicPortfolioPage />} />

                {/* Interactive Product Demonstration Centre */}
                <Route path="/product-tour" element={<ProductTourPage initialTab="overview" />} />
                <Route
                  path="/product-tour/contributor"
                  element={<ProductTourPage initialTab="contributor" />}
                />
                <Route
                  path="/product-tour/company"
                  element={<ProductTourPage initialTab="company" />}
                />
                <Route
                  path="/product-tour/assessment"
                  element={<ProductTourPage initialTab="assessment" />}
                />
                <Route
                  path="/product-tour/quality"
                  element={<ProductTourPage initialTab="quality" />}
                />
                <Route path="/demonstrations" element={<PublicDemonstrationsPage />} />
                <Route path="/demonstrations" element={<PublicDemonstrationsPage />} />

                {/* Trust and Quality Centre */}
                <Route path="/trust" element={<TrustCentrePage section="overview" />} />
                <Route path="/trust/quality" element={<TrustCentrePage section="quality" />} />
                <Route path="/trust/security" element={<TrustCentrePage section="security" />} />
                <Route
                  path="/trust/data-handling"
                  element={<TrustCentrePage section="data-handling" />}
                />
                <Route
                  path="/trust/responsible-work"
                  element={<TrustCentrePage section="responsible-work" />}
                />
                <Route
                  path="/trust/contributor-standards"
                  element={<TrustCentrePage section="contributor-standards" />}
                />
                <Route
                  path="/trust/company-standards"
                  element={<TrustCentrePage section="company-standards" />}
                />
                <Route
                  path="/trust/verification"
                  element={<TrustCentrePage section="verification" />}
                />
                <Route path="/trust/appeals" element={<TrustCentrePage section="appeals" />} />

                {/* Enterprise Solutions & Managed Pilot Request */}
                <Route path="/solutions" element={<SolutionsPage section="overview" />} />
                <Route
                  path="/solutions/ai-training"
                  element={<SolutionsPage section="ai-training" />}
                />
                <Route
                  path="/solutions/model-evaluation"
                  element={<SolutionsPage section="model-evaluation" />}
                />
                <Route path="/solutions/rlhf" element={<SolutionsPage section="rlhf" />} />
                <Route
                  path="/solutions/data-annotation"
                  element={<SolutionsPage section="data-annotation" />}
                />
                <Route
                  path="/solutions/expert-review"
                  element={<SolutionsPage section="expert-review" />}
                />
                <Route
                  path="/solutions/multimodal-data"
                  element={<SolutionsPage section="multimodal-data" />}
                />
                <Route
                  path="/solutions/domain-expertise"
                  element={<SolutionsPage section="domain-expertise" />}
                />
                <Route
                  path="/request-pilot"
                  element={<SolutionsPage section="request-pilot" />}
                />

                {/* Resources & Knowledge Centre */}
                <Route path="/resources" element={<ResourcesPage section="all" />} />
                <Route
                  path="/resources/ai-training"
                  element={<ResourcesPage section="ai-training" />}
                />
                <Route
                  path="/resources/contributor-guides"
                  element={<ResourcesPage section="contributor-guides" />}
                />
                <Route
                  path="/resources/company-guides"
                  element={<ResourcesPage section="company-guides" />}
                />
                <Route path="/resources/quality" element={<ResourcesPage section="quality" />} />
                <Route path="/resources/faq" element={<ResourcesPage section="faq" />} />
                <Route path="/resources/glossary" element={<ResourcesPage section="glossary" />} />

                {/* Orvantis Group LLC Corporate & Investors */}
                <Route path="/about" element={<AboutOrvantisPage section="overview" />} />
                <Route path="/about/company" element={<AboutOrvantisPage section="company" />} />
                <Route path="/about/mission" element={<AboutOrvantisPage section="mission" />} />
                <Route path="/about/approach" element={<AboutOrvantisPage section="approach" />} />
                <Route path="/partners" element={<AboutOrvantisPage section="partners" />} />
                <Route path="/investors" element={<AboutOrvantisPage section="investors" />} />

                <Route path="/contact" element={<ContactPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterChoicePage />} />
                <Route path="/register/contributor" element={<RegisterContributorPage />} />
                <Route path="/register/company" element={<RegisterCompanyPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                <Route path="/verify-email" element={<VerifyEmailPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                <Route path="/terms" element={<TermsPage />} />

                {/* Part 2 & 3: Global Contributor Platform Routes */}
                <Route
                  path="/contributor"
                  element={<Navigate to="/contributor/dashboard" replace />}
                />
                <Route
                  path="/contributor/dashboard"
                  element={
                    <ContributorRouteGuard>
                      <ContributorDashboardPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/onboarding"
                  element={
                    <ContributorRouteGuard>
                      <ContributorOnboardingPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/profile"
                  element={
                    <ContributorRouteGuard>
                      <ContributorProfilePage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/profile/personal"
                  element={
                    <ContributorRouteGuard>
                      <ContributorProfilePage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/profile/experience"
                  element={
                    <ContributorRouteGuard>
                      <ContributorProfilePage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/profile/education"
                  element={
                    <ContributorRouteGuard>
                      <ContributorProfilePage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/profile/skills"
                  element={
                    <ContributorRouteGuard>
                      <ContributorProfilePage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/profile/languages"
                  element={
                    <ContributorRouteGuard>
                      <ContributorProfilePage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/profile/portfolio"
                  element={
                    <ContributorRouteGuard>
                      <ContributorProfilePage />
                    </ContributorRouteGuard>
                  }
                />

                <Route
                  path="/contributor/portfolio"
                  element={
                    <ContributorRouteGuard>
                      <ContributorPortfolioOverviewPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/portfolio/builder"
                  element={
                    <ContributorRouteGuard>
                      <ContributorPortfolioBuilderPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/portfolio/preview"
                  element={
                    <ContributorRouteGuard>
                      <ContributorPortfolioPreviewPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/portfolio/settings"
                  element={
                    <ContributorRouteGuard>
                      <ContributorPortfolioSettingsPage />
                    </ContributorRouteGuard>
                  }
                />

                <Route
                  path="/contributor/verification"
                  element={
                    <ContributorRouteGuard>
                      <VerificationOverviewPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/verification/identity"
                  element={
                    <ContributorRouteGuard>
                      <IdentityVerificationPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/privacy/identity"
                  element={
                    <ContributorRouteGuard>
                      <IdentityPrivacyCentrePage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/verification/linkedin"
                  element={
                    <ContributorRouteGuard>
                      <LinkedInVerificationPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/verification/data"
                  element={
                    <ContributorRouteGuard>
                      <IdentityDataCentrePage />
                    </ContributorRouteGuard>
                  }
                />

                <Route
                  path="/contributor/assessments"
                  element={
                    <ContributorRouteGuard>
                      <AssessmentsCenterPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/assessments/:assessmentId"
                  element={
                    <ContributorRouteGuard>
                      <AssessmentWorkspacePage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/assessments/:assessmentId/results/:attemptId"
                  element={
                    <ContributorRouteGuard>
                      <AssessmentResultsPage />
                    </ContributorRouteGuard>
                  }
                />

                <Route
                  path="/contributor/opportunities"
                  element={
                    <ContributorRouteGuard>
                      <ContributorOpportunitiesPage />
                    </ContributorRouteGuard>
                  }
                />

                <Route
                  path="/contributor/projects"
                  element={
                    <ContributorRouteGuard>
                      <ContributorProjectsPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/projects/:projectId"
                  element={
                    <ContributorRouteGuard>
                      <ContributorProjectDetailPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/projects/:projectId/onboarding"
                  element={
                    <ContributorRouteGuard>
                      <ProjectOnboardingPage />
                    </ContributorRouteGuard>
                  }
                />

                <Route
                  path="/contributor/tasks"
                  element={
                    <ContributorRouteGuard>
                      <ContributorTasksPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/tasks/:taskId"
                  element={
                    <ContributorRouteGuard>
                      <TaskDetailPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/workspace/:taskId"
                  element={
                    <ContributorRouteGuard>
                      <TaskWorkspacePage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/submissions"
                  element={
                    <ContributorRouteGuard>
                      <ContributorSubmissionsPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/invitations"
                  element={
                    <ContributorRouteGuard>
                      <ContributorInvitationsPage />
                    </ContributorRouteGuard>
                  }
                />

                <Route
                  path="/contributor/time"
                  element={
                    <ContributorRouteGuard>
                      <TimeTrackingPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/earnings"
                  element={
                    <ContributorRouteGuard>
                      <EarningsPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/payments"
                  element={
                    <ContributorRouteGuard>
                      <PaymentsPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/notifications"
                  element={
                    <ContributorRouteGuard>
                      <NotificationsPage />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/support"
                  element={
                    <ContributorRouteGuard>
                      <SupportPage />
                    </ContributorRouteGuard>
                  }
                />

                <Route
                  path="/contributor/settings"
                  element={
                    <ContributorRouteGuard>
                      <SettingsPage initialTab="account" />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/settings/security"
                  element={
                    <ContributorRouteGuard>
                      <SettingsPage initialTab="security" />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/settings/privacy"
                  element={
                    <ContributorRouteGuard>
                      <SettingsPage initialTab="privacy" />
                    </ContributorRouteGuard>
                  }
                />
                <Route
                  path="/contributor/settings/notifications"
                  element={
                    <ContributorRouteGuard>
                      <SettingsPage initialTab="notifications" />
                    </ContributorRouteGuard>
                  }
                />

                {/* Part 3: Enterprise Company Platform Routes */}
                <Route
                  path="/company"
                  element={<Navigate to="/company/dashboard" replace />}
                />
                <Route
                  path="/company/dashboard"
                  element={
                    <CompanyRouteGuard>
                      <CompanyDashboardPage />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/onboarding"
                  element={
                    <CompanyRouteGuard>
                      <CompanyOnboardingPage />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/organization"
                  element={
                    <CompanyRouteGuard>
                      <CompanyOrgPages section="organization" />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/team"
                  element={
                    <CompanyRouteGuard>
                      <CompanyOrgPages section="team" />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/team/invitations"
                  element={
                    <CompanyRouteGuard>
                      <CompanyOrgPages section="invitations" />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/notifications"
                  element={
                    <CompanyRouteGuard>
                      <CompanyNotificationsPage />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/preferences"
                  element={
                    <CompanyRouteGuard>
                      <CompanyPreferencesPage />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/support"
                  element={
                    <CompanyRouteGuard>
                      <CompanyOrgPages section="support" />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/settings"
                  element={
                    <CompanyRouteGuard>
                      <CompanyOrgPages section="settings" />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/projects"
                  element={
                    <CompanyRouteGuard>
                      <CompanyProjectsListPage />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/projects/new"
                  element={
                    <CompanyRouteGuard>
                      <ProjectCreationStudioPage />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/projects/:projectId"
                  element={
                    <CompanyRouteGuard>
                      <CompanyProjectDetailPage mode="detail" />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/projects/:projectId/edit"
                  element={
                    <CompanyRouteGuard>
                      <CompanyProjectDetailPage mode="edit" />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/projects/:projectId/settings"
                  element={
                    <CompanyRouteGuard>
                      <CompanyProjectDetailPage mode="settings" />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/talent"
                  element={
                    <CompanyRouteGuard>
                      <CompanyTalentDiscoveryPage />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/talent/saved"
                  element={
                    <CompanyRouteGuard>
                      <CompanyTalentDiscoveryPage savedOnly />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/talent/:contributorId"
                  element={
                    <CompanyRouteGuard>
                      <CompanyTalentDetailPage />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/invitations"
                  element={
                    <CompanyRouteGuard>
                      <CompanyInvitationsPage />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/workspace/:projectId"
                  element={
                    <CompanyRouteGuard>
                      <CompanyWorkspaceAndTasksPage view="workspace" />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/tasks"
                  element={
                    <CompanyRouteGuard>
                      <CompanyWorkspaceAndTasksPage view="tasks" />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/deliverables"
                  element={
                    <CompanyRouteGuard>
                      <CompanyWorkspaceAndTasksPage view="deliverables" />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/quality"
                  element={
                    <CompanyRouteGuard>
                      <CompanyQualityPages />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/quality/:projectId"
                  element={
                    <CompanyRouteGuard>
                      <CompanyQualityPages />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/reviews"
                  element={
                    <CompanyRouteGuard>
                      <CompanyQualityPages />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/data"
                  element={
                    <CompanyRouteGuard>
                      <CompanyDataPages />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/data/:datasetId"
                  element={
                    <CompanyRouteGuard>
                      <CompanyDataPages />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/analytics"
                  element={
                    <CompanyRouteGuard>
                      <CompanyAnalyticsPage />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/billing"
                  element={
                    <CompanyRouteGuard>
                      <CompanyBillingPages tab="overview" />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/billing/invoices"
                  element={
                    <CompanyRouteGuard>
                      <CompanyBillingPages tab="invoices" />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/billing/transactions"
                  element={
                    <CompanyRouteGuard>
                      <CompanyBillingPages tab="transactions" />
                    </CompanyRouteGuard>
                  }
                />
                <Route
                  path="/company/billing/settings"
                  element={
                    <CompanyRouteGuard>
                      <CompanyBillingPages tab="settings" />
                    </CompanyRouteGuard>
                  }
                />

                {/* Part 3 & 4: Platform Administration, Funding Readiness & Operations Console */}
                <Route
                  path="/admin"
                  element={<Navigate to="/admin/dashboard" replace />}
                />
                <Route
                  path="/admin/dashboard"
                  element={
                    <AdminRouteGuard>
                      <AdminDashboardPage />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/contributors"
                  element={
                    <AdminRouteGuard>
                      <AdminContributorsPage />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/contributors/:contributorId"
                  element={
                    <AdminRouteGuard>
                      <AdminContributorsPage />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/companies"
                  element={
                    <AdminRouteGuard>
                      <AdminCompaniesPage />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/companies/:companyId"
                  element={
                    <AdminRouteGuard>
                      <AdminCompaniesPage />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/managed-pilots"
                  element={
                    <AdminRouteGuard>
                      <AdminManagedPilotsPage />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/opportunities"
                  element={
                    <AdminRouteGuard>
                      <AdminOpportunitiesPage />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/opportunities/new"
                  element={
                    <AdminRouteGuard>
                      <AdminOpportunitiesPage createMode />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/opportunities/:opportunityId"
                  element={
                    <AdminRouteGuard>
                      <AdminOpportunitiesPage />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/assessments"
                  element={
                    <AdminRouteGuard>
                      <AdminAssessmentsAndBankPage view="assessments" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/assessments/new"
                  element={
                    <AdminRouteGuard>
                      <AdminAssessmentsAndBankPage view="builder" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/assessments/:assessmentId"
                  element={
                    <AdminRouteGuard>
                      <AdminAssessmentsAndBankPage view="assessments" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/question-bank"
                  element={
                    <AdminRouteGuard>
                      <AdminAssessmentsAndBankPage view="question_bank" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/assessment-builder"
                  element={
                    <AdminRouteGuard>
                      <AdminAssessmentsAndBankPage view="builder" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/assessment-reviews"
                  element={
                    <AdminRouteGuard>
                      <AdminAssessmentsAndBankPage view="reviews" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/projects"
                  element={
                    <AdminRouteGuard>
                      <AdminProjectsAndReviewsPage mode="projects" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/projects/:projectId"
                  element={
                    <AdminRouteGuard>
                      <AdminProjectsAndReviewsPage mode="projects" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/reviews"
                  element={
                    <AdminRouteGuard>
                      <AdminProjectsAndReviewsPage mode="reviews" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/verifications"
                  element={
                    <AdminRouteGuard>
                      <AdminVerificationsPage />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/identity"
                  element={
                    <AdminRouteGuard>
                      <AdminIdentityVerificationPage />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/identity/:caseId"
                  element={
                    <AdminRouteGuard>
                      <AdminIdentityVerificationPage />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/finance"
                  element={
                    <AdminRouteGuard>
                      <AdminFinancePages tab="finance" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/payouts"
                  element={
                    <AdminRouteGuard>
                      <AdminFinancePages tab="payouts" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/earnings"
                  element={
                    <AdminRouteGuard>
                      <AdminFinancePages tab="earnings" />
                    </AdminRouteGuard>
                  }
                />

                {/* Private Admin Investor Readiness Centre Routes */}
                <Route
                  path="/admin/funding-readiness"
                  element={
                    <AdminRouteGuard>
                      <AdminFundingReadinessPage tab="overview" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/funding-readiness/overview"
                  element={
                    <AdminRouteGuard>
                      <AdminFundingReadinessPage tab="overview" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/funding-readiness/pitch-deck"
                  element={
                    <AdminRouteGuard>
                      <AdminFundingReadinessPage tab="pitch-deck" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/funding-readiness/financial-model"
                  element={
                    <AdminRouteGuard>
                      <AdminFundingReadinessPage tab="financial-model" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/funding-readiness/unit-economics"
                  element={
                    <AdminRouteGuard>
                      <AdminFundingReadinessPage tab="unit-economics" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/funding-readiness/traction"
                  element={
                    <AdminRouteGuard>
                      <AdminFundingReadinessPage tab="traction" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/funding-readiness/data-room"
                  element={
                    <AdminRouteGuard>
                      <AdminFundingReadinessPage tab="data-room" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/funding-readiness/investors"
                  element={
                    <AdminRouteGuard>
                      <AdminFundingReadinessPage tab="investors" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/funding-readiness/milestones"
                  element={
                    <AdminRouteGuard>
                      <AdminFundingReadinessPage tab="milestones" />
                    </AdminRouteGuard>
                  }
                />

                <Route
                  path="/admin/platform-readiness"
                  element={
                    <AdminRouteGuard>
                      <AdminPlatformReadinessPage />
                    </AdminRouteGuard>
                  }
                />

                {/* Part 5: Commercial Validation, Demonstrations, Discovery, CRM, Pricing, Readiness & Demo Studio */}
                <Route
                  path="/admin/demonstrations"
                  element={
                    <AdminRouteGuard>
                      <AdminDemonstrationsPage section="hub" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/demonstrations/projects"
                  element={
                    <AdminRouteGuard>
                      <AdminDemonstrationsPage section="projects" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/demonstrations/deliverables"
                  element={
                    <AdminRouteGuard>
                      <AdminDemonstrationsPage section="deliverables" />
                    </AdminRouteGuard>
                  }
                />

                <Route
                  path="/admin/customer-discovery"
                  element={
                    <AdminRouteGuard>
                      <AdminCustomerDiscoveryPage tab="overview" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/customer-discovery/segments"
                  element={
                    <AdminRouteGuard>
                      <AdminCustomerDiscoveryPage tab="segments" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/customer-discovery/interviews"
                  element={
                    <AdminRouteGuard>
                      <AdminCustomerDiscoveryPage tab="interviews" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/customer-discovery/evidence"
                  element={
                    <AdminRouteGuard>
                      <AdminCustomerDiscoveryPage tab="evidence" />
                    </AdminRouteGuard>
                  }
                />

                <Route
                  path="/admin/crm"
                  element={
                    <AdminRouteGuard>
                      <AdminCrmPage tab="opportunities" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/crm/organizations"
                  element={
                    <AdminRouteGuard>
                      <AdminCrmPage tab="organizations" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/crm/contacts"
                  element={
                    <AdminRouteGuard>
                      <AdminCrmPage tab="contacts" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/crm/notes"
                  element={
                    <AdminRouteGuard>
                      <AdminCrmPage tab="notes" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/crm/opportunities"
                  element={
                    <AdminRouteGuard>
                      <AdminCrmPage tab="opportunities" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/crm/followups"
                  element={
                    <AdminRouteGuard>
                      <AdminCrmPage tab="followups" />
                    </AdminRouteGuard>
                  }
                />

                <Route
                  path="/admin/commercial"
                  element={
                    <AdminRouteGuard>
                      <AdminCommercialPages tab="overview" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/commercial/services"
                  element={
                    <AdminRouteGuard>
                      <AdminCommercialPages tab="services" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/commercial/quotations"
                  element={
                    <AdminRouteGuard>
                      <AdminCommercialPages tab="quotations" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/commercial/quotation/:quotationId"
                  element={
                    <AdminRouteGuard>
                      <AdminCommercialPages tab="quotation_detail" />
                    </AdminRouteGuard>
                  }
                />

                <Route
                  path="/admin/contact-submissions"
                  element={
                    <AdminRouteGuard>
                      <AdminContactSubmissionsPage />
                    </AdminRouteGuard>
                  }
                />

                <Route
                  path="/admin/supabase"
                  element={
                    <AdminRouteGuard>
                      <AdminSupabasePage />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/enterprise-readiness"
                  element={
                    <AdminRouteGuard>
                      <AdminEnterpriseReadinessPage section="overview" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/enterprise-readiness/security"
                  element={
                    <AdminRouteGuard>
                      <AdminEnterpriseReadinessPage section="security" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/enterprise-readiness/privacy"
                  element={
                    <AdminRouteGuard>
                      <AdminEnterpriseReadinessPage section="privacy" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/enterprise-readiness/legal"
                  element={
                    <AdminRouteGuard>
                      <AdminEnterpriseReadinessPage section="legal" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/enterprise-readiness/procurement"
                  element={
                    <AdminRouteGuard>
                      <AdminEnterpriseReadinessPage section="procurement" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/enterprise-readiness/questionnaires"
                  element={
                    <AdminRouteGuard>
                      <AdminEnterpriseReadinessPage section="questionnaires" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/enterprise-readiness/risks"
                  element={
                    <AdminRouteGuard>
                      <AdminEnterpriseReadinessPage section="risks" />
                    </AdminRouteGuard>
                  }
                />

                <Route
                  path="/admin/technical-readiness"
                  element={
                    <AdminRouteGuard>
                      <AdminTechnicalReadinessPage section="overview" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/technical-readiness/architecture"
                  element={
                    <AdminRouteGuard>
                      <AdminTechnicalReadinessPage section="architecture" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/technical-readiness/api"
                  element={
                    <AdminRouteGuard>
                      <AdminTechnicalReadinessPage section="api" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/technical-readiness/security"
                  element={
                    <AdminRouteGuard>
                      <AdminTechnicalReadinessPage section="security" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/technical-readiness/testing"
                  element={
                    <AdminRouteGuard>
                      <AdminTechnicalReadinessPage section="testing" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/technical-readiness/integrations"
                  element={
                    <AdminRouteGuard>
                      <AdminTechnicalReadinessPage section="integrations" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/technical-readiness/deployment"
                  element={
                    <AdminRouteGuard>
                      <AdminTechnicalReadinessPage section="deployment" />
                    </AdminRouteGuard>
                  }
                />

                <Route
                  path="/admin/demo-studio"
                  element={
                    <AdminRouteGuard>
                      <AdminDemoStudioPage />
                    </AdminRouteGuard>
                  }
                />

                {/* Part 5: Commercial Validation, Demonstrations, Discovery, CRM, Pricing, Readiness & Demo Studio */}
                <Route
                  path="/admin/demonstrations"
                  element={
                    <AdminRouteGuard>
                      <AdminDemonstrationsPage section="hub" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/demonstrations/projects"
                  element={
                    <AdminRouteGuard>
                      <AdminDemonstrationsPage section="projects" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/demonstrations/deliverables"
                  element={
                    <AdminRouteGuard>
                      <AdminDemonstrationsPage section="deliverables" />
                    </AdminRouteGuard>
                  }
                />

                <Route
                  path="/admin/customer-discovery"
                  element={
                    <AdminRouteGuard>
                      <AdminCustomerDiscoveryPage tab="overview" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/customer-discovery/segments"
                  element={
                    <AdminRouteGuard>
                      <AdminCustomerDiscoveryPage tab="segments" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/customer-discovery/interviews"
                  element={
                    <AdminRouteGuard>
                      <AdminCustomerDiscoveryPage tab="interviews" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/customer-discovery/evidence"
                  element={
                    <AdminRouteGuard>
                      <AdminCustomerDiscoveryPage tab="evidence" />
                    </AdminRouteGuard>
                  }
                />

                <Route
                  path="/admin/crm"
                  element={
                    <AdminRouteGuard>
                      <AdminCrmPage tab="opportunities" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/crm/organizations"
                  element={
                    <AdminRouteGuard>
                      <AdminCrmPage tab="organizations" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/crm/contacts"
                  element={
                    <AdminRouteGuard>
                      <AdminCrmPage tab="contacts" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/crm/notes"
                  element={
                    <AdminRouteGuard>
                      <AdminCrmPage tab="notes" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/crm/opportunities"
                  element={
                    <AdminRouteGuard>
                      <AdminCrmPage tab="opportunities" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/crm/followups"
                  element={
                    <AdminRouteGuard>
                      <AdminCrmPage tab="followups" />
                    </AdminRouteGuard>
                  }
                />

                <Route
                  path="/admin/commercial"
                  element={
                    <AdminRouteGuard>
                      <AdminCommercialPages tab="overview" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/commercial/services"
                  element={
                    <AdminRouteGuard>
                      <AdminCommercialPages tab="services" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/commercial/quotations"
                  element={
                    <AdminRouteGuard>
                      <AdminCommercialPages tab="quotations" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/commercial/quotation/:quotationId"
                  element={
                    <AdminRouteGuard>
                      <AdminCommercialPages tab="quotation_detail" />
                    </AdminRouteGuard>
                  }
                />

                <Route
                  path="/admin/enterprise-readiness"
                  element={
                    <AdminRouteGuard>
                      <AdminEnterpriseReadinessPage section="overview" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/enterprise-readiness/security"
                  element={
                    <AdminRouteGuard>
                      <AdminEnterpriseReadinessPage section="security" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/enterprise-readiness/privacy"
                  element={
                    <AdminRouteGuard>
                      <AdminEnterpriseReadinessPage section="privacy" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/enterprise-readiness/legal"
                  element={
                    <AdminRouteGuard>
                      <AdminEnterpriseReadinessPage section="legal" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/enterprise-readiness/procurement"
                  element={
                    <AdminRouteGuard>
                      <AdminEnterpriseReadinessPage section="procurement" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/enterprise-readiness/questionnaires"
                  element={
                    <AdminRouteGuard>
                      <AdminEnterpriseReadinessPage section="questionnaires" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/enterprise-readiness/risks"
                  element={
                    <AdminRouteGuard>
                      <AdminEnterpriseReadinessPage section="risks" />
                    </AdminRouteGuard>
                  }
                />

                <Route
                  path="/admin/technical-readiness"
                  element={
                    <AdminRouteGuard>
                      <AdminTechnicalReadinessPage section="overview" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/technical-readiness/architecture"
                  element={
                    <AdminRouteGuard>
                      <AdminTechnicalReadinessPage section="architecture" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/technical-readiness/api"
                  element={
                    <AdminRouteGuard>
                      <AdminTechnicalReadinessPage section="api" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/technical-readiness/security"
                  element={
                    <AdminRouteGuard>
                      <AdminTechnicalReadinessPage section="security" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/technical-readiness/testing"
                  element={
                    <AdminRouteGuard>
                      <AdminTechnicalReadinessPage section="testing" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/technical-readiness/integrations"
                  element={
                    <AdminRouteGuard>
                      <AdminTechnicalReadinessPage section="integrations" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/technical-readiness/deployment"
                  element={
                    <AdminRouteGuard>
                      <AdminTechnicalReadinessPage section="deployment" />
                    </AdminRouteGuard>
                  }
                />

                <Route
                  path="/admin/demo-studio"
                  element={
                    <AdminRouteGuard>
                      <AdminDemoStudioPage />
                    </AdminRouteGuard>
                  }
                />

                <Route
                  path="/admin/disputes"
                  element={
                    <AdminRouteGuard>
                      <AdminGovernancePages view="disputes" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/support"
                  element={
                    <AdminRouteGuard>
                      <AdminGovernancePages view="support" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/roles"
                  element={
                    <AdminRouteGuard>
                      <AdminGovernancePages view="roles" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/accounts"
                  element={
                    <AdminRouteGuard>
                      <AdminGovernancePages view="accounts" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/audit-logs"
                  element={
                    <AdminRouteGuard>
                      <AdminGovernancePages view="audit_logs" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/settings"
                  element={
                    <AdminRouteGuard>
                      <AdminGovernancePages view="settings" />
                    </AdminRouteGuard>
                  }
                />
                <Route
                  path="/admin/system-health"
                  element={
                    <AdminRouteGuard>
                      <AdminGovernancePages view="system_health" />
                    </AdminRouteGuard>
                  }
                />

                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </ContributorSessionProvider>
          </PlatformSessionProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
