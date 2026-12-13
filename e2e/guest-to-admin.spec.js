import { test, expect } from "@playwright/test";

test.describe("End-to-End: Guest Portal -> Payment Webhook -> Admin Real-time -> 2-Way Chat -> AI Copilot", () => {
  test.use({ actionTimeout: 10000 });

  test("completes full two-sided hospitality workflow", async ({ browser }) => {
    const suffix = Date.now().toString(36);
    const guestName = `E2E Guest ${suffix}`;
    const guestEmail = `e2e-${suffix}@example.com`;

    // 1. Open Admin Context & log in as ADMIN
    const adminContext = await browser.newContext();
    const adminPage = await adminContext.newPage();
    await adminPage.goto("/login");
    await adminPage.getByRole("button", { name: /log in/i }).click();
    await expect(adminPage).toHaveURL(/\/dashboard/);

    // 2. Open Guest Context on Public Guest Portal (/stay)
    const guestContext = await browser.newContext();
    const guestPage = await guestContext.newPage();
    await guestPage.goto("/stay");
    await expect(guestPage.getByText(/Private Cabins & Villas/i)).toBeVisible();

    // Pick first cabin and navigate to booking checkout
    await guestPage.getByRole("link", { name: /Reserve/i }).first().click();
    await expect(guestPage).toHaveURL(/\/stay\/book\/\d+/);

    // Move forward 3 months to ensure clean unbooked dates, then pick two consecutive days
    const nextMonthBtn = guestPage.locator("button.rdp-button_next");
    await nextMonthBtn.click();
    await nextMonthBtn.click();
    await nextMonthBtn.click();

    const dayButtons = guestPage.locator("td:not([data-disabled='true']) > button.rdp-day_button");
    await dayButtons.nth(5).click();
    await dayButtons.nth(7).click();

    await guestPage.fill("#guest-fullName", guestName);
    await guestPage.fill("#guest-email", guestEmail);
    await guestPage.fill("#guest-nationalID", `E2E-${suffix}`);

    await guestPage.getByRole("button", { name: /Hold Cabin/i }).click();
    await expect(guestPage).toHaveURL(/\/stay\/lookup\/TWO-/);

    const codeHeading = guestPage.locator("h1", { hasText: /^TWO-/ });
    await expect(codeHeading).toBeVisible();
    const bookingCode = await codeHeading.innerText();
    expect(bookingCode).toMatch(/^TWO-/);

    // 3. Simulate VietQR Sandbox Payment (signed HMAC webhook)
    await guestPage
      .getByRole("button", { name: /Simulate VietQR Payment/i })
      .click();
    await expect(guestPage.getByText(/Payment Confirmed/i)).toBeVisible();

    // 4. Verify Admin sees the paid booking in /bookings
    await adminPage.goto("/bookings");
    await expect(adminPage.getByText(guestName)).toBeVisible();

    // 5. Guest opens Concierge Chat Widget and sends a message
    await guestPage.getByRole("button", { name: /Concierge Chat/i }).click();
    await guestPage.getByRole("button", { name: /Start Live Chat/i }).click();
    await guestPage
      .getByPlaceholder(/Ask about check-in/i)
      .fill(`E2E Chat hello from ${guestName}`);
    await guestPage.locator("form button[type='submit']").last().click();
    await expect(
      guestPage.getByText(`E2E Chat hello from ${guestName}`),
    ).toBeVisible();

    // 6. Admin opens /inbox, sees guest message + booking context, uses AI Draft & replies
    await adminPage.goto("/inbox");
    await expect(adminPage.getByText(guestName).first()).toBeVisible();
    await adminPage.getByText(guestName).first().click();
    await expect(adminPage.getByText(bookingCode).first()).toBeVisible();

    await adminPage.getByRole("button", { name: /Gợi ý trả lời/i }).click();
    await adminPage.getByRole("button", { name: /^Send$/i }).click();

    // Guest receives Staff reply in real time
    await expect(guestPage.getByText(/The Wild Oasis|Chào/i).last()).toBeVisible();

    // 7. Admin queries AI Operations Copilot
    await adminPage.goto("/copilot");
    await adminPage
      .getByRole("button", { name: /Tổng doanh thu 7 ngày qua/i })
      .click();
    await expect(adminPage.getByText(/get_revenue_and_unpaid_summary/i)).toBeVisible();

    await adminContext.close();
    await guestContext.close();
  });
});
