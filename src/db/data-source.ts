import Database from 'better-sqlite3';
import { drizzle, BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import fs from 'fs';
import path from 'path';
import * as schema from './schema';

export type AppDatabase = BetterSQLite3Database<typeof schema>;

export const DEFAULT_DB_FILE = path.join('data', 'scrape.db');

export function getDbFile(): string {
  return process.env.SCRAPE_DB ?? DEFAULT_DB_FILE;
}

// Mirrors schema.ts. Kept as SQL because there is no migration runner: a fresh
// file gets the frontier tables, an existing one is left alone.
const schemaSql = `
CREATE TABLE IF NOT EXISTS url (
  id text PRIMARY KEY NOT NULL,
  hostname text NOT NULL,
  pathname text NOT NULL DEFAULT '/',
  search text,
  crawledAt integer,
  duration integer,
  createdAt integer NOT NULL DEFAULT (unixepoch() * 1000),
  updatedAt integer NOT NULL DEFAULT (unixepoch() * 1000),
  deletedAt integer,
  version integer NOT NULL DEFAULT 1,
  canonicalId text REFERENCES url(id) ON DELETE SET NULL,
  url text
);
CREATE INDEX IF NOT EXISTS IDX_url_canonicalId ON url (canonicalId);
CREATE TABLE IF NOT EXISTS url_urls (
  urlId text NOT NULL REFERENCES url(id) ON DELETE CASCADE,
  relatedUrlId text NOT NULL REFERENCES url(id) ON DELETE CASCADE,
  PRIMARY KEY (urlId, relatedUrlId)
);
CREATE TABLE IF NOT EXISTS crawl_issue (
  id integer PRIMARY KEY AUTOINCREMENT NOT NULL,
  name text,
  description text,
  urlId text REFERENCES url(id) ON DELETE SET NULL,
  createdAt integer NOT NULL DEFAULT (unixepoch() * 1000),
  updatedAt integer NOT NULL DEFAULT (unixepoch() * 1000),
  deletedAt integer,
  version integer NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS IDX_crawl_issue_urlId ON crawl_issue (urlId);
`;

export interface AppConnection {
  db: AppDatabase;
  sqlite: Database.Database;
}

export function createDatabase(filename: string = getDbFile()): AppConnection {
  if (filename !== ':memory:') {
    fs.mkdirSync(path.dirname(filename), { recursive: true });
  }
  const sqlite = new Database(filename);
  sqlite.pragma('foreign_keys = ON');
  sqlite.exec(schemaSql);
  return { db: drizzle(sqlite, { schema }), sqlite };
}
