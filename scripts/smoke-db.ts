import assert from 'assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { and, eq, inArray, isNotNull, isNull, or } from 'drizzle-orm';
import { createDatabase } from '../src/db/data-source';
import { crawlIssue, url as urlTable, urlUrls } from '../src/db/schema';
import { getUrl, urlRow, urlToParts } from '../src/db/url';

// Fresh schema in a temp file, one Url in, the crawl seed query back out.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'scrape-db-'));
const { db, sqlite } = createDatabase(path.join(dir, 'smoke.db'));

try {
  const parts = urlToParts(
    'https://example.com/recipe?utm_source=smoke&keep=1',
  );
  const row = urlRow(parts, { createdAt: new Date() });
  db.insert(urlTable).values(row).run();

  const seed = db
    .select()
    .from(urlTable)
    .where(
      and(
        isNull(urlTable.crawledAt),
        or(isNull(urlTable.canonicalId), eq(urlTable.canonicalId, urlTable.id)),
        eq(urlTable.hostname, parts.hostname),
      ),
    )
    .orderBy(urlTable.createdAt)
    .all();
  assert.strictEqual(seed.length, 1, 'seed query returns the inserted url');
  assert.strictEqual(seed[0].id, row.id, 'seed row keeps its id');
  assert.strictEqual(
    getUrl(seed[0]),
    'https://example.com/recipe?keep=1',
    'utm param dropped, url rebuilt from parts',
  );
  assert.ok(seed[0].createdAt instanceof Date, 'timestamp reads back as Date');

  db.update(urlTable)
    .set({ crawledAt: new Date() })
    .where(eq(urlTable.id, row.id))
    .run();
  const crawled = db
    .select({ id: urlTable.id })
    .from(urlTable)
    .where(
      and(inArray(urlTable.id, [row.id]), isNotNull(urlTable.crawledAt)),
    )
    .all();
  assert.strictEqual(crawled.length, 1, 'crawled-link check finds the url');

  const linked = urlRow(urlToParts('https://example.com/linked'));
  db.insert(urlTable).values(linked).run();
  db.insert(urlUrls)
    .values({ urlId: row.id, relatedUrlId: linked.id })
    .run();
  db.insert(crawlIssue)
    .values({ name: 'Error', description: 'boom', urlId: row.id })
    .run();
  assert.strictEqual(
    db.select().from(urlUrls).all().length,
    1,
    'url_urls row inserted',
  );
  assert.strictEqual(
    db.select().from(crawlIssue).all()[0].urlId,
    row.id,
    'crawl_issue row points at the url',
  );

  console.log('smoke ok', row.id);
} finally {
  sqlite.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
