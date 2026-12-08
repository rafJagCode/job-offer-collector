# Verification during scaffolding

Skip writing and running automated tests for now. The existing Vitest setup and bootstrap test remain available for a later phase.

For implementation changes, run `corepack pnpm run typecheck` and `corepack pnpm run lint`. For documentation and folder changes, verify the referenced paths. Record the checks actually performed under the relevant task.

Once a collector and SQLite storage are implemented, verify them with a separately approved live run. The proposed budgets are up to five unique offers per source for initial inspection and up to 50 during collector verification. Agree the page and request caps before each run. Compare a few source records with the stored offers, record missing or ambiguous fields, and keep real data out of Git. [Collection behavior](COLLECTORS.md)

## SOLID.Jobs sample

The [sample runner](../solidjobs-test.ts) uses the SOLID.Jobs collector to request up to five offers from the IT division in one API call. It saves the validated list records, including descriptions and compensation, to `data/solidjobs-sample-*.json`.

```sh
node --experimental-strip-types solidjobs-test.ts
```

## The Protocol browser preview

Run the [browser preview](../theprotocol-test.ts) from the repository root with Node.js 22.17 or later and Chrome installed. It opens one listing page, visits up to five offer detail URLs sequentially in the same Chrome window, and writes a timestamped `data/theprotocol-sample-*.json` file. Each entry contains the offer ID, canonical link, and link text. The `listingData` field contains the uniquely matched listing record when available. The `detailData` field contains the offer page's raw `__NEXT_DATA__.props.pageProps` for inspection.

The preview records an unavailable detail in `detailError` and continues to the next offer. An access challenge, denial, rate limit, or schema drift stops further navigation. The JSON file retains any data already collected.

```sh
node --experimental-strip-types theprotocol-test.ts
```

## Just Join IT browser preview

After approval for one listing navigation and up to five detail navigations, run the [browser preview](../justjoin-test.ts) from the repository root with Node.js 22.17 or later and Chrome installed. It saves the selected listing records and their JobPosting JSON-LD to a timestamped `data/justjoin-sample-*.json` file.

The preview records an unavailable detail in `detailError` and continues to the next offer. An access challenge, denial, rate limit, or schema drift stops further navigation. When fewer than five details are available, the preview saves the results gathered and exits with status 1.

```sh
node --experimental-strip-types justjoin-test.ts
```
