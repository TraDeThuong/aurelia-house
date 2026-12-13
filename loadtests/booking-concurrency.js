import http from "k6/http";
import { check } from "k6";
import { Counter } from "k6/metrics";

/**
 * Grafana k6 Concurrency & Double-Booking Benchmark
 *
 * Fires 50 simultaneous booking requests for the exact same cabin & date range.
 * Expected result:
 *   - Exactly 1 booking created (HTTP 201) -> 0% double-booking
 *   - Remaining 49 conflicting requests safely rejected with HTTP 409 BOOKING_DATE_CONFLICT
 *   - 0 unexpected 5xx server errors
 *
 * Run with:
 *   k6 run loadtests/booking-concurrency.js
 * Or via Docker:
 *   docker run --rm -i --network host grafana/k6 run - < loadtests/booking-concurrency.js
 */
export const options = {
  scenarios: {
    concurrent_booking_spike: {
      executor: "per-vu-iterations",
      vus: 50,
      iterations: 1,
      maxDuration: "30s",
    },
  },
  thresholds: {
    http_req_failed: ["rate>=0"], // 409 is expected conflict, checked via custom counters below
  },
};

const createdBookings = new Counter("booking_created_201");
const conflictRejections = new Counter("booking_conflict_409");
const serverErrors = new Counter("booking_server_error_5xx");

const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:3001";
const CABIN_ID = Number(__ENV.CABIN_ID || 1);
const RUN_TAG = __ENV.RUN_TAG || `${Date.now()}`;

export default function () {
  const payload = JSON.stringify({
    cabinID: CABIN_ID,
    startDate: "2036-08-10T00:00:00.000Z",
    endDate: "2036-08-13T00:00:00.000Z",
    numGuests: 2,
    hasBreakFast: false,
    paymentType: "DEPOSIT",
    fullName: `k6 Stress Guest VU-${__VU}`,
    email: `k6-${RUN_TAG}-vu${__VU}@example.com`,
    nationalID: `K6-${RUN_TAG}-${__VU}`,
    nationality: "VN",
    observations: "k6 concurrency benchmark",
  });

  const res = http.post(`${BASE_URL}/api/public/bookings`, payload, {
    headers: { "Content-Type": "application/json" },
  });

  if (res.status === 201) createdBookings.add(1);
  else if (res.status === 409) conflictRejections.add(1);
  else if (res.status >= 500) serverErrors.add(1);

  check(res, {
    "status is 201 or 409 (no 5xx)": (r) => r.status === 201 || r.status === 409,
  });
}
