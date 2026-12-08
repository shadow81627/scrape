import getOrCreateConnection from '../utils/getOrCreateConnection';
import { url as urlTable } from '../db/schema';

export default async function countUrlSearch(): Promise<void> {
  const db = getOrCreateConnection();
  console.log('fetch all urls to count search params');
  const paramsMap: Record<string, string[]> = {};
  const links = db.select().from(urlTable).all();
  for (const link of links) {
    const params = new URLSearchParams(link.search ?? undefined);
    for (const [key] of params) {
      const paramUrls = paramsMap[key] ?? [];
      if (link.id) {
        paramUrls.push(link.id);
      }
      if (!paramsMap[key]) {
        paramsMap[key] = paramUrls;
      }
    }
  }
  const presentTable = Object.fromEntries(
    Object.entries(paramsMap)
      .map(([key, value]: [string, string[]]): [string, number] => [
        key,
        value.length,
      ])
      .sort(function (a: [string, number], b: [string, number]) {
        return b[1] - a[1];
      }),
  );
  console.table(presentTable);
}
