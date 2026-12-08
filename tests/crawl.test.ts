import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isCrawlableUrl } from '../src/crawl/crawl';

const ALLOWED_HOST = 'budgetbytes.com';

describe('isCrawlableUrl', () => {
  it('allows an ordinary path on an allowed host', () => {
    assert.equal(isCrawlableUrl(`https://${ALLOWED_HOST}/recipes/soup`), true);
  });

  it('rejects a host not in allowedHosts', () => {
    assert.equal(isCrawlableUrl('https://example.com/recipes/soup'), false);
  });

  it('rejects a disallowed host', () => {
    assert.equal(isCrawlableUrl('https://facebook.com/page'), false);
  });

  it('rejects a path ending .jpg', () => {
    assert.equal(isCrawlableUrl(`https://${ALLOWED_HOST}/images/soup.jpg`), false);
  });

  it('rejects a comment-page path', () => {
    assert.equal(
      isCrawlableUrl(`https://${ALLOWED_HOST}/recipes/soup/comment-page-2/`),
      false,
    );
  });

  it('rejects a path under /wp-content/', () => {
    assert.equal(
      isCrawlableUrl(`https://${ALLOWED_HOST}/wp-content/uploads/soup.png`),
      false,
    );
  });

  it('rejects an invalid url', () => {
    assert.equal(isCrawlableUrl('not a url'), false);
  });

  it('rejects a relative url', () => {
    assert.equal(isCrawlableUrl('/recipe'), false);
  });
});
