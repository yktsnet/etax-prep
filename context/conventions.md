# Conventions

## Do not add dependencies

No build step and no npm dependencies. The browser and Node read plain ESM as is. Only the needed Lucide icons are bundled as SVG in `public/icons.js`; nothing goes out to a CDN.

Before adding a new library, first consider whether you can do without it. At this scale you usually can.

## Keep business logic independent of the runtime

`core/` depends on neither Node nor Workers. Only `store-local.mjs` and `dev/server.mjs` touch the file system or process environment.

When adding a new API, write it in `core/api.mjs`. Do not write it in `dev/server.mjs` or `functions/`.

## Keep aggregation pure

Functions in `core/aggregate.mjs` and `core/tax.mjs` only return output from input; they neither fetch nor save. This property is what makes them testable.

## Put year-dependent numbers in config

Tax rates, deduction amounts, and caps go in `config/tax-<年>.json`; calculation code knows nothing about years. Amount thresholds (100,000, 300,000, etc.) likewise move into config where they can.

## Never erase records

Voiding is expressed by the `void` flag, and detaching a receipt by moving it to `detachedReceipts`. Do not write code that deletes lines or files, because the Electronic Books Preservation Act (電子帳簿保存法) requires a history of corrections and deletions.

## UI

- Dark-only. Do not write `prefers-color-scheme` branches
- Only charts carry color. UI chrome stays achromatic plus one subdued accent color
- Chart colors follow the validated palette of the `dataviz` skill. When adding a color, run `validate_palette.js`
- Icons are Lucide. No emoji in the UI
- Always reference CSS colors through `:root` tokens. No raw hex in rules

## Naming

- Keys of stored data are English; strings shown in the UI are Japanese
- Account names use the names on the financial statement (決算書) as is. No rewording of your own

## Comments

Write comments in English. Do not write WHAT. Write only non-obvious WHY (institutional constraints, workarounds).
