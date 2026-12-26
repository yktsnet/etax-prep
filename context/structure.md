# Structure

## Directories

| Path | Contents |
|---|---|
| `core/api.mjs` | The API itself. A web-standard `Request → Response` handler shared by local and production |
| `core/aggregate.mjs` | Apportionment, journal entry generation, account × month, lump-sum depreciation expansion, consumption tax, year-crossing accruals. Pure functions only |
| `core/tax.mjs` | Salary income deduction, income tax, resident tax, marginal rate. Pure functions only |
| `core/store-local.mjs` | Store for local development (files under `data/`) |
| `core/store-github.mjs` | Production store (GitHub Contents API) |
| `dev/server.mjs` | node:http adapter. Also serves static files |
| `functions/api/[[path]].js` | Cloudflare Pages Functions adapter |
| `config/accounts.json` | Chart of accounts (icon, default tax category, default apportionment ratio) |
| `config/tax-<年>.json` | Tax rate tables and deduction amounts. One file per year |
| `public/` | UI. `index.html` / `app.js` / `charts.js` / `icons.js` / `style.css` |
| `tests/` | Tests for the pure functions in `core/` |
| `data/` | Ledger for local runs. Not tracked by git |

## Data flow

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

## Storage format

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

## UI layout

There are five tabs: Entry (input) / Ledger (list and edit) / Business (business figures) / Tax (filing figures) / Settings (salary and deductions).

Do not show salary on Business. Salary is combined only for the tax filing, and is not mixed into the screen that shows the state of the business.
