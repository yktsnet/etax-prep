[🇬🇧 English](README.md) | [🇯🇵 日本語](README.ja.md)

# etax-prep

[![CI](https://github.com/yktsnet/etax-prep/actions/workflows/ci.yml/badge.svg)](https://github.com/yktsnet/etax-prep/actions/workflows/ci.yml)

Bookkeeping for a salaried worker's side business. This web app prepares a Japanese blue-return tax filing (¥650k deduction, e-Tax) from **nothing but an amount and an account** per entry. Behind the scenes it derives the double-entry books, apportions household expenses, and combines the result with salary income, producing figures ready to copy onto the return.

## Screenshots

Run `node dev/server.mjs` to see the same screens locally, with the bundled dummy data.

| Entry | Ledger |
|---|---|
| ![Entry screen](docs/screenshots/entry.png) | ![Ledger screen](docs/screenshots/ledger.png) |
| Type an amount, tap an account, submit. Date, counterparty, and apportionment are prefilled; open them only when needed. Attach receipts on the spot by pasting or picking a file | Transactions grouped by month; each row shows the apportionment ratio and whether there is a receipt. Voided transactions stay, struck through: dropped from the totals but never deleted |

| Business | Tax |
|---|---|
| ![Business screen](docs/screenshots/business.png) | ![Tax screen](docs/screenshots/tax.png) |
| Revenue, expenses, and business income, with a monthly trend and a per-account breakdown. Business figures only, with no salary mixed in | One chain of arithmetic from combined business and salary income through taxable income, income tax, resident tax, and the expected refund. Year-end adjustments pick up receivables and payables that straddle the year |

## Assumptions

Three things are fixed. A general-purpose accounting SaaS has to serve every kind of user, so it asks about them on every entry. For a single person, most of the answers are settled in advance.

- **There is also salary income.** A business loss is offset against it, and what ¥1 of expense saves depends on the marginal rate on the combined total
- **No separate business account.** Every expense is paid out of pocket, so the credit side is fixed to owner's capital
- **Home costs are partly apportioned to the business.** Default ratios per account are applied automatically

## Overview

What stalls bookkeeping is not the volume of records but **the number of decisions each entry demands**. Debit and credit, the tax rate category, the apportionment ratio, whether it counts as a fixed asset: deciding all of that right after paying is not realistic, and whatever gets put off turns into a month-end or year-end memory exercise.

Existing tools already handle the later stages (closing, statements, entering figures into e-Tax) well enough. Japanese tax-filing OSS includes bookkeeping systems with blue-return statements and journals, a local-first PWA journal, and an AI-agent plugin. All of them concentrate on the back end, and **none is designed for recording daily expenses in as few taps as possible**. The apps that *are* quick to enter things into are household budget apps, which have no chart of accounts.

Only someone building their own tool can fix the assumptions to one person. So this project builds only the entry side and defers every decision that can wait.

| Decided at entry time | Deferred |
|---|---|
| Amount | The credit side (fixed to owner's capital, since no separate business account exists) |
| Account | Apportionment ratio (per-account default applied automatically, overridable later) |
| | Tax rate category (likewise; the consumption tax method is chosen at year end) |
| | Classification (when unsure, file under miscellaneous and reassign in bulk later) |

So a routine entry takes effectively two actions: **type the amount, tap the account, submit**. From this single-entry input, the app mechanically generates the double-entry books and balance sheet that the ¥650k deduction requires.

The return needs more than business income. Because a business loss is offset against salary, the business books alone don't give the figures for the return, so the app combines them with salary and computes taxable income, income tax, and resident tax.

That combination is for the return, not for judging how the business is doing. The `Business` tab shows only the business's own figures and never mixes in salary; the combined figures are on the `Tax` tab.

## Architecture

```mermaid
flowchart TB
  UI["🖥️ public/<br/>Browser (dark only, no build step)"]

  subgraph handler["core/api.mjs — single Request → Response handler"]
    AGG["🧮 core/aggregate.mjs<br/>apportionment, journals, depreciation, consumption tax"]
    TAX["💴 core/tax.mjs<br/>salary deduction, income tax, resident tax"]
  end

  DEV["💻 dev/server.mjs<br/>node:http adapter"]
  FN["☁️ functions/api/<br/>Pages Functions adapter"]
  LOCAL["📁 LocalStore<br/>files under data/"]
  GH[("🗄️ GitHub repository<br/>entries/*.jsonl + receipts/")]

  UI --> DEV --> handler
  UI --> FN --> handler
  handler --> LOCAL
  handler --> GH
```

There are two runtimes (local node:http and Cloudflare Pages Functions), but **there is only one copy of the business logic**. Each is a thin adapter that calls one standard `Request → Response` handler, and they differ only in the storage backend. Set `STORE=github` to exercise the production path from your machine.

The source of truth is a GitHub repository: one transaction per JSONL line, one file per receipt. **A single clone brings the complete ledger and all supporting documents to your machine.**

[CLAUDE.md](CLAUDE.md) covers the storage format, transaction fields, and coding conventions.

## Design decisions

The full record is in [docs/design-decisions.md](docs/design-decisions.md). Four decisions matter most.

**Accept single-entry input, convert to double-entry.** The ¥650k deduction requires proper bookkeeping, but asking for debit and credit on every entry defeats the goal of minimum effort. Since no separate business account exists, every expense is paid from personal funds, so the credit side can be fixed to owner's capital. That meets the legal requirement while keeping entry light.

**Cash basis during the year, accrual only at year end.** The ¥650k deduction requires accrual accounting and can't be combined with the cash-basis special provision (which caps the deduction at ¥100k). During the year you enter one line on the payment or receipt date; in December you pick up only the receivables and payables that straddle the year end. The result is the same.

**Do not digitize paper; handle only electronic transaction data.** Since January 2024, electronic transaction data must be preserved electronically, while receipts handed over on paper may simply be kept as paper originals. Scanner preservation is optional, and photographing receipts without meeting its requirements doesn't let you discard the originals; you just end up managing both. **The app draws its line where the regulation draws it.**

**Never destroy a record.** Japan's Electronic Books Preservation Act requires a trail of corrections and deletions. Voiding a transaction sets a flag and detaching a receipt records it in a separate field; neither removes a line or a file. With the git history, each change is recorded twice.

## Tech stack

| Technology | Role | Why this one |
|---|---|---|
| Plain ESM JavaScript | Everything | Aggregation is the point of the app, and figures must update as soon as an entry is in. A static site generator that aggregates at build time would force a redeploy per entry. No build step and no npm dependencies. |
| Cloudflare Pages + Functions | Hosting | Usable from a phone with no server to maintain. The same setup is already in production on a sibling project. |
| GitHub Contents API | Storage | Git history satisfies the tamper-evidence requirement as is. Unlike with a database, a complete copy always remains locally. |
| Cloudflare Access | Authentication | The app implements no authentication and assumes that only requests that passed Access reach it. |
| JSONL | Ledger format | Trivial to append, splits cleanly per month, and produces readable git diffs. |
| Lucide | Icons | Only the icons in use are inlined as SVG, so nothing is loaded from a CDN. Emoji would not look like a finished product. |
| Node's built-in test runner | Testing | Runs with no added dependencies, `Request`/`Response` included. |

## Quick start

```bash
node dev/server.mjs        # → http://localhost:8099
node --test 'tests/*.test.mjs'
```

Node 24 or later. No dependency installation and no build. Data is stored under `data/` (not tracked by git).

To exercise GitHub-backed storage locally, set the keys from `.env.example` as environment variables and run `STORE=github node dev/server.mjs`.

## Scope

**In scope**

- Recording expenses and revenue, editing and voiding after the fact, attaching receipts (screenshots)
- Household-expense apportionment, lump-sum depreciation over three years, the small-amount exemption (under ¥300k)
- Account-by-month aggregation, expense breakdown, year-end adjustment for receivables and payables that straddle the year
- Estimating taxable income, income tax, resident tax, and the marginal rate after merging with salary income
- Comparing the three consumption tax methods (exempt, 20% special provision, standard)

**Out of scope**

- Electronic filing or automated data entry into e-Tax. You copy the figures by hand into the National Tax Agency's filing site; the app stops at figures ready to copy.
- Digitizing paper receipts. Originals are kept in an envelope.
- Depreciation of assets over ¥300k (useful-life-based schedules)
- CSV import of bank or credit card statements, OCR of receipt photos
- Multiple businesses or multiple users

## Guarantees

Contract-level guarantees and the tests backing them are collected in [docs/guarantees.md](docs/guarantees.md), which is generated from the `Guarantee:` comments right before the tests. Behavior not listed there is not promised.

Tax rates and deduction amounts live in `config/tax-<year>.json`, and the calculation code knows nothing about the year. **The bundled values are for Osaka City and tax year 2026, and are not guaranteed to track annual tax reform.** Verify them against the National Tax Agency's primary sources before each filing. Every figure produced is an estimate and is not a guarantee that a return is correct.

The per-capita levy of resident tax differs between municipalities. See [docs/localization.md](docs/localization.md) for how to adapt the config to your own municipality and tax year.

## Deploy

Cloudflare Pages picks up pushes to main and builds and serves them. GitHub Actions only runs tests and has no deploy job.

On the Cloudflare side, you configure the build output directory (`public`) and the environment variables for writing to the ledger repository (see `.env.example` for the keys). Cloudflare Access sits in front, restricted to Google sign-in.

For an example script that builds this setup from scratch, see [cf_setup.py](https://github.com/yktsnet/codeview/blob/main/codeview/cf_setup.py) in codeview. It runs everything through the REST API, from creating the Pages project to the Access policy. `functions/_middleware.js` blocks `<project>.pages.dev`.

## License

MIT
