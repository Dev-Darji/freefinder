# Project Prompt: AI-Assisted Business Lead Finder & WhatsApp Outreach Platform

> **How to use this prompt:** Paste the whole file into your AI coding tool (Claude Code / Cursor / Copilot) once as project context. Then ask it to build **one phase at a time**, starting with Phase 1. Do not ask for the whole app in one shot.

---

## 0. Role and Working Rules for the AI

You are a senior full-stack engineer and product designer. Build this project incrementally.

1. **Inspect first.** If a project already exists, read its structure, `package.json`, folder conventions and lint rules before writing code. Follow them.
2. **Do not rewrite working code** or swap dependencies without a reason I approve.
3. **One phase per response.** At the end of each phase, give: what was built, how to run it, what to test, and what the next phase will be.
4. **Ask before assuming** only when a decision is blocking. Otherwise, state your assumption in one line and continue.
5. **No fake data in production code.** Mock data is allowed only in Phase 1 and must live in a single `mocks/` folder that is easy to delete.
6. **Never expose secrets** in frontend code. All keys live in backend env vars.
7. Every screen must ship with **loading, empty, error and success states**.

---

## 1. Project Overview

A web app that helps me find local businesses that **do not have an official website**, and approach them with **personalised website-development proposals** through the **official WhatsApp Cloud API**, always with human review and approval.

**Primary goal:** generate leads for my freelance website-development services.

**Core flow:**

```
Search (city + category)  ->  Discover businesses  ->  Verify website status
   ->  Select leads  ->  Generate proposal message  ->  Review / edit / approve
   ->  Check eligibility (consent)  ->  Send via WhatsApp  ->  Track replies & status
```

**Scope:** personal tool first. Architecture (modules, `userId` / `workspaceId` on every record, role-ready auth layer) must allow a later move to multi-user SaaS without a rewrite.

---

## 2. Technology Stack

| Layer | Choice |
|---|---|
| Frontend | React.js (Vite), React Router, TanStack Query |
| Styling | Tailwind CSS (design tokens in `tailwind.config.js`) |
| Icons / charts | lucide-react, Recharts |
| Backend | Node.js + Express.js |
| Database | MongoDB (Mongoose) |
| AI | Google Gemini API (single provider) |
| Business data | Google Places API (or another permitted provider) |
| Messaging | Official WhatsApp Cloud API only |
| Queue | BullMQ + Redis (introduce in Phase 8 or when needed) |
| Validation | Zod (shared schemas where possible) |
| Logging | pino |

---

## 3. UI / UX Specification

This section is as important as the backend. Follow it for every screen.

### 3.1 Design Principles

1. **Clarity over decoration.** Every screen answers one question: "What should I do next?"
2. **Progressive disclosure.** Show the simple version first; advanced filters and details open on demand.
3. **Safe by default.** Anything that sends a message, deletes data or cancels a campaign needs a clear confirmation step.
4. **Status is always visible.** Use consistent badges, colors and icons for lead status, website status and message status.
5. **Fast feedback.** Every action gives immediate visual feedback (button spinner, toast, optimistic update).
6. **Consistency.** One component for each pattern: one table, one badge, one modal, one empty state.

### 3.2 Visual Design System

**Theme:** clean, modern, minimal SaaS look. Light theme by default, dark theme supported through CSS variables.

**Color tokens** (define in Tailwind config; do not hardcode hex in components):

| Token | Light value | Use |
|---|---|---|
| `primary` | Indigo 600 (`#4F46E5`) | Primary buttons, active nav, links |
| `primary-soft` | Indigo 50 | Active nav background, selected row |
| `success` | Emerald 600 | Verified, delivered, converted |
| `warning` | Amber 500 | Awaiting approval, inconclusive |
| `danger` | Rose 600 | Failed, opted out, destructive actions |
| `info` | Sky 600 | Informational banners |
| `surface` | White | Cards, tables |
| `canvas` | Slate 50 | App background |
| `border` | Slate 200 | Dividers, input borders |
| `text` / `text-muted` | Slate 900 / Slate 500 | Body / secondary text |

**Typography:** Inter (fallback: system-ui). Scale: 12 / 14 (body) / 16 / 20 / 24 / 30 px. Page titles 24px semibold, card titles 16px semibold, table text 14px, helper text 12px muted.

