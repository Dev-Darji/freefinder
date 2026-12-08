import { describe, expect, it, vi } from 'vitest';
import { normalizeWebsiteUrl } from '../src/services/website-verification/urlNormalizer.js';
import { WebsiteVerificationService } from '../src/services/website-verification/websiteVerifier.service.js';

describe('urlNormalizer', () => {
  it('prepends https, strips tracking parameters, and normalizes hostname', () => {
    const res = normalizeWebsiteUrl('  WWW.RoyalSpice.IN/?utm_source=maps&fbclid=123#menu  ');
    expect(res.valid).toBe(true);
    expect(res.normalizedDomain).toBe('royalspice.in');
    expect(res.normalizedUrl).toBe('https://www.royalspice.in/');
  });

  it('rejects non-HTTP URIs such as mailto or tel', () => {
    const res = normalizeWebsiteUrl('tel:+919825011223');
    expect(res.valid).toBe(false);
    expect(res.normalizedUrl).toBeNull();
  });
});

describe('WebsiteVerificationService', () => {
  it('returns NO_WEBSITE_DETECTED when URL is empty or on the social/directory denylist', async () => {
    const fetchMock = vi.fn<typeof fetch>();
    const verifier = new WebsiteVerificationService({ fetchImpl: fetchMock });

    const missing = await verifier.verifyWebsite(null);
    expect(missing.websiteStatus).toBe('NO_WEBSITE_DETECTED');
    expect(missing.evidence.denylistMatched).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();

    const instagram = await verifier.verifyWebsite('https://m.instagram.com/royalspice.surat');
    expect(instagram.websiteStatus).toBe('NO_WEBSITE_DETECTED');
    expect(instagram.officialWebsite).toBeNull();
    expect(instagram.evidence.denylistMatched).toBe(true);
    expect(instagram.evidence.normalisedDomain).toBe('m.instagram.com');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('detects redirects into social/directory domains and marks NO_WEBSITE_DETECTED', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: 'https://www.facebook.com/royalspicesurat' },
      }),
    );

    const verifier = new WebsiteVerificationService({
      fetchImpl: fetchMock,
      backoffBaseMs: 1,
    });

    const result = await verifier.verifyWebsite('https://royalspicesurat.in');
    expect(result.websiteStatus).toBe('NO_WEBSITE_DETECTED');
    expect(result.officialWebsite).toBeNull();
    expect(result.evidence.denylistMatched).toBe(true);
    expect(result.evidence.normalisedDomain).toBe('facebook.com');
  });

  it('returns WEBSITE_AVAILABLE on valid 200 response and falls back to GET on 405', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 405 }))
      .mockResolvedValueOnce(new Response('<html>OK</html>', { status: 200 }));

    const verifier = new WebsiteVerificationService({
      fetchImpl: fetchMock,
      backoffBaseMs: 1,
    });

    const result = await verifier.verifyWebsite('aromabrewbistro.in');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.websiteStatus).toBe('WEBSITE_AVAILABLE');
    expect(result.officialWebsite).toBe('https://aromabrewbistro.in/');
    expect(result.evidence.httpStatus).toBe(200);
    expect(result.evidence.denylistMatched).toBe(false);
  });

  it('retries 5xx responses with backoff and classifies persistent failure as POSSIBLY_BROKEN', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('Service Unavailable', { status: 503 }));

    const verifier = new WebsiteVerificationService({
      fetchImpl: fetchMock,
      maxRetries: 2,
      backoffBaseMs: 1,
    });

    const result = await verifier.verifyWebsite('https://saffroncourtyard.com');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(result.websiteStatus).toBe('POSSIBLY_BROKEN');
    expect(result.evidence.httpStatus).toBe(503);
  });

  it('recovers if a transient 5xx succeeds on retry', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('Bad Gateway', { status: 502 }))
      .mockResolvedValueOnce(new Response(null, { status: 200 }));

    const verifier = new WebsiteVerificationService({
      fetchImpl: fetchMock,
      maxRetries: 2,
      backoffBaseMs: 1,
    });

    const result = await verifier.verifyWebsite('https://pulsefit.in');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.websiteStatus).toBe('WEBSITE_AVAILABLE');
    expect(result.evidence.httpStatus).toBe(200);
  });

  it('classifies HTTP 403 / 429 bot blocks and redirect loops as INCONCLUSIVE', async () => {
    const fetchMock403 = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('Forbidden', { status: 403 }));

    const verifier403 = new WebsiteVerificationService({
      fetchImpl: fetchMock403,
      backoffBaseMs: 1,
    });

    const blocked = await verifier403.verifyWebsite('https://protected-site.in');
    expect(blocked.websiteStatus).toBe('INCONCLUSIVE');
    expect(blocked.evidence.httpStatus).toBe(403);

    const fetchMockLoop = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(null, {
        status: 301,
        headers: { location: 'https://loop.example.com/next' },
      }),
    );

    const verifierLoop = new WebsiteVerificationService({
      fetchImpl: fetchMockLoop,
      maxRedirects: 2,
      backoffBaseMs: 1,
    });

    const looped = await verifierLoop.verifyWebsite('https://loop.example.com');
    expect(looped.websiteStatus).toBe('INCONCLUSIVE');
  });
});
