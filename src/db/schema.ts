import { sql } from 'drizzle-orm';
import {
  AnySQLiteColumn,
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

// Timestamp columns TypeORM created via the Dated embeddable and VersionColumn.
const timestamps = () => ({
  createdAt: integer('createdAt', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  updatedAt: integer('updatedAt', { mode: 'timestamp_ms' })
    .notNull()
    .default(sql`(unixepoch() * 1000)`),
  deletedAt: integer('deletedAt', { mode: 'timestamp_ms' }),
  version: integer('version').notNull().default(1),
});

export const url = sqliteTable(
  'url',
  {
    id: text('id', { length: 36 }).primaryKey(),
    hostname: text('hostname').notNull(),
    pathname: text('pathname').notNull().default('/'),
    search: text('search'),
    crawledAt: integer('crawledAt', { mode: 'timestamp_ms' }),
    duration: integer('duration'),
    ...timestamps(),
    canonicalId: text('canonicalId', { length: 36 }).references(
      (): AnySQLiteColumn => url.id,
      { onDelete: 'set null' },
    ),
    // Computed from hostname/pathname/search, stored so links can be looked up.
    url: text('url'),
  },
  (table) => [index('IDX_url_canonicalId').on(table.canonicalId)],
);

// urls found on a page, joined to the page's canonical url.
export const urlUrls = sqliteTable(
  'url_urls',
  {
    urlId: text('urlId', { length: 36 })
      .notNull()
      .references(() => url.id, { onDelete: 'cascade' }),
    relatedUrlId: text('relatedUrlId', { length: 36 })
      .notNull()
      .references(() => url.id, { onDelete: 'cascade' }),
  },
  (table) => [primaryKey({ columns: [table.urlId, table.relatedUrlId] })],
);

export const crawlIssue = sqliteTable(
  'crawl_issue',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    name: text('name'),
    description: text('description'),
    urlId: text('urlId', { length: 36 }).references(() => url.id, {
      onDelete: 'set null',
    }),
    ...timestamps(),
  },
  (table) => [index('IDX_crawl_issue_urlId').on(table.urlId)],
);

export type UrlRow = typeof url.$inferSelect;
export type NewUrl = typeof url.$inferInsert;
export type CrawlIssueRow = typeof crawlIssue.$inferSelect;
