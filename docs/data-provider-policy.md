# Data Provider Policy (Business Discovery)

This policy defines the storage, caching, attribution, and quota rules enforced by the backend storage layer in `backend/src/services/business/providerPolicy.ts` and Mongoose models.

## 1. Google Places API Terms Compliance

1. **Place IDs (`placeId`):**
   - Google Place IDs may be stored indefinitely (`Lead.placeId`) as canonical unique identifiers across searches and de-duplication checks.
2. **Cached Place Attributes (Name, Address, Phone, Rating, Map Link, Website URL):**
   - Cached discovery search snapshots (`Search` collection) expire automatically after **30 days** (`PLACES_CACHE_TTL_DAYS`, default `30`) via a MongoDB TTL index on `expiresAt`.
   - Stored `Lead` records track `providerSyncedAt` and `providerDataExpiresAt` (`now + 30 days`). When provider fields pass their refresh window, the storage layer flags them as stale (`needsProviderRefresh`) so they are refreshed from the provider rather than cached indefinitely without revalidation.
   - User-authored fields (`notes`, `leadStatus`, `statusHistory`, `consentHistory`, `listIds`, `messageHistory`) are owned by the user workspace and never expired by provider TTLs.
3. **Field Masks & Cost Protection:**
   - Places Text Search calls request only the minimum required field mask (`places.id`, `places.displayName`, `places.formattedAddress`, `places.nationalPhoneNumber`, `places.internationalPhoneNumber`, `places.websiteUri`, `places.googleMapsUri`, `places.rating`, `places.userRatingCount`, `places.primaryTypeDisplayName`) to minimize API billing tier and payload size.
4. **No Bulk Scraping / Resale:**
   - Discovery is triggered only by explicit user search actions with bounded `maxResults` (`10 | 25 | 50 | 100`) and rate limiting.
   - All requests are logged to `ApiUsage` and guarded against `PLACES_DAILY_QUOTA_LIMIT`.
5. **UI Attribution & Honesty:**
   - Never claim `"This business has no website"`; always show `"No website detected"` along with verification evidence and check timestamp.
