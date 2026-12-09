# FreeFinder — Business Lead Finder & Compliant WhatsApp Outreach Platform

A responsive, consent-first full-stack web platform for discovering local businesses without official websites, verifying URLs, drafting tailored English/Hindi/Gujarati proposals with Google Gemini (with human approval locks), and dispatching outreach via the official WhatsApp Cloud API.

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, Recharts
- **Backend:** Node.js, Express, TypeScript, Mongoose (MongoDB), Zod, Pino, BullMQ (optional Redis)
- **Shared:** Monorepo workspace (`@lead-finder/shared`) for enums, constants, and Zod API schemas

## Documentation

- **[API Keys & Full Setup Guide (`docs/API_KEYS_SETUP_GUIDE.md`)](docs/API_KEYS_SETUP_GUIDE.md)** — Step-by-step instructions to get your **Gemini API key**, **Google Places API key**, **WhatsApp Cloud API credentials**, and **MongoDB URI**, plus where to place them.
- **[Data Provider Policy (`docs/data-provider-policy.md`)](docs/data-provider-policy.md)** — Caching TTL, Place ID retention, minimal field masks, and daily quota rules.

## Quick Start

1. Install dependencies:
   ```powershell
   npm install
   ```
2. Configure environment variables:
   ```powershell
   Copy-Item .env.example .env
   ```
   Follow [docs/API_KEYS_SETUP_GUIDE.md](docs/API_KEYS_SETUP_GUIDE.md) to fill in `MONGODB_URI`, workspace login credentials, and API keys (or paste API keys later inside **Settings -> Integrations**).
3. Start development servers:
   ```powershell
   # Terminal 1 (API on port 4000)
   npm run dev:backend

   # Terminal 2 (Frontend on port 5173)
   npm run dev
   ```
4. Verify build, types, lint, formatting, and tests:
   ```powershell
   npm run format:check
   npm run build
   npm run typecheck
   npm run test
   npm run lint
   ```
