export interface CleanedJustJoinOffer {
  externalId: string;
  url: string;
  title: string;
  company: string;
  companyLogoUrl: string | null;
  description: string;
  locations: string[];
  jobLocationType: string | null;
  employmentTypes: string[];
  baseSalary: {
    currency: string;
    value: {
      minValue: number | null;
      maxValue: number | null;
      unitText: string;
    };
  } | null;
  datePosted: string | null;
  validThrough: string | null;
}
