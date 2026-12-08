import { eq } from 'drizzle-orm';
import getOrCreateConnection from '../utils/getOrCreateConnection';
import { url as urlTable, UrlRow } from '../db/schema';
import { generateId, getUrl, urlRow, urlToParts } from '../db/url';

export default async function incorrectUIrlIds(): Promise<string> {
  const db = getOrCreateConnection();
  console.log('fetch all urls to check id');
  const links = db.select().from(urlTable).all();
  const byId = new Map<string, UrlRow>(
    links.filter((link) => link.id).map((link) => [link.id, link]),
  );
  const newIds: string[] = [];
  const linksToDelete: UrlRow[] = [];
  let iteration = 0;
  console.log('total urls to check for incorrect id', links.length);
  for (const link of links) {
    iteration++;
    const canonicalId = generateId(urlToParts(getUrl(link)));
    if (canonicalId !== link.id) {
      console.log(iteration, getUrl(link));
      const foundCanonical = byId.get(canonicalId);
      const now = new Date();
      if (foundCanonical) {
        if (!link.canonicalId || link.canonicalId === link.id) {
          db.update(urlTable)
            .set({ canonicalId: foundCanonical.id, updatedAt: now })
            .where(eq(urlTable.id, link.id))
            .run();
          link.canonicalId = foundCanonical.id;
        }
      } else {
        const newCanonical = urlRow(urlToParts(getUrl(link)), {
          crawledAt: link.crawledAt,
          duration: link.duration,
        });
        db.insert(urlTable).values(newCanonical).onConflictDoNothing().run();
        byId.set(newCanonical.id, { ...link, ...newCanonical });
        db.update(urlTable)
          .set({ canonicalId: newCanonical.id, updatedAt: now })
          .where(eq(urlTable.id, link.id))
          .run();
        link.canonicalId = newCanonical.id;
      }
      if (link.canonicalId && link.canonicalId !== link.id) {
        linksToDelete.push(link);
      }
      newIds.push(canonicalId);
    }
  }
  const now = new Date();
  for (const link of linksToDelete) {
    db.update(urlTable)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(urlTable.id, link.id))
      .run();
  }
  const response = `total incorrect url ids ${newIds.length}`;
  console.log(response);
  console.log('soft delete', linksToDelete.length, 'incorrect id links');
  return response;
}
