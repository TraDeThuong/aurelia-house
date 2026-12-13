# The Wild Oasis — Full-Stack Luxury Resort PMS, Guest Portal & AI Concierge

A production-oriented, **two-sided Hospitality Property Management System (PMS)** engineered with **React 18**, **Express**, **MySQL 8 (Prisma)**, **Redis 7**, **BullMQ**, **Socket.IO**, and **Tool-Calling AI + Dynamic RAG**.

Originally inspired by a single-user admin dashboard, this project was rebuilt from the ground up into a **7-pillar engineering showcase** solving real-world hospitality systems challenges: race-free concurrent bookings, Redis caching & delayed job queues, multi-role RBAC & token-family security, a public Guest Booking Portal with HMAC-SHA256 payment webhooks, full-duplex Guest–Staff chat, grounded AI concierge/copilot workflows, and production DevOps packaging verified by automated integration, E2E, and k6 concurrency tests.

---

## Table of Contents

- [System Architecture](#system-architecture)
- [The 7 Engineering Pillars](#the-7-engineering-pillars)
- [End-to-End Product Flow](#end-to-end-product-flow)
- [Role-Based Access Control (RBAC)](#role-based-access-control-rbac)
- [Quick Start](#quick-start)
- [Testing, Benchmarks & CI](#testing-benchmarks--ci)
- [Key Architectural Decisions & Trade-offs](#key-architectural-decisions--trade-offs)
- [Repository Structure](#repository-structure)

---

## System Architecture

```mermaid
flowchart TB
    subgraph Clients["Two-Sided Web Clients (Route-Based Code Splitting)"]
        GuestUI["Public Guest Portal (/stay)\nAvailability Search · Checkout · QR Lookup · Live Chat Widget"]
        AdminUI["Staff PMS Console (/dashboard, /bookings, /inbox, /copilot)\nRole-Guarded Ops · Live Inbox · AI Copilot"]
    end

    subgraph Edge["HTTP & Real-Time Gateway"]
        API["Express REST API\nHelmet · X-Request-Id · Redis Rate Limit · Zod · RBAC · OpenAPI"]
        WS["Socket.IO Server\n/ops (Staff Sync) · /chat (Isolated Conversation Rooms)"]
    end

    subgraph Core["Business Logic & Background Processing"]
        Services["Domain Services\nBooking FSM · HMAC Webhook · Persistence-First Chat · AI Tool Engine"]
        Worker["Dedicated BullMQ Worker\n15m Hold Expiry · 15s AI Auto-Responder · Hourly DB Hygiene"]
    end

    subgraph Data["Persistence, Caching & External Integrations"]
        MySQL[("MySQL 8.0 (ACID + Row Locking)\nBookings · Audit Logs · Payments · Chat · Token Families")]
        Redis[("Redis 7\nCache-Aside · Pub/Sub · BullMQ Queues · Rate-Limit Store")]
        Ext["Payment Gateway (HMAC-SHA256 Webhook)\n& LLM Engine (OpenAI Tool Calling / Local Fallback)"]
    end

    GuestUI -->|REST| API
    GuestUI <-->|"Namespace /chat"| WS
    AdminUI -->|"REST + HttpOnly Refresh Cookie"| API
    AdminUI <-->|"Namespaces /ops & /chat"| WS

    API --> Services
    Ext -->|"Signed Webhook (rawBody)"| API
    Services --> MySQL
    Services --> Redis
    Services --> Worker
    Services <--> Ext
    Worker --> MySQL
    Worker --> Redis
    Redis -->|"Pub/Sub Cross-Process Broadcast"| WS
```

---

## The 7 Engineering Pillars

Each engineering domain is documented with architecture patterns, sequence flows, trade-offs, and interview deep-dives in [`docs/ROADMAP-PORTFOLIO.md`](./docs/ROADMAP-PORTFOLIO.md).

| # | Engineering Pillar | Architectures & Patterns Applied | Problem Solved | Deep Dive |
| :-: | :--- | :--- | :--- | :--- |
| **01** | **Booking Integrity & Concurrency** | Layered Architecture, MySQL Pessimistic Row Locking (`SELECT ... FOR UPDATE`), Half-Open Interval `[start, end)`, SHA-256 `Idempotency-Key`, Finite State Machine, Transactional Audit Log | Eliminates double-booking under concurrent checkouts, prevents client price tampering, blocks duplicate retries, and enforces valid state transitions (`unconfirmed → checked-in → checked-out` or `cancelled`). | [`docs/01`](./docs/01-booking-integrity-and-concurrency.md) |
| **02** | **Event-Driven Real-Time & Caching** | Cache-Aside + Event-Driven Invalidation (`X-Cache: HIT/MISS`), BullMQ Delayed Job Queue, Redis Pub/Sub over Socket.IO | Automatically releases unpaid `unconfirmed` holds after 15 minutes, offloads dashboard aggregations to Redis, and syncs active staff browsers without manual reloads. | [`docs/02`](./docs/02-realtime-redis-cache-and-bullmq.md) |
| **03** | **RBAC & Security Hardening** | 4-Role RBAC (`ADMIN`, `MANAGER`, `RECEPTIONIST`, `HOUSEKEEPING`), Dual-Token Rotation with Family Reuse Detection (`HttpOnly` Cookie), Distributed Rate Limiting, Helmet, Global Zod Validation | Protects guest PII and financial data, revokes compromised refresh token families automatically on replay, and validates every payload at the API boundary. | [`docs/03`](./docs/03-rbac-and-security-hardening.md) |
| **04** | **Public Guest Portal & Webhook** | Two-Sided Product Architecture, Soft-Hold Payment Intent, Raw-Body HMAC-SHA256 Signature Verification (`timingSafeEqual`), Idempotent Webhook Consumer | Lets guests search dates, lock cabins with transparent tax/deposit quotes (`taxRate` + `depositRate`), settle via VietQR Sandbox, receive QR check-in passes, and cancel expiry timers atomically. | [`docs/04`](./docs/04-public-guest-portal-and-payment-webhook.md) |
| **05** | **Real-Time Guest–Staff Chat** | Multi-Namespace Socket.IO (`/ops` vs `/chat`), Room Isolation (`conversation:<id>` & `staff:inbox`), Persistence-First Messaging + REST Fallback, Verified Context Linking | Connects guests directly with receptionists inside a 3-pane Staff Live Inbox linked to live reservation details, unread counters, typing indicators, and read receipts. | [`docs/05`](./docs/05-realtime-guest-staff-chat.md) |
| **06** | **AI Concierge, Copilot & DevOps** | Read-Only Function Calling (Tool Use), Dynamic Resort RAG, Human-in-the-Loop + 15s BullMQ Auto-Responder, OpenAPI 3.0.3, 5-Service Docker Compose, CI + E2E + k6 | Grounds AI responses in live MySQL operational queries and dynamic resort policies, drafts replies for staff, auto-responds when reception is busy, and ships with full containerization & automated quality gates. | [`docs/06`](./docs/06-ai-copilot-and-production-packaging.md) |
| **07** | **Full-System Audit & Resilience** | Defense-in-Depth Upload Filtering, Multi-Stage Payment Reconciliation, Correlation IDs (`X-Request-Id`) + Deep Healthcheck, Hourly DB Hygiene, Route-Based Code Splitting | Blocks Stored XSS via `.svg`/`.html` uploads, reconciles remaining 70% balance at check-in after a 30% online deposit, fixes UTC calendar off-by-one bugs, prunes expired security records hourly, and cuts initial JS bundle from `1,056 kB` to `~272 kB`. | [`docs/07`](./docs/07-audit-remediation-and-resilience.md) |

---

## End-to-End Product Flow

1. **Guest Discovery & Soft-Hold (`/stay` → `/stay/book/:cabinId`):** A guest filters cabins by UTC calendar dates and occupancy, views an itemized quote (cabin rate, optional breakfast, VAT, and deposit percentage from `Setting`), and submits a reservation. The backend locks the cabin row (`FOR UPDATE`), checks overlap `[startDate, endDate)`, creates an `unconfirmed` hold, and schedules a **15-minute BullMQ expiry job**.
2. **Webhook Settlement & QR Pass (`/stay/lookup/:bookingCode`):** The guest chooses either **30% Deposit** or **100% Full Stay** on the VietQR Sandbox card and triggers a signed webhook (`POST /api/payments/webhook`). The API verifies the `HMAC-SHA256` signature against `req.rawBody`, guarantees idempotent `eventId` processing, updates `paidAmount`, cancels the BullMQ expiry timer, writes a `BookingAuditLog`, issues a **QR Check-in Pass**, and broadcasts the update via Redis Pub/Sub.
3. **Contextual Real-Time Chat (`/chat` Widget ↔ `/inbox`):** From the lookup page, the guest messages reception through the floating chat widget (automatically linked to their `bookingCode`). If staff do not reply within **15 seconds**, the BullMQ `ai-chat-fallback` worker replies using live `Setting` policies and room tools; if a receptionist opens `/inbox`, they see the linked reservation panel, can trigger **AI Draft Reply**, and respond in real time.
4. **Front-Desk Check-in & Financial Reconciliation (`/checkin/:bookingId`):** When the guest arrives after paying a 30% deposit, the check-in screen calculates the exact **remaining 70% balance** (plus any added breakfast), marks `isPaid = true` with `paidAmount = totalPrice`, transitions the Finite State Machine to `checked-in`, and exposes the full timeline in `BookingAuditTrail`.
5. **AI Operations Copilot (`/copilot`):** Staff query live availability, pending deposits, today's arrivals/departures, and revenue in natural language with read-only database tool traces and actionable UI cards.

---

## Role-Based Access Control (RBAC)

Enforced both server-side (`requireAuth` + `requireRole`) and client-side (`ProtectedRoute`, `RoleRoute`, and `MainNav` permissions):

| Role | Seeded Email | Password | Access Scope |
| :--- | :--- | :--- | :--- |
| **`ADMIN`** | `thanhtraxva@gmail.com` | `281204` | Full access: Staff CRUD & activation, Cabin delete, Settings, Seed, Bookings, Guests, Inbox, AI Copilot |
| **`MANAGER`** | `hoangphuc.tran@thewildoasis.vn` | `staff1234` | Operations management: Cabins create/edit, Settings, Staff directory view, Bookings delete, Guests, Inbox, Copilot |
| **`RECEPTIONIST`** | `minhthu.le@thewildoasis.vn` | `staff1234` | Front desk: Create/update/cancel bookings, Check-in/out, Guests CRM, Live Inbox, AI Copilot |
| **`HOUSEKEEPING`** | `quocdat.nguyen@thewildoasis.vn` | `staff1234` | Operational Dashboard (`/today-activity`) & Cabins read-only view (Bookings, Guests, Inbox, Copilot, Staff & Settings blocked) |

---

## Quick Start

### Option 1: Full-Stack Docker Compose (1 Command)

Spins up **5 isolated containers** (`mysql:8.0`, `redis:7-alpine`, `api`, dedicated `worker`, and Nginx `client`):

```bash
docker compose up --build
```

Once healthy:
- **Public Guest Portal:** `http://localhost:8080/stay`
- **Staff Admin Console:** `http://localhost:8080/login`
- **Swagger / OpenAPI Docs:** `http://localhost:8080/api/docs`
- **Deep Healthcheck:** `http://localhost:8080/api/health`

*(Make sure port `8080`, `3001`, `3307`, and `6379` are free on your host before running Docker Compose.)*

### Option 2: Local Development Setup

1. Ensure **MySQL 8** and **Redis 7** are running locally (you can start Redis alone with `docker compose up -d redis`).
2. Copy [`server/.env.example`](./server/.env.example) to `server/.env` and adjust `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, and `PAYMENT_WEBHOOK_SECRET` (optionally set `OPENAI_API_KEY` to enable external LLM phrasing on top of the local tool engine).
3. Install dependencies, push Prisma schema, and seed demo data:
   ```bash
   npm install
   npm --prefix server install
   npm --prefix server run db:setup
   ```
4. Start the Backend API (includes Socket.IO & in-process BullMQ workers by default when `RUN_WORKERS_IN_API` is not `"false"`) and Frontend Vite server in two terminals:
   ```bash
   npm run dev:server
   npm run dev
   ```
5. Open `http://localhost:5173/stay` (Guest Portal) or `http://localhost:5173/login` (Staff Console), and `http://localhost:3001/api/docs` for Swagger UI.

---

## Testing, Benchmarks & CI

- **Backend Integration Suite (7 test files across MySQL + Redis + BullMQ + Socket.IO):**
  ```bash
  npm --prefix server test
  ```
- **Frontend Lint & Vite Production Build:**
  ```bash
  npm run lint && npm run build
  ```
- **Playwright End-to-End Test (Chromium Guest Booking → Payment → Staff Check-in):**
  ```bash
  npx playwright install chromium
  npm run test:e2e
  ```
- **Grafana k6 Concurrency Benchmark (50 simultaneous virtual users targeting the same cabin & dates):**
  ```bash
  k6 run loadtests/booking-concurrency.js
  ```
- **GitHub Actions CI ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)):** Automatically provisions MySQL 8 & Redis 7 service containers on push/PR, runs Prisma push & seed, lints, builds the Vite bundle, and executes the full backend integration suite.

---

## Key Architectural Decisions & Trade-offs

- **Pessimistic Row Locking (`FOR UPDATE`) vs Optimistic Locking:** Applied on `cabins` inside `prisma.$transaction` so overlapping date requests serialize cleanly in InnoDB without forcing legitimate concurrent guests through retry loops.
- **Socket.IO + Redis Pub/Sub vs Server-Sent Events (SSE):** One transport layer handles both unidirectional dashboard cache sync (`/ops`) and full-duplex Guest–Staff Chat with typing/read receipts (`/chat`) across separate `api` and `worker` processes.
- **BullMQ Delayed Jobs vs Periodic Cron Polling:** Schedules exact per-booking expiry (`15m`) and per-conversation AI fallback timers (`15s`) in Redis instead of scanning tables repeatedly, while reserving a lightweight `setInterval` solely for hourly expired token/idempotency pruning (`pruneExpiredSecurityRecords`).
- **Read-Only Tool Calling + Local Grounded Fallback:** AI responses in both Copilot and Live Inbox stay anchored to live MySQL queries and `Setting` policies—working reliably even offline without an `OPENAI_API_KEY`.
- **Route-Based Code Splitting (`React.lazy`):** Separates public guest pages from heavy admin charting bundles (`recharts`), cutting the initial production JS chunk from `1,056 kB` down to `~272 kB`.

---

## Repository Structure

```text
.
├── .github/workflows/ci.yml        # Automated CI pipeline (MySQL + Redis services)
├── docs/                           # System Design & 7-Pillar study guides + ROADMAP-PORTFOLIO.md
├── e2e/                            # Playwright Chromium end-to-end test suite
├── loadtests/                      # Grafana k6 50-VU booking concurrency script
├── server/
│   ├── prisma/                     # schema.prisma, seed.js, seedData.js
│   ├── src/
│   │   ├── docs/                   # OpenAPI 3.0.3 specification
│   │   ├── middleware/             # Auth/RBAC, rateLimiters, upload XSS filter
│   │   ├── queues/                 # BullMQ booking-expiry & ai-chat-fallback
│   │   ├── realtime/               # Socket.IO (/ops, /chat) & Redis Pub/Sub bus
│   │   ├── routes/                 # REST endpoints (auth, bookings, cabins, public, payments, chat, ai...)
│   │   ├── services/               # Booking FSM, HMAC payment, chat, AI tools, cache, cleanup
│   │   ├── validators/             # Zod boundary schemas
│   │   ├── index.js                # API + Socket.IO server entrypoint
│   │   └── worker.js               # Standalone BullMQ & hourly DB hygiene entrypoint
│   └── tests/                      # Vitest + Supertest integration & concurrency suites
├── src/
│   ├── features/                   # Feature modules (bookings, cabins, check-in-out, dashboard, portal...)
│   ├── pages/                      # Lazy-loaded routes (GuestPortal, GuestBookingLookup, Inbox, Copilot...)
│   ├── services/                   # Fetch-based API clients (apiClient, apiBookings, apiPublic, apiChat, apiAi...)
│   └── ui/                         # ProtectedRoute, RoleRoute, MainNav, reusable UI primitives
└── docker-compose.yml              # 5-service production container orchestration
```
