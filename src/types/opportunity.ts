export type CompensationModel = 'hourly' | 'task_based';

export type ExperienceLevel = 'entry' | 'intermediate' | 'senior' | 'specialist';

export type PublicationStatus = 'draft' | 'pending_approval' | 'published' | 'archived';

export interface Opportunity {
  id: string;
  title: string;
  slug: string;
  category: string;
  expertiseAreas: string[];
  description: string;
  responsibilities: string[];
  requiredSkills: string[];
  qualifications: string[];
  experienceLevel: ExperienceLevel;
  eligibleCountries: string[];
  isRemote: boolean;
  compensationMin: number | null;
  compensationMax: number | null;
  currency: string;
  compensationModel: CompensationModel;
  projectDuration: string | null;
  timeCommitment: string | null;
  applicationRequirements: string[];
  assessmentRequirements: string[];
  publicationStatus: PublicationStatus;
  publishedAt: string;
  updatedAt: string;
}

export interface OpportunityFilterState {
  search: string;
  category: string;
  expertise: string;
  remoteOnly: boolean;
  country: string;
  compensationModel: '' | CompensationModel;
  experienceLevel: '' | ExperienceLevel;
  minPay: string;
  maxPay: string;
  page: number;
  pageSize: number;
}

export interface PaginatedOpportunitiesResponse {
  items: Opportunity[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  availableCategories: string[];
  availableExpertise: string[];
  availableCountries: string[];
}
