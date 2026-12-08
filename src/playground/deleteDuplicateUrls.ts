import { and, eq, isNull, sql } from 'drizzle-orm';
import getOrCreateConnection from '../utils/getOrCreateConnection';
import { url as urlTable, UrlRow } from '../db/schema';
import { generateId, getUrl } from '../db/url';

/**
 * Fetch duplicate urls from database set canonical ids and then soft delete non canonical urls.
 */
export default async function deleteDuplicateUrls(): Promise<string> {
  const db = getOrCreateConnection();
  const linksToDelete: UrlRow[] = [];
  const duplicates = db
    .select({
      hostname: urlTable.hostname,
      pathname: urlTable.pathname,
      search: urlTable.search,
    })
    .from(urlTable)
    .groupBy(urlTable.hostname, urlTable.pathname, urlTable.search)
    .having(sql`count(*) > 1`)
    .all();
  console.log('total duplicates', duplicates.length);
  let iterationDuplicate = 0;
  for (const { hostname, pathname, search } of duplicates) {
    iterationDuplicate++;
    console.log('duplicate', iterationDuplicate, hostname, pathname, search);
    const links = db
      .select()
      .from(urlTable)
      .where(
        and(
          eq(urlTable.hostname, hostname),
          pathname === null
            ? isNull(urlTable.pathname)
            : eq(urlTable.pathname, pathname),
          search === null
            ? isNull(urlTable.search)
            : eq(urlTable.search, search),
        ),
      )
      .all();
    let linkIterations = 0;
    const canonicalId = generateId({ hostname, pathname, search });
    const foundCanonical = links.find((link) => link.id === canonicalId);
    if (!foundCanonical) {
      console.log('todo create canonical', canonicalId);
    }
    for (const link of links) {
      linkIterations++;
      console.log('    link', linkIterations, getUrl(link));
      if (foundCanonical) {
        if (!link.canonicalId) {
          db.update(urlTable)
            .set({ canonicalId: foundCanonical.id, updatedAt: new Date() })
            .where(eq(urlTable.id, link.id))
            .run();
          link.canonicalId = foundCanonical.id;
        }
      }
      if (
        (link.canonicalId && link.canonicalId !== link.id) ||
        link.id !== canonicalId
      ) {
        linksToDelete.push(link);
      }
    }
  }
  const now = new Date();
  for (const link of linksToDelete) {
    db.update(urlTable)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(urlTable.id, link.id))
      .run();
  }
  const response = `soft delete ${linksToDelete.length} duplicate links`;
  console.log(response);
  return response;
}
