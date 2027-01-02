import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  buildSitemapXml,
  CANONICAL_ROUTES,
  getRoutePath,
  isAppViewId,
  isKnownRoutePath,
  isTrustPageId,
  matchRoute,
  normalizePathname,
  shouldInterceptLinkClick,
  SITE_ORIGIN,
} from './routing.ts';

describe('routing helpers', () => {
  it('normalizes trailing slashes, repeated slashes, queries, hashes, and encoding', () => {
    assert.equal(normalizePathname('/'), '/');
    assert.equal(normalizePathname('/transport/'), '/transport');
    assert.equal(normalizePathname('//stays///?foo=1#bar'), '/stays');
    assert.equal(normalizePathname('about'), '/about');
    assert.equal(normalizePathname('/%61bout/'), '/about');
  });

  it('matches all 10 canonical routes and marks only unknown paths as not_found with noindex', () => {
    assert.equal(CANONICAL_ROUTES.length, 10);
    for (const route of CANONICAL_ROUTES) {
      assert.equal(isKnownRoutePath(route.path), true);
      const match = matchRoute(`${route.path === '/' ? '/' : `${route.path}/`}?ref=test`);
      assert.equal(match.id, route.id);
      assert.equal(match.isKnown, true);
      assert.equal(match.meta.noindex, false);
      assert.equal(match.meta.canonicalUrl, `${SITE_ORIGIN}${route.path}`);
      assert.equal(getRoutePath(route.id), route.path);
    }

    assert.equal(isAppViewId('plan'), true);
    assert.equal(isAppViewId('about'), false);
    assert.equal(isTrustPageId('privacy'), true);
    assert.equal(isTrustPageId('stays'), false);

    assert.equal(isKnownRoutePath('/no-such-page'), false);
    const missing = matchRoute('/no-such-page/');
    assert.equal(missing.id, 'not_found');
    assert.equal(missing.isKnown, false);
    assert.equal(missing.isAppView, false);
    assert.equal(missing.isTrustPage, false);
    assert.equal(missing.meta.noindex, true);
  });

  it('intercepts only unmodified primary-button same-tab clicks', () => {
    const base = {
      button: 0,
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      defaultPrevented: false,
      target: '',
      download: null,
    };
    assert.equal(shouldInterceptLinkClick(base), true);
    assert.equal(shouldInterceptLinkClick({ ...base, button: 1 }), false);
    assert.equal(shouldInterceptLinkClick({ ...base, metaKey: true }), false);
    assert.equal(shouldInterceptLinkClick({ ...base, ctrlKey: true }), false);
    assert.equal(shouldInterceptLinkClick({ ...base, shiftKey: true }), false);
    assert.equal(shouldInterceptLinkClick({ ...base, altKey: true }), false);
    assert.equal(shouldInterceptLinkClick({ ...base, defaultPrevented: true }), false);
    assert.equal(shouldInterceptLinkClick({ ...base, target: '_blank' }), false);
    assert.equal(shouldInterceptLinkClick({ ...base, target: '_self' }), true);
    assert.equal(shouldInterceptLinkClick({ ...base, download: 'trip.json' }), false);
  });

  it('generates sitemap XML matching public/sitemap.xml routes', () => {
    const xml = buildSitemapXml('2027-01-02');
    const disk = readFileSync('public/sitemap.xml', 'utf8');
    for (const route of CANONICAL_ROUTES) {
      assert.ok(xml.includes(`<loc>${SITE_ORIGIN}${route.path}</loc>`));
      assert.ok(disk.includes(`<loc>${SITE_ORIGIN}${route.path}</loc>`));
    }
    assert.equal((disk.match(/<url>/g) || []).length, 10);
  });
});
