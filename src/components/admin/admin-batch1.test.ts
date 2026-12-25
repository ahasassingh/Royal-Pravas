import { describe, expect, it } from "vitest";
import { getEnquirySourceMeta } from "../../../contracts/enquiry-source";
import {
  getPermittedAdminNavGroups,
  hasAdminPermission,
  resolveAdminRouteMeta,
} from "./layout/AdminNavigationConfig";
import { appRouter } from "../../../server/router";

describe("Admin Batch 1 (AD-0, AD-1, AD-2)", () => {
  it("maps all enquirySource values accurately without misclassifying quick_enquiry", () => {
    expect(getEnquirySourceMeta("trip_planner").label).toBe(
      "Trip Planning Form",
    );
    expect(getEnquirySourceMeta("ai_planner").label).toBe("AI Trip Planner");
    expect(getEnquirySourceMeta("quick_enquiry").label).toBe("Quick Enquiry");
    expect(getEnquirySourceMeta(null).label).toBe("Other / Legacy Enquiry");
    expect(getEnquirySourceMeta("legacy_v1").label).toBe(
      "Other / Legacy Enquiry",
    );
  });

  it("filters sidebar navigation groups by admin role & permissions", () => {
    const masterGroups = getPermittedAdminNavGroups({ isMasterAdmin: true });
    expect(masterGroups.map((g) => g.id)).toEqual([
      "dashboard",
      "enquiries",
      "trip-planning",
      "local-tours",
      "holiday-packages",
      "resources",
      "pricing",
      "bookings",
      "administration",
    ]);

    const leadsOnly = getPermittedAdminNavGroups({
      isMasterAdmin: false,
      permissions: { manageLeads: true },
    });
    expect(leadsOnly.map((g) => g.id)).toEqual(["dashboard", "enquiries"]);
    expect(leadsOnly[1]?.children?.map((c) => c.id)).toEqual([
      "enquiries-all",
      "enquiries-leads",
    ]);

    const ltOnly = getPermittedAdminNavGroups({
      isMasterAdmin: false,
      permissions: { manageLocalTours: true },
    });
    expect(ltOnly.map((g) => g.id)).toEqual([
      "dashboard",
      "enquiries",
      "trip-planning",
      "local-tours",
      "resources",
      "pricing",
      "bookings",
    ]);

    expect(
      getPermittedAdminNavGroups({ isMasterAdmin: false, permissions: {} }),
    ).toEqual([]);
    expect(hasAdminPermission(null, "any_admin")).toBe(false);
  });

  it("resolves /admin/* routes to accurate breadcrumbs, legacy tabs, and permission keys", () => {
    expect(resolveAdminRouteMeta("/admin").legacyTab).toBe("overview");
    expect(resolveAdminRouteMeta("/admin/enquiries/leads").legacyTab).toBe(
      "leads",
    );
    expect(resolveAdminRouteMeta("/admin/trip-planning").legacyTab).toBe(
      "trip_plans_list",
    );
    expect(resolveAdminRouteMeta("/admin/holiday-packages").legacyTab).toBe(
      "packages",
    );
    expect(
      resolveAdminRouteMeta("/admin/administration/settings").permission,
    ).toBe("isMasterAdmin");
  });

  it("enforces backend authorization on getDashboardSummary, getSettingsSummary, and tripPlan.listByLeadIds", async () => {
    const anonCaller = appRouter.createCaller({
      user: undefined,
      req: new Request("http://localhost/api/trpc"),
      resHeaders: new Headers(),
    });

    await expect(anonCaller.admin.getDashboardSummary()).rejects.toThrow();
    await expect(anonCaller.admin.getSettingsSummary()).rejects.toThrow();
    await expect(
      anonCaller.tripPlan.listByLeadIds({ leadIds: [1] }),
    ).rejects.toThrow();

    const leadsOnlyCaller = appRouter.createCaller({
      user: {
        id: 2,
        unionId: "sub-leads",
        name: "Leads Staff",
        email: "leads@example.com",
        avatar: "",
        role: "admin",
        isMasterAdmin: false,
        permissions: { manageLeads: true },
        createdAt: new Date(),
        updatedAt: new Date(),
        lastSignInAt: new Date(),
      },
      req: new Request("http://localhost/api/trpc"),
      resHeaders: new Headers(),
    });

    await expect(leadsOnlyCaller.admin.getSettingsSummary()).rejects.toThrow(
      /Master Admin/i,
    );
    await expect(
      leadsOnlyCaller.tripPlan.listByLeadIds({ leadIds: [1] }),
    ).rejects.toThrow();
  });
});
