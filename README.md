# Event Booking System

**Live:** https://event-booking-pu5e.onrender.com

> Runs on Render's free plan, which sleeps after 15 minutes without traffic, so the first load can take about 1 minute.
> The live app uses TiDB Cloud (MySQL-compatible) and Upstash Redis. Local development uses real MySQL 8.

Many people try to book the same seat at the same moment. Exactly one may win.

![Events page with city and category filters](docs/events.png)

![Seat map with price tiers, held and booked seats](docs/seat-map.png)

**Stack:** Node 22, Express 5, MySQL 8, Redis (cache, rate limits, BullMQ), Zod, JWT, React + Vite, Jest. Raw SQL, no ORM.

```
routes → controllers → services → repositories → MySQL
```

## Run it (PowerShell)

```powershell
Copy-Item .env.example .env    # then change the secrets
npm install
npm install --prefix client
docker compose up -d --wait    # MySQL on 3307, Redis on 6380
npm run dev                    # API on http://localhost:3000 (also runs migrations and creates demo data)
npm run client:dev             # second terminal: React app on http://localhost:5173
npm test                       # uses separate booking_test_* databases
```

Production mode, where Express serves the built React app on http://localhost:3000:

```powershell
npm run client:build
$env:NODE_ENV = "production"; npm start
```

## How double-booking is prevented

`event_seats` has one row per seat per event. That row is what people compete for.
`LOCK_STRATEGY` in `.env` picks the strategy:

| | Pessimistic (default) | Optimistic |
|---|---|---|
| How | `SELECT ... FOR UPDATE`, check, then update | Read without a lock, then `UPDATE ... WHERE id = ? AND version = ?` |
| Loser finds out | After waiting for the lock: seat is `HELD` | The update changes 0 rows |
| Good when | Many people want the same seats | Conflicts are rare |

- **All or nothing:** if one seat of a booking is taken, the whole booking rolls back (409).
- **Deadlocks:** seats are always locked in sorted id order. If MySQL still reports a deadlock, the transaction is retried.
- **Proof:** `tests/concurrency.test.js` sends 100 parallel requests for 1 seat, for both strategies: 1 × 201, 99 × 409.
  With the locks removed on purpose, the same test fails (20 and 93 successes), so it really tests the locking.

### Isolation level: READ COMMITTED

MySQL's default is REPEATABLE READ. This project uses READ COMMITTED for its transactions because:

- The row lock or the version check prevents double-booking, not the isolation level. A plain
  "SELECT, then UPDATE" would double-book under both levels.
- READ COMMITTED takes far fewer gap locks, so there is less waiting and fewer deadlocks.
- Each statement sees the latest committed data, so a retry never works with an old snapshot.

## Holds, payment and idempotency

```
HELD ──pay──▶ CONFIRMED ──cancel──▶ CANCELLED
  ├──10 min──▶ EXPIRED
  └──cancel──▶ CANCELLED
```

- `held_until` in MySQL is the source of truth. Every 15 seconds the app looks for expired holds
  and, if there are any, adds a BullMQ job that releases them.
  Paying checks the time too, so a late job can never let an expired hold through.
- Pay, cancel and expire all lock the booking row first, so they run one after another.
- `POST /api/bookings` and `POST /api/bookings/:id/pay` need an `Idempotency-Key` header.
  Same key = same saved result. The key is stored in the same transaction as the booking, with
  `UNIQUE (user_id, idempotency_key)`. A failed request does not use up its key.

## Payments: mock or Razorpay (Test Mode)

`PAYMENT_PROVIDER` picks the strategy. `mock` (default) always succeeds and needs no keys, so tests and CI use it.
`razorpay` uses the real Razorpay API with test keys; the app refuses to start with a live key.

```
browser                    this API                              Razorpay
   │ POST /api/bookings/7/pay ▶│ HELD? amount from MySQL              │
   │                           │ create the order (or reuse it) ─────▶│
   │◀──────── order id ────────│                                      │
   │ popup: the customer pays ────────────────────────────────────────▶│
   │ POST /api/payments/verify▶│ check signature ─┐                   │
   │                           │                  ├▶ lock booking,     │
   │                           │ check signature ─┘  confirm once     │
   │                           │◀── POST /api/webhooks/razorpay ──────│
```

- **Why two ways to confirm:** `/verify` is fast, but the customer may close the browser after paying. The webhook still arrives.
- **Exactly once:** both use the same function. It locks the booking row, and only a payment that is still `CREATED`
  is handled. The second one finds it done and changes nothing.
- **Signatures (HMAC-SHA256):** `/verify` checks `order_id|payment_id` with the key secret, the webhook checks the raw
  body with the webhook secret. Both compare with `crypto.timingSafeEqual`.
