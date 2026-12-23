import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

// 100 users send 2,000 bookings (2 random seats each) for an event with 500 seats.
const BASE = __ENV.BASE_URL || 'http://host.docker.internal:3000';
const created = new Counter('bookings_created');
const conflicts = new Counter('bookings_conflict');

http.setResponseCallback(http.expectedStatuses(200, 201, 409));

export const options = {
  scenarios: {
    burst: { executor: 'shared-iterations', vus: 100, iterations: 2000, maxDuration: '40s' },
  },
  summaryTrendStats: ['avg', 'med', 'p(95)', 'p(99)', 'max'],
  thresholds: { checks: ['rate==1'], http_req_failed: ['rate==0'] },
};

export function setup() {
  const tokens = [];
  for (let i = 0; i < 20; i++) {
    const body = { name: 'k6', email: `k6-${Date.now()}-${i}@example.com`, password: 'password123' };
    tokens.push(
      http.post(`${BASE}/api/auth/signup`, JSON.stringify(body), {
        headers: { 'Content-Type': 'application/json' },
      }).json('token')
    );
  }
  const eventId = http.get(`${BASE}/api/events?city=Loadtown`).json('events.0.id');
  const seatIds = http.get(`${BASE}/api/events/${eventId}/seats`).json('seats').map((s) => s.id);
  return { tokens, eventId, seatIds, runId: Date.now() };
}

export default function ({ tokens, eventId, seatIds, runId }) {
  const first = Math.floor(Math.random() * (seatIds.length - 1));
  const res = http.post(
    `${BASE}/api/bookings`,
    JSON.stringify({ eventId, seatIds: [seatIds[first], seatIds[first + 1]] }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokens[__VU % tokens.length]}`,
        'Idempotency-Key': `${runId}-${__VU}-${__ITER}`,
      },
    }
  );
  if (res.status === 201) created.add(1);
  if (res.status === 409) conflicts.add(1);
  check(res, { 'status is 201 or 409': (r) => r.status === 201 || r.status === 409 });
}

export function teardown({ eventId }) {
  const seats = http.get(`${BASE}/api/events/${eventId}/seats`).json('seats');
  console.log(`Seats held in the end: ${seats.filter((s) => s.status === 'HELD').length} (must be bookings_created x 2)`);
}
