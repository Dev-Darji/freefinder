# API Keys & Full App Setup Guide (Gemini, Places, WhatsApp & MongoDB)

This guide explains step-by-step how to obtain every required credential—especially your **Google Gemini API key**—and exactly where to place each key so the FreeFinder website works end-to-end.

---

## Quick Overview: Where Keys Go

You have **two ways** to store API keys in this project. **Both work automatically**, and keys entered in the **Settings** UI are encrypted at rest with AES-256-GCM in MongoDB (and take priority per workspace over `.env` defaults):

| Method                     | Where to Put Keys                              | Best For                                                               |
| -------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------- |
| **Method A (`.env` file)** | Root `.env` file (`d:\DEV\projects\test\.env`) | Initial server setup, self-hosting, Docker, single-workspace use       |
| **Method B (Website UI)**  | App **Settings -> Integrations** tab           | Updating or testing keys directly from your browser without restarting |

> **Security rule:** Never place `GEMINI_API_KEY`, `GOOGLE_PLACES_API_KEY`, or `WHATSAPP_ACCESS_TOKEN` inside `frontend/` or prefix them with `VITE_`. Only the backend handles secrets.

---

## 1. Create Your Root `.env` File First

In the project root (`d:\DEV\projects\test`), copy `.env.example` to `.env`:

```powershell
Copy-Item .env.example .env
```

Set these core settings in `.env` before adding API keys:

```env
NODE_ENV=development
PORT=4000
CLIENT_ORIGIN=http://localhost:5173,http://localhost,capacitor://localhost

VITE_API_BASE_URL=http://localhost:4000
VITE_ROUTER_MODE=browser

# MongoDB connection (Local MongoDB or MongoDB Atlas URI)
MONGODB_URI=mongodb://localhost:27017/lead-finder

# Auth secrets (generate strong random strings for production)
JWT_SECRET=replace-with-a-random-32-character-secret
JWT_REFRESH_SECRET=replace-with-another-random-32-character-secret
# 64 hex characters (32 bytes) used to AES-256-GCM encrypt keys stored via Settings UI
TOKEN_ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef

# Workspace sign-in credentials you will type on the Login screen
WORKSPACE_ADMIN_EMAIL=you@example.com
WORKSPACE_ADMIN_PASSWORD=your-strong-password
WORKSPACE_ADMIN_NAME=Your Name
```

> **Tip:** Make sure `TOKEN_ENCRYPTION_KEY` stays constant once you save keys via the Settings UI; changing it prevents decrypting previously saved keys.

---

## 2. How to Get & Place Your Google Gemini API Key (Required for AI Message Studio)

### Step A: Generate the Gemini Key

