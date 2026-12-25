import { describe, expect, it, vi } from "vitest";
import { queryUnifiedBookings } from "../lib/unified-bookings.js";
import { getServiceDiagnosticsSnapshot } from "../lib/admin-diagnostics.js";
import {
  getPermittedAdminNavGroups,
  hasAdminPermission,
} from "../../src/components/admin/layout/AdminNavigationConfig.js";
import { appRouter } from "../router.js";

describe("Batch 5 AD-9 & AD-10 Final Security, Diagnostics & Populated Bookings", () => {
  it("handles populated unified bookings with identical numeric IDs, identical timestamps, and independent statuses", async () => {
    const mockDb = {
      execute: vi
        .fn()
        .mockResolvedValueOnce({ rows: [{ total: 3 }] })
        .mockResolvedValueOnce({
          rows: [
            {
              record_type: "holiday_booking",
              record_id: 125,
              customer_name: "Aarav Test",
              phone: "+91 90000 11111",
              email: "aarav@example.com",
              destination: "Kashmir",
              package_title: "Majestic Kashmir",
              travel_date: "2027-04-10",
              return_date: "2027-04-15",
              passenger_count: 4,
              booking_status: "confirmed",
              payment_status: "pending",
              amount_paise: 11400000,
              amount_inr: 114000,
              created_at: "2026-12-24T10:00:00.000Z",
            },
            {
              record_type: "local_tour_booking",
              record_id: 125,
              customer_name: "Meera Test",
              phone: "+91 90000 22222",
              email: null,
              destination: "Mumbai",
              package_title: "Pune to Mumbai Darshan",
              travel_date: "2027-01-18",
              return_date: null,
              passenger_count: 3,
              booking_status: "completed",
              payment_status: "unpaid",
              amount_paise: 530000,
              amount_inr: null,
              created_at: "2026-12-24T10:00:00.000Z",
            },
            {
              record_type: "local_tour_booking",
              record_id: 99,
              customer_name: "Rohan Test",
              phone: "+91 90000 33333",
              email: null,
              destination: "Pune",
              package_title: "Pune Darshan",
              travel_date: "2027-02-01",
              return_date: null,
              passenger_count: 2,
              booking_status: "cancelled",
              payment_status: "refunded",
              amount_paise: 320000,
              amount_inr: null,
              created_at: "2026-12-23T09:00:00.000Z",
            },
          ],
        }),
    } as unknown as Parameters<typeof queryUnifiedBookings>[0];

    const res = await queryUnifiedBookings(
      mockDb,
      { isMasterAdmin: true },
      {
        scope: "all",
        status: "all",
        paymentStatus: "all",
        upcomingOnly: false,
        page: 1,
        pageSize: 20,
      },
    );

    expect(res.total).toBe(3);
    expect(res.items[0]?.unifiedId).toBe("holiday_booking:125");
    expect(res.items[0]?.bookingRef).toBe("HB-125");
    expect(res.items[0]?.bookingStatus).toBe("confirmed");
    expect(res.items[0]?.paymentStatus).toBe("pending");

    expect(res.items[1]?.unifiedId).toBe("local_tour_booking:125");
    expect(res.items[1]?.bookingRef).toBe("LB-125");
    expect(res.items[1]?.email).toBeNull();
    expect(res.items[1]?.bookingStatus).toBe("completed");
    expect(res.items[1]?.paymentStatus).toBe("unpaid");

    expect(res.items[2]?.bookingRef).toBe("LB-99");
    expect(res.items[2]?.bookingStatus).toBe("cancelled");
    expect(res.items[2]?.paymentStatus).toBe("refunded");
  });

  it("enforces the 8-way permission matrix across navigation groups", () => {
    const master = getPermittedAdminNavGroups({ isMasterAdmin: true }).map(
      (g) => g.id,
    );
    expect(master).toContain("administration");
    expect(master).toContain("local-tours");
    expect(master).toContain("bookings");

    const leadsOnly = getPermittedAdminNavGroups({
      isMasterAdmin: false,
      permissions: { manageLeads: true },
    }).map((g) => g.id);
    expect(leadsOnly).toEqual(["dashboard", "enquiries"]);

    const bookingsOnly = getPermittedAdminNavGroups({
      isMasterAdmin: false,
      permissions: { manageBookings: true },
    }).map((g) => g.id);
    expect(bookingsOnly).toEqual(["dashboard", "bookings"]);

    const packagesOnly = getPermittedAdminNavGroups({
      isMasterAdmin: false,
      permissions: { managePackages: true },
    }).map((g) => g.id);
    expect(packagesOnly).toEqual(["dashboard", "holiday-packages"]);

    const localToursOnly = getPermittedAdminNavGroups({
      isMasterAdmin: false,
      permissions: { manageLocalTours: true },
    }).map((g) => g.id);
    expect(localToursOnly).toContain("local-tours");
    expect(localToursOnly).toContain("resources");
    expect(localToursOnly).toContain("pricing");
    expect(localToursOnly).toContain("bookings");
    expect(localToursOnly).not.toContain("administration");

    const none = getPermittedAdminNavGroups({
      isMasterAdmin: false,
      permissions: {},
    });
    expect(none).toEqual([]);

    expect(hasAdminPermission(null, "any_admin")).toBe(false);
    expect(
      hasAdminPermission(
        { isMasterAdmin: false, permissions: { manageLeads: true } },
        "isMasterAdmin",
      ),
    ).toBe(false);
  });

  it("blocks non-Master-Admin callers from Team, Settings, and Diagnostics procedures", async () => {
    const subAdminCtx = {
      user: {
        id: 5,
        unionId: "sub-1",
        name: "Staff",
        email: "staff@example.com",
        avatar: "",
        role: "admin" as const,
        isMasterAdmin: false,
        permissions: {
          manageLeads: true,
          manageBookings: true,
          managePackages: true,
          manageLocalTours: true,
        },
        createdAt: new Date(),
        updatedAt: new Date(),
        lastSignInAt: new Date(),
      },
      req: new Request("http://localhost/api/trpc"),
      resHeaders: new Headers(),
    };

    const caller = appRouter.createCaller(subAdminCtx);
    await expect(caller.admin.listSubAdmins()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(caller.admin.getSettingsSummary()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    await expect(
      caller.admin.getServiceDiagnosticsSnapshot(),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      caller.admin.testServiceDiagnostic({ serviceId: "postgresql_database" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("returns 12 diagnostic services without exposing secrets or connection strings", () => {
    const snapshot = getServiceDiagnosticsSnapshot();
    expect(snapshot).toHaveLength(12);
    const serialized = JSON.stringify(snapshot);
    expect(serialized).not.toContain("postgres://");
    expect(serialized).not.toContain("AIza");
    expect(serialized).not.toContain("sk_live");
  });
});
