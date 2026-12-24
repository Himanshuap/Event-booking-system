# ROADMAP — Event Booking System

The core problem: many people try to book the same seat at the same moment. Exactly one may win.

## Phase 0 — Foundation ✅
- Express app with the layered structure (routes → controllers → services → repositories)
- docker-compose: MySQL 8 + Redis. Migration script with numbered .sql files
- users table; signup / login with bcrypt + JWT; auth middleware; Zod validation; error handler
- Jest + Supertest against a separate test database; GitHub Actions CI with MySQL + Redis services
- .gitignore includes node_modules, .env and CLAUDE.md

## Phase 1 — Schema + catalog (SQL design) ✅
- Tables: venues, seats (row, number, category, price), events (venue, start time), bookings, booking_seats
- One row per seat per event for availability: event_seats (event_id, seat_id, status, held_until, booking_id, version)
- Normalized (3NF), foreign keys, UNIQUE constraints, indexes for the real queries
- Admin role: create venue + seat layout, create event (generates event_seats in one transaction)
- Public: list events (filter by city/date, keyset pagination), event details, seat map with availability (JOINs)

## Phase 2 — Booking without double-booking (the heart) ✅
- Hold seats inside a transaction with SELECT ... FOR UPDATE (pessimistic locking)
- Multi-seat bookings lock seats in sorted id order (avoids deadlocks); retry on deadlock error
- Second strategy: optimistic locking with a version column (UPDATE ... WHERE version = ?), chosen by config (Strategy pattern)
- Concurrency test: 100 parallel requests for 1 seat → exactly 1 success, for BOTH strategies
- README note: isolation level used and why

## Phase 3 — Holds, payment, idempotency ✅
- Booking states: HELD → CONFIRMED / EXPIRED / CANCELLED (only valid moves allowed)
- Hold lasts 10 minutes (held_until in MySQL = source of truth)
- Expired holds released automatically by a repeating background job (BullMQ on Redis)
- Mock payment endpoint confirms a HELD booking; confirming an expired hold fails cleanly
- Idempotency-Key header on create/confirm: same key → same result, never a duplicate booking (stored with a UNIQUE constraint)
- Cancel a confirmed booking → seats become available again

## Phase 4 — Performance + protection ✅
- Redis cache for the seat map (cache-aside), invalidated whenever a seat changes
- Rate limiting with Redis (login per IP, booking per user) → 429
- EXPLAIN on the main queries to prove indexes are used (write results in README)
- k6 load test: seat map with vs without cache, and a booking burst; real numbers in README

## Phase 5 — Small React frontend (Vite, in /client) ✅
- Login/signup, events list, seat map grid (free / held / booked), select seats, hold countdown timer, mock pay, my bookings
- Minimal styling. Served by Express in production

## Phase 6 — Production + deploy ✅
- pino logs with request id, /health (MySQL + Redis), graceful shutdown, helmet + CORS
- Deploy on free tiers (managed MySQL + Redis + Render); README with architecture diagram, live link, screenshot

## Phase 7 — Razorpay payments (Test Mode) ✅
- PAYMENT_PROVIDER = mock (default) or razorpay (Strategy pattern)
- payments table: one order per booking, amount from the database
- /payments/verify (HMAC signature) and a webhook (raw body, each event id once) confirm the booking exactly once
- Payment after the hold ended → refunded through the API, with retries
- Razorpay Checkout popup in the React app

## Phase 8 — UI polish + demo data ✅
- 25 demo events in 5 cities and 5 categories; missing ones are added at every start, never twice
- Event category (indexed) with city and category filters; event cards with "from ₹X"
- Seat map colored by price tier, status badges, consistent design
