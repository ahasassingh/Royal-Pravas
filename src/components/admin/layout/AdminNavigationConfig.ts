import type { ComponentType } from "react";
import {
  Activity,
  Boxes,
  CalendarCheck,
  Car,
  Compass,
  Hotel,
  Inbox,
  IndianRupee,
  LayoutDashboard,
  Map as MapIcon,
  MapPinned,
  Package,
  Route,
  Settings,
  Shield,
  Sparkles,
  Tag,
} from "lucide-react";
import type { AdminTabId, AdminUserLike } from "../local-tours/utils.js";

export type AdminPermissionKey =
  | "any_admin"
  | "any_enquiry"
  | "any_booking"
  | "manageLeads"
  | "manageBookings"
  | "managePackages"
  | "manageLocalTours"
  | "isMasterAdmin";

export interface AdminNavChild {
  id: string;
  label: string;
  route: string;
  legacyTab: AdminTabId | "trip_plans_list";
  permission: AdminPermissionKey;
  icon: ComponentType<{ className?: string }>;
  keywords?: string[];
}

export interface AdminNavGroup {
  id: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  permission: AdminPermissionKey;
  route?: string;
  legacyTab?: AdminTabId | "trip_plans_list";
  children?: AdminNavChild[];
}

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    permission: "any_admin",
    route: "/admin",
    legacyTab: "overview",
  },
  {
    id: "enquiries",
    label: "Enquiries",
    icon: Inbox,
    permission: "any_enquiry",
    children: [
      {
        id: "enquiries-all",
        label: "All Enquiries",
        route: "/admin/enquiries",
        legacyTab: "enquiries_unified",
        permission: "any_enquiry",
        icon: Inbox,
        keywords: ["unified", "inbox", "crm", "quick enquiry", "ai planner"],
      },
      {
        id: "enquiries-leads",
        label: "Trip & AI Enquiries",
        route: "/admin/enquiries/leads",
        legacyTab: "leads",
        permission: "manageLeads",
        icon: Inbox,
        keywords: ["leads", "quick enquiry", "ai planner", "trip form"],
      },
      {
        id: "enquiries-local-tours",
        label: "Local Tour Enquiries",
        route: "/admin/enquiries/local-tours",
        legacyTab: "lt_enquiries",
        permission: "manageLocalTours",
        icon: MapPinned,
        keywords: ["local tour", "quotes", "availability"],
      },
    ],
  },
  {
    id: "trip-planning",
    label: "Trip Planning",
    icon: Route,
    permission: "manageLocalTours",
    route: "/admin/trip-planning",
    legacyTab: "trip_plans_list",
  },
  {
    id: "local-tours",
    label: "Local Tours",
    icon: MapPinned,
    permission: "manageLocalTours",
    children: [
      {
        id: "lt-overview",
        label: "Overview",
        route: "/admin/local-tours",
        legacyTab: "lt_overview",
        permission: "manageLocalTours",
        icon: LayoutDashboard,
      },
      {
        id: "lt-destinations",
        label: "Destinations",
        route: "/admin/local-tours/destinations",
        legacyTab: "lt_destinations",
        permission: "manageLocalTours",
        icon: MapPinned,
        keywords: ["mumbai", "pune", "mahabaleshwar", "shirdi", "variants"],
      },
      {
        id: "lt-packages",
        label: "Tour Packages",
        route: "/admin/local-tours/packages",
        legacyTab: "lt_packages",
        permission: "manageLocalTours",
        icon: Package,
      },
      {
        id: "lt-itineraries",
        label: "Itineraries",
        route: "/admin/local-tours/itineraries",
        legacyTab: "lt_itineraries",
        permission: "manageLocalTours",
        icon: MapIcon,
      },
      {
        id: "lt-attractions",
        label: "Attractions & Planning",
        route: "/admin/local-tours/attractions",
        legacyTab: "lt_attractions",
        permission: "manageLocalTours",
        icon: Compass,
        keywords: ["coordinates", "simulator", "travel matrix", "policies"],
      },
    ],
  },
  {
    id: "holiday-packages",
    label: "Holiday Packages",
    icon: Package,
    permission: "managePackages",
    route: "/admin/holiday-packages",
    legacyTab: "packages",
  },
  {
    id: "resources",
    label: "Resources",
    icon: Boxes,
    permission: "manageLocalTours",
    children: [
      {
        id: "res-vehicles",
        label: "Vehicles",
        route: "/admin/resources/vehicles",
        legacyTab: "lt_vehicles",
        permission: "manageLocalTours",
        icon: Car,
      },
      {
        id: "res-hotels",
        label: "Hotels",
        route: "/admin/resources/hotels",
        legacyTab: "lt_hotels",
        permission: "manageLocalTours",
        icon: Hotel,
      },
      {
        id: "res-addons",
        label: "Add-ons",
        route: "/admin/resources/addons",
        legacyTab: "lt_addons",
        permission: "manageLocalTours",
        icon: Sparkles,
      },
    ],
  },
  {
    id: "pricing",
    label: "Pricing",
    icon: IndianRupee,
    permission: "manageLocalTours",
    children: [
      {
        id: "pricing-vehicles",
        label: "Vehicle Pricing",
        route: "/admin/pricing/vehicles",
        legacyTab: "lt_vehicle_pricing",
        permission: "manageLocalTours",
        icon: Car,
      },
      {
        id: "pricing-hotels",
        label: "Hotel Rates",
        route: "/admin/pricing/hotels",
        legacyTab: "lt_hotel_rates",
        permission: "manageLocalTours",
        icon: Hotel,
      },
      {
        id: "pricing-seasonal",
        label: "Seasonal Pricing",
        route: "/admin/pricing/seasonal",
        legacyTab: "lt_pricing",
        permission: "manageLocalTours",
        icon: Tag,
      },
    ],
  },
  {
    id: "bookings",
    label: "Bookings",
    icon: CalendarCheck,
    permission: "any_booking",
    children: [
      {
        id: "bookings-all",
        label: "All Bookings",
        route: "/admin/bookings",
        legacyTab: "bookings_unified",
        permission: "any_booking",
        icon: CalendarCheck,
      },
      {
        id: "bookings-holidays",
        label: "Holiday Bookings",
        route: "/admin/bookings/holidays",
        legacyTab: "bookings",
        permission: "manageBookings",
        icon: CalendarCheck,
      },
      {
        id: "bookings-local-tours",
        label: "Local Tour Booking Requests",
        route: "/admin/bookings/local-tours",
        legacyTab: "lt_bookings",
        permission: "manageLocalTours",
        icon: CalendarCheck,
      },
    ],
  },
  {
    id: "administration",
    label: "Administration",
    icon: Settings,
    permission: "isMasterAdmin",
    children: [
      {
        id: "admin-team",
        label: "Team & Permissions",
        route: "/admin/administration/team",
        legacyTab: "sub_admins",
        permission: "isMasterAdmin",
        icon: Shield,
        keywords: ["sub-admins", "roles", "staff"],
      },
      {
        id: "admin-settings",
        label: "Settings",
        route: "/admin/administration/settings",
        legacyTab: "settings",
        permission: "isMasterAdmin",
        icon: Settings,
        keywords: ["environment", "enquiry-only", "ai", "smtp"],
      },
      {
        id: "admin-diagnostics",
        label: "Service Diagnostics",
        route: "/admin/administration/diagnostics",
        legacyTab: "admin_diagnostics",
        permission: "isMasterAdmin",
        icon: Activity,
        keywords: ["health", "ors", "database", "supabase", "routing"],
      },
    ],
  },
];

