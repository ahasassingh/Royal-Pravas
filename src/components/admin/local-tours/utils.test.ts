import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  bpsToPercentInput,
  canAccessLocalTours,
  findOverlappingPricingRules,
  getDefaultAdminTab,
  getVisibleAdminTabIds,
  isValidImageUrl,
  paiseToRupeesInput,
  percentToBps,
  rupeesToPaise,
  slugifyTitle,
} from "./utils";

const mockAuthState: {
  user: {
    id: number;
    email: string;
    name: string;
    role: "admin" | "user";
    isMasterAdmin: boolean;
    permissions: {
      managePackages?: boolean;
      manageBookings?: boolean;
      manageLeads?: boolean;
      manageLocalTours?: boolean;
    };
  } | null;
  isLoading: boolean;
  logout: () => void;
} = {
  user: null,
  isLoading: false,
  logout: () => undefined,
};

let mockPathname = "/admin";

vi.mock("react-router", () => ({
  Link: ({
    to,
    children,
    className,
  }: {
    to: string;
    children: React.ReactNode;
    className?: string;
  }) => React.createElement("a", { href: to, className }, children),
  useLocation: () => ({ pathname: mockPathname }),
  useNavigate: () => () => undefined,
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => mockAuthState,
}));

vi.mock("@/providers/trpc", () => ({
  trpc: {
    useUtils: () => ({
      localTour: {
        admin: {
          listPackages: { invalidate: vi.fn() },
          listVehicles: { invalidate: vi.fn() },
          listPricingRules: { fetch: vi.fn().mockResolvedValue([]) },
        },
      },
    }),
    admin: {
      getMetrics: { useQuery: () => ({ data: undefined, isLoading: false }) },
      getDashboardSummary: {
        useQuery: () => ({
          data: undefined,
          isLoading: false,
          isError: false,
          refetch: vi.fn(),
        }),
      },
      getSettingsSummary: {
        useQuery: () => ({ data: undefined, isLoading: false }),
      },
      listSubAdmins: {
        useQuery: () => ({ data: [], isLoading: false, refetch: vi.fn() }),
      },
      addSubAdmin: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
      updateSubAdminPermissions: {
        useMutation: () => ({ mutate: vi.fn(), isPending: false }),
      },
      removeSubAdmin: {
        useMutation: () => ({ mutate: vi.fn(), isPending: false }),
      },
    },
    lead: {
      list: {
        useQuery: () => ({ data: [], isLoading: false, refetch: vi.fn() }),
      },
      updateStatus: {
        useMutation: () => ({ mutate: vi.fn(), isPending: false }),
      },
    },
    booking: {
      list: {
        useQuery: () => ({ data: [], isLoading: false, refetch: vi.fn() }),
      },
      updateStatus: {
        useMutation: () => ({ mutate: vi.fn(), isPending: false }),
      },
    },
    package: {
      list: {
        useQuery: () => ({ data: [], isLoading: false, refetch: vi.fn() }),
      },
      create: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
      update: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
      delete: { useMutation: () => ({ mutate: vi.fn(), isPending: false }) },
    },
    localTour: {
      admin: {
        listPackages: { useQuery: () => ({ data: [], isLoading: false }) },
        listVehicles: { useQuery: () => ({ data: [], isLoading: false }) },
        listDestinationSummaries: {
          useQuery: () => ({
            data: [],
            isLoading: false,
            isError: false,
            refetch: vi.fn(),
          }),
        },
      },
    },
    tripPlan: {
      listByLeadIds: { useQuery: () => ({ data: [], isLoading: false }) },
    },
  },
}));

