import http from 'k6/http';
import { check } from 'k6';

const BASE = __ENV.BASE_URL || 'http://host.docker.internal:3000';

export const options = {
  vus: 50,
  duration: '15s',
  summaryTrendStats: ['avg', 'med', 'p(95)', 'p(99)', 'max'],
  thresholds: { checks: ['rate==1'] },
};

export function setup() {
  return http.get(`${BASE}/api/events?city=Loadtown`).json('events.0.id');
}

export default function (eventId) {
  const res = http.get(`${BASE}/api/events/${eventId}/seats`);
  check(res, { 'status is 200': (r) => r.status === 200 });
}