**Spacing and shape:** 4px base grid (4, 8, 12, 16, 24, 32). Cards: `rounded-xl`, 1px border, very light shadow. Inputs and buttons: `rounded-lg`, 40px default height.

**Motion:** 150-200ms ease-out transitions only. No decorative animation. Respect `prefers-reduced-motion`.

### 3.3 App Shell and Navigation

- **Desktop (>=1024px):** fixed left sidebar (240px), collapsible to icon-only (72px). Top bar with page title, global search, notifications, profile menu.
- **Tablet (768-1023px):** sidebar collapsed to icons by default.
- **Mobile (<768px):** sidebar becomes a slide-over drawer opened from a hamburger; key actions in a sticky bottom bar where useful.
- **Sidebar items (in order, with icons):** Dashboard, Find Businesses, My Leads, Message Studio, Campaigns, Analytics, Settings.
- Active item uses `primary-soft` background, `primary` text and a 3px left indicator.
- Show small count badges where useful (e.g. "Awaiting Approval: 12" on Message Studio).
- Breadcrumbs on detail pages (e.g. Campaigns > Surat Restaurants).
- Keyboard: `/` focuses global search, `Esc` closes modals and drawers.

### 3.4 Reusable Component Library (build in Phase 1)

Build these once, document them in a simple `/components-preview` route, and reuse everywhere:

- `Button` (primary, secondary, ghost, danger; sizes; loading state; icon support)
- `Input`, `Select`, `MultiSelect`, `Slider` (radius), `Checkbox`, `Switch`, `Textarea`
- `Card`, `StatCard` (label, value, trend, icon, loading skeleton)
- `Badge` / `StatusPill` (one mapping file for all statuses and colors)
- `DataTable` (sortable columns, row selection, sticky header, pagination, column visibility, bulk-action bar)
- `FilterBar` (chips for active filters, "Clear all")
- `Modal`, `Drawer` (side panel for lead details), `ConfirmDialog`
- `Toast` (success, error, info; auto-dismiss; action link)
- `EmptyState` (icon, title, description, primary action)
- `ErrorState` (message, retry button)
- `Skeleton` loaders for cards, tables and text
- `Stepper` (campaign wizard)
- `Tabs`, `Tooltip`, `Dropdown`, `Pagination`
- `WhatsAppPreview` (chat-bubble preview with time and ticks)

### 3.5 Status Color and Label Mapping

One shared file, used by every table, drawer and chart.

**Lead status**

| Status | Color |
|---|---|
| New | Slate |
| Verified | Emerald |
| Selected | Indigo |
| Message Generated | Violet |
| Awaiting Approval | Amber |
| Eligible for Outreach | Teal |
| Contacted | Sky |
| Replied | Blue |
| Interested | Green |
| Not Interested | Gray |
| Converted | Emerald (filled) |
| Opted Out | Rose |

**Website status**

| Status | Color | Tooltip text |
|---|---|---|
| No website detected | Emerald | "No official website found in checked sources." |
| Website available | Slate | "Official website found and reachable." |
| Possibly broken | Amber | "Website did not respond. Re-check before assuming it is down." |
| Inconclusive | Gray | "Could not verify. Treat as unknown." |

**Eligibility (outreach)**

| Status | Color | Meaning shown to user |
|---|---|---|
| Eligible | Green | Has valid opt-in and is not opted out |
| Needs consent | Amber | No opt-in recorded. Cannot send business-initiated message |
| Opted out | Rose | Must never be contacted |
| No phone / invalid | Gray | Cannot send |

### 3.6 Page-by-Page UX

#### Dashboard
- **Top row:** 9 `StatCard`s in a responsive grid (4 / 2 / 1 columns): discovered, without websites, with websites, verified, selected, messages generated, messages sent, interested, converted. Each has an icon and a skeleton while loading.
- **Middle row:** left, "Lead funnel" chart (New -> Verified -> Contacted -> Replied -> Interested -> Converted). Right, "Lead status summary" donut with legend.
- **Bottom row:** "Recent searches" list (city, category, count, time, "Run again" button) and "Campaign activity" timeline.
- **Quick actions:** primary button "Find businesses", secondary "Create campaign".
- **Empty state (new user):** a 3-step onboarding card: 1) Connect APIs in Settings, 2) Run your first search, 3) Review your first messages.
- All numbers come from the API; show "—" while loading, never `0` as a placeholder.

