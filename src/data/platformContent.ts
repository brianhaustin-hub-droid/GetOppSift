export interface CapabilityItem {
  id: string;
  title: string;
  description: string;
  iconName:
    | 'Layers'
    | 'CheckSquare'
    | 'MessageSquare'
    | 'Sparkles'
    | 'FlaskConical'
    | 'Code2'
    | 'Sigma'
    | 'Briefcase'
    | 'Languages'
    | 'Database'
    | 'ShieldCheck'
    | 'UserCheck';
}

export const PLATFORM_CAPABILITIES: CapabilityItem[] = [
  {
    id: 'data-annotation',
    title: 'Data Annotation',
    description:
      'Structured labeling across text, code, audio, and multimodal datasets following clear project schemas.',
    iconName: 'Layers',
  },
  {
    id: 'ai-response-evaluation',
    title: 'AI Response Evaluation',
    description:
      'Side-by-side grading of model outputs for factual accuracy, instruction following, and reasoning quality.',
    iconName: 'CheckSquare',
  },
  {
    id: 'human-feedback',
    title: 'Human Feedback',
    description:
      'Preference ranking, rubric-scored critiques, and alignment feedback designed for reinforcement workflows.',
    iconName: 'MessageSquare',
  },
  {
    id: 'prompt-evaluation',
    title: 'Prompt Evaluation',
    description:
      'Authoring and stress-testing complex prompts to surface edge cases, ambiguity, and failure modes.',
    iconName: 'Sparkles',
  },
  {
    id: 'ai-model-testing',
    title: 'AI Model Testing',
    description:
      'Structured adversarial and capability testing across safety, policy adherence, and multi-turn consistency.',
    iconName: 'FlaskConical',
  },
  {
    id: 'coding-evaluation',
    title: 'Coding Evaluation',
    description:
      'Review, debugging, and benchmark verification of software engineering outputs across production languages.',
    iconName: 'Code2',
  },
  {
    id: 'mathematics-stem',
    title: 'Mathematics and STEM Expertise',
    description:
      'Step-by-step verification of proofs, quantitative reasoning, physics, chemistry, and engineering problems.',
    iconName: 'Sigma',
  },
  {
    id: 'financial-professional',
    title: 'Financial and Professional Expertise',
    description:
      'Domain-grounded evaluation from analysts, legal specialists, healthcare educators, and business practitioners.',
    iconName: 'Briefcase',
  },
  {
    id: 'multilingual-evaluation',
    title: 'Multilingual Evaluation',
    description:
      'Native-level assessment of nuance, localization, translation fidelity, and cultural context across regions.',
    iconName: 'Languages',
  },
  {
    id: 'data-collection',
    title: 'Data Collection',
    description:
      'Consent-first, guideline-driven creation of original domain datasets tailored to model training needs.',
    iconName: 'Database',
  },
  {
    id: 'quality-assurance',
    title: 'Quality Assurance',
    description:
      'Multi-stage peer calibration, consensus checks, and audit trails to maintain consistent dataset standards.',
    iconName: 'ShieldCheck',
  },
  {
    id: 'specialist-human-review',
    title: 'Specialist Human Review',
    description:
      'Escalated expert adjudication for nuanced tasks where automated checks or generalists are insufficient.',
    iconName: 'UserCheck',
  },
];

export const CONTRIBUTOR_JOURNEY_STEPS: string[] = [
  'Create an account.',
  'Complete your professional profile.',
  'Verify your identity.',
  'Select your expertise.',
  'Complete relevant assessments.',
  'Qualify for suitable projects.',
  'Review project instructions and rates.',
  'Complete approved tasks.',
  'Track working time where applicable.',
  'Receive approved compensation.',
];

export const COMPANY_JOURNEY_STEPS: string[] = [
  'Register an organization.',
  'Complete business information.',
  'Submit a project brief.',
  'Define data and expertise requirements.',
  'Select project workflow and quality requirements.',
  'Review suitable contributors or request matching.',
  'Launch the project.',
  'Monitor progress.',
  'Review and approve deliverables.',
  'Manage invoices and project records.',
];

export const QUALITY_AND_TRUST_PILLARS = [
  {
    title: 'Skill-based contributor matching',
    description:
      'Projects are aligned with verified domain backgrounds, languages, and demonstrated evaluation competencies.',
  },
  {
    title: 'Structured assessments',
    description:
      'Purpose-built qualification evaluations measure comprehension of rubrics before contributors enter live workflows.',
  },
  {
    title: 'Identity verification',
    description:
      'Dedicated third-party identity verification workflows help protect account integrity without exposing documents on public client storage.',
  },
  {
    title: 'Project-specific qualification',
    description:
      'Organizations can require targeted calibration or domain guidelines before task allocation begins.',
  },
  {
    title: 'Clear task instructions',
    description:
      'Every project workflow is structured around explicit scoring criteria, edge-case guidance, and review standards.',
  },
  {
    title: 'Transparent compensation terms',
    description:
      'Hourly and per-task compensation models, currencies, and approval criteria are disclosed prior to project acceptance.',
  },
  {
    title: 'Quality review workflows',
    description:
      'Deliverables pass through structured review and revision checkpoints rather than unverified submission pipelines.',
  },
  {
    title: 'Secure account management',
    description:
      'Role-separated authentication, verified email gates, and least-privilege access controls protect account boundaries.',
  },
  {
    title: 'Contributor privacy',
    description:
      'No hidden webcam, microphone, or background screen capture—time tracking remains visible and contributor-controlled.',
  },
  {
    title: 'Company project controls',
    description:
      'Organization workspaces separate dataset briefs, contributor eligibility rules, deliverable approvals, and billing records.',
  },
];