describe("local-tours admin utils", () => {
  it("gates Local Tours access strictly to master admins and sub-admins with manageLocalTours", () => {
    expect(canAccessLocalTours(null)).toBe(false);
    expect(canAccessLocalTours(undefined)).toBe(false);
    expect(
      canAccessLocalTours({
        isMasterAdmin: false,
        permissions: { managePackages: true, manageBookings: true },
      }),
    ).toBe(false);
    expect(
      canAccessLocalTours({
        isMasterAdmin: false,
        permissions: { manageLocalTours: true },
      }),
    ).toBe(true);
    expect(
      canAccessLocalTours({
        isMasterAdmin: true,
        permissions: {},
      }),
    ).toBe(true);
  });

  it("computes visible tabs and default tab accurately by role", () => {
    const masterTabs = getVisibleAdminTabIds({ isMasterAdmin: true });
    expect(masterTabs).toContain("lt_overview");
    expect(masterTabs).toContain("lt_pricing");
    expect(masterTabs).toContain("sub_admins");
    expect(getDefaultAdminTab({ isMasterAdmin: true })).toBe("overview");

    const localOnlySubAdmin = {
      isMasterAdmin: false,
      permissions: { manageLocalTours: true },
    };
    const localTabs = getVisibleAdminTabIds(localOnlySubAdmin);
    expect(localTabs).toEqual([
      "lt_overview",
      "lt_packages",
      "lt_vehicles",
      "lt_itineraries",
      "lt_attractions",
      "lt_hotels",
      "lt_addons",
      "lt_pricing",
      "lt_enquiries",
      "lt_bookings",
    ]);
    expect(getDefaultAdminTab(localOnlySubAdmin)).toBe("lt_overview");

    const fixedOnlySubAdmin = {
      isMasterAdmin: false,
      permissions: { manageLeads: true, manageLocalTours: false },
    };
    expect(getVisibleAdminTabIds(fixedOnlySubAdmin)).toEqual([
      "overview",
      "leads",
    ]);
  });

  it("converts INR rupees to exact integer paise without float drift", () => {
    expect(rupeesToPaise("4500")).toBe(450000);
    expect(rupeesToPaise("19.99")).toBe(1999);
    expect(rupeesToPaise("10.5")).toBe(1050);
    expect(paiseToRupeesInput(450000)).toBe("4500");
    expect(paiseToRupeesInput(1050)).toBe("10.50");
    expect(() => rupeesToPaise("-100")).toThrow();
    expect(() => rupeesToPaise("12.345")).toThrow();
  });

  it("converts percentage to basis points safely", () => {
    expect(percentToBps("15")).toBe(1500);
    expect(percentToBps("12.5")).toBe(1250);
    expect(bpsToPercentInput(1250)).toBe("12.50");
    expect(() => percentToBps("-5")).toThrow();
  });

  it("slugifies titles and blocks base64 data URLs for PostgreSQL image fields", () => {
    expect(slugifyTitle("Pune to Ajanta, Ellora & Grishneshwar")).toBe(
      "pune-to-ajanta-ellora-grishneshwar",
    );
    expect(isValidImageUrl("")).toBe(true);
    expect(isValidImageUrl("/images/goa.jpg")).toBe(true);
    expect(isValidImageUrl("https://cdn.example.com/photo.jpg")).toBe(true);
    expect(isValidImageUrl("data:image/png;base64,iVBORw0KGgo=")).toBe(false);
  });

  it("detects overlapping active pricing rules across matching dates and scopes", () => {
    const overlaps = findOverlappingPricingRules([
      {
        id: 1,
        name: "Diwali Peak",
        vehicleId: null,
        ruleType: "surcharge",
        startDate: "2026-10-20",
        endDate: "2026-10-30",
        isActive: true,
      },
      {
        id: 2,
        name: "Innova Override",
        vehicleId: 5,
        ruleType: "seasonal_override",
        startDate: "2026-10-25",
        endDate: "2026-11-02",
        isActive: true,
      },
      {
        id: 3,
        name: "Inactive Rule",
        vehicleId: null,
        ruleType: "discount",
        startDate: "2026-10-25",
        endDate: "2026-10-26",
        isActive: false,
      },
    ]);

    expect(overlaps.get(1)?.map((r) => r.id)).toEqual([2]);
    expect(overlaps.get(2)?.map((r) => r.id)).toEqual([1]);
    expect(overlaps.has(3)).toBe(false);
  });
});

async function renderDashboardHtml(): Promise<string> {
  const { default: AdminDashboard } = await import("@/pages/AdminDashboard");
  const queryClient = new QueryClient();
  return renderToStaticMarkup(
    React.createElement(
      QueryClientProvider,
      { client: queryClient },
      React.createElement(AdminDashboard),
    ),
  );
}

describe("AdminDashboard Local Tours permission rendering", () => {
  it("renders Local Tours nav links for Master Admin", async () => {
    mockPathname = "/admin/local-tours";
    mockAuthState.user = {
      id: 1,
      email: "master@royalpravas.in",
      name: "Master Admin",
      role: "admin",
      isMasterAdmin: true,
      permissions: {},
    };
    const html = await renderDashboardHtml();
    expect(html).toContain("Local Tours");
    expect(html).toContain("Tour Packages");
    expect(html).toContain("Attractions &amp; Planning");
    expect(html).toContain("Enquiries");
    expect(html).toContain("Bookings");
    expect(html).toContain("Pricing");
    expect(html).toContain("Administration");
  });

  it("renders Local Tours nav links for sub-admin with manageLocalTours", async () => {
    mockPathname = "/admin/local-tours";
    mockAuthState.user = {
      id: 2,
      email: "local@royalpravas.in",
      name: "Local Ops",
      role: "admin",
      isMasterAdmin: false,
      permissions: { manageLocalTours: true },
    };
    const html = await renderDashboardHtml();
    expect(html).toContain("Local Tours");
    expect(html).toContain("Tour Packages");
    expect(html).toContain("Enquiries");
    expect(html).toContain("Bookings");
    expect(html).toContain("Published Packages");
    expect(html).toContain("Total Vehicles");
    expect(html).not.toContain("Administration");
  });

  it("hides Local Tours nav links for sub-admin without manageLocalTours", async () => {
    mockPathname = "/admin";
    mockAuthState.user = {
      id: 3,
      email: "fixed@royalpravas.in",
      name: "Fixed Ops",
      role: "admin",
      isMasterAdmin: false,
      permissions: {
        managePackages: true,
        manageBookings: true,
        manageLeads: true,
        manageLocalTours: false,
      },
    };
    const html = await renderDashboardHtml();
    expect(html).toContain("Holiday Packages");
    expect(html).not.toContain("Local Tours");
    expect(html).not.toContain("Resources");
    expect(html).not.toContain("Pricing");
  });
});
