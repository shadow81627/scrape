import { and, eq, like } from 'drizzle-orm';
import getOrCreateConnection from '../utils/getOrCreateConnection';
import { url as urlTable } from '../db/schema';

export default async function deleteBudgetBytesCommentUrls(): Promise<string> {
  const db = getOrCreateConnection();
  const links = db
    .select()
    .from(urlTable)
    .where(
      and(
        eq(urlTable.hostname, 'budgetbytes.com'),
        like(urlTable.pathname, '%/comment-page-%'),
      ),
    )
    .all();
  const now = new Date();
  for (const link of links) {
    db.update(urlTable)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(urlTable.id, link.id))
      .run();
  }
  const response = `budget bytes comment urls soft deleted ${links.length}`;
  console.log(response);
  return response;
}