export interface FaqEntry {
  question: string;
  answer: string;
}

export const CONTRIBUTOR_FAQS: FaqEntry[] = [
  {
    question: 'What is OppSift?',
    answer:
      'OppSift is a global AI training and human intelligence platform that connects organizations developing artificial intelligence with qualified people for data annotation, model evaluation, coding review, STEM verification, and domain feedback.',
  },
  {
    question: 'How do I join?',
    answer:
      'Select Get Started or Become a Contributor, choose a contributor account, and register using Google or your email address. After confirming your email, you will complete profile, verification, and assessment steps as platform workflows become available.',
  },
  {
    question: 'Can I work remotely?',
    answer:
      'Many AI training workflows on OppSift are designed for remote completion, though specific projects may have country eligibility, language, timezone, or legal residency requirements clearly listed on each opportunity.',
  },
  {
    question: 'What kinds of AI training work are available?',
    answer:
      'Categories include data annotation, AI response evaluation, human preference feedback, prompt authoring and testing, software engineering evaluation, mathematics and STEM verification, financial and professional domain review, and multilingual evaluation. Live availability depends on active published projects.',
  },
  {
    question: 'Do I need previous AI experience?',
    answer:
      'Prior AI training experience is not always required. Strong analytical judgment, careful attention to written guidelines, and subject-matter mastery in fields such as coding, languages, mathematics, or finance are evaluated through structured assessments.',
  },
  {
    question: 'How do assessments work?',
    answer:
      'Assessments are purpose-built evaluations covering general reasoning or domain-specific rubrics. Passing an assessment demonstrates readiness for relevant project categories, though qualification does not guarantee automatic or continuous project placement.',
  },
  {
    question: 'How does identity verification work?',
    answer:
      'Identity verification runs on OppSift\'s own first-party verification workflow using government-issued identification and country-specific document rules. No external provider session is opened. Photos are never written to browser local or session storage; where secure evidence upload is enabled, evidence is encrypted in private server-side storage and can be deleted from the Identity Data Centre.',
  },
  {
    question: 'How is working time recorded?',
    answer:
      'For hourly projects, contributors explicitly start, pause, resume, and end visible task sessions. OppSift does not use hidden webcam, microphone, or silent screen recording. Session records are auditable and reviewed before approval.',
  },
  {
    question: 'How is compensation calculated?',
    answer:
      'Compensation terms are disclosed before you accept any project. Hourly assignments are calculated from authorized and approved active working time; task-based assignments are calculated from accepted deliverables at the agreed task rate.',
  },
  {
    question: 'Can I access opportunities before registering?',
    answer:
      'Yes. The public Opportunities Directory and individual opportunity detail pages are open to browse, search, and filter without creating an account. Authentication is only required when you apply or enter restricted contributor workflows.',
  },
];

export const COMPANY_FAQS: FaqEntry[] = [
  {
    question: 'How can my organization get started?',
    answer:
      'Choose Get Started and select the company registration path, or reach out through our Contact page to discuss project requirements, dataset scope, and onboarding timelines.',
  },
  {
    question: 'What types of AI training projects can we submit?',
    answer:
      'Organizations can commission response evaluation, RLHF preference ranking, prompt stress-testing, coding benchmarks, STEM reasoning verification, multilingual localization review, structured data annotation, and specialist human review.',
  },
  {
    question: 'How are contributors matched?',
    answer:
      'Contributors are matched based on verified identity status, country eligibility, language proficiency, declared domain expertise, and performance on structured general and domain-specific assessments.',
  },
  {
    question: 'Can we request specialist expertise?',
    answer:
      'Yes. Projects can specify experience levels, academic or professional qualifications, programming languages, or regional language requirements so only qualified contributors can access the workflow.',
  },
  {
    question: 'How is quality reviewed?',
    answer:
      'OppSift supports project-specific calibration instructions, multi-stage quality assurance checkpoints, revision requests, and structured deliverable approval before final sign-off.',
  },
  {
    question: 'How do project payments work?',
    answer:
      'Compensation models (hourly or task-based), approved budgets, and milestone approvals are tracked per project, with transparent invoices and auditable organization project records.',
  },
];
