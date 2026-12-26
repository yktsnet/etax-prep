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

Directory layout, storage format, and transaction fields: [context/structure.md](context/structure.md). Code conventions: [context/conventions.md](context/conventions.md). Full design decisions: [docs/design-decisions.md](docs/design-decisions.md). Guarantees fixed by tests: [docs/guarantees.md](docs/guarantees.md).

## Guarantees

What the pure functions in `core/` (aggregation and tax calculation) and the responses of the HTTP API and the storage backend promise is written as `// Guarantee: <one English sentence>` right before the test that holds it. The UI (`public/`), its appearance and interactions, and anything checked by hand are not guarantees.

- Before adding, changing or removing a guarantee, put the English sentence and its Japanese translation in the issue's 保証 section and get the user's approval
- After editing the comments, regenerate `docs/guarantees.md` with `python3 .claude/scripts/guarantees.py list --write`. Do not edit it by hand
- Before committing, run `python3 .claude/scripts/guarantees.py changed` and ask the user about any existing guarantee it reports that was not approved

## Cautions when changing things

- **Do not embed tax rates or deduction amounts in code.** Put them in `config/tax-<年>.json`, so tax law revisions do not require touching calculation code
- **Neither voiding nor detaching a receipt may physically delete.** Only set a flag and exclude from aggregation (there is a legal retention duty)
- No authentication of its own. It assumes only requests that passed Cloudflare Access (Google login only) arrive
