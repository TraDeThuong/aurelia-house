import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import app from "../src/app.js";
import prisma from "../src/lib/prisma.js";
import { closeCacheRedis, waitForRedisReady } from "../src/lib/redis.js";
import { signToken } from "../src/middleware/auth.js";
import { loginRateLimiter } from "../src/middleware/rateLimiters.js";
import { stopBookingExpiryResources } from "../src/queues/bookingExpiryQueue.js";
import { invalidateBookingCaches } from "../src/services/cacheService.js";

function extractCookieValue(setCookieHeaders, cookieName) {
  const list = Array.isArray(setCookieHeaders) ? setCookieHeaders : [setCookieHeaders];
  for (const header of list.filter(Boolean)) {
    const [pair] = header.split(";");
    const [name, ...rest] = pair.split("=");
    if (name?.trim() === cookieName) {
      return rest.join("=").trim();
    }
  }
  return null;
}

describe("Bài toán 03: RBAC, Refresh Token Rotation, Rate Limit, Helmet & Global Zod", () => {
  const runSuffix = crypto.randomBytes(4).toString("hex");
  const createdUserIds = [];
  const createdCabinIds = [];
  const createdGuestIds = [];
  const createdBookingIds = [];
  const originalQueueName = process.env.BOOKING_EXPIRY_QUEUE_NAME;
  const originalLoginRateLimitMax = process.env.LOGIN_RATE_LIMIT_MAX;

  let adminUser;
  let managerUser;
  let receptionistUser;
  let housekeepingUser;
  let adminToken;
  let managerToken;
  let receptionistToken;
  let housekeepingToken;
  let sampleCabin;
  let sampleGuest;
  let sampleBooking;
  let originalSettings;

  beforeAll(async () => {
    process.env.BOOKING_EXPIRY_QUEUE_NAME = `booking-expiry-rbac-${runSuffix}`;
    await waitForRedisReady(1500);

    const passwordHash = await bcrypt.hash("StrongPass123!", 4);

    adminUser = await prisma.user.create({
      data: {
        email: `admin-${runSuffix}@wildoasis.local`,
        passwordHash,
        fullName: "Test Admin",
        role: "ADMIN",
        jobTitle: "Administrator",
        department: "Management",
        isActive: true,
      },
    });
    managerUser = await prisma.user.create({
      data: {
        email: `manager-${runSuffix}@wildoasis.local`,
        passwordHash,
        fullName: "Test Manager",
        role: "MANAGER",
        jobTitle: "Operations Manager",
        department: "Management",
        isActive: true,
      },
    });
    receptionistUser = await prisma.user.create({
      data: {
        email: `reception-${runSuffix}@wildoasis.local`,
        passwordHash,
        fullName: "Test Receptionist",
        role: "RECEPTIONIST",
        jobTitle: "Receptionist",
        department: "Reception",
        isActive: true,
      },
    });
    housekeepingUser = await prisma.user.create({
      data: {
        email: `housekeeping-${runSuffix}@wildoasis.local`,
        passwordHash,
        fullName: "Test Housekeeping",
        role: "HOUSEKEEPING",
        jobTitle: "Housekeeping Supervisor",
        department: "Housekeeping",
        isActive: true,
      },
    });

    createdUserIds.push(
      adminUser.id,
      managerUser.id,
      receptionistUser.id,
      housekeepingUser.id,
    );

    adminToken = signToken(adminUser);
    managerToken = signToken(managerUser);
    receptionistToken = signToken(receptionistUser);
    housekeepingToken = signToken(housekeepingUser);

    sampleCabin = await prisma.cabin.create({
      data: {
        name: `RBAC Cabin ${runSuffix}`,
        maxCapacity: 4,
        regularPrice: 2500000,
        discount: 250000,
        image: "/uploads/cabins/cabin-001.jpg",
        description: "Cabin for RBAC tests",
      },
    });
    createdCabinIds.push(sampleCabin.id);

    sampleGuest = await prisma.guest.create({
      data: {
        fullName: `RBAC Guest ${runSuffix}`,
        email: `rbac-guest-${runSuffix}@example.com`,
        nationalID: `RBAC-${runSuffix}`,
        nationality: "VN",
        countryFlag: "https://flagcdn.com/w40/vn.png",
      },
    });
    createdGuestIds.push(sampleGuest.id);

    sampleBooking = await prisma.booking.create({
      data: {
        cabinID: sampleCabin.id,
        guestID: sampleGuest.id,
        startDate: new Date("2032-05-01T00:00:00.000Z"),
        endDate: new Date("2032-05-03T00:00:00.000Z"),
        numNights: 2,
        numGuests: 2,
        cabinPrice: 4500000,
        extrasPrice: 0,
        totalPrice: 4500000,
        status: "unconfirmed",
        isPaid: false,
      },
    });
    createdBookingIds.push(sampleBooking.id);

    originalSettings = await prisma.setting.findFirst({ orderBy: { id: "asc" } });
    if (!originalSettings) {
      originalSettings = await prisma.setting.create({
        data: {
          minBookingLength: 1,
          maxBookingLeng: 30,
          maxGuestPerBooking: 10,
          breakfastPrice: 150000,
        },
      });
    }
  });

  afterAll(async () => {
    if (originalLoginRateLimitMax === undefined) {
      delete process.env.LOGIN_RATE_LIMIT_MAX;
    } else {
      process.env.LOGIN_RATE_LIMIT_MAX = originalLoginRateLimitMax;
    }

    if (originalSettings?.id) {
      await prisma.setting
        .update({
          where: { id: originalSettings.id },
          data: {
            minBookingLength: originalSettings.minBookingLength,
            maxBookingLeng: originalSettings.maxBookingLeng,
            maxGuestPerBooking: originalSettings.maxGuestPerBooking,
            breakfastPrice: originalSettings.breakfastPrice,
            taxRate: originalSettings.taxRate,
            depositRate: originalSettings.depositRate,
          },
        })
        .catch(() => {});
    }

    if (createdBookingIds.length > 0) {
      await prisma.booking.deleteMany({ where: { id: { in: createdBookingIds } } });
    }
    if (createdGuestIds.length > 0) {
      await prisma.guest.deleteMany({ where: { id: { in: createdGuestIds } } });
    }
    if (createdCabinIds.length > 0) {
      await prisma.cabin.deleteMany({ where: { id: { in: createdCabinIds } } });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }

    await loginRateLimiter.resetKey("::ffff:127.0.0.1").catch(() => {});
    await loginRateLimiter.resetKey("127.0.0.1").catch(() => {});

    await invalidateBookingCaches();
    await stopBookingExpiryResources();
    if (originalQueueName === undefined) {
      delete process.env.BOOKING_EXPIRY_QUEUE_NAME;
    } else {
      process.env.BOOKING_EXPIRY_QUEUE_NAME = originalQueueName;
    }
    await closeCacheRedis();
    await prisma.$disconnect();
  });

  it("blocks unauthenticated access to sensitive guest, booking, staff, and seed endpoints while keeping public cabin catalog sanitized", async () => {
    const protectedEndpoints = [
      ["get", "/api/guests"],
      ["get", "/api/guests/summary"],
      ["get", `/api/guests/by-email?email=${encodeURIComponent(sampleGuest.email)}`],
      ["get", `/api/guests/${sampleGuest.id}`],
      ["get", "/api/bookings"],
      ["get", `/api/bookings/${sampleBooking.id}`],
      ["get", "/api/bookings/summary"],
      ["get", "/api/bookings/dashboard-overview"],
      ["get", "/api/bookings/today-activity"],
      ["get", "/api/users"],
      ["post", "/api/auth/signup"],
      ["post", "/api/seed/all"],
    ];

    for (const [method, url] of protectedEndpoints) {
      const res = await request(app)[method](url);
      expect(res.status, `${method.toUpperCase()} ${url} should return 401`).toBe(401);
    }

    // Public cabin catalog works without auth, but strips internal guest/revenue metrics
    const publicCabinsRes = await request(app).get("/api/cabins");
    expect(publicCabinsRes.status).toBe(200);
    expect(publicCabinsRes.headers["x-content-type-options"]).toBe("nosniff");
    const publicTarget = publicCabinsRes.body.find((c) => c.id === sampleCabin.id);
    expect(publicTarget).toBeDefined();
    expect(publicTarget.currentGuestName).toBeUndefined();
    expect(publicTarget.totalRevenue).toBeUndefined();
    expect(publicTarget.bookingsCount).toBeUndefined();

    // Staff request gets full operational metrics
    const staffCabinsRes = await request(app)
      .get("/api/cabins")
      .set("Authorization", `Bearer ${receptionistToken}`);
    expect(staffCabinsRes.status).toBe(200);
    const staffTarget = staffCabinsRes.body.find((c) => c.id === sampleCabin.id);
    expect(staffTarget.bookingsCount).toBeDefined();
    expect(staffTarget.totalRevenue).toBeDefined();
  });

  it("enforces the RBAC role matrix across ADMIN, MANAGER, RECEPTIONIST, and HOUSEKEEPING", async () => {
    // Seed endpoints: ADMIN only
    const seedByManager = await request(app)
      .post("/api/seed/bookings")
      .set("Authorization", `Bearer ${managerToken}`);
    expect(seedByManager.status).toBe(403);
    expect(seedByManager.body.code).toBe("FORBIDDEN_ROLE");

    const seedByReceptionist = await request(app)
      .post("/api/seed/all")
      .set("Authorization", `Bearer ${receptionistToken}`);
    expect(seedByReceptionist.status).toBe(403);

    // Staff list: ADMIN & MANAGER allowed; RECEPTIONIST & HOUSEKEEPING forbidden
    expect(
      (await request(app).get("/api/users").set("Authorization", `Bearer ${managerToken}`))
        .status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .get("/api/users")
          .set("Authorization", `Bearer ${receptionistToken}`)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get("/api/users")
          .set("Authorization", `Bearer ${housekeepingToken}`)
      ).status,
    ).toBe(403);

    // Staff creation: ADMIN only
    const signupPayload = {
      fullName: "New Staff Member",
      email: `created-staff-${runSuffix}@wildoasis.local`,
      password: "Password123!",
      role: "RECEPTIONIST",
      jobTitle: "Night Receptionist",
      department: "Reception",
    };
    expect(
      (
        await request(app)
          .post("/api/auth/signup")
          .set("Authorization", `Bearer ${managerToken}`)
          .send(signupPayload)
      ).status,
    ).toBe(403);

    const createdStaffRes = await request(app)
      .post("/api/auth/signup")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(signupPayload);
    expect(createdStaffRes.status).toBe(201);
    expect(createdStaffRes.body.user.role).toBe("RECEPTIONIST");
    createdUserIds.push(createdStaffRes.body.user.id);

    // Settings update: ADMIN & MANAGER allowed; RECEPTIONIST & HOUSEKEEPING forbidden
    expect(
      (
        await request(app)
          .patch("/api/settings")
          .set("Authorization", `Bearer ${receptionistToken}`)
          .send({ breakfastPrice: 999999 })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .patch("/api/settings")
          .set("Authorization", `Bearer ${managerToken}`)
          .send({ breakfastPrice: originalSettings.breakfastPrice })
      ).status,
    ).toBe(200);

    // Cabins mutations: ADMIN & MANAGER can create/update; only ADMIN can delete; RECEPTIONIST/HOUSEKEEPING forbidden
    expect(
      (
        await request(app)
          .post("/api/cabins")
          .set("Authorization", `Bearer ${receptionistToken}`)
          .send({
            name: `Blocked Cabin ${runSuffix}`,
            maxCapacity: 2,
            regularPrice: 1000000,
            discount: 0,
            image: "/uploads/cabins/cabin-001.jpg",
          })
      ).status,
    ).toBe(403);

    const createdCabinByManager = await request(app)
      .post("/api/cabins")
      .set("Authorization", `Bearer ${managerToken}`)
      .send({
        name: `Manager Cabin ${runSuffix}`,
        maxCapacity: 3,
        regularPrice: 1800000,
        discount: 100000,
        image: "/uploads/cabins/cabin-002.jpg",
      });
    expect(createdCabinByManager.status).toBe(201);
    createdCabinIds.push(createdCabinByManager.body.id);

    expect(
      (
        await request(app)
          .delete(`/api/cabins/${createdCabinByManager.body.id}`)
          .set("Authorization", `Bearer ${managerToken}`)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .delete(`/api/cabins/${createdCabinByManager.body.id}`)
          .set("Authorization", `Bearer ${adminToken}`)
      ).status,
    ).toBe(200);

    // Housekeeping restrictions: blocked from guests & bookings list, allowed on dashboard-overview with unpaidAmount masked
    expect(
      (
        await request(app)
          .get("/api/guests")
          .set("Authorization", `Bearer ${housekeepingToken}`)
      ).status,
    ).toBe(403);
    expect(
      (
        await request(app)
          .get("/api/bookings")
          .set("Authorization", `Bearer ${housekeepingToken}`)
      ).status,
    ).toBe(403);

    const hkOverview = await request(app)
      .get("/api/bookings/dashboard-overview")
      .set("Authorization", `Bearer ${housekeepingToken}`);
    expect(hkOverview.status).toBe(200);
    expect(hkOverview.body.unpaidAmount).toBe(0);
    expect(hkOverview.body.unpaidCount).toBe(0);

    // Receptionist can view bookings/guests, cannot delete bookings
    expect(
      (
        await request(app)
          .get("/api/guests")
          .set("Authorization", `Bearer ${receptionistToken}`)
      ).status,
    ).toBe(200);
    expect(
      (
        await request(app)
          .delete(`/api/bookings/${sampleBooking.id}`)
          .set("Authorization", `Bearer ${receptionistToken}`)
      ).status,
    ).toBe(403);
  });

  it("rotates HttpOnly refresh tokens, detects token reuse, and revokes tokens on logout or deactivation", async () => {
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({
        email: receptionistUser.email,
        password: "StrongPass123!",
      });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.session.access_token).toBeTruthy();

    const setCookies = loginRes.headers["set-cookie"];
    const firstRefreshToken = extractCookieValue(setCookies, "wild_oasis_refresh_token");
    expect(firstRefreshToken).toBeTruthy();
    expect(setCookies.join(";")).toMatch(/HttpOnly/i);

    // Rotate refresh token
    const refreshRes = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", `wild_oasis_refresh_token=${firstRefreshToken}`);

    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.session.access_token).toBeTruthy();
    const secondRefreshToken = extractCookieValue(
      refreshRes.headers["set-cookie"],
      "wild_oasis_refresh_token",
    );
    expect(secondRefreshToken).toBeTruthy();
    expect(secondRefreshToken).not.toBe(firstRefreshToken);

    // Replay the already-rotated first refresh token -> reuse detection revokes entire family
    const reuseRes = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", `wild_oasis_refresh_token=${firstRefreshToken}`);
    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.code).toBe("TOKEN_REUSE_DETECTED");

    // The newer token in the same family is now also revoked
    const secondAfterReuse = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", `wild_oasis_refresh_token=${secondRefreshToken}`);
    expect(secondAfterReuse.status).toBe(401);

    // New login -> logout revokes session
    const secondLogin = await request(app)
      .post("/api/auth/login")
      .send({
        email: receptionistUser.email,
        password: "StrongPass123!",
      });
    const activeRefreshToken = extractCookieValue(
      secondLogin.headers["set-cookie"],
      "wild_oasis_refresh_token",
    );

    const logoutRes = await request(app)
      .post("/api/auth/logout")
      .set("Cookie", `wild_oasis_refresh_token=${activeRefreshToken}`);
    expect(logoutRes.status).toBe(200);

    const refreshAfterLogout = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", `wild_oasis_refresh_token=${activeRefreshToken}`);
    expect(refreshAfterLogout.status).toBe(401);

    // Admin deactivating a user immediately revokes their refresh tokens
    const managerLogin = await request(app)
      .post("/api/auth/login")
      .send({
        email: managerUser.email,
        password: "StrongPass123!",
      });
    const managerRefresh = extractCookieValue(
      managerLogin.headers["set-cookie"],
      "wild_oasis_refresh_token",
    );

    const deactivateRes = await request(app)
      .patch(`/api/users/${managerUser.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(deactivateRes.status).toBe(200);

    const refreshAfterDeactivate = await request(app)
      .post("/api/auth/refresh")
      .set("Cookie", `wild_oasis_refresh_token=${managerRefresh}`);
    expect(refreshAfterDeactivate.status).toBe(401);

    // Restore manager active status
    await request(app)
      .patch(`/api/users/${managerUser.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: true });
  });

  it("rate-limits repeated failed login attempts to prevent brute-force attacks", async () => {
    process.env.LOGIN_RATE_LIMIT_MAX = "3";
    await loginRateLimiter.resetKey("::ffff:127.0.0.1").catch(() => {});
    await loginRateLimiter.resetKey("127.0.0.1").catch(() => {});

    for (let i = 0; i < 3; i += 1) {
      const attempt = await request(app)
        .post("/api/auth/login")
        .send({
          email: adminUser.email,
          password: "wrong-password",
        });
      expect(attempt.status).toBe(401);
    }

    const blocked = await request(app)
      .post("/api/auth/login")
      .send({
        email: adminUser.email,
        password: "wrong-password",
      });
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe("LOGIN_RATE_LIMITED");
  });

  it("enforces Zod validation across cabins, guests, settings, and users", async () => {
    // Cabin discount >= regularPrice
    const badCabin = await request(app)
      .post("/api/cabins")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Invalid Discount Cabin",
        maxCapacity: 2,
        regularPrice: 1000000,
        discount: 1200000,
        image: "/uploads/cabins/cabin-001.jpg",
      });
    expect(badCabin.status).toBe(400);
    expect(badCabin.body.code).toBe("VALIDATION_ERROR");

    // Cabin PATCH discount >= existing regularPrice
    const badCabinPatch = await request(app)
      .patch(`/api/cabins/${sampleCabin.id}`)
      .set("Authorization", `Bearer ${managerToken}`)
      .send({ discount: 9000000 });
    expect(badCabinPatch.status).toBe(400);
    expect(badCabinPatch.body.code).toBe("VALIDATION_ERROR");

    // Guest validation
    const badGuest = await request(app)
      .post("/api/guests")
      .set("Authorization", `Bearer ${receptionistToken}`)
      .send({
        fullName: "A",
        email: "not-an-email",
        nationalID: "1",
        nationality: "VN",
      });
    expect(badGuest.status).toBe(400);
    expect(badGuest.body.code).toBe("VALIDATION_ERROR");

    // Settings validation (invalid HH:MM and min > max)
    const badSettingTime = await request(app)
      .patch("/api/settings")
      .set("Authorization", `Bearer ${managerToken}`)
      .send({ checkInTime: "25:99" });
    expect(badSettingTime.status).toBe(400);
    expect(badSettingTime.body.code).toBe("VALIDATION_ERROR");

    const badSettingRange = await request(app)
      .patch("/api/settings")
      .set("Authorization", `Bearer ${managerToken}`)
      .send({ minBookingLength: 40, maxBookingLeng: 5 });
    expect(badSettingRange.status).toBe(400);
    expect(badSettingRange.body.code).toBe("VALIDATION_ERROR");

    // User role validation
    const badUserRole = await request(app)
      .patch(`/api/users/${receptionistUser.id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ role: "SUPER_OWNER" });
    expect(badUserRole.status).toBe(400);
    expect(badUserRole.body.code).toBe("VALIDATION_ERROR");
  });
});
