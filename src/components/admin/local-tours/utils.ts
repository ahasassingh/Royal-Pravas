export type AdminTabId =
  | "overview"
  | "enquiries_unified"
  | "leads"
  | "bookings_unified"
  | "bookings"
  | "packages"
  | "lt_overview"
  | "lt_destinations"
  | "lt_destination_workspace"
  | "lt_packages"
  | "lt_vehicles"
  | "lt_vehicle_pricing"
  | "lt_itineraries"
  | "lt_attractions"
  | "lt_hotels"
  | "lt_hotel_rates"
  | "lt_addons"
  | "lt_pricing"
  | "lt_enquiries"
  | "lt_bookings"
  | "sub_admins"
  | "settings"
  | "admin_diagnostics";

export type LocalToursTabId =
  | "lt_overview"
  | "lt_destinations"
  | "lt_destination_workspace"
  | "lt_packages"
  | "lt_vehicles"
  | "lt_vehicle_pricing"
  | "lt_itineraries"
  | "lt_attractions"
  | "lt_hotels"
  | "lt_hotel_rates"
  | "lt_addons"
  | "lt_pricing"
  | "lt_enquiries"
  | "lt_bookings";

export interface AdminUserLike {
  isMasterAdmin?: boolean;
  permissions?: {
    managePackages?: boolean;
    manageBookings?: boolean;
    manageLeads?: boolean;
    manageLocalTours?: boolean;
  };
}

export function canAccessLocalTours(user?: AdminUserLike | null): boolean {
  if (!user) return false;
  return Boolean(user.isMasterAdmin || user.permissions?.manageLocalTours);
}

export function getVisibleAdminTabIds(user?: AdminUserLike | null): AdminTabId[] {
  if (!user) return [];
  const tabs: AdminTabId[] = [];
  const hasFixed = Boolean(
    user.isMasterAdmin ||
      user.permissions?.manageBookings ||
      user.permissions?.managePackages ||
      user.permissions?.manageLeads,
  );
  if (hasFixed) tabs.push("overview");
  if (user.isMasterAdmin || user.permissions?.manageLeads) tabs.push("leads");
  if (user.isMasterAdmin || user.permissions?.manageBookings) tabs.push("bookings");
  if (user.isMasterAdmin || user.permissions?.managePackages) tabs.push("packages");

  if (canAccessLocalTours(user)) {
    tabs.push(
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
    );
  }

  if (user.isMasterAdmin) {
    tabs.push("sub_admins", "settings");
  }
  return tabs;
}

export function getDefaultAdminTab(user?: AdminUserLike | null): AdminTabId {
  const visible = getVisibleAdminTabIds(user);
  if (visible.includes("overview")) return "overview";
  return visible[0] ?? "overview";
}

/**
 * Converts a rupee string/number (e.g. "4500" or "4500.50") to integer paise
 * without binary floating-point drift. Throws if negative or invalid.
 */
export function rupeesToPaise(input: string | number): number {
  const raw = typeof input === "number" ? String(input) : input.trim();
  if (!raw) return 0;
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) {
    throw new Error("Enter a valid non-negative rupee amount (up to 2 decimals).");
  }
  const [wholePart, fracPart = ""] = raw.split(".");
  const whole = Number.parseInt(wholePart, 10);
  const paise = Number.parseInt(fracPart.padEnd(2, "0"), 10);
  const total = whole * 100 + paise;
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new Error("Rupee amount is out of valid range.");
  }
  return total;
}

export function paiseToRupeesInput(paise?: number | null): string {
  if (paise === null || paise === undefined) return "";
  const whole = Math.floor(paise / 100);
  const rem = paise % 100;
  return rem === 0 ? String(whole) : `${whole}.${String(rem).padStart(2, "0")}`;
}

export function formatInrFromPaise(paise?: number | null): string {
  const safe = paise ?? 0;
  const rupees = safe / 100;
  const hasFraction = safe % 100 !== 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(rupees);
}

/**
 * Converts a percentage string (e.g. "12.5") to integer basis points (1250).
 */
export function percentToBps(input: string | number): number {
  const raw = typeof input === "number" ? String(input) : input.trim();
  if (!raw) return 0;
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) {
    throw new Error("Enter a valid percentage (up to 2 decimal places).");
  }
  const [wholePart, fracPart = ""] = raw.split(".");
  const whole = Number.parseInt(wholePart, 10);
  const bps = whole * 100 + Number.parseInt(fracPart.padEnd(2, "0"), 10);
  if (!Number.isSafeInteger(bps) || bps < 0) {
    throw new Error("Percentage is out of valid range.");
  }
  return bps;
}

export function bpsToPercentInput(bps?: number | null): string {
  if (bps === null || bps === undefined) return "";
  const whole = Math.floor(bps / 100);
  const rem = bps % 100;
  return rem === 0 ? String(whole) : `${whole}.${String(rem).padStart(2, "0")}`;
}

export function slugifyTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

export function isValidImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (/^data:/i.test(trimmed)) return false;
  return trimmed.startsWith("/") || /^https?:\/\//i.test(trimmed);
}

export interface PricingRuleLike {
  id: number;
  name: string;
  vehicleId: number | null;
  ruleType: "seasonal_override" | "surcharge" | "discount";
  startDate: string;
  endDate: string;
  isActive: boolean;
}

/**
 * Returns a map from rule.id -> array of overlapping active rule names/IDs
 * (either same scope or package-wide vs vehicle-specific).
 */
export function findOverlappingPricingRules(
  rules: PricingRuleLike[],
): Map<number, PricingRuleLike[]> {
  const active = rules.filter((r) => r.isActive);
  const overlaps = new Map<number, PricingRuleLike[]>();

  for (let i = 0; i < active.length; i += 1) {
    for (let j = i + 1; j < active.length; j += 1) {
      const a = active[i];
      const b = active[j];
      const datesOverlap = a.startDate <= b.endDate && b.startDate <= a.endDate;
      if (!datesOverlap) continue;

      const scopeInteracts =
        a.vehicleId === null ||
        b.vehicleId === null ||
        a.vehicleId === b.vehicleId;
      if (!scopeInteracts) continue;

      overlaps.set(a.id, [...(overlaps.get(a.id) ?? []), b]);
      overlaps.set(b.id, [...(overlaps.get(b.id) ?? []), a]);
    }
  }
  return overlaps;
}

export const PRESET_LOCAL_IMAGES = [
  "/images/rajasthan.jpg",
  "/images/kerala.jpg",
  "/images/kashmir.jpg",
  "/images/goa.jpg",
  "/images/ladakh.jpg",
  "/images/agra.jpg",
];
