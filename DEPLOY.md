# Deploy for free: TiDB Cloud + Upstash + Render

One Render web service runs the API and the React app. Use the **Singapore** region everywhere,
because the app makes several database calls per request.

`render.yaml` sets everything except the six values you type in: `DB_HOST`, `DB_USER`, `DB_PASSWORD`,
`REDIS_URL`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Never commit these. The four payment values are optional, see step 7. The names of some dashboard buttons may change.

## 1. Database: TiDB Cloud Starter

1. Sign in at https://tidbcloud.com and create a **Starter**, MySQL-compatible instance:
   AWS, region **Singapore**. Leave the spending limit at 0.
2. Open the **SQL Editor** and run:
   ```sql
   CREATE DATABASE booking;
   ```
3. Click **Connect**, choose the **public** endpoint and generate a password. Copy it, it is shown only once.
4. Note these three values. Copy them exactly as shown, without encoding anything:

   | Variable | Example |
   |---|---|
   | `DB_HOST` | `gateway01.ap-southeast-1.prod.aws.tidbcloud.com` |
   | `DB_USER` | `abc123.root` (with its prefix) |
   | `DB_PASSWORD` | the generated password |

   `render.yaml` already sets `DB_PORT=4000`, `DB_NAME=booking` and `DB_SSL=true` (TLS on, certificate
   checked). You do not need to download a certificate.

One `DATABASE_URL` (`mysql://user:password@host:4000/booking`, special characters encoded) also works.
If it is set, the app ignores the `DB_*` variables.

## 2. Redis: Upstash

1. Sign in at https://console.upstash.com and create a Redis database: AWS, primary region **Singapore**,
   no read regions, **eviction off** (an evicted key could be a lost job).
2. Copy the **TCP** URL (not the REST URL). It starts with `rediss://` with a double **s**, which means TLS:
   ```
   rediss://default:PASSWORD@NAME.upstash.io:6379
   ```

## 3. Test both services from your computer (optional)

This creates the tables, the admin and the demo events in the hosted database.

```powershell
npm run client:build
$env:DB_HOST = "gateway01...tidbcloud.com"
$env:DB_PORT = "4000"
$env:DB_USER = "abc123.root"
$env:DB_PASSWORD = 'the password'    # single quotes, so PowerShell does not change a $
$env:DB_NAME = "booking"
$env:DB_SSL = "true"
$env:REDIS_URL = "rediss://..."
$env:ADMIN_EMAIL = "you@example.com"
$env:ADMIN_PASSWORD = "a long password"
$env:NODE_ENV = "production"
npm start          # look for "Added 25 demo events", then open http://localhost:3000
```

Close this terminal afterwards, so the hosted values are gone. (`npm test` and `npm run bench:*` delete data, so they
ignore `DATABASE_URL` and refuse to run with `DB_SSL=true`.)

## 4. GitHub

Create an empty repository on GitHub, then:

```powershell
git remote add origin https://github.com/YOUR-NAME/event-booking.git
git push -u origin master
```

The **Actions** tab should show a green CI run.

## 5. Render

1. At https://dashboard.render.com choose **New → Blueprint** and connect the repository.
2. Render reads `render.yaml` and asks for these values. Leave `PAYMENT_PROVIDER` and `RAZORPAY_*` empty for now
   (empty = mock payment):

   | Variable | Value |
   |---|---|
   | `DB_HOST`, `DB_USER`, `DB_PASSWORD` | from step 1 |
   | `REDIS_URL` | from step 2 |
   | `ADMIN_EMAIL` | your admin login |
   | `ADMIN_PASSWORD` | a long, unique password, because the site is public |

3. Check that it shows **one** web service on the **Free** plan and no database or Key Value service. Apply it.
4. The first log should contain:
   ```
   Migrations: 001_create_users.sql, 002_create_catalog_and_bookings.sql, 003_create_idempotency_keys.sql, 004_create_payments.sql, 005_add_event_category.sql
   Added 25 demo events
   API running on http://localhost:10000
   ```
   (The first two lines are missing if you did step 3.)

After this, every push to the branch deploys again. To change one of the six values later, use the
service's **Environment** page: Render ignores `sync: false` values when a blueprint is updated.

If your service was created when `render.yaml` still used `DATABASE_URL`: add `DB_HOST`, `DB_USER` and
`DB_PASSWORD` on that page yourself, then delete `DATABASE_URL`, because it wins over the `DB_*` variables.

