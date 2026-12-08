import normalizeUrl from 'normalize-url';
import { v5 as uuidv5 } from 'uuid';
import isValidUrl from '../utils/isValidUrl';
import { NewUrl } from './schema';

export interface UrlParts {
  hostname: string;
  pathname?: string | null;
  search?: string | null;
}

export function getUrl({ hostname, pathname, search }: UrlParts): string {
  const url = `https://${hostname}${pathname ?? ''}${search ?? ''}`;
  if (isValidUrl(url)) {
    return normalizeUrl(url);
  } else {
    return url;
  }
}

export function normaliseUrl(url: string): string {
  return normalizeUrl(url, {
    forceHttps: true,
    stripHash: true,
    removeQueryParameters: [
      'reviewPageNumber',
      'adobe_mc',
      'adId',
      'utm_medium',
      'utm_source',
      'utm_campaign',
      'pid',
      'icmpid',
      'citrusAdId',
      'bvstate',
      '_gl',
      'fbclid',
    ],
  });
}

export function urlToParts(url: string): UrlParts {
  const { hostname, pathname, search } = new URL(normaliseUrl(url));
  return { hostname, pathname, search };
}

export function generateId(urlParts: UrlParts): string {
  return uuidv5(getUrl(urlParts), uuidv5.URL);
}

// Row shape shared by every insert path, so id and url always agree with the
// parts they were derived from.
export function urlRow(parts: UrlParts, values: Partial<NewUrl> = {}): NewUrl {
  return {
    id: generateId(parts),
    hostname: parts.hostname,
    pathname: parts.pathname ?? undefined,
    search: parts.search,
    url: getUrl(parts),
    ...values,
  };
}