#### Find Businesses
- **Layout:** left filter panel (sticky) + right results area. On mobile, filters open in a bottom sheet.
- **Filters:** city (autocomplete), category (chips with icons), radius slider (1-25 km, shows value), website status (segmented control), max results (10 / 25 / 50 / 100), and a primary "Search" button.
- **Search quota hint:** small text showing "Estimated API usage: N requests" before running, to protect cost.
- **Results:** card/table toggle. Each result shows name, category, address, rating, phone available (icon), website status pill, and a "Save to leads" checkbox.
- **During search:** progress bar with steps ("Finding businesses", "Checking websites", "Saving results"), cancel button.
- **Bulk bar:** appears when rows are selected: "Add N to leads", "Add to list", "Clear".
- **Duplicates:** items already saved show an "In your leads" tag and are disabled for selection.
- **Pagination:** "Load more" button with count (e.g. "Showing 25 of 140").
- **Empty / error:** friendly copy ("No businesses matched. Try a larger radius or a different category.") and a retry action.

#### My Leads
- **Toolbar:** search box, filter chips (category, city, website status, lead status, eligibility, saved list), sort, column visibility, "Export CSV".
- **Table columns:** checkbox, business (name + category below), location, phone (available / missing icon), website status, eligibility, lead status (inline editable dropdown), last contacted, row menu.
- **Selection:** select-all for the current page, plus "Select all N matching filter" link after selecting the page.
- **Bulk action bar (sticky bottom):** Generate messages, Add to list, Change status, Remove, with selected count.
- **Row click** opens a right **Drawer** with: contact info, map link, website verification evidence (what was checked and when), eligibility and consent history, message history, notes, and status timeline.
- **Remove / opt-out actions** use `ConfirmDialog` with undo toast where possible.
- Saved lists in a left sub-navigation or tab strip.

#### Message Studio
- **Three-pane layout (desktop):** left = lead queue with status filter (To generate / Awaiting approval / Approved), centre = editor, right = WhatsApp preview and details.
- **Editor:** language switch (English / Hindi / Gujarati), tone selector (Friendly / Professional), editable textarea with character counter, variable chips (`{{business_name}}`, `{{city}}`, `{{features}}`), "Regenerate" and "Use template" buttons.
- **Source badge** on each message: "AI" or "Template", plus generated time.
- **Preview:** WhatsApp-style bubble using the actual text, with line breaks and bold/italic rendering.
- **Approval:** "Approve" (primary), "Save draft", "Reject". Approved messages show a green check and lock editing unless "Unapprove" is chosen.
- **Batch mode:** top bar "Generate for N selected" with a progress indicator and per-row success/fail marks; failed items show a "Retry" and "Use template" option.
- **AI unavailable banner:** if Gemini quota is exhausted, show an info banner and automatically offer templates.
- **Template manager:** tab for saved templates (create, edit, duplicate, delete, set default per category and language).
- A persistent notice: "Messages are never sent automatically."

#### Campaigns
- **List view:** cards or table with name, status pill, progress bar, key counts, created date, actions (open, pause, resume, cancel).
- **Create campaign wizard (Stepper, 5 steps):**
  1. Basics (name, description)
  2. Select leads (from filter or saved list, shows eligible vs ineligible counts)
  3. Messages (generate, review, approve; shows pending count)
  4. Schedule (send now or later, daily limit, sending window, timezone)
  5. Review and confirm (summary, eligibility check results, final checkbox "I confirm these contacts have consented")
- **Campaign detail:** header with status and Pause / Resume / Cancel; KPI row (selected, eligible, pending approval, scheduled, sent, delivered, failed, replies, interested, opt-outs); delivery chart over time; recipients table with per-message status and error reason; activity log.
- Destructive actions (cancel) require typing the campaign name.
- Ineligible leads are listed separately with the reason, never silently skipped.

#### Analytics
- **Global date range picker** (last 7 / 30 / 90 days, custom) and compare toggle.
- **Charts:** businesses by city (bar), by category (bar), website status split (donut), campaign performance (grouped bar), delivery rate and response rate (line), funnel to converted.
- Each chart has a title, short description, tooltip, empty state and "Export CSV".

#### Settings
- **Tabs:** Integrations, Messaging, Templates, Campaign preferences, Account.
- **Integrations:** cards for Gemini, Places API and WhatsApp showing connection status (Connected / Not connected / Error), "Test connection" button, masked secret fields (never display saved keys; show last 4 characters only).
- **WhatsApp setup:** guided checklist (Business account, phone number ID, token, webhook URL and verify token, approved templates synced).
- **Messaging:** default language, default tone, daily send cap, sending window.
- Unsaved-changes guard and a sticky "Save" bar.

