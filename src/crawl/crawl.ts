import cheerio from 'cheerio';
import _ from 'lodash';
import { eq, sql } from 'drizzle-orm';
import getHtml from '../utils/getHtml';
import { processHtml } from '../scrape/processHtml';
import { processLinkData } from '../scrape/processLinkData';
import isValidUrl from '../utils/isValidUrl';
import parseHrtimeToSeconds from '../utils/parseHrtimeToSeconds';
import getOrCreateConnection from '../utils/getOrCreateConnection';
import { crawlIssue, NewUrl, url as urlTable, urlUrls } from '../db/schema';
import { generateId, getUrl, urlRow, urlToParts } from '../db/url';

export const allowedHosts = [
  'shop.coles.com.au',
  'woolworths.com.au',
  'budgetbytes.com',
  'connoisseurusveg.com',
  'ohmyveggies.com',
  'thekitchn.com',
  'veganricha.com',
  'itdoesnttastelikechicken.com',
  'minimalistbaker.com',
  'avirtualvegan.com',
  'heynutritionlady.com',
  'veggiesdontbite.com',
  'mydarlingvegan.com',
  'kblog.lunchboxbunch.com',
  'healthyhappylife.com',
  'shelikesfood.com',
  'helloveggie.co',
  'mayihavethatrecipe.com',
  'veggieinspiredjourney.com',
  'veganosity.com',
  'yupitsvegan.com',
  'blog.fatfreevegan.com',
];

const disallowedHosts = [
  'twitter.com',
  'facebook.com',
  'pinterest.com',
  'woolworthsrewards.com.au',
  'mobile.woolworths.com.au',
  'woolworthsatwork.com.au',
  'ad.doubleclick.net',
  'pr.ybp.yahoo.com',
  'tumblr.com',
  'reddit.com',
  'linkedin.com',
  '1.bp.blogspot.com',
  '2.bp.blogspot.com',
  '3.bp.blogspot.com',
  'aax-us-east.amazon-adsystem.com',
  'api.whatsapp.com',
  'instagram.com',
];

// The same host and path rules the seed query applies in SQL.
const excludedPathPatterns = [
  /\.jpg$/,
  /\/wprm_print\//,
  /\/comment-page-\d/,
  /printrecipe/,
  /\.mp3$/,
  /^\/wp-content\//,
];

export function isCrawlableUrl(link: string): boolean {
  try {
    const { hostname, pathname } = new URL(link);
    if (!allowedHosts.includes(hostname) || disallowedHosts.includes(hostname)) {
      return false;
    }
    return !excludedPathPatterns.some((pattern) => pattern.test(pathname));
  } catch {
    return false;
  }
}

// Insert or update by id, the way TypeORM's manager.save(entity) did.
function saveUrl(row: NewUrl): void {
  const db = getOrCreateConnection();
  const now = new Date();
  db.insert(urlTable)
    .values({ createdAt: now, updatedAt: now, ...row })
    .onConflictDoUpdate({
      target: urlTable.id,
      set: {
        hostname: row.hostname,
        pathname: row.pathname,
        search: row.search,
        crawledAt: row.crawledAt,
        duration: row.duration,
        canonicalId: row.canonicalId,
        url: row.url,
        updatedAt: now,
        version: sql`${urlTable.version} + 1`,
      },
    })
    .run();
}

export default async function crawl(
  url: string,
): Promise<{ duration: number; links: string[] }> {
  const startTime = process.hrtime();
  const hostname = new URL(url).hostname;
  let links: string[] = [];
  const db = getOrCreateConnection();
  try {
    // fetch browser rendered html
    const html = await getHtml({ url });
    const $ = cheerio.load(html);
    const canonicalHref = $('link[rel="canonical"]').attr('href');
    const canonical =
      canonicalHref && isValidUrl(canonicalHref) ? canonicalHref : url;
    // save fetched url
    const data = processHtml(url, html);
    if (data) {
      await processLinkData({
        chunk: [canonical],
        chunkData: [data],
        fileUrlMap: new Map(),
        argv: { scrape: true },
      });
    }

    const urlParts = urlToParts(url);
    const canonicalParts = urlToParts(canonical);
    const canonicalId = generateId(canonicalParts);
    const canonicalRow =
      db.select().from(urlTable).where(eq(urlTable.id, canonicalId)).get() ??
      urlRow(canonicalParts);
    saveUrl({
      ...canonicalRow,
      crawledAt: new Date(),
      duration: Number(parseHrtimeToSeconds(process.hrtime(startTime))),
    });
    saveUrl(
      urlRow(urlParts, {
        crawledAt: new Date(),
        duration: Number(parseHrtimeToSeconds(process.hrtime(startTime))),
        canonicalId,
      }),
    );

    // console.log(iteration, dbCanonical.url);
    // TODO set all non canonical urls to crawled as well

    // get a unique list of valid urls on the same origin
    links = $('a[href]')
      .map((_, e) => {
        try {
          const href = $(e).attr('href');
          if (
            href &&
            (href.startsWith('http') ||
              href.startsWith('/') ||
              href.startsWith('://'))
          ) {
            return getUrl(new URL(href, `https://${hostname}`));
          }
        } catch (_) {
          // invalid url
        }
      })
      .get()
      .filter(Boolean)
      .filter(isCrawlableUrl);

    try {
      const newLinks = _.uniqBy(
        links.map((link) => urlRow(urlToParts(link))),
        'id',
      );
      for (const link of newLinks) {
        db.insert(urlTable).values(link).onConflictDoNothing().run();
        db.insert(urlUrls)
          .values({ urlId: canonicalId, relatedUrlId: link.id })
          .onConflictDoNothing()
          .run();
      }
    } catch (e) {
      console.error('Urls Error', url, e);
    }
  } catch (error) {
    console.error('Error', url, error);
    const urlParts = urlToParts(url);
    const dbUrlId = generateId(urlParts);
    const dbUrl = db
      .select()
      .from(urlTable)
      .where(eq(urlTable.id, dbUrlId))
      .get();
    if (!dbUrl) {
      saveUrl(urlRow(urlParts));
    }
    // No crawledAt stamp: the issue row records the failure and the next run
    // retries the url instead of losing it.
    const duration = Number(parseHrtimeToSeconds(process.hrtime(startTime)));
    db.update(urlTable)
      .set({
        duration,
        updatedAt: new Date(),
        version: sql`${urlTable.version} + 1`,
      })
      .where(eq(urlTable.id, dbUrlId))
      .run();
    db.insert(crawlIssue)
      .values({
        name: error instanceof Error ? error.name : String(error),
        description: error instanceof Error ? error.message : String(error),
        urlId: dbUrlId,
      })
      .run();
  }
  const duration = Number(parseHrtimeToSeconds(process.hrtime(startTime)));
  return { duration, links };
}
