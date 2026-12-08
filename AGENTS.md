# AGENTS.md

## What this repo is

Web content scraper. A TypeScript CLI (CommonJS) that crawls recipe and supermarket pages with Crawlee, saves the parsed content as JSON files under `content/`, and keeps the url frontier in SQLite through Drizzle ORM.

## Build commands

Package manager: pnpm. The gates are:

- `pnpm exec tsc --noEmit` for types.
- `pnpm test` for the unit tests (`node:test` via ts-node).
- `pnpm run smoke:db` for the SQLite schema and the crawl seed query.

Everyday commands: `pnpm run crawl` drains the url table through Crawlee, `pnpm run scrape` runs the content pipeline over the files, `pnpm run lint` runs eslint.

`CRAWL_MAX_REQUESTS` caps a crawl run (default 1000). `SCRAPE_DB` points at a different SQLite file (default `data/scrape.db`).

## Agent skills

### Issue tracker

Issues live in this repo's GitHub Issues, via the `gh` CLI. Read `docs/agents/issue-tracker.md` before any tracker write.

### Triage labels

Five canonical roles, label strings as-is. See `docs/agents/triage-labels.md`. The factory's stage labels are the pipeline state machine: exactly one per open ticket, transition = remove old + add new.

### Factory

The ticket pipeline lives in https://github.com/shadow81627/factory and drives this repo from outside a checkout. This repo keeps the governance layer only.

### Domain docs

Single-context: root `GLOSSARY.md` plus `docs/adr/`. See `docs/agents/domain.md`.