1. Open **[Google AI Studio — API Keys](https://aistudio.google.com/apikey)** in your browser and sign in with your Google account.
2. Click **"Create API key"** (top-right or center button).
3. Choose an existing Google Cloud project (or click **"Create API key in new project"**).
4. Google AI Studio generates a key starting with `AIza...`. Click **Copy** and store it safely.
5. _(Optional)_ In AI Studio's plan details, check your free-tier rate limits or link a Cloud billing account if you expect high batch volume. When free quota is exhausted, Message Studio automatically switches to your saved fallback templates so work never stops.

### Step B: Where to Place Your Gemini Key

Pick **either** Option 1 or Option 2:

#### Option 1: Place in Root `.env`

Open `.env` and add your copied key:

```env
GEMINI_API_KEY=AIzaSyYourCopiedGeminiKeyHere
GEMINI_MODEL=gemini-3.5-flash-lite
```

Then restart the backend (`npm run dev:backend`) if it is already running.

#### Option 2: Paste Directly in Website Settings UI

1. Open the app in your browser (`http://localhost:5173/owner-login`) and sign in with `WORKSPACE_ADMIN_EMAIL` / `WORKSPACE_ADMIN_PASSWORD`.
2. Go to **Settings** -> **Integrations**.
3. Locate the **Google Gemini API** card and paste your `AIza...` key into **"Write-only API credential"**.
4. Click **Save** on the bottom action bar (this encrypts and stores the key in MongoDB; full keys are never returned to the browser again).
5. Click **Test connection** on the Gemini card—you should see a green **"Connected"** confirmation.

---

## 3. How to Get & Place Google Places API Key (Required for Finding Local Businesses)

Without this key, **Find Businesses (`/discover`)** cannot query live businesses.

### Step A: Enable Places API (New)

1. Go to **[Google Cloud Console](https://console.cloud.google.com/)**.
2. Create or select a Cloud project (you can reuse the same project from Gemini or make a separate one).
3. Ensure a billing account is linked to the project (Google Cloud includes a recurring monthly credit).
4. Open **APIs & Services -> Library**, search for **Places API (New)** (`places.googleapis.com`), and click **Enable**.
5. Open **APIs & Services -> Credentials -> + Create Credentials -> API key**.
6. _(Recommended security)_ Edit the key -> under **API restrictions**, choose **Restrict key** and allow only **Places API (New)**.

### Step B: Where to Place the Places Key

- **In `.env`:**
  ```env
  GOOGLE_PLACES_API_KEY=AIzaSyYourGooglePlacesKeyHere
  PLACES_DAILY_QUOTA_LIMIT=250
  PLACES_CACHE_TTL_DAYS=30
  ```
- **Or in Website UI:** **Settings -> Integrations -> Google Places API** -> paste key -> **Save** -> click **Test connection**.

---

## 4. How to Get & Place Official WhatsApp Cloud API Credentials (For Sending Messages & Webhooks)

1. Go to **[Meta for Developers](https://developers.facebook.com/)** and create a **Business** app.
2. Add the **WhatsApp** product to the app and finish linking your Meta Business Portfolio.
3. Open **WhatsApp -> API Setup**:
   - Copy **Phone number ID** -> `WHATSAPP_PHONE_NUMBER_ID`
   - Copy **WhatsApp Business Account ID** -> `WHATSAPP_BUSINESS_ACCOUNT_ID`
4. Create a permanent token (temporary test tokens expire in 24 hours):
   - Go to **Meta Business Settings -> Users -> System Users** -> create an Admin System User -> generate a permanent token with `whatsapp_business_messaging` and `whatsapp_business_management` permissions.
   - Copy it -> `WHATSAPP_ACCESS_TOKEN`
5. Go to **App Settings -> Basic** -> reveal and copy **App Secret** -> `WHATSAPP_APP_SECRET` (used to cryptographically verify `X-Hub-Signature-256` on webhooks).
6. Choose your own random secret token string for Meta webhook verification -> `WHATSAPP_WEBHOOK_VERIFY_TOKEN`.
7. Place them in `.env` **or** in **Settings -> Integrations -> WhatsApp Cloud API Setup Checklist** -> click **Save** -> **Test connection**.
8. When deployed on HTTPS (or exposed locally via a tunnel like Cloudflare Tunnel / ngrok for webhook testing), enter `<your-backend-url>/api/webhooks/whatsapp` and your `WHATSAPP_WEBHOOK_VERIFY_TOKEN` inside Meta **WhatsApp -> Configuration -> Webhook**, and subscribe to the `messages` field.

---

## 5. Database (MongoDB) & Optional Redis Setup

### MongoDB (`MONGODB_URI`)

- **Cloud (Easiest — Free Tier):** Create a free cluster on **[MongoDB Atlas](https://www.mongodb.com/atlas)**, allow your IP in **Network Access**, create a DB user, and paste the `mongodb+srv://...` connection string into `.env` as `MONGODB_URI=...`.
- **Local Windows:** Install MongoDB Community Server so `mongodb://localhost:27017/lead-finder` is reachable locally.

### Redis (`REDIS_URL`) — Optional

- Used in Phase 8 when running BullMQ background campaign queues (`REDIS_URL=redis://localhost:6379`).
- If `REDIS_URL` is left blank in `.env`, the backend skips Redis startup gracefully and dispatches campaigns on demand via **Campaign Detail -> Dispatch batch**.

---

## 6. Running & Verifying Everything Works

Start MongoDB, then open two terminals in `d:\DEV\projects\test`:

```powershell
# Terminal 1 — Start backend API on http://localhost:4000
npm run dev:backend
```

```powershell
# Terminal 2 — Start frontend app on http://localhost:5173
npm run dev
```

Verify your setup inside the app:

1. Open `http://localhost:5173/owner-login` and sign in using `WORKSPACE_ADMIN_EMAIL` / `WORKSPACE_ADMIN_PASSWORD` from `.env`.
2. Open **Settings -> Integrations** and click **Test connection** on **Google Gemini API**, **Google Places API**, and **WhatsApp Cloud API**.
3. Open **Find Businesses** (`/discover`), search a city & category, and verify businesses return with website checks.
4. Save a lead, open **Message Studio** (`/studio`), generate a proposal with Gemini, edit/approve it, and confirm consent in **My Leads** (`/leads`) before launching a **Campaign** (`/campaigns`).

---

## Troubleshooting

| Symptom                                              | Cause & Fix                                                                                                          |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `GEMINI_NOT_CONFIGURED` / AI badge shows unavailable | Set `GEMINI_API_KEY` in `.env` or save it in **Settings -> Integrations -> Google Gemini API**.                      |
| `PLACES_NOT_CONFIGURED` on Search                    | Enable **Places API (New)** + Billing in Google Cloud and add `GOOGLE_PLACES_API_KEY` in `.env` or Settings.         |
| Gemini connection check fails with `400` / `403`     | Key was copied incorrectly, restricted to wrong APIs, or deleted in AI Studio.                                       |
| Login fails with `401 Invalid email or password`     | Verify `WORKSPACE_ADMIN_EMAIL` and `WORKSPACE_ADMIN_PASSWORD` in root `.env` (restart backend after editing `.env`). |
| Backend exits at startup on MongoDB                  | `MONGODB_URI` is unreachable. Check local `mongod` service or Atlas IP whitelist.                                    |
