import { like } from 'drizzle-orm';
import getOrCreateConnection from '../utils/getOrCreateConnection';
import { url as urlTable } from '../db/schema';

export default async function filterSearchParams(): Promise<void> {
  const disallowedParams = ['adobe_mc'];
  const db = getOrCreateConnection();
  const links = db
    .select()
    .from(urlTable)
    .where(like(urlTable.search, '%adobe_mc%'))
    .all();
  console.log('total', links.length);
  for (const link of links) {
    const filteredSearch = new URLSearchParams(link.search ?? '');
    disallowedParams.forEach((param) => filteredSearch.delete(param));
    link.search = filteredSearch.toString();
  }
  // for (const link of links) {
  //   db.update(urlTable).set({ search: link.search }).where(eq(urlTable.id, link.id)).run();
  // }
}
