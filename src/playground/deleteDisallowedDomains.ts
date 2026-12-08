import { eq, inArray } from 'drizzle-orm';
import getOrCreateConnection from '../utils/getOrCreateConnection';
import { url as urlTable } from '../db/schema';

export default async function deleteDisallowedDomains(): Promise<string> {
  const disallowedHosts = [
    'twitter.com',
    'facebook.com',
    'pinterest.com',
    'woolworthsrewards.com.au',
    'mobile.woolworths.com.au',
    'woolworthsatwork.com.au',
  ];
  const db = getOrCreateConnection();
  const links = db
    .select()
    .from(urlTable)
    .where(inArray(urlTable.hostname, disallowedHosts))
    .all();
  const now = new Date();
  for (const link of links) {
    db.update(urlTable)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(urlTable.id, link.id))
      .run();
  }
  const response = `soft delete ${links.length}`;
  console.log(response);
  return response;
}
