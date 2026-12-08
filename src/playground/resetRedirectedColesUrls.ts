import { eq } from 'drizzle-orm';
import getOrCreateConnection from '../utils/getOrCreateConnection';
import { url as urlTable } from '../db/schema';

export default async function resetRedirectedColesUrls(): Promise<string> {
  console.log('fetch redirected coles urls to reset');
  const db = getOrCreateConnection();
  const links = db
    .select()
    .from(urlTable)
    .where(eq(urlTable.canonicalId, '5c3954dd-4c02-5b3e-a8be-42bde5a02dc6'))
    .all();
  const response = `total redirected coles urls ${links.length}`;
  console.log(response);
  for (const link of links) {
    link.canonicalId = null;
    link.crawledAt = null;
    link.duration = null;
    // db.update(urlTable).set({ canonicalId: null, crawledAt: null, duration: null }).where(eq(urlTable.id, link.id)).run();
  }
  return response;
}