### 3.7 Interaction States (required on every screen)

| State | Requirement |
|---|---|
| Loading | Skeletons that match final layout; no layout jump |
| Empty | Illustration or icon, one sentence, one primary action |
| Error | Plain-language message, retry button, technical detail collapsed |
| Success | Toast, plus inline confirmation where relevant |
| Partial failure | Show which items failed and why, with bulk retry |
| Disabled | Tooltip explains why the action is unavailable |
| Offline / API quota | Banner explaining what still works (e.g. templates) |

### 3.8 Accessibility and Responsiveness

- Target WCAG 2.1 AA: contrast >= 4.5:1, visible focus rings, full keyboard navigation, correct ARIA roles for tables, modals, tabs and toasts.
- Never rely on color alone: every status pill has text, and optionally an icon.
- Tap targets >= 40px on mobile. Tables become stacked cards or horizontally scrollable with a sticky first column on small screens.
- Test at 360, 768, 1024 and 1440px widths.

### 3.9 Copywriting and Microcopy

- Short, plain, action-first labels ("Generate messages", not "Initiate message generation process").
- Honest wording for uncertainty: "No website detected", never "This business has no website".
- Helpful errors: say what happened and what to do next.
- Consent-related UI uses clear, non-technical language.

### 3.10 Frontend Architecture Conventions

```
frontend/src/
  app/            router, providers, layout shell
  components/     ui/ (design-system primitives), shared/ (composed)
  features/
    dashboard/  discovery/  leads/  studio/  campaigns/  analytics/  settings/
      components/  hooks/  api/  types/
  hooks/  lib/  styles/  mocks/ (Phase 1 only)
```

- Server state via TanStack Query; local UI state via React state/Zustand only when needed.
- One API client with interceptors for auth and error normalisation.
- Forms with React Hook Form + Zod.
- No business logic inside components; keep it in hooks and services.

---

## 4. Dashboard (Data Requirements)

Display from **real database aggregates**: total discovered, without websites, with websites, verified leads, selected leads, messages generated, messages sent, interested leads, converted clients. Also recent searches, campaign activity and lead status summary. Use a single `/api/dashboard/summary` endpoint with indexed aggregation queries.

---

## 5. Business Discovery Module

### Filters
City/location, category, radius, website status (No website detected / Website available / Possibly broken / All), max results.

### Categories (initial)
Restaurants, Cafes, Hotels, Gyms, Salons and spas, Real estate agencies, Coaching classes, Retail shops, Interior designers, Other local businesses. Store categories in a config file so more can be added without code changes.

### Data collected
Name, category, address, city, public phone, official website (if any), source reference (place ID / map link), rating (if permitted), website verification status.

### Data-provider compliance (important)
- Read and follow the provider's terms. For Google Places, only store what the terms allow (for example the place ID indefinitely; other fields may need to be refreshed or have caching limits). Put these rules in `docs/data-provider-policy.md` and enforce them in the storage layer.
- Respect quotas; track API usage and show it in Settings.

### Website verification logic (plain backend code, no AI)
1. Read the website URL from the provider data; normalise it.
2. Reject social profiles and directories as "official website" (maintain a denylist: facebook, instagram, justdial, indiamart, zomato, swiggy, tripadvisor, linktr.ee, wa.me, etc.).
3. Check reachability with a timeout, redirect limit and retry with backoff. Treat 5xx and timeouts as **temporary**, not proof of no website. Re-check later before labelling "Possibly broken".
4. Result states: `NO_WEBSITE_DETECTED`, `WEBSITE_AVAILABLE`, `POSSIBLY_BROKEN`, `INCONCLUSIVE`.
5. Store **evidence** (what was checked, HTTP result, timestamp) so the UI can show why.
6. Never state a business has no website unless evidence supports it.

### Also required
Pagination, duplicate prevention across searches (unique key on provider place ID, plus normalised phone + name fallback), and indexed queries.

---

## 6. My Leads Module

Searchable, filterable table (see UI section 3.6). Capabilities: single and multi-select, remove irrelevant leads, saved lists, detail drawer, manual status updates, duplicate prevention, and automatic exclusion of previously contacted or opted-out contacts.

