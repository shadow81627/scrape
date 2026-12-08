import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  generateId,
  getUrl,
  normaliseUrl,
  urlRow,
  urlToParts,
} from '../src/db/url';

// Copied from the removal list in src/db/url.ts: every entry must be dropped.
const REMOVED_QUERY_PARAMETERS = [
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
];

describe('getUrl', () => {
  it('builds an https url from parts', () => {
    assert.equal(
      getUrl({ hostname: 'example.com', pathname: '/recipe', search: '?a=1' }),
      'https://example.com/recipe?a=1',
    );
  });

  it('drops a removed query param', () => {
    assert.equal(
      getUrl({
        hostname: 'example.com',
        pathname: '/recipe',
        search: '?utm_source=newsletter',
      }),
      'https://example.com/recipe',
    );
  });

  it('keeps an unknown query param', () => {
    assert.equal(
      getUrl({ hostname: 'example.com', pathname: '/recipe', search: '?keep=me' }),
      'https://example.com/recipe?keep=me',
    );
  });

  it('falls back to the raw assembled string for an invalid host', () => {
    assert.equal(
      getUrl({ hostname: 'exa mple.com', pathname: '/recipe', search: '?a=1' }),
      'https://exa mple.com/recipe?a=1',
    );
  });
});

describe('normaliseUrl', () => {
  it('forces https', () => {
    assert.equal(
      normaliseUrl('http://example.com/recipe'),
      'https://example.com/recipe',
    );
  });

  it('strips the hash', () => {
    assert.equal(
      normaliseUrl('https://example.com/recipe#section'),
      'https://example.com/recipe',
    );
  });

  for (const param of REMOVED_QUERY_PARAMETERS) {
    it(`drops ${param}`, () => {
      assert.equal(
        normaliseUrl(`https://example.com/recipe?${param}=x&keep=me`),
        'https://example.com/recipe?keep=me',
      );
    });
  }

  it('keeps an unknown query param', () => {
    assert.equal(
      normaliseUrl('https://example.com/recipe?keep=me'),
      'https://example.com/recipe?keep=me',
    );
  });
});

describe('urlToParts', () => {
  it('round-trips a full url', () => {
    const parts = urlToParts('https://example.com/recipe?a=1');
    assert.deepEqual(parts, {
      hostname: 'example.com',
      pathname: '/recipe',
      search: '?a=1',
    });
    assert.equal(getUrl(parts), 'https://example.com/recipe?a=1');
  });

  it('gives a bare host pathname / and empty search', () => {
    assert.deepEqual(urlToParts('https://example.com'), {
      hostname: 'example.com',
      pathname: '/',
      search: '',
    });
  });
});

describe('generateId', () => {
  const parts = {
    hostname: 'example.com',
    pathname: '/recipe',
    search: '?a=1',
  };
  const UUID_V5 =
    /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

  it('is stable for identical parts', () => {
    assert.equal(generateId(parts), generateId({ ...parts }));
  });

  it('differs when pathname differs', () => {
    assert.notEqual(generateId(parts), generateId({ ...parts, pathname: '/other' }));
  });

  it('differs when search differs', () => {
    assert.notEqual(generateId(parts), generateId({ ...parts, search: '?a=2' }));
  });

  it('matches uuid v5 shape', () => {
    assert.match(generateId(parts), UUID_V5);
  });
});

describe('urlRow', () => {
  const parts = {
    hostname: 'example.com',
    pathname: '/recipe',
    search: '?a=1',
  };

  it('agrees with generateId and getUrl', () => {
    const row = urlRow(parts);
    assert.equal(row.id, generateId(parts));
    assert.equal(row.url, getUrl(parts));
    assert.equal(row.hostname, 'example.com');
    assert.equal(row.pathname, '/recipe');
    assert.equal(row.search, '?a=1');
  });

  it('returns undefined for omitted pathname and search', () => {
    const row = urlRow({ hostname: 'example.com' });
    assert.equal(row.pathname, undefined);
    assert.equal(row.search, undefined);
  });

  it('spreads the partial override last', () => {
    const row = urlRow(parts, { id: 'override-id', pathname: '/override' });
    assert.equal(row.id, 'override-id');
    assert.equal(row.pathname, '/override');
    assert.equal(row.url, getUrl(parts));
  });
});