- **Duplicate webhooks:** `X-Razorpay-Event-Id` is a primary key, saved in the same transaction as the confirmation.
  If that fails, the id is rolled back too and Razorpay's next attempt works.
- **Late payment:** if the hold is over or was cancelled, the payment becomes `REFUND_PENDING`, and is refunded after the
  commit. A failed refund is tried again every minute. The refund's idempotency key prevents a double refund.
- Razorpay is never called inside a transaction, so a slow answer cannot keep rows locked.
- **Not included:** cancelling a booking that is already paid frees the seats but does not refund the money.

To try it, put test keys in `.env` and use the test card in [DEPLOY.md](DEPLOY.md#7-razorpay-test-mode).

## Performance and protection

- **Cache-aside:** the seat map response is cached in Redis for 10 seconds and deleted after every hold,
  payment, cancel and expiry (after the commit). In a rare race a reader can put an old map back; it lives
  10 seconds at most and cannot cause a double booking, because booking always checks MySQL.
- **Rate limits (fixed window in Redis):** login 10/min per IP, booking 20/min per user → 429 with `Retry-After`.
- If Redis is down, the cache and rate limits are skipped and the API keeps working.

### EXPLAIN: which index each query uses

`npm run bench:setup`, then `npm run explain`. It runs the app's real queries on a separate database with
2,001 events, 200,500 event_seats and 20,000 bookings.

| Query | Table read first | Index | Rows (estimate) | Extra sorting? |
|---|---|---|---|---|
| Event list, first page | events (range) | `idx_events_starts_at` | 1,001 (stops after 11) | No |
| Event list, after a cursor | events (range) | `idx_events_starts_at` | 501 (stops after 11) | No |
| Event list, one city | venues (ref) → events (ref) | `uq_venues_city_name`, `idx_events_venue_starts_at` | 5 × 19 | Yes, a small one |
| Event list, one category | events (range) | `idx_events_category_starts_at` | 200 (stops after 11) | No |
| Seat map | event_seats (ref) | `uq_event_seats` | 100 of 200,500 | No |
| Lock seats `FOR UPDATE` | event_seats (range) | `PRIMARY` | 3 | No |
| Find expired holds | event_seats (range) | `idx_event_seats_expiry` | 50 | No (temporary table for DISTINCT) |
| My bookings | bookings (ref) | `idx_bookings_user` | 20 of 20,000 | No, reads the index backwards |

All other joined tables are read by primary key. The "from ₹X" price in the event list is a subquery that reads only
`idx_seats_venue_price` (a covering index), never the seats themselves.

- EXPLAIN showed a filesort on the seat map. Sorting by `es.seat_id` instead of `s.id` (same value) removed it,
  because `(event_id, seat_id)` is already in that order.
- If *every* event is upcoming, MySQL scans the whole events table for the first page. With past events in
  the table, as in this data set, it uses the index.

### k6 load tests

Measured on one Windows laptop with k6, MySQL and Redis all in Docker, so compare the numbers with each other,
not with a real server.

**Seat map, 500 seats (46 KB), 50 users, 15 s, two runs each**

| | Requests/s | Median | p95 |
|---|---|---|---|
| Without cache | 483 / 436 | 101 / 110 ms | 131 / 154 ms |
| With cache | 574 / 579 | 76 / 80 ms | 162 / 128 ms |

About 25% more requests per second. p95 did not clearly improve. The cache also removes the seat map query
from MySQL. The first version was *slower* than no cache (443 vs 493 requests/s): it parsed the cached JSON and
Express turned it into text again, about 0.9 ms of CPU per request. Now the finished JSON text is cached and sent as it is.

**Booking burst, 100 parallel users, 2,000 bookings of 2 seats, 500 seats** (rate limits raised for the test)

| | Booked (201) | Taken (409) | Errors | Seats held | Requests/s | Median | p95 |
|---|---|---|---|---|---|---|---|
| Pessimistic | 209 | 1,791 | 0 | 418 = 209 × 2 | 201 | 301 ms | 524 ms |
| Optimistic | 217 | 1,783 | 0 | 434 = 217 × 2 | 201 | 293 ms | 507 ms |

No seat was sold twice. The two strategies are equally fast here.

```powershell
npm run bench:setup                 # fresh data, run again before each burst
$env:SEAT_MAP_CACHE = "off"         # or "on"
$env:LOCK_STRATEGY = "pessimistic"  # or "optimistic"
npm run bench:server                # stop `npm run dev` first, both use port 3000

# in a second terminal
Get-Content bench/seat-map.k6.js -Raw | docker run --rm -i grafana/k6 run -
Get-Content bench/booking-burst.k6.js -Raw | docker run --rm -i grafana/k6 run -
```

## Deploy

Free hosting on Render, TiDB Cloud (MySQL-compatible) and Upstash: see [DEPLOY.md](DEPLOY.md).
