[🇬🇧 English](design-decisions.md) | [🇯🇵 日本語](design-decisions.ja.md)

# Design decisions

The full record of technology choices and design decisions for etax-prep. The README's Design decisions and Tech stack sections summarize it.

## Building it rather than adopting an existing OSS project

Japanese tax-filing OSS falls into three families: bookkeeping systems with blue-return statements and journals, a local-first PWA journal, and an AI-agent plugin. All concentrate on the back end (closing, statements, e-Tax), and none is designed for entering daily expenses with minimum effort. The apps where entry is quick are household budget apps, which have no chart of accounts.

What was missing was the entry side. Entering figures into e-Tax by hand is already routine and not a burden. Adopting an existing project would only duplicate the back end without making entry any easier.

## Accepting single-entry input and converting to double-entry

The ¥650k blue-return deduction requires proper bookkeeping, hence a balance sheet. Asking for debit and credit on every entry, however, defeats the goal of minimum effort.

Because no separate business account or card exists, every expense is paid from personal funds and the credit side can be fixed to owner's capital. So input needs only the debit account, and journal entries can be generated fully automatically. This meets the double-entry requirement while keeping entry light.

The design leaves room to enable a payment-method field from `config` if a separate business account is opened later.

## Holding amounts tax-inclusive and assigning tax categories automatically

The consumption tax method (exempt, 20% special provision, standard) is undecided and will be chosen at year end. As long as the standard method remains possible, expenses need a tax category too.

Asking for the rate on every entry would make input heavy, so it is assigned automatically from a per-account default. The default is almost always right, so it adds no effort, and any method can be computed later. Tax-exclusive accounting is not used: committing to it while exemption is still possible would leave the data needlessly complex once exemption is confirmed.

## Cash basis during the year, accrual only at year end

We want to book revenue on the date it is received. The ¥650k deduction, however, requires accrual accounting, and the cash-basis special provision only allows a ¥100k deduction, so the two cannot be combined.

So during the year you enter one line on the receipt date, and at the end of December you pick up only the receivables and payables that straddle the year end. The result matches accrual accounting, and daily entry stays as light as on the cash basis.

## Not digitizing paper; handling only electronic transaction data

Since January 2024, electronic transaction data (credit card statement screenshots, web receipts, PDFs attached to email) must be preserved electronically, whereas a receipt handed over on paper may simply be kept as a paper original. Scanner preservation is an optional scheme, and adopting it brings requirements for resolution, timestamps or an equivalent, and a history of corrections and deletions.

If you photograph receipts without meeting those requirements, you still can't discard the originals and end up managing both, so paper stays in an envelope, outside the app. The app handles only electronic transaction data: it draws its line where the regulation draws it.

## Not deleting transactions physically

Japan's Electronic Books Preservation Act requires that a trail of corrections and deletions remain. Removing a line makes it disappear from aggregation but leaves no record in the ledger of what was changed and how.

So voiding only sets a flag that excludes the transaction from aggregation. With the git history, each change is recorded twice. Receipts are treated the same way: detaching one from a transaction leaves the file in place. Having attached something by mistake is not a reason to delete it.

A sibling project never implemented editing on the web, because there was little need for it, not because it was technically hard. Here, typos need correcting all the time, so editing is part of the MVP. It uses read-modify-write through the GitHub API (a PUT with the sha that was read); with a single user, conflicts are rare, and a rejection on sha mismatch is resolved by re-fetching and retrying.

## Holding the ledger of record in a GitHub repository rather than a database

The ledger only ever grows by appending, and voiding sets a flag rather than removing a row. There is a single writer, and reads amount to aggregating every entry for a given year. With no concurrent updates to reconcile and no index to maintain, reading the per-month JSONL files and aggregating them through pure functions is enough.

Commit history as it stands provides the trail of corrections and deletions that the Electronic Books Preservation Act requires. With a database, we would have to design and operate that trail ourselves. Git already does what the preservation requirement asks, so a database would add code, not capability.

Storage is delegated to GitHub, but there is no lock-in. The ledger of record is JSONL with one transaction per line plus the receipt files, so a clone gives you a complete copy. Reads and writes through the API are confined to `core/store-github.mjs`, and local runs use `core/store-local.mjs` behind the same interface. Migrating means adding one more store adapter.

## Keeping receipt images in git rather than external storage

Images are the electronic transaction data itself, and separating them from the ledger weakens preservation. A few hundred images and tens of megabytes per year is no burden for git.

Having a single clone bring both the ledger and the supporting documents is the strongest way to meet the preservation requirement. External object storage such as R2 is not used.

## Plain ESM JavaScript with no static site generator

Aggregation is the point of the app, and figures should update as soon as an entry is in. With a static site generator such as Zola, which aggregates at build time, every entry would wait for a redeploy. That is a poor fit.

The code is plain ESM with no build step, and the core logic (aggregation, apportionment, journal generation, tax calculation) is runtime-agnostic. Storage is swapped through an adapter: the filesystem for local development, the GitHub API in production. It ports to Cloudflare Pages Functions unchanged.

## Extracting tax rates and deduction amounts into configuration

The salary income deduction, the basic deduction, and the rate table can all change with each year's reform. Embedding them in code would mean editing the logic at every change, which invites mistakes.

They live in `config/tax-<year>.json` as per-year constants, and the calculation code does not depend on the year. The design assumes that the values are verified against the National Tax Agency's primary sources before the app is put into use and before each year's filing.

## Writing the API as a standard fetch handler

Local development runs on node:http and production on Cloudflare Pages Functions, two different runtimes. Written naively, routing and business logic would be implemented twice, and sooner or later a fix would reach only one copy.

A single handler is written against the standard `Request → Response` interface, and both runtimes become thin adapters that call it. Node 24 ships `Request` and `Response`, so the same handler runs as is. The only difference left is the storage backend (`LocalStore` or `GitHubStore`).

`STORE=github` exercises the production path locally.

## Open questions

- The marginal rate on the dashboard does not match reality while the blue-return deduction is limited by business income. In that range, adding expenses only shrinks the deduction without changing the tax, so perhaps the display should be replaced by an estimate of "how much the tax moves if you add N yen of expenses".
- A naming rule for receipt image files that includes transaction date, amount, and counterparty, as an alternative way to meet the search requirement for electronic transaction data.
- What the entry point for backfilling past records in bulk should look like.
- Where to keep the written internal procedures (事務処理規程) that serve as the tamper-prevention measure for electronic transaction data.
