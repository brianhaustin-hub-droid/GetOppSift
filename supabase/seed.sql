-- OppSift development seed data
-- SYNTHETIC DEVELOPMENT FIXTURES ONLY — DO NOT APPLY TO PRODUCTION.
-- No auth users, real people, real companies, or real financial transactions
-- are created here. Every fixture is clearly marked as synthetic.

insert into public.platform_settings (
  id,
  platform_name,
  operating_entity,
  supported_currencies,
  supported_country_count,
  default_sampling_rate_percent,
  enforce_two_person_review_for_escalations,
  preview_registration_enabled_in_dev
)
values (
  'global',
  'OppSift',
  'Orvantis Group LLC',
  array['USD', 'EUR', 'GBP', 'CAD', 'AUD'],
  140,
  25,
  true,
  true
)
on conflict (id) do nothing;

-- Synthetic demonstration organization (not a real customer).
insert into public.organizations (
  id,
  name,
  legal_entity_name,
  industry,
  country,
  timezone,
  billing_currency,
  verification_status,
  onboarding_completed,
  onboarding_step,
  security_notes,
  is_synthetic
)
values (
  '00000000-0000-4000-8000-000000000001',
  'SYNTHETIC DEMO — Sample AI Lab (Not a Real Company)',
  'SYNTHETIC DEMO ENTITY',
  'Development Fixture',
  'United States',
  'UTC',
  'USD',
  'unverified',
  false,
  1,
  'Synthetic development fixture. Contains no real customer data.',
  true
)
on conflict (id) do nothing;

-- Synthetic demonstration managed pilot (mirrors the in-memory demo record).
insert into public.managed_pilots (
  id,
  is_synthetic_demo,
  banner_label,
  title,
  client_organization,
  primary_contact,
  use_case_category,
  modality,
  domain_expertise,
  target_task_count,
  completed_task_count,
  qa_mode,
  sampling_rate_pct,
  reviewer_agreement_pct,
  revision_count,
  pricing_model,
  estimated_value_usd,
  direct_cost_budget_usd,
  stage_index,
  deliverable_format,
  closeout_summary
)
values (
  '00000000-0000-4000-8000-000000000101',
  true,
  'OPPSIFT DEMONSTRATION PROJECT — NOT A REAL CUSTOMER ENGAGEMENT',
  'SYNTHETIC DEMO — Human Evaluation of AI-Generated Financial Responses',
  'Synthetic Financial AI Lab (Demonstration Account)',
  'Synthetic Demo Contact',
  'Financial & Business Reasoning Evaluation',
  'Finance / Business',
  array['Corporate Financial Analysis', 'Risk Rubric Evaluation'],
  250,
  250,
  'consensus_review',
  100,
  92.4,
  6,
  'fixed_pilot',
  0,
  0,
  11,
  'JSONL + QA Summary',
  'Synthetic closeout walkthrough. Synthetic data only.'
)
on conflict (id) do nothing;