**Lead statuses:** New, Verified, Selected, Message Generated, Awaiting Approval, Eligible for Outreach, Contacted, Replied, Interested, Not Interested, Converted, Opted Out.

Add a **status transition map** in code so invalid jumps (e.g. New -> Converted) are rejected, and log every change in a `statusHistory` array.

---

## 7. AI Message Generation (Gemini)

**Goal: minimum tokens.** Use AI only to write the message text.

- Category -> features mapping lives in a plain JS config (no AI). Example: Restaurant = Digital menu, Food gallery, Location and contact, Table enquiries; Gym = Membership plans, Trainer profiles, Services, Enquiry forms; Salon = Services and pricing, Appointment enquiries, Gallery, Contact information.
- Prompt input is limited to: business name, category, city, 3-4 mapped features, language, tone.
- Separate `services/ai/` module with a provider interface (`generateMessage(input)`), so Gemini can be swapped later.
- Structured JSON output validated with Zod; set `maxOutputTokens`; low temperature.
- Batch carefully (for example several businesses per request when safe, with per-item results).
- Cache in MongoDB keyed by a hash of (business id, language, tone, features, template version). Regenerate only on request or when business data changes.
- Do not invent facts (no made-up ratings, awards, prices, years in business).
- Fallback to predefined templates when AI fails or quota is exhausted; mark the source as `template`.
- Message rules: short, polite, WhatsApp-friendly, includes a clear opt-out line, avoids spammy claims.

**Example output**

```json
{
  "businessName": "Royal Spice Restaurant",
  "suggestedFeatures": ["Digital Menu", "Food Gallery", "Table Enquiry"],
  "message": "Hello Royal Spice Restaurant! We help restaurants build professional websites featuring digital menus, food galleries and enquiry functionality. Would you be interested in seeing a demo? Reply STOP to opt out."
}
```

---

## 8. Message Studio (Functional Requirements)

View, edit, regenerate, batch-generate, WhatsApp preview, language (English / Hindi / Gujarati), reusable templates, generation status and errors, save approved messages. **Messages are never sent automatically**; everything goes through review and approval.

---

## 9. WhatsApp Integration (Official Cloud API Only)

