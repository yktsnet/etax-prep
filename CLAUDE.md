@~/.claude/CLAUDE.md

# etax-prep

A personal web app for preparing a Japanese tax return (確定申告; blue return (青色申告) with the ¥650,000 deduction, e-Tax). It minimizes the effort of daily expense entry and produces the totals needed at filing time. Typing into e-Tax itself is done by hand.

The phase concept does not apply (because this is not under `~/github-public/`). The advisor may implement directly in open chat. The repo is to be made Public once ready for publication.

## Commands

```bash
node dev/server.mjs          # start locally → http://localhost:8099 (stores to local data/)
STORE=github node dev/server.mjs   # verify via the same path as production (GitHub repository)
node --test 'tests/*.test.mjs'     # tests
```

There is no build step and no dependency packages (Lucide icons are already bundled in `public/icons.js`).

## 検証手段

Always pass `node --test 'tests/*.test.mjs'` before a PR. Aggregation and tax calculation live in `core/` as pure functions, and these are what the tests cover.

Check the UI by eye. It is dark-only, so light mode needs no check.

## Architecture

The API is a single web-standard `Request → Response` handler (`core/api.mjs`); local node:http (`dev/server.mjs`) and Cloudflare Pages Functions (`functions/api/[[path]].js`) are thin adapters that call it. **Never write business logic twice.**

The store is swappable: `LocalStore` (files) and `GitHubStore` (GitHub Contents API) implement the same interface. In production the GitHub repository is the source of truth, and the git history doubles as the record of corrections and deletions required by the Electronic Books Preservation Act (電子帳簿保存法).

Full design decisions: [docs/design-decisions.md](docs/design-decisions.md). Guarantees fixed by tests: [docs/guarantees.md](docs/guarantees.md).

### Data flow

```
Entry (browser)
  → POST /api/entries
  → core/api.mjs        fill defaults, validate
  → Store               append to entries/YYYY-MM.jsonl
                        receipts to receipts/<id>/<file>

Display
  → GET /api/dashboard?year=YYYY
  → Store.listEntries()
  → core/aggregate.mjs  effectiveEntries expands into "amounts booked in that year"
                        (lump-sum depreciation is split evenly over 3 years)
  → core/tax.mjs        combine with salary and compute tax
  → JSON
```

### Storage format

```
<LEDGER_ROOT>/
  entries/YYYY-MM.jsonl     one transaction per line. One file per month
  receipts/<entryId>/*.webp  electronic transaction data (screenshots)
  settings.json              salary history, income deductions, withholding tax amount
```

Main transaction fields:

| Key | Meaning |
|---|---|
| `kind` | `expense` / `revenue` |
| `date` | Booking date. Cash basis (receipt / payment date) during the year |
| `account` | Account code (`config/accounts.json`) |
| `amount` | Face amount, tax included |
| `ratio` | Household apportionment ratio (家事按分). Aggregation uses `amount × ratio` |
| `vat` | Tax category `10` / `8` / `gai` |
| `assetKind` | `lump` (lump-sum depreciation, 一括償却) / `small` (small-amount exemption, 少額特例) / `null` |
| `accrual` | `receivable` (未収) / `payable` (未払) / `null` |
| `void` | Void flag. Excluded from aggregation but the line remains |
| `receipts` | Paths of linked receipts |
| `detachedReceipts` | Paths of detached receipts. The files themselves remain |

### UI layout

There are five tabs: Entry (input) / Ledger (list and edit) / Business (business figures) / Tax (filing figures) / Settings (salary and deductions).

Do not show salary on Business. Salary is combined only for the tax filing, and is not mixed into the screen that shows the state of the business.

## Conventions

### Do not add dependencies

No build step and no npm dependencies. The browser and Node read plain ESM as is. Only the needed Lucide icons are bundled as SVG in `public/icons.js`; nothing goes out to a CDN.

Before adding a new library, first consider whether you can do without it. At this scale you usually can.

### Keep business logic independent of the runtime

`core/` depends on neither Node nor Workers. Only `store-local.mjs` and `dev/server.mjs` touch the file system or process environment.

When adding a new API, write it in `core/api.mjs`. Do not write it in `dev/server.mjs` or `functions/`.

### Keep aggregation pure

Functions in `core/aggregate.mjs` and `core/tax.mjs` only return output from input; they neither fetch nor save. This property is what makes them testable.

### Put year-dependent numbers in config

Tax rates, deduction amounts, and caps go in `config/tax-<年>.json`; calculation code knows nothing about years. Amount thresholds (100,000, 300,000, etc.) likewise move into config where they can.

### Never erase records

Voiding is expressed by the `void` flag, and detaching a receipt by moving it to `detachedReceipts`. Do not write code that deletes lines or files, because the Electronic Books Preservation Act (電子帳簿保存法) requires a history of corrections and deletions.

### UI

- Dark-only. Do not write `prefers-color-scheme` branches
- Only charts carry color. UI chrome stays achromatic plus one subdued accent color
- Chart colors follow the validated palette of the `dataviz` skill. When adding a color, run `validate_palette.js`
- Icons are Lucide. No emoji in the UI
- Always reference CSS colors through `:root` tokens. No raw hex in rules

### Naming

- Keys of stored data are English; strings shown in the UI are Japanese
- Account names use the names on the financial statement (決算書) as is. No rewording of your own

## Guarantees

What the pure functions in `core/` (aggregation and tax calculation) and the responses of the HTTP API and the storage backend promise is written as `// Guarantee: <one English sentence>` right before the test that holds it. The UI (`public/`), its appearance and interactions, and anything checked by hand are not guarantees.

- Before adding, changing or removing a guarantee, put the English sentence and its Japanese translation in the issue's 保証 section and get the user's approval
- After editing the comments, regenerate `docs/guarantees.md` with `python3 .claude/scripts/guarantees.py list --write`. Do not edit it by hand
- Before committing, run `python3 .claude/scripts/guarantees.py changed` and ask the user about any existing guarantee it reports that was not approved

## Cautions when changing things

- No authentication of its own. It assumes only requests that passed Cloudflare Access (Google login only) arrive
