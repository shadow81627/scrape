import 'reflect-metadata';
import { Brackets, In, IsNull, Like, Not, Raw, SelectQueryBuilder } from 'typeorm';
import { shuffle } from 'lodash';
import { BasicCrawler, Configuration, RequestQueue } from 'crawlee';
import AppDataSource from '../db/data-source';
import { Url } from '../db/entity/Url';
import crawl from './crawl';

const allowedHosts = [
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

async function fetchCrawlUrls(): Promise<Url[]> {
  const connection = AppDataSource;
  function defaultQuery(): SelectQueryBuilder<Url> {
    return connection
      .getRepository(Url)
      .createQueryBuilder('url')
      .where({
        crawledAt: IsNull(),
        image: IsNull(),
        pathname: Not(Like('%.jpg')),
      })
      .andWhere({
        pathname: Not(Like('%/wprm_print/%')),
      })
      .andWhere({
        pathname: Not(Like('%/comment-page-%')),
      })
      .andWhere({
        pathname: Not(Like('%printrecipe%')),
      })
      .andWhere({
        pathname: Not(Like('%.mp3')),
      })
      .andWhere({
        pathname: Not(Like('/wp-content/%')),
      })
      .andWhere(
        new Brackets((qb) => {
          qb.where({ canonical: IsNull() }).orWhere({
            canonical: Raw('canonicalId'),
          });
        }),
      );
  }
  // One shuffled pass over every allowed host, so no single host starves the
  // queue. Crawlee owns ordering and concurrency from here.
  let urls: Url[] = [];
  for (const hostname of allowedHosts) {
    const results = await defaultQuery()
      .andWhere({ hostname })
      .orderBy('createdAt', 'ASC')
      .getMany();
    urls = shuffle([...urls, ...results]);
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
  const crawled = await AppDataSource.getRepository(Url).find({
    where: { url: In(links), crawledAt: Not(IsNull()) },
    select: { url: true },
  });
  const crawledUrls = new Set(crawled.map((url) => url.url));
  const fresh = links.filter((link) => !crawledUrls.has(link));
  if (fresh.length) {
    await addRequests(fresh);
  }
}

(async () => {
  await AppDataSource.initialize();
  // Nothing Crawlee stores between runs matters: the MySQL url table is the
  // queue that survives, so keep its storage in memory.
  Configuration.getGlobalConfig().set('persistStorage', false);
  const requestQueue = await RequestQueue.open();
  const urls = await fetchCrawlUrls();
  await requestQueue.addRequests(
    urls.map((url) => ({ url: url.url, uniqueKey: url.id })),
  );
  console.log('Queued', urls.length, 'urls to crawl.');

  let iteration = 0;
  const crawler = new BasicCrawler({
    requestQueue,
    // The old thread pool ran one browser at a time; keep that.
    maxConcurrency: 1,
    maxRequestRetries: 1,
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
  });

  try {
    await crawler.run();
  } finally {
    await AppDataSource.destroy();
  }
})();
