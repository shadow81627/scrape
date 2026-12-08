import cheerio from 'cheerio';
import getHtml from '../utils/getHtml';
import { Url } from '../db/entity/Url';
import _ from 'lodash';
import { processHtml } from '../scrape/processHtml';
import { processLinkData } from '../scrape/processLinkData';
import { CrawlIssue } from '../db/entity/CrawlIssue';
import isValidUrl from '../utils/isValidUrl';
import AppDataSource from '../db/data-source';
import parseHrtimeToSeconds from '../utils/parseHrtimeToSeconds';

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
export default async function crawl(
  url: string,
): Promise<{ duration: number; links: string[] }> {
  const startTime = process.hrtime();
  const hostname = new URL(url).hostname;
  let links: string[] = [];
  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
  }
  const connection = AppDataSource;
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

    const urlParts = Url.urlToParts(url);
    const dbCanonical =
      (await connection.manager.findOne(Url, {
        where: [{ id: Url.generateId(Url.urlToParts(canonical)) }],
        relations: { urls: true },
      })) ?? new Url(Url.urlToParts(canonical));
    const dbUrl = new Url({
      ...urlParts,
      crawledAt: new Date(),
      canonical: dbCanonical,
    });
    dbCanonical.crawledAt = new Date();
    dbCanonical.duration = Number(
      parseHrtimeToSeconds(process.hrtime(startTime)),
    );
    await connection.manager.save(dbCanonical);
    dbUrl.crawledAt = new Date();
    dbUrl.duration = Number(parseHrtimeToSeconds(process.hrtime(startTime)));
    await connection.manager.save(dbUrl);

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
            return Url.getUrl(new URL(href, `https://${hostname}`));
          }
        } catch (_) {
          // invalid url
        }
      })
      .get()
      .filter(Boolean)
      .filter(isCrawlableUrl);

    try {
      const newLinks = links.map((link) => new Url(Url.urlToParts(link)));
      dbCanonical.urls = Promise.resolve(
        _.uniqBy(((await dbCanonical.urls) ?? []).concat(newLinks), function (
          link,
        ) {
          return link.id;
        }),
      );
      await connection.manager.save(dbCanonical);
    } catch (e) {
      console.error('Urls Error', url, e);
    }
  } catch (error) {
    console.error('Error', url, error);
    const dbUrl =
      (await connection.manager.findOne(Url, {
        where: [{ id: Url.generateId(Url.urlToParts(url)) }],
      })) ?? (await connection.manager.save(new Url(Url.urlToParts(url))));
    // No crawledAt stamp: the issue row records the failure and the next run
    // retries the url instead of losing it.
    const issue = new CrawlIssue();
    issue.name = error instanceof Error ? error.name : String(error);
    issue.description =
      error instanceof Error ? error.message : String(error);
    issue.url = dbUrl;
    dbUrl.duration = Number(parseHrtimeToSeconds(process.hrtime(startTime)));
    await connection.manager.save(dbUrl);
    await connection.manager.save(issue);
  }
  const duration = Number(parseHrtimeToSeconds(process.hrtime(startTime)));
  return { duration, links };
}
