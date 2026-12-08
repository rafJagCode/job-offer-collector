# Source discovery

The technical observations below come from prior user-run tests and supplied samples. The user instructs the project to assume permission to collect, retain locally, and use offers for personal verification. The repository contains no independent verification of provider terms.

## D01 access review

| Source        | Decision and access evidence                                                                          |
| ------------- | ----------------------------------------------------------------------------------------------------- |
| SOLID.Jobs    | First implementation target. The API documentation and list sample below identify the intended route. |
| The Protocol  | Can be scraped using playwright.                                                                      |
| Just Join IT  | Third sampling target. The sampled list and detail pages were accessible.                             |
| No Fluff Jobs | Out of scope.                                                                                         |

No live run is approved. Before each run, confirm permitted access and obtain separate user approval for the bounded scope described in [TESTING.md](TESTING.md).

## SOLID.Jobs — first source

Official API documentation: https://solid.jobs/api-ofert-pracy
Candidate tested list URL: `https://solid.jobs/public-api/offers/IT?campaign=ai-job-matcher-rafjagcode&pageSize=10`.
Observed response: jobs array (10), pageIndex 0, pageSize 10, totalCount 1319, totalPages 132. Full HTML descriptions in list. Verify actual filters and pagination against official docs; pageIndex zero-based in sample. No detail request necessary for observed records.

Mapping: jobOfferKey -> externalId; url -> sourceUrl; title, company, companyLogoUrl; category/subCategory -> categories; experienceLevel -> seniority; isRemote/isHybrid -> workModes (verify semantics); contractTime -> workSchedules; locations; salary entries from/to/currency/period/employmentType -> compensations; skills name/level (requirement unknown unless explicit); languages name/level; benefits; description -> plain text; validTo -> expiresAt; updatedAt -> sourceUpdatedAt. Confirm validFrom semantics before mapping publishedAt. Do not assume tax basis from contract alone. Sample conflicts: seniority and schedule in structured fields can differ from prose.

## Just Join IT

## The Protocol
