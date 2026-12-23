# Deploy for free: TiDB Cloud + Upstash + Render

One Render web service runs the API and the React app. Use the **Singapore** region everywhere,
because the app makes several database calls per request.

`render.yaml` sets everything except the four values you type in: `DATABASE_URL`, `REDIS_URL`,
`ADMIN_EMAIL` and `ADMIN_PASSWORD`. Never commit these. The names of some dashboard buttons may change.

## 1. Database: TiDB Cloud Starter

1. Sign in at https://tidbcloud.com and create a **Starter**, MySQL-compatible instance:
   AWS, region **Singapore**. Leave the spending limit at 0.
2. Open the **SQL Editor** and run:
   ```sql
   CREATE DATABASE booking;
   ```
3. Click **Connect**, choose the **public** endpoint and generate a password. Copy it, it is shown only once.
4. Build the URL from the host, user name (with its prefix, like `abc123.root`) and password:
   ```
   mysql://abc123.root:PASSWORD@gateway01.ap-southeast-1.prod.aws.tidbcloud.com:4000/booking
   ```
   It must end in `/booking`. You do not add TLS options or a certificate: the app always uses TLS for
   `DATABASE_URL`. If the password has special characters, encode it first:
   ```powershell
   [uri]::EscapeDataString("your password")
   ```

## 2. Redis: Upstash

1. Sign in at https://console.upstash.com and create a Redis database: AWS, primary region **Singapore**,
   no read regions, **eviction off** (an evicted key could be a lost job).
2. Copy the **TCP** URL (not the REST URL). It starts with `rediss://` with a double **s**, which means TLS:
   ```
   rediss://default:PASSWORD@NAME.upstash.io:6379
   ```

## 3. Test both URLs from your computer (optional)

This creates the tables, the admin and the demo events in the hosted database.

```powershell
npm run client:build
$env:DATABASE_URL = "mysql://..."
$env:REDIS_URL = "rediss://..."
$env:ADMIN_EMAIL = "you@example.com"
$env:ADMIN_PASSWORD = "a long password"
$env:NODE_ENV = "production"
npm start          # look for "Created the admin and demo events", then open http://localhost:3000
```

Close this terminal afterwards, so the hosted URLs are gone. (`npm test` and `npm run bench:*` ignore
`DATABASE_URL`, because they delete data.)

## 4. GitHub

Create an empty repository on GitHub, then:

```powershell
git remote add origin https://github.com/YOUR-NAME/event-booking.git
git push -u origin master
```

The **Actions** tab should show a green CI run.

## 5. Render

1. At https://dashboard.render.com choose **New → Blueprint** and connect the repository.
2. Render reads `render.yaml` and asks for four values:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | from step 1 |
   | `REDIS_URL` | from step 2 |
   | `ADMIN_EMAIL` | your admin login |
   | `ADMIN_PASSWORD` | a long, unique password, because the site is public |

3. Check that it shows **one** web service on the **Free** plan and no database or Key Value service. Apply it.
4. The first log should contain:
   ```
   Migrations: 001_create_users.sql, 002_create_catalog_and_bookings.sql, 003_create_idempotency_keys.sql
   Created the admin and demo events
   API running on http://localhost:10000
   ```
   (The first two lines are missing if you did step 3.)

After this, every push to the branch deploys again. To change one of the four values later, use the
service's **Environment** page: Render ignores `sync: false` values when a blueprint is updated.

## 6. Check the live app

```powershell
$app = "https://YOUR-SERVICE.onrender.com"
Invoke-RestMethod "$app/health"        # status ok, database up, redis up
Invoke-RestMethod "$app/api/events"    # 3 demo events
```

- In the browser: sign up → hold seats → pay → cancel.
- Login limit: enter a wrong password 11 times; the last one says "Too many requests". Then try to log in from
  your phone **on mobile data**: that must still work. If it is blocked too, all visitors share one limit;
  see `TRUST_PROXY` below.

## What happens at every start

1. Get a database lock, so two servers starting together do not do this twice.
2. Run the migrations that have not run yet. One that stopped halfway is finished.
3. If there are no events, create the admin and three demo events (30, 60 and 90 days ahead) in one transaction.
4. Start the server.

So changing `ADMIN_PASSWORD` later does **not** change the password. To reset it, set the variables from step 3
in a terminal and run `npm run seed`.

The demo events are over after 90 days, and then the list is empty. Add new ones with `POST /api/events` as admin.

## Free limits

| Service | Limit | This app |
|---|---|---|
| Render | 750 hours a month for all your free services; sleeps after 15 min without visitors | The first visit after that takes about a minute. Expired holds are released when it wakes up. |
| Upstash | 500,000 commands a month | Idle, measured: about 36,000 a month even if it never sleeps (206,000 if commands inside BullMQ scripts are counted too). Visitors add to this. |
| TiDB Cloud | 5 GiB of rows and 50 million request units a month | The idle checks are two tiny queries every few seconds |

Idle Redis use is low because the app looks for expired holds in **MySQL** every 15 seconds and adds a BullMQ job
only when there is one. A repeating BullMQ job was measured at about 1.6 million commands a month (820,000 when
run once a minute). `/health` also sends no Redis command, because Render calls it every few seconds.

## Problems

| Log or symptom | Fix |
|---|---|
| `DATABASE_URL must look like ...` | The URL needs a user, a host and `/booking` at the end |
| `Unknown database 'booking'` | Run `CREATE DATABASE booking;` (step 1) |
| `Access denied` | Wrong password, not encoded, or the user name has no prefix |
| `/health` says `redis: down` | Use the `rediss://` TCP URL. The app works without Redis, but expired holds are not released. |
| `Could not get the startup lock` | Another start is still running. Render tries again. |
| Everyone shares one login limit | The proxy addresses changed. Compare `TRUST_PROXY` in `render.yaml` with https://www.cloudflare.com/ips/ |
