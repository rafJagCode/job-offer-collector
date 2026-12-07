# Source discovery

The technical observations below come from prior user-run tests and supplied samples. They are sufficient to guide initial implementation. The repository records no terms or permission confirming automated collection or local retention for any source.

## D01 access review

| Source | Decision and outstanding permission |
| --- | --- |
| SOLID.Jobs | First implementation target. The API documentation and list sample below identify the intended route. Permission for automated API collection and local retention remains unconfirmed. |
| Just Join IT | Second target, conditional on permission for automated list and detail page access. The successful page fetches below establish technical feasibility for the sampled pages. Local retention also remains unconfirmed. |
| The Protocol | Optional and blocked for live collection. Listing access was denied and HTML details were challenged. An authorized listing route and permission to retain data remain unresolved. Other sources can proceed independently. |
| No Fluff Jobs | Out of scope. |

No live run is approved. Before each run, confirm permitted access and obtain separate user approval for the bounded scope described in [TESTING.md](TESTING.md).

## SOLID.Jobs — first source
Official API documentation: https://solid.jobs/api-ofert-pracy
Candidate tested list URL: `https://solid.jobs/public-api/offers/IT?campaign=ai-job-matcher-rafjagcode&pageSize=10`.
Observed response: jobs array (10), pageIndex 0, pageSize 10, totalCount 1319, totalPages 132. Full HTML descriptions in list. Verify actual filters and pagination against official docs; pageIndex zero-based in sample. No detail request necessary for observed records.

Mapping: jobOfferKey -> externalId; url -> sourceUrl; title, company, companyLogoUrl; category/subCategory -> categories; experienceLevel -> seniority; isRemote/isHybrid -> workModes (verify semantics); contractTime -> workSchedules; locations; salary entries from/to/currency/period/employmentType -> compensations; skills name/level (requirement unknown unless explicit); languages name/level; benefits; description -> plain text; validTo -> expiresAt; updatedAt -> sourceUpdatedAt. Confirm validFrom semantics before mapping publishedAt. Do not assume tax basis from contract alone. Sample conflicts: seniority and schedule in structured fields can differ from prose.

## Just Join IT — second source
User fetch tests: list `https://justjoin.it/job-offers/all-locations` HTTP 200, ~1.61 MB; detail `https://justjoin.it/job-offer/softnet-senior-data-engineer-krakow-data` HTTP 200, ~730 KB; no challenge. `?page=1` and `?page=2` returned 50 distinct links each, zero overlap. End-of-list behavior and category filters remain unverified. Use Cheerio to parse JSON-LD, not regex or Next RSC internals. Handle multiple scripts, arrays and @graph when present; validate actual structures.

List: CollectionPage.mainEntity ItemList.itemListElement[].url. Detail: JobPosting title, description HTML, datePosted, validThrough, employmentType, baseSalary, hiringOrganization, jobLocation, applicantLocationRequirements. Use canonical offer URL slug as provisional externalId; stable ID not confirmed. Company name/logo from hiringOrganization; location from PostalAddress. Preserve geographic restrictions in description when structured contract cannot represent them; flag gap. Salary baseSalary.value minValue/maxValue/unitText and currency; do not assign shared salary to multiple contracts. FULL_TIME maps schedule, CONTRACTOR does not establish B2B without evidence. Seniority/work mode/skills may only be in prose; leave structured arrays empty when unknown. No __NEXT_DATA__ in tested pages.

## The Protocol — conditional source
HTML detail fetch returned 403 with cf-mitigated: challenge; do not bypass. Direct detail GET `https://apus-api.theprotocol.it/offers/01000000-a71c-250c-5ff9-08df3f2bbdfa` returned 200 JSON (14742 characters). Direct full response not yet captured; preview shows jsonSections is a JSON-encoded string, unlike earlier embedded data. Capture permitted full response before finalizing DTO.

Listing endpoint `https://apus-api.theprotocol.it/offers/_search?pageNumber=1&orderby.field=Relevance&pageSize=50`: GET 400; POST without session 401. Browser request uses POST JSON filters and CSRF header. GET /csrf-token returned 200 empty body with antiforgery and XSRF cookies. This is not proof of authorized external listing access. Do not replay credentials or circumvent restrictions; seek documented/authorized access, otherwise mark source blocked. Do not require this source for project completion.

Observed listing fields: page.number/size/count, offersCount, offers[].id/groupId/title/employer/offerUrlName/aboutProject/workplace/positionLevels/typesOfContracts/technologies/workModes/publicationDateUtc. 50 rows, 32 with project fragments; list alone is not full description. Observed filters include typesOfContractIds, positionLevelIds, cities, workModeCodes, onlyWithProjectDescription, expectedTechnologies, niceToHaveTechnologies, excludedTechnologies, regionsOfWorld, keywords, specializationsCodes, isSupportingUkraine, fromExternalLocations. Do not confuse excluded and expected technologies.

Embedded detail sample: id/groupId/offerUrl/language; attributes.title.value, employer.name, workplaces, employment.positionLevelIds/workScheduleIds/detailedWorkModes/typesOfContracts; specializations; publicationDetails.dateOfInitialPublicationUtc/lastPublishedUtc/archivizationDateUtc; logo.uri; technologies.expected/optional/os; textSections with type/plainText/elements. Confirm against direct API, do not assume same shape. Prefer original textSections if present; jsonSections may need second parse; never use summaryAi as primary description. Dictionary sample: contract IDs 0 employment, 1 specific-task, 2 mandate, 3 b2b, 4 replacement, 5 agency, 6 temporary, 7 internship; map unsupported known variants to other. Work modes home-office/hybrid/full-office. Offer language is not candidate language requirement.