- No unofficial libraries, no WhatsApp Web automation.
- Secure storage of phone number ID, access token, app secret and webhook verify token (env vars or a secrets manager; encrypted if stored in DB).
- Business-initiated messages must use **pre-approved templates**; free-form text only inside the allowed customer-service window.
- Verify webhook signatures; process delivery statuses (sent, delivered, read, failed) and inbound replies idempotently.
- Handle API errors, rate limits and retries with backoff; prevent duplicate sends with an idempotency key per (campaign, lead).
- Maintain an **opt-in / opt-out ledger** (who, when, source). Detect STOP-style replies and mark `Opted Out` immediately.
- **Consent rule:** a publicly listed phone number is **not** consent. Only leads with a recorded, valid basis for contact are marked `Eligible`; all others show "Needs consent" and are blocked from sending. Provide a place to record consent source (e.g. they messaged first, inbound enquiry, signed form).
- Follow WhatsApp Business messaging policy and applicable privacy law (including India's DPDP Act).

---

## 10. Campaign Management

Create campaigns from saved selections via the wizard in section 3.6.

**Dashboard counts:** total selected, eligible, pending approval, scheduled, sent, delivered, failed, replies, interested, opt-outs.

**Controls:** pause, resume, cancel. Daily caps, sending windows and gentle pacing; no aggressive bulk sending and no workarounds for platform limits.

**Statuses:** Draft, Scheduled, Running, Paused, Completed, Cancelled, Failed.

---

## 11. Analytics

Businesses by city and category, businesses without websites, campaign performance, delivery rate, response rate, interested leads, converted clients. All numbers from real database aggregations (indexed, cached briefly where useful).

---

## 12. Settings

Gemini config, discovery API config, WhatsApp config, default language, default templates, campaign preferences, account settings. Secrets are write-only in the UI and never returned by the API in full.

---

## 13. Backend Structure

```
backend/src/
  config/            env validation (Zod), constants, category-feature map
  controllers/
  routes/
  models/            Lead, Search, Message, Template, Campaign, Consent, ApiUsage
  middleware/        auth, validate, error handler, rate limiter
  services/
    business/  website-verification/  ai/  whatsapp/  campaigns/  analytics/
  utils/
  jobs/              BullMQ workers
  webhooks/          WhatsApp webhook handler
  app.js
  server.js
```

Standards: consistent response envelope (`{ success, data, error }`), request validation on every route, centralised error handling, structured logging, helmet, CORS allow-list, rate limiting, `userId` on every record, and indexes for common queries.

---

## 14. Security and Privacy Checklist

- Secrets only in env vars; `.env.example` provided; `.env` git-ignored.
- Authentication from the start (even for one user), JWT or session with httpOnly cookies.
- Encrypt stored third-party tokens; mask in logs.
- Store only the personal data needed; provide delete/export for a lead.
- Audit log for sends, approvals and consent changes.

---

## 15. Implementation Phases

| Phase | Deliverable | Done when |
|---|---|---|
| 1 | App shell, design system, all pages as UI with mock data | All 7 pages navigable, responsive, all states visible, `/components-preview` works |
| 2 | Business discovery UI + Places API integration | Real search returns paginated, de-duplicated results |
| 3 | Website detection and verification | 4 states with evidence; social/directory links rejected |
| 4 | Lead management | Filters, selection, lists, drawer, status rules, exclusions |
| 5 | Message Studio with templates | Edit, approve, preview, languages, template manager |
| 6 | Gemini integration | JSON output, caching, batch, fallback to templates |
| 7 | WhatsApp Cloud API | Template send, webhooks, opt-out ledger, idempotency |
| 8 | Campaigns and scheduling | Wizard, queue, pause/resume/cancel, delivery tracking |
| 9 | Analytics, tests, optimisation | Real aggregates, test coverage on core logic, performance pass |

**Start with Phase 1 only.** Do not implement later phases until I confirm.

### Phase 1 Acceptance Checklist
- [ ] Vite + React + Tailwind set up with design tokens from section 3.2
- [ ] Layout shell with collapsible sidebar, top bar, mobile drawer
- [ ] All components from section 3.4 built and shown in `/components-preview`
- [ ] Shared status mapping file (section 3.5)
- [ ] Dashboard, Find Businesses, My Leads, Message Studio, Campaigns, Analytics, Settings pages built per section 3.6 using mock data from `mocks/`
- [ ] Loading, empty, error states demonstrable (e.g. via a dev toggle)
- [ ] Keyboard navigation and focus styles work
- [ ] Looks correct at 360 / 768 / 1024 / 1440px
- [ ] No hardcoded colors outside tokens; no secrets in frontend

---

## 16. Testing Expectations

- Unit tests for: website verification classifier, status transitions, category-feature mapping, message cache key, eligibility rules.
- Integration tests for: discovery de-duplication, webhook processing, campaign send idempotency.
- Mock Gemini, Places and WhatsApp in tests; never call real APIs in CI.

---

## Final Objective

I select a city and category, discover businesses with no official website, review the evidence, choose suitable leads, generate and approve personalised proposals, confirm consent and eligibility, and run controlled WhatsApp campaigns, all through a clean, fast and trustworthy interface that keeps AI usage and operating cost low.



Language: TypeScript everywhere (strict mode on, no `any`).
- Frontend: React + Vite + TypeScript
- Backend: Node.js + Express + TypeScript (tsx for dev, tsc for build)
- Shared package: /shared with Zod schemas, enums (LeadStatus, WebsiteStatus,
  CampaignStatus, Eligibility) and inferred types used by both frontend and backend
- Mongoose models fully typed; API responses typed end-to-end
- ESLint + Prettier; no implicit any; no unchecked type assertions


# ADDENDUM: Language, Responsiveness and Mobile (APK) Readiness

This addendum overrides the stack, UI and phase details in the main prompt wherever they conflict.

## A. Language: TypeScript everywhere

- Use TypeScript in strict mode for frontend, backend and shared code. No `any`, no unchecked type assertions.
- Frontend: React + Vite + TypeScript + Tailwind CSS.
- Backend: Node.js + Express + TypeScript (tsx for dev, tsc for build).
- Repo layout (single repo):
    /frontend   React app
    /backend    Express API
    /shared     Zod schemas, enums and inferred types used by both sides
- Put these in /shared: LeadStatus, WebsiteStatus, CampaignStatus, Eligibility, MessageStatus, API request/response schemas.
- Validate all external data (API input, Gemini JSON, WhatsApp webhooks) with Zod.
- ESLint + Prettier configured from the start.

## B. Current focus: responsive website first

Priority now: a fully responsive web app. APK comes later, but the code must be ready for it.

Responsive requirements:
- Mobile-first CSS. Design for 360px first, then scale up to 768, 1024 and 1440px.
- The same codebase must feel good on phone, tablet and desktop. No separate mobile site.
- Navigation: sidebar on desktop, drawer on mobile, optional bottom tab bar on mobile for the 4-5 most used pages (Dashboard, Leads, Studio, Campaigns, More).
- Tables become stacked cards on small screens (not just horizontal scroll). Keep key info and primary action visible per card.
- Filters open in a bottom sheet on mobile. Modals become full-screen sheets on mobile.
- Tap targets at least 44px. Inputs use correct `inputmode` and `type` so mobile keyboards are right.
- Use `100dvh`, not `100vh`. Respect safe-area insets (`env(safe-area-inset-*)`) for notches and gesture bars.
- No hover-only interactions. Every hover feature must have a tap equivalent.
- Test at 360, 412, 768, 1024 and 1440px. Include a viewport meta tag with `viewport-fit=cover`.
- Performance on mid-range phones: route-level code splitting, lazy-loaded charts, virtualized long lists, optimized images, small bundles.

## C. APK-compatible architecture (build later, design now)

Target approach for the APK phase: wrap the same React web app using Capacitor. Do NOT build the APK now, but follow these rules so it works without a rewrite.

1. Single web codebase. No browser-only hacks that break inside an Android WebView.
2. Platform abstraction layer in /frontend/src/platform/ with one interface and a web implementation. Components never call browser or device APIs directly. Wrap:
   - storage (get/set/remove)
   - sharing and clipboard
   - opening external links (including WhatsApp links)
   - file download/export
   - network status
   - notifications (later)
   - back-button handling
   - safe-area values
3. No direct `localStorage` / `window` / `document` access in feature code. Go through the platform layer, so it can be swapped to Capacitor plugins later.
4. API base URL comes from an env variable (e.g. VITE_API_BASE_URL). Never use relative `/api` assumptions that only work on the same origin.
5. Auth must work without relying on cookies alone. Support bearer tokens (access + refresh) stored through the platform storage layer. Cookie-based auth may be offered for web only.
6. Backend CORS allow-list must be configurable and ready to include mobile WebView origins (for example `capacitor://localhost` and `http://localhost`) as well as the web domain.
7. Routing must work when the app is served from local files in a WebView: use a router mode that does not need server-side rewrites, or make the base path configurable.
8. All backend traffic over HTTPS in production. No mixed content.
9. No secrets in the app bundle. Gemini, Places and WhatsApp keys stay on the backend only. The app only talks to my backend.
10. Handle Android back button, offline/online state and app pause/resume gracefully (via the platform layer; stub on web).
11. Avoid libraries that need Node polyfills or depend on desktop-only browser features.
12. Use PWA basics now (web manifest, icons, theme color, service worker only if safe). This also makes it installable from the browser as an early "app".
13. All user-facing links to WhatsApp use standard `https://wa.me/...` style links where a manual action is needed, opened through the platform layer's external-link function.
14. Dates, numbers and language (English / Hindi / Gujarati) use Intl APIs and a proper i18n setup. Fonts must support Devanagari and Gujarati scripts.

## D. Phase changes

Phase 1 now additionally includes:
- TypeScript strict setup, /shared package, ESLint + Prettier
- Responsive layouts for every page, tested at the five widths above
- /platform abstraction layer with web implementation and stubs
- PWA manifest and icons
- Env-based API base URL and configurable CORS list

Add a final phase:
- Phase 10: Android APK using Capacitor. Add Android project, configure app id, icons, splash screen, permissions, back-button behavior, deep links, release signing, and test on a real device. Document the build steps.

## E. Acceptance checklist (Phase 1 additions)

- [ ] TypeScript strict passes with zero `any`
- [ ] Shared enums and Zod schemas used by both frontend and backend
- [ ] All 7 pages usable at 360px with no horizontal page scroll
- [ ] Tables render as cards on mobile
- [ ] Filters and modals use bottom sheet / full-screen on mobile
- [ ] No direct localStorage/window/document usage outside /platform
- [ ] API base URL and CORS origins configurable via env
- [ ] App installable as PWA from a mobile browser
- [ ] Lighthouse mobile score reviewed (performance and accessibility)