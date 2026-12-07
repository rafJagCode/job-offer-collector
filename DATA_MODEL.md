# Data model — approved V1 contract

Implement Zod as the source of truth; infer TypeScript types. The following is the approved logical shape, not executable code. All fields required; null means unknown scalar, [] means no structured information. Do not infer missing facts. Preserve source text and uncertainty. AI-derived fields, DB metadata, hashes and match scores belong outside this contract.

```ts
type Seniority = 'intern' | 'junior' | 'mid' | 'senior' | 'lead' | 'expert';
type WorkMode = 'remote' | 'hybrid' | 'onsite';
type WorkSchedule = 'full-time' | 'part-time' | 'flexible' | 'other';
type ContractType = 'b2b' | 'employment' | 'mandate' | 'specific-task' | 'internship' | 'other' | 'unknown';
type SalaryPeriod = 'hour' | 'day' | 'month' | 'year' | 'unknown';
type TaxBasis = 'gross' | 'net' | 'net-plus-vat' | 'unknown';
type RequirementType = 'required' | 'nice-to-have' | 'unknown';
type DescriptionCompleteness = 'full' | 'partial' | 'missing';
type JobSectionType = 'about-project' | 'responsibilities' | 'requirements' | 'nice-to-have' | 'benefits' | 'about-company' | 'offered' | 'other';
interface JobCompany { name: string; logoUrl: string | null }
interface JobLocation { city: string | null; region: string | null; countryCode: string | null }
interface SalaryRange { min: number | null; max: number | null; currency: string; period: SalaryPeriod; taxBasis: TaxBasis }
interface Compensation { contractType: ContractType; salary: SalaryRange | null }
interface SkillRequirement { name: string; requirement: RequirementType; level: string | null }
interface LanguageRequirement { name: string; level: string | null; requirement: RequirementType }
interface JobSection { type: JobSectionType; title: string | null; items: string[] }
interface JobDescription { text: string; sections: JobSection[]; completeness: DescriptionCompleteness }
interface JobOffer {
  source: string;
  externalId: string;
  externalGroupId: string | null;
  sourceUrl: string;
  title: string;
  company: JobCompany;
  categories: string[];
  seniority: Seniority[];
  workModes: WorkMode[];
  workSchedules: WorkSchedule[];
  locations: JobLocation[];
  compensations: Compensation[];
  skills: SkillRequirement[];
  languages: LanguageRequirement[];
  description: JobDescription;
  benefits: string[];
  contentLanguage: string | null;
  publishedAt: string | null;
  expiresAt: string | null;
  sourceUpdatedAt: string | null;
}
type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
type CollectionStatus = 'complete' | 'partial' | 'failed';
interface CollectionScope { type: 'full' | 'filtered' | 'manual'; filters: Record<string, JsonValue> }
interface CollectionError { externalId: string | null; stage: 'listing' | 'detail' | 'normalization'; code: string; message: string }
interface JobImport {
  schemaVersion: 1;
  source: string;
  collectedAt: string;
  collector: { name: string; version: string };
  collection: {
    startedAt: string;
    completedAt: string;
    status: CollectionStatus;
    scope: CollectionScope;
    errors: CollectionError[];
  };
  offers: JobOffer[];
}
```

## Invariants
- Nonempty source, ID, title, company name; HTTP(S) URLs only; ISO UTC dates, ISO currency/country codes; finite nonnegative salary bounds, at least one bound when salary exists, min <= max when both known.
- Identity is tuple (source, externalId), not concatenation without delimiter. Group ID is informational; no cross-source merge. Every offer source matches package source; no duplicate identity in a package.
- Unknown tax basis or salary period stays unknown. No conversion, no salary estimation. Multiple contract variants remain separate. Unattributed salary gets unknown contract type; known contracts can have null salary. FULL_TIME is not proof of employment contract.
- Keep structured skills and levels; do not infer required from proficiency level. Do not confuse content language with candidate language requirement. Preserve contradictory source claims in description and report them rather than silently reconcile.
- Plain text, preserve paragraph boundaries, strip active HTML. Sections optional via empty array. Full means full available source description, not complete employer information. Missing description has empty text; full/partial require meaningful text. Do not use generated summaries as primary content.
- Dates not supplied remain null. Do not replace publication date with collection time. Validate run timestamps in chronological order.
- One package per source. Complete means requested bounded scope completed, not whole portal. Record limit and effective filters in scope.filters (including a limit for bounded runs); partial means incomplete due to errors, failed means no usable results due to failure. Successful empty search is distinct from failure. Never infer expiry from absence.
- Validate before export; reject malformed records with sanitized errors. Proposed implementation limits for string lengths, file sizes and array counts require approval at contract task. Report any schema gaps from real samples; do not silently add fields or change V1.