export function hasAdminPermission(
  user: AdminUserLike | null | undefined,
  permission: AdminPermissionKey,
): boolean {
  if (!user) return false;
  if (user.isMasterAdmin) return true;
  if (permission === "isMasterAdmin") return false;
  if (permission === "any_admin") {
    return Boolean(
      user.permissions?.manageLeads ||
        user.permissions?.manageBookings ||
        user.permissions?.managePackages ||
        user.permissions?.manageLocalTours,
    );
  }
  if (permission === "any_enquiry") {
    return Boolean(
      user.permissions?.manageLeads || user.permissions?.manageLocalTours,
    );
  }
  if (permission === "any_booking") {
    return Boolean(
      user.permissions?.manageBookings || user.permissions?.manageLocalTours,
    );
  }
  return Boolean(user.permissions?.[permission]);
}

export function getPermittedAdminNavGroups(
  user: AdminUserLike | null | undefined,
): AdminNavGroup[] {
  const groups: AdminNavGroup[] = [];
  for (const group of ADMIN_NAV_GROUPS) {
    if (!hasAdminPermission(user, group.permission)) continue;
    if (group.children) {
      const visibleChildren = group.children.filter((c) =>
        hasAdminPermission(user, c.permission),
      );
      if (visibleChildren.length === 0) continue;
      groups.push({ ...group, children: visibleChildren });
    } else {
      groups.push(group);
    }
  }
  return groups;
}

export function resolveAdminRouteMeta(pathname: string): {
  groupId: string;
  groupLabel: string;
  itemLabel: string;
  legacyTab: AdminTabId | "trip_plans_list";
  permission: AdminPermissionKey;
} {
  const normalized = pathname.replace(/\/+$/, "") || "/admin";
  if (normalized.startsWith("/admin/local-tours/destinations/")) {
    return {
      groupId: "local-tours",
      groupLabel: "Local Tours",
      itemLabel: "Destination Workspace",
      legacyTab: "lt_destination_workspace",
      permission: "manageLocalTours",
    };
  }
  for (const group of ADMIN_NAV_GROUPS) {
    if (group.route === normalized && group.legacyTab) {
      return {
        groupId: group.id,
        groupLabel: group.label,
        itemLabel: group.label,
        legacyTab: group.legacyTab,
        permission: group.permission,
      };
    }
    for (const child of group.children ?? []) {
      if (child.route === normalized) {
        return {
          groupId: group.id,
          groupLabel: group.label,
          itemLabel: child.label,
          legacyTab: child.legacyTab,
          permission: child.permission,
        };
      }
    }
  }
  return {
    groupId: "dashboard",
    groupLabel: "Dashboard",
    itemLabel: "Overview",
    legacyTab: "overview",
    permission: "any_admin",
  };
}
