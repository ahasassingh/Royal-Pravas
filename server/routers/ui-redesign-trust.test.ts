import { afterEach, describe, expect, it } from "vitest";
import {
  getTodayIsoIndia,
  isDepartureExpiredIndia,
} from "../../contracts/package-trust.js";
import { isEnquiryOnlyModeEnabled } from "../lib/env.js";
import { appRouter } from "../router.js";

describe("UI-0 Customer Trust Guards & Quick Enquiry", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("correctly detects expired departures in Asia/Kolkata timezone", () => {
    const fixedNow = new Date("2026-12-24T10:00:00+05:30");
    expect(getTodayIsoIndia(fixedNow)).toBe("2026-12-24");
    expect(isDepartureExpiredIndia("2026-11-10", fixedNow)).toBe(true);
    expect(isDepartureExpiredIndia("2026-12-23", fixedNow)).toBe(true);
    expect(isDepartureExpiredIndia("2026-12-24", fixedNow)).toBe(false);
    expect(isDepartureExpiredIndia("2027-01-15", fixedNow)).toBe(false);
  });

  it("enforces enquiry-only mode by default on booking.create and payment.createOrder", async () => {
    delete process.env.ROYAL_PRAVAS_ONLINE_PAYMENTS_ENABLED;
    expect(isEnquiryOnlyModeEnabled()).toBe(true);

    const caller = appRouter.createCaller({
      req: new Request("http://localhost/api/trpc"),
      resHeaders: new Headers(),
      user: undefined,
    });

    await expect(
      caller.booking.create({
        packageId: 1,
        name: "Test Traveller",
        phone: "9876543210",
        email: "test@example.com",
        travelers: 2,
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });

    await expect(
      caller.payment.createOrder({
        amount: 5000,
        bookingId: 1,
      }),
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  });

  it("validates quick enquiry phone format strictly without fabricating data", async () => {
    const caller = appRouter.createCaller({
      req: new Request("http://localhost/api/trpc"),
      resHeaders: new Headers(),
      user: undefined,
    });

    await expect(
      caller.lead.submitQuickEnquiry({
        name: "A",
        countryCode: "+91",
        phone: "123",
      }),
    ).rejects.toThrow();
  });
});
