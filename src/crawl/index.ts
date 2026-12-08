import {
  and,
  asc,
  eq,
  inArray,
  isNotNull,
  isNull,
  like,
  not,
  or,
} from 'drizzle-orm';
import { shuffle } from 'lodash';
import { BasicCrawler, Configuration, RequestQueue } from 'crawlee';
import getOrCreateConnection, { closeConnection } from '../utils/getOrCreateConnection';
import { UrlRow, url as urlTable } from '../db/schema';
import { generateId, getUrl, urlToParts } from '../db/url';
import crawl, { allowedHosts } from './crawl';

function fetchHostUrls(hostname: string): UrlRow[] {
  const db = getOrCreateConnection();
  return db
    .select()
    .from(urlTable)
    .where(
      and(
        isNull(urlTable.crawledAt),
        not(like(urlTable.pathname, '%.jpg')),
        not(like(urlTable.pathname, '%/wprm_print/%')),
        not(like(urlTable.pathname, '%/comment-page-%')),
        not(like(urlTable.pathname, '%printrecipe%')),
        not(like(urlTable.pathname, '%.mp3')),
        not(like(urlTable.pathname, '/wp-content/%')),
        // A page is queued when it has no canonical target or is its own.
        or(isNull(urlTable.canonicalId), eq(urlTable.canonicalId, urlTable.id)),
        eq(urlTable.hostname, hostname),
      ),
    )
    .orderBy(asc(urlTable.createdAt))
    .all();
}

function fetchCrawlUrls(): UrlRow[] {
  // One shuffled pass over every allowed host, so no single host starves the
  // queue. Crawlee owns ordering and concurrency from here.
  let urls: UrlRow[] = [];
  for (const hostname of allowedHosts) {
    urls = shuffle([...urls, ...fetchHostUrls(hostname)]);
  }
  return urls;
}

/**
 * Queue links found on a crawled page, skipping any the database already
 * marks crawled so a run never re-fetches a page it has seen before.
 */
async function addUncrawledRequests(
  addRequests: (requests: string[]) => Promise<void>,
  links: string[],
): Promise<void> {
  if (!links.length) {
    return;
  }
  const db = getOrCreateConnection();
  const linkIds = links.map((link) => generateId(urlToParts(link)));
  const crawledIds = new Set<string>();
  // Chunk the IN list: a page can carry thousands of links.
  const chunkSize = 500;
  for (let start = 0; start < linkIds.length; start += chunkSize) {
    const chunk = linkIds.slice(start, start + chunkSize);
    const crawled = db
      .select({ id: urlTable.id })
      .from(urlTable)
      .where(
        and(inArray(urlTable.id, chunk), isNotNull(urlTable.crawledAt)),
      )
      .all();
    crawled.forEach((row) => crawledIds.add(row.id));
  }
  const fresh = links.filter((_, index) => !crawledIds.has(linkIds[index]));
  if (fresh.length) {
    await addRequests(fresh);
  }
}

(async () => {
  getOrCreateConnection();
  try {
    // Nothing Crawlee stores between runs matters: the SQLite url table is the
    // queue that survives, so keep its storage in memory.
    const configuration = new Configuration({ persistStorage: false });
    const requestQueue = await RequestQueue.open(undefined, {
      config: configuration,
    });
    const urls = fetchCrawlUrls();
    // The url string is the one queue key, for seeds and discovered links
    // alike, so a page never enters the queue twice.
    await requestQueue.addRequests(urls.map((row) => ({ url: getUrl(row) })));
    console.log('Queued', urls.length, 'urls to crawl.');

    let iteration = 0;
    const crawler = new BasicCrawler(
      {
        requestQueue,
        // The old thread pool ran one browser at a time; keep that.
        maxConcurrency: 1,
        maxRequestRetries: 1,
        // Cap a run: discovered links keep feeding the queue.
        maxRequestsPerCrawl: Number(process.env.CRAWL_MAX_REQUESTS ?? 1000),
        // getHtml allows a 120s page timeout plus a 15s settle.
        requestHandlerTimeoutSecs: 300,
        requestHandler: async ({ request, addRequests }) => {
          const { duration, links } = await crawl(request.url);
          iteration++;
          console.log(iteration, request.url, duration);
          await addUncrawledRequests(addRequests, links);
        },
        failedRequestHandler: async ({ request, error }) => {
          console.error('Crawler request failed', request.url, error);
        },
      },
      configuration,
    );

    await crawler.run();
  } finally {
    closeConnection();
  }
})();
