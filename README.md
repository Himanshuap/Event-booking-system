# Event Booking System

Many people try to book the same seat at the same moment. Exactly one may win.

**Stack:** Node 22, Express 5, MySQL 8, Redis, Zod, JWT, Jest. Raw SQL, no ORM.

```
routes → controllers → services → repositories → MySQL
```

## Run it (PowerShell)

```powershell
Copy-Item .env.example .env    # then change the secrets
npm install
docker compose up -d --wait    # MySQL on 3307, Redis on 6380
npm run migrate
npm run seed                   # admin (from .env) + demo events
npm run dev                    # http://localhost:3000
npm test                       # uses separate booking_test_* databases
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

- `held_until` in MySQL is the source of truth. A BullMQ job releases expired holds every 15 seconds.
  Paying checks the time too, so a late job can never let an expired hold through.
- Pay, cancel and expire all lock the booking row first, so they run one after another.
- `POST /api/bookings` and `POST /api/bookings/:id/pay` need an `Idempotency-Key` header.
  Same key = same saved result. The key is stored in the same transaction as the booking, with
  `UNIQUE (user_id, idempotency_key)`. A failed request does not use up its key.
- The payment is a mock and always succeeds. With a real provider, never call it while holding row locks.
