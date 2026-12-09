import type { WebsiteEvidence, WebsiteStatus } from '@lead-finder/shared';
import { isDomainOnDenylist, normalizeWebsiteUrl } from './urlNormalizer.js';

export interface WebsiteVerificationResult {
  websiteStatus: WebsiteStatus;
  officialWebsite: string | null;
  evidence: WebsiteEvidence;
}

export interface WebsiteVerifierOptions {
  timeoutMs?: number;
  maxRedirects?: number;
  maxRetries?: number;
  backoffBaseMs?: number;
  fetchImpl?: typeof fetch;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const BOT_BLOCK_STATUSES = new Set([401, 403, 406, 429]);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export class WebsiteVerificationService {
  private readonly timeoutMs: number;
  private readonly maxRedirects: number;
  private readonly maxRetries: number;
  private readonly backoffBaseMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: WebsiteVerifierOptions = {}) {
    this.timeoutMs = options.timeoutMs ?? 4500;
    this.maxRedirects = options.maxRedirects ?? 5;
    this.maxRetries = options.maxRetries ?? 2;
    this.backoffBaseMs = options.backoffBaseMs ?? 250;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  public async verifyWebsite(
    rawUrl: string | null | undefined,
    sourcesPrefix: readonly string[] = ['Provider Record'],
  ): Promise<WebsiteVerificationResult> {
    const checkedAt = new Date().toISOString();

    if (!rawUrl || rawUrl.trim().length === 0) {
      return {
        websiteStatus: 'NO_WEBSITE_DETECTED',
        officialWebsite: null,
        evidence: {
          checkedUrl: null,
          normalisedDomain: null,
          httpStatus: null,
          reason: 'No official website URL listed in checked sources.',
          denylistMatched: false,
          checkedAt,
          sourcesChecked: [...sourcesPrefix],
        },
      };
    }

    const normalized = normalizeWebsiteUrl(rawUrl);
    if (!normalized.valid || !normalized.normalizedUrl || !normalized.normalizedDomain) {
      return {
        websiteStatus: 'INCONCLUSIVE',
        officialWebsite: null,
        evidence: {
          checkedUrl: rawUrl,
          normalisedDomain: null,
          httpStatus: null,
          reason: normalized.reason ?? 'Malformed website URL; treat as inconclusive.',
          denylistMatched: false,
          checkedAt,
          sourcesChecked: [...sourcesPrefix, 'URL Normalizer'],
        },
      };
    }

    if (isDomainOnDenylist(normalized.normalizedDomain)) {
      return {
        websiteStatus: 'NO_WEBSITE_DETECTED',
        officialWebsite: null,
        evidence: {
          checkedUrl: normalized.normalizedUrl,
          normalisedDomain: normalized.normalizedDomain,
          httpStatus: null,
          reason: `Listed URL (${normalized.normalizedDomain}) is a social profile or business directory, not an official website.`,
          denylistMatched: true,
          checkedAt,
          sourcesChecked: [...sourcesPrefix, 'URL Normalizer', 'Directory Denylist Filter'],
        },
      };
    }

    return this.probeWithRetries(
      normalized.normalizedUrl,
      normalized.normalizedDomain,
      sourcesPrefix,
      checkedAt,
    );
  }

  public async verifyMany(
    items: ReadonlyArray<{ url: string | null | undefined; sources?: readonly string[] }>,
    concurrency = 5,
  ): Promise<WebsiteVerificationResult[]> {
    const results: WebsiteVerificationResult[] = new Array<WebsiteVerificationResult>(items.length);
    let cursor = 0;

    const worker = async () => {
      while (cursor < items.length) {
        const idx = cursor;
        cursor += 1;
        const entry = items[idx];
        if (!entry) continue;
        results[idx] = await this.verifyWebsite(entry.url, entry.sources);
      }
    };

    const workers = Array.from({ length: Math.min(concurrency, Math.max(1, items.length)) }, () =>
      worker(),
    );
    await Promise.all(workers);
    return results;
  }

  private async probeWithRetries(
    startUrl: string,
    startDomain: string,
    sourcesPrefix: readonly string[],
    checkedAt: string,
  ): Promise<WebsiteVerificationResult> {
    let lastAttemptResult: WebsiteVerificationResult | null = null;

    for (let attempt = 0; attempt <= this.maxRetries; attempt += 1) {
      if (attempt > 0) {
        const delayMs = this.backoffBaseMs * Math.pow(2, attempt - 1);
        await sleep(delayMs);
      }

      const attemptResult = await this.probeFollowingRedirects(
        startUrl,
        startDomain,
        sourcesPrefix,
        checkedAt,
        attempt + 1,
      );
      lastAttemptResult = attemptResult;

      // Retry only on temporary failures (POSSIBLY_BROKEN from 5xx/timeout/network error)
      if (attemptResult.websiteStatus !== 'POSSIBLY_BROKEN') {
        return attemptResult;
      }
    }

    return (
      lastAttemptResult ?? {
        websiteStatus: 'POSSIBLY_BROKEN',
        officialWebsite: startUrl,
        evidence: {
          checkedUrl: startUrl,
          normalisedDomain: startDomain,
          httpStatus: null,
          reason: 'Website did not respond after retries. Re-check before assuming it is down.',
          denylistMatched: false,
          checkedAt,
          sourcesChecked: [...sourcesPrefix, 'HTTP Probe'],
        },
      }
    );
  }

  private async probeFollowingRedirects(
    startUrl: string,
    startDomain: string,
    sourcesPrefix: readonly string[],
    checkedAt: string,
    attemptNumber: number,
  ): Promise<WebsiteVerificationResult> {
    let currentUrl = startUrl;
    let currentDomain = startDomain;
    const sourcesChecked = [
      ...sourcesPrefix,
      'URL Normalizer',
      'Directory Denylist Filter',
      'HTTP Probe',
    ];

    for (let hop = 0; hop <= this.maxRedirects; hop += 1) {
      try {
        const response = await this.fetchWithTimeout(currentUrl, 'HEAD');
        const effectiveResponse =
          response.status === 405 || response.status === 501
            ? await this.fetchWithTimeout(currentUrl, 'GET')
            : response;

        const status = effectiveResponse.status;

        if (REDIRECT_STATUSES.has(status)) {
          const locationHeader = effectiveResponse.headers.get('location');
          if (!locationHeader) {
            return {
              websiteStatus: 'INCONCLUSIVE',
              officialWebsite: currentUrl,
              evidence: {
                checkedUrl: currentUrl,
                normalisedDomain: currentDomain,
                httpStatus: status,
                reason: `Received HTTP ${status} redirect without a Location header.`,
                denylistMatched: false,
                checkedAt,
                sourcesChecked,
              },
            };
          }

          const resolvedRedirect = new URL(locationHeader, currentUrl).toString();
          const normalizedTarget = normalizeWebsiteUrl(resolvedRedirect);
          if (
            !normalizedTarget.valid ||
            !normalizedTarget.normalizedUrl ||
            !normalizedTarget.normalizedDomain
          ) {
            return {
              websiteStatus: 'INCONCLUSIVE',
              officialWebsite: null,
              evidence: {
                checkedUrl: resolvedRedirect,
                normalisedDomain: null,
                httpStatus: status,
                reason: 'Redirect target URL is invalid.',
                denylistMatched: false,
                checkedAt,
                sourcesChecked,
              },
            };
          }

          if (isDomainOnDenylist(normalizedTarget.normalizedDomain)) {
            return {
              websiteStatus: 'NO_WEBSITE_DETECTED',
              officialWebsite: null,
              evidence: {
                checkedUrl: normalizedTarget.normalizedUrl,
                normalisedDomain: normalizedTarget.normalizedDomain,
                httpStatus: status,
                reason: `Official URL redirected to social/directory domain (${normalizedTarget.normalizedDomain}).`,
                denylistMatched: true,
                checkedAt,
                sourcesChecked: [...sourcesChecked, 'Redirect Target Check'],
              },
            };
          }

          currentUrl = normalizedTarget.normalizedUrl;
          currentDomain = normalizedTarget.normalizedDomain;
          continue;
        }

        if (status >= 200 && status < 400) {
          return {
            websiteStatus: 'WEBSITE_AVAILABLE',
            officialWebsite: currentUrl,
            evidence: {
              checkedUrl: currentUrl,
              normalisedDomain: currentDomain,
              httpStatus: status,
              reason: `Official website reachable (HTTP ${status} after ${hop} redirect(s)).`,
              denylistMatched: false,
              checkedAt,
              sourcesChecked,
            },
          };
        }

        if (BOT_BLOCK_STATUSES.has(status)) {
          return {
            websiteStatus: 'INCONCLUSIVE',
            officialWebsite: currentUrl,
            evidence: {
              checkedUrl: currentUrl,
              normalisedDomain: currentDomain,
              httpStatus: status,
              reason: `Website returned HTTP ${status} (access restricted / rate-limited). Treat as inconclusive.`,
              denylistMatched: false,
              checkedAt,
              sourcesChecked,
            },
          };
        }

        if (status >= 500) {
          return {
            websiteStatus: 'POSSIBLY_BROKEN',
            officialWebsite: currentUrl,
            evidence: {
              checkedUrl: currentUrl,
              normalisedDomain: currentDomain,
              httpStatus: status,
              reason: `Website returned temporary server error HTTP ${status} (attempt ${attemptNumber}). Re-check later.`,
              denylistMatched: false,
              checkedAt,
              sourcesChecked,
            },
          };
        }

        // 404 / 410 / other 4xx -> site responds with missing page
        return {
          websiteStatus: 'POSSIBLY_BROKEN',
          officialWebsite: currentUrl,
          evidence: {
            checkedUrl: currentUrl,
            normalisedDomain: currentDomain,
            httpStatus: status,
            reason: `Website returned HTTP ${status}. Re-check before assuming it has no website.`,
            denylistMatched: false,
            checkedAt,
            sourcesChecked,
          },
        };
      } catch (err) {
        const isAbort = err instanceof Error && err.name === 'AbortError';
        const message = err instanceof Error ? err.message : 'Network error';
        return {
          websiteStatus: 'POSSIBLY_BROKEN',
          officialWebsite: currentUrl,
          evidence: {
            checkedUrl: currentUrl,
            normalisedDomain: currentDomain,
            httpStatus: null,
            reason: isAbort
              ? `Request timed out after ${this.timeoutMs}ms (attempt ${attemptNumber}). Re-check before assuming it is down.`
              : `Connection failed (${message}, attempt ${attemptNumber}). Re-check later.`,
            denylistMatched: false,
            checkedAt,
            sourcesChecked,
          },
        };
      }
    }

    return {
      websiteStatus: 'INCONCLUSIVE',
      officialWebsite: currentUrl,
      evidence: {
        checkedUrl: currentUrl,
        normalisedDomain: currentDomain,
        httpStatus: null,
        reason: `Exceeded redirect limit (${this.maxRedirects}). Could not verify final destination.`,
        denylistMatched: false,
        checkedAt,
        sourcesChecked,
      },
    };
  }

  private async fetchWithTimeout(url: string, method: 'HEAD' | 'GET'): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, this.timeoutMs);

    try {
      return await this.fetchImpl(url, {
        method,
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'FreeFinder-WebsiteVerifier/1.0 (+respectful-check)',
          Accept: 'text/html,application/xhtml+xml,*/*;q=0.8',
        },
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
