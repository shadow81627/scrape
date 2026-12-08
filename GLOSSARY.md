# Glossary

Domain terms for this project. Each entry: the term, what it means, and the words it explicitly disowns.

## Language

**Url frontier**:
The set of urls still to crawl, held in the SQLite `url` table. A row is queued while `crawledAt` is null and leaves the frontier once it is crawled or fails.
_Avoid_: queue, backlog

**Canonical url**:
The url a page declares as its real address (`link rel=canonical`), or itself when it declares none. Non-canonical urls point at their canonical row.
_Avoid_: permalink, target

**Crawl**:
Fetch one url, save its content, record the outcome. `pnpm run crawl` drains the frontier.
_Avoid_: scrape (that is the parse-and-save pipeline)

**Content store**:
The JSON files under `content/`, one per item. They are the source of truth for scraped data.
_Avoid_: database (the SQLite file is an index and frontier, not the store)

**Stage**:
The factory pipeline state a ticket sits in, carried as exactly one stage label. A ticket at rest has none.
_Avoid_: phase, status
