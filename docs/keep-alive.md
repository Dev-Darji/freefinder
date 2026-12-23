# Keeping the Render backend awake

The backend runs on Render's **free** web service plan. Render spins a free web service
down after **15 minutes without inbound traffic**, and the next request then waits about
a minute while it starts again. Any inbound HTTP request resets that 15-minute timer, so
two external schedulers ping a cheap health endpoint around the clock.

Nothing runs inside the backend for this: a sleeping service cannot wake itself.

## The endpoint

`GET https://freefinder.onrender.com/api/health`

```json
{
  "success": true,
  "data": {
    "status": "ok",
    "message": "Backend is running",
    "database": "connected",
    "uptimeSeconds": 5321,
    "timestamp": "2026-12-23T06:15:00.000Z"
  },
  "error": null
}
```

- No database query (it reads Mongoose's in-memory connection state), no auth, no business logic.
- No configuration, keys or versions in the response. `Cache-Control: no-store`.
- Mounted before the API rate limiter, so pings never get a 429 and never use up the
  request budget that real users share.
- `uptimeSeconds` resets to 0 whenever the instance restarts. If it keeps growing between
  pings, the service has not slept.

## The schedulers

| Scheduler | Role | Schedule | Where to see results |
| --- | --- | --- | --- |
| [cron-job.org](https://cron-job.org) (free) | Primary | Every 10 min at :00, :10, :20 … | cron-job.org → Job → History |
| GitHub Actions (`.github/workflows/keep-render-awake.yml`) | Backup | Every 10 min at :03, :13, :23 … | GitHub → Actions → "Keep Render backend awake" |

Together they ping about every 5 minutes; either one alone still pings inside the
15-minute window. GitHub is only the backup because its scheduled runs are best-effort:
they can start late or be skipped when Actions is busy.

### Set up cron-job.org (one time, about 3 minutes)

1. Sign up at https://cron-job.org (free, no card).
2. **Create cronjob**:
   - Title: `FreeFinder keep-alive`
   - URL: `https://freefinder.onrender.com/api/health`
   - Execution schedule: **Every 10 minutes**
3. Advanced (optional but useful):
   - Request method: `GET`
   - Timeout: the maximum the free plan allows. A wake-up can take about a minute,
     so a ping that hits a sleeping instance may be logged as a timeout even though it
     woke the service. Later pings will show 200.
   - Treat only HTTP 200 as success.
4. Notifications: turn on **email on failure** (and "on success after failure"), so you
   hear when the backend goes down.
5. Save, then press **Run now** once and check the History tab shows `200 OK`.

### GitHub Actions backup

Already in the repo. It runs on its own once the workflow is on the default branch.

- Run it by hand: Actions → "Keep Render backend awake" → **Run workflow**.
- Each run's **Summary** shows time, HTTP status, response time, attempt, instance uptime
  and database state. Failed runs are red, and GitHub emails the repo owner about them
  (depending on your notification settings).
- GitHub disables scheduled workflows in a public repo after 60 days without repository
  activity. Re-enable it from the Actions tab if that happens.

## Checking that it works

1. Open https://freefinder.onrender.com/api/health in a browser: it should answer at once
   with `"status": "ok"`.
2. cron-job.org History: a row every 10 minutes, all `200`, response times under a second
   or two.
3. GitHub Actions Summary: response time under ~10 s means the instance was already awake.
4. Render dashboard → the service → **Logs**: every ping appears as a `GET /api/health`
   request line with status 200. Render → **Events** shows restarts and deploys.
5. Compare `uptimeSeconds` across a few hours. It should only drop to near 0 after a
   deploy or a crash, never in between.

## Limits and costs

- **Free instance hours:** Render gives each workspace **750 free instance hours per
  month**. One service awake all month uses 720–744 hours, so this fits **only if this
  is the only free web service in the workspace that stays awake**. If the hours run out,
  Render suspends all free web services in the workspace until the next month.
- **Restarts still happen:** deploys, crashes and Render maintenance restart the
  instance. The pings make the next start quick but cannot prevent restarts.
- **Local disk is not kept** when a free instance restarts; the app keeps its data in
  MongoDB, so this does not matter here.
- **No sleep at all, guaranteed:** use a paid instance (Render's Starter plan or above),
  which does not spin down. Then remove the cron-job.org job and this workflow.
