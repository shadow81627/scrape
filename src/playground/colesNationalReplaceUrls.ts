import { and, eq, like, not } from 'drizzle-orm';
import getOrCreateConnection from '../utils/getOrCreateConnection';
import { url as urlTable } from '../db/schema';
import { getUrl } from '../db/url';

export default async function colesNationalReplaceUrls(): Promise<string> {
  const db = getOrCreateConnection();
  const links = db
    .select()
    .from(urlTable)
    .where(
      and(
        eq(urlTable.hostname, 'shop.coles.com.au'),
        like(urlTable.pathname, '/a/%/%'),
        not(like(urlTable.pathname, '/a/a-national/%')),
        not(like(urlTable.pathname, '/a/everything/%')),
        not(like(urlTable.pathname, '/a/bought-before/%')),
        not(like(urlTable.pathname, '/a/specials/%')),
        not(like(urlTable.pathname, '/a/national/%')),
      ),
    )
    .all();

  const response = `coles national replace total ${links.length}`;
  console.log(response);
  const regex = /^\/a\/(.+?)\//;
  let iteration = 0;
  for (const link of links) {
    iteration++;
    const replaced = link.pathname?.replace(regex, '/a/national/');
    if (replaced !== link.pathname) {
      db.update(urlTable)
        .set({
          pathname: replaced,
          crawledAt: null,
          duration: null,
          updatedAt: new Date(),
        })
        .where(eq(urlTable.id, link.id))
        .run();
      console.log(iteration, getUrl(link));
    }
  }
  return response;
}