## 6. Check the live app

```powershell
$app = "https://YOUR-SERVICE.onrender.com"
Invoke-RestMethod "$app/health"        # status ok, database up, redis up
Invoke-RestMethod "$app/api/events"    # the first 10 of 25 demo events
```

- In the browser: sign up → hold seats → pay → cancel.
- Login limit: enter a wrong password 11 times; the last one says "Too many requests". Then try to log in from
  your phone **on mobile data**: that must still work. If it is blocked too, all visitors share one limit;
  see `TRUST_PROXY` below.

## 7. Razorpay (Test Mode)

Optional. Without it the app uses the mock payment. No real money moves in Test Mode.

1. Sign in at https://dashboard.razorpay.com and switch to **Test Mode**.
2. Under **Account & Settings → API Keys**, generate a key. Copy the **Key Id** (`rzp_test_...`) and the **Key Secret**,
   which is shown only once.
3. Make up a webhook secret:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
4. In Render, open the service's **Environment** page, add these four and save. Render deploys again.

   | Variable | Value |
   |---|---|
   | `PAYMENT_PROVIDER` | `razorpay` |
   | `RAZORPAY_KEY_ID` | the Key Id |
   | `RAZORPAY_KEY_SECRET` | the Key Secret |
   | `RAZORPAY_WEBHOOK_SECRET` | the secret from step 3 |

5. In Razorpay, still in Test Mode: **Account & Settings → Webhooks → + Add New Webhook**.
   - URL: `https://YOUR-SERVICE.onrender.com/api/webhooks/razorpay`
   - Secret: the same one as `RAZORPAY_WEBHOOK_SECRET`
   - Active events: `payment.captured` and `order.paid`
   - If it asks for an OTP: `754081` (the fixed one for Test Mode)
6. Hold a seat on the live site and pay with the test card Visa `4100 2800 0000 1007`, any future expiry date, any CVV.
   On the test bank page, enter any OTP of 4 to 10 digits. The booking becomes CONFIRMED.

**Locally:** put the same four values in `.env` and run `npm run dev` and `npm run client:dev`. Razorpay cannot reach
localhost, so there only `/verify` confirms the booking. For a local webhook secret, any text works.

While the free Render service sleeps, a webhook can time out (Razorpay waits 5 seconds). Razorpay sends it again for up to 24 hours.

## What happens at every start

1. Get a database lock, so two servers starting together do not do this twice.
2. Run the migrations that have not run yet. One that stopped halfway is finished.
3. Add the demo events that are missing (`src/services/demoData.js`, 5 to 100 days ahead) in one transaction.
   The admin is created too, but only if there are no events yet.
4. Start the server.

So changing `ADMIN_PASSWORD` later does **not** change the password. To reset it, set the variables from step 3
in a terminal and run `npm run seed`.

A demo event that is over is created again on a new date at the next start, so the list does not run empty.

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
| `Missing environment variables: DB_HOST, ...` | Add them on the service's **Environment** page |
| `Connections using insecure transport are prohibited` | `DB_SSL` is not `true` |
| `Access denied` | Wrong password, or the user name has no prefix. In `DATABASE_URL` the password must be encoded; in `DB_PASSWORD` it must not. |
| `/health` says `redis: down` | Use the `rediss://` TCP URL. The app works without Redis, but expired holds are not released. |
| `Could not get the startup lock` | Another start is still running. Render tries again. |
| `RAZORPAY_KEY_ID must be a test key` | You copied a live key. Switch the dashboard to Test Mode |
| `RAZORPAY_KEY_ID or RAZORPAY_KEY_SECRET is still a placeholder` | Copy the real Key Id and Key Secret from the dashboard |
| Pay shows "Payment is not available right now", log shows `Razorpay POST /orders: 401` | The key id and key secret do not belong together, or have a typo |
| Razorpay shows the webhook as failed with 400 | `RAZORPAY_WEBHOOK_SECRET` differs from the secret in the webhook settings |
| ... failed with 404 | The URL is wrong, or `PAYMENT_PROVIDER` is not `razorpay` |
| Everyone shares one login limit | The proxy addresses changed. Compare `TRUST_PROXY` in `render.yaml` with https://www.cloudflare.com/ips/ |
