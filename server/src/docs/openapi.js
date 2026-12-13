export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "The Wild Oasis Hospitality PMS & Guest Portal API",
    version: "2.0.0",
    description:
      "Production-grade two-sided Resort PMS API featuring MySQL FOR UPDATE concurrency control, Redis Cache-Aside & Pub/Sub, BullMQ delayed jobs, RBAC + HttpOnly Refresh Token rotation, HMAC Payment Webhook, Socket.IO /chat, and AI Operations Copilot.",
  },
  servers: [
    {
      url: "/",
      description: "Current API origin",
    },
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
      guestChatSession: {
        type: "apiKey",
        in: "header",
        name: "X-Guest-Session-Token",
      },
      webhookSignature: {
        type: "apiKey",
        in: "header",
        name: "X-Webhook-Signature",
      },
    },
  },
  tags: [
    { name: "Health", description: "Service & infrastructure readiness" },
    { name: "Auth & RBAC", description: "Authentication, refresh token rotation, and staff accounts" },
    { name: "Public Portal", description: "Unauthenticated guest booking, pricing quote, and lookup" },
    { name: "Payments", description: "HMAC-SHA256 signed idempotent payment webhook" },
    { name: "Bookings", description: "Concurrency-safe reservations & state machine" },
    { name: "Cabins & Guests", description: "Cabin inventory and guest CRM" },
    { name: "Chat & Inbox", description: "Real-time guest-staff conversations" },
    { name: "AI Concierge", description: "Tool-calling & RAG copilot and chat draft suggestions" },
  ],
  paths: {
    "/api/health": {
      get: {
        tags: ["Health"],
        summary: "Health check for MySQL and Redis",
        responses: { 200: { description: "Healthy status payload" } },
      },
    },
    "/api/auth/login": {
      post: {
        tags: ["Auth & RBAC"],
        summary: "Sign in and receive short-lived JWT + HttpOnly refresh cookie",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["email", "password"],
                properties: {
                  email: { type: "string", format: "email" },
                  password: { type: "string" },
                },
              },
            },
          },
        },
        responses: {
          200: { description: "Authenticated user & access token" },
          401: { description: "Invalid credentials" },
          429: { description: "Login rate limit exceeded" },
        },
      },
    },
    "/api/auth/refresh": {
      post: {
        tags: ["Auth & RBAC"],
        summary: "Rotate HttpOnly refresh token and obtain new access token",
        responses: {
          200: { description: "New rotated session" },
          401: { description: "Missing, expired, or reused refresh token" },
        },
      },
    },
    "/api/auth/logout": {
      post: {
        tags: ["Auth & RBAC"],
        summary: "Revoke current refresh token family and clear cookie",
        responses: { 200: { description: "Logged out" } },
      },
    },
    "/api/auth/signup": {
      post: {
        tags: ["Auth & RBAC"],
        security: [{ bearerAuth: [] }],
        summary: "Create a new staff account (ADMIN only)",
        responses: {
          201: { description: "Staff account created" },
          403: { description: "Forbidden for non-ADMIN roles" },
        },
      },
    },
    "/api/users": {
      get: {
        tags: ["Auth & RBAC"],
        security: [{ bearerAuth: [] }],
        summary: "List staff members (ADMIN, MANAGER)",
        responses: { 200: { description: "Staff list & summary" } },
      },
    },
    "/api/public/portal-info": {
      get: {
        tags: ["Public Portal"],
        summary: "Fetch sanitized resort policies and public cabin catalog",
        responses: { 200: { description: "Resort info & cabins" } },
      },
    },
    "/api/public/availability": {
      get: {
        tags: ["Public Portal"],
        summary: "Filter available cabins by date range and guest capacity",
        parameters: [
          { name: "startDate", in: "query", schema: { type: "string", format: "date-time" } },
          { name: "endDate", in: "query", schema: { type: "string", format: "date-time" } },
          { name: "numGuests", in: "query", schema: { type: "integer" } },
        ],
        responses: { 200: { description: "Available cabins" } },
      },
    },
    "/api/public/quote": {
      get: {
        tags: ["Public Portal"],
        summary: "Compute authoritative stay quote including VAT and deposit",
        responses: { 200: { description: "Itemized quote" } },
      },
    },
    "/api/public/bookings": {
      post: {
        tags: ["Public Portal"],
        summary: "Create idempotent unconfirmed cabin hold with BullMQ auto-expiry",
        parameters: [
          { name: "Idempotency-Key", in: "header", schema: { type: "string" } },
        ],
        responses: {
          201: { description: "Booking hold & VietQR payment order created" },
          409: { description: "Overlapping booking date conflict" },
        },
      },
    },
    "/api/public/bookings/lookup": {
      get: {
        tags: ["Public Portal"],
        summary: "Look up reservation status & QR codes by bookingCode + email/token",
        responses: { 200: { description: "Sanitized reservation details" } },
      },
    },
    "/api/payments/webhook": {
      post: {
        tags: ["Payments"],
        security: [{ webhookSignature: [] }],
        summary: "Process HMAC-SHA256 signed payment confirmation webhook idempotently",
        parameters: [
          { name: "X-Webhook-Signature", in: "header", required: true, schema: { type: "string" } },
          { name: "Idempotency-Key", in: "header", schema: { type: "string" } },
        ],
        responses: {
          200: { description: "Webhook processed or replayed idempotently" },
          401: { description: "Invalid HMAC signature" },
          409: { description: "Booking already cancelled/expired" },
        },
      },
    },
    "/api/bookings": {
      get: {
        tags: ["Bookings"],
        security: [{ bearerAuth: [] }],
        summary: "List bookings with filter, search, sort, and pagination (ADMIN, MANAGER, RECEPTIONIST)",
        responses: { 200: { description: "Paginated bookings" } },
      },
      post: {
        tags: ["Bookings"],
        security: [{ bearerAuth: [] }],
        summary: "Create concurrency-locked booking with server-side price recalculation",
        responses: { 201: { description: "Booking created" } },
      },
    },
    "/api/bookings/{id}": {
      patch: {
        tags: ["Bookings"],
        security: [{ bearerAuth: [] }],
        summary: "Transition booking status via Finite State Machine + Audit Log",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }],
        responses: { 200: { description: "Booking updated" } },
      },
      delete: {
        tags: ["Bookings"],
        security: [{ bearerAuth: [] }],
        summary: "Delete booking (ADMIN, MANAGER)",
        parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }],
        responses: { 200: { description: "Booking deleted" } },
      },
    },
    "/api/cabins": {
      get: {
        tags: ["Cabins & Guests"],
        summary: "List cabins (staff receives operational metrics; public receives catalog only)",
        responses: { 200: { description: "Cabins list" } },
      },
    },
    "/api/guests": {
      get: {
        tags: ["Cabins & Guests"],
        security: [{ bearerAuth: [] }],
        summary: "List guests CRM (ADMIN, MANAGER, RECEPTIONIST)",
        responses: { 200: { description: "Paginated guests" } },
      },
    },
    "/api/chat/guest/session": {
      post: {
        tags: ["Chat & Inbox"],
        summary: "Create or resume guest chat session and optionally verify booking link",
        responses: { 200: { description: "Conversation & messages" } },
      },
    },
    "/api/chat/staff/conversations": {
      get: {
        tags: ["Chat & Inbox"],
        security: [{ bearerAuth: [] }],
        summary: "List live inbox conversations with unread counts and linked booking summary",
        responses: { 200: { description: "Inbox threads" } },
      },
    },
    "/api/ai/copilot/query": {
      post: {
        tags: ["AI Concierge"],
        security: [{ bearerAuth: [] }],
        summary: "Query AI Operations Copilot with read-only MySQL tools & Resort RAG",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["prompt"],
                properties: {
                  prompt: { type: "string" },
                },
              },
            },
          },
        },
        responses: { 200: { description: "Grounded answer, tool trace, and action cards" } },
      },
    },
    "/api/ai/chat/draft": {
      post: {
        tags: ["AI Concierge"],
        security: [{ bearerAuth: [] }],
        summary: "Generate AI concierge reply suggestion grounded in MySQL & RAG for a conversation",
        responses: { 200: { description: "Draft reply & tool trace" } },
      },
    },
  },
};
