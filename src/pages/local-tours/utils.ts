export interface LocalTourVehicleOption {
  pricingId: number;
  vehicleId: number;
  name: string;
  category: string;
  description: string | null;
  image: string | null;
  passengerCapacity: number;
  luggageCapacity: number;
  features: string[] | null;
  basePricePaise: number;
  includedKm: number;
  extraKmRatePaise: number;
  driverAllowancePaise: number;
  additionalChargesPaise: number;
}

export interface LocalTourAddonOption {
  id: number;
  packageId: number;
  name: string;
  description: string | null;
  pricePaise: number;
  pricingType: "fixed" | "per_person";
  isOptional: boolean;
}

export interface TripConfigurationInput {
  packageId: number | null;
  vehicleId: number | null;
  availableVehicles: LocalTourVehicleOption[];
  startDate: string;
  endDate: string;
  adults: number;
  children: number;
  pickupLocation: string;
  today?: string;
}

export interface TripConfigurationValidationResult {
  isValid: boolean;
  errors: {
    vehicle?: string;
    startDate?: string;
    endDate?: string;
    passengers?: string;
    pickupLocation?: string;
  };
  totalPassengers: number;
  selectedVehicle: LocalTourVehicleOption | null;
}

export const DEFAULT_TOUR_FALLBACK_IMAGE = "/images/rajasthan.jpg";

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

export function formatDuration(days: number, nights: number): string {
  if (days <= 1 && nights === 0) {
    return "1 Day";
  }
  return `${days} ${days === 1 ? "Day" : "Days"} / ${nights} ${
    nights === 1 ? "Night" : "Nights"
  }`;
}

export function formatDistanceKm(km?: number | null): string | null {
  if (km === null || km === undefined || km <= 0) return null;
  return `${km.toLocaleString("en-IN")} km`;
}

export function resolveSafeImageUrl(
  url?: string | null,
  fallback: string = DEFAULT_TOUR_FALLBACK_IMAGE,
): string {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return fallback;
  if (/^data:/i.test(trimmed)) return fallback;
  if (trimmed.startsWith("/") || /^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

export function todayIsoLocal(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function generateIdempotencyKey(prefix: string): string {
  const rand =
    typeof globalThis.crypto?.randomUUID === "function"
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${rand}`;
}

export function isValidIsoCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

export function addDaysToIsoDate(isoDate: string, daysToAdd: number): string {
  if (!isValidIsoCalendarDate(isoDate)) return isoDate;
  const d = new Date(`${isoDate}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + daysToAdd);
  return d.toISOString().slice(0, 10);
}

export function getStartingVehiclePricePaise(
  vehicles?: Array<{ basePricePaise: number }> | null,
): number | null {
  if (!vehicles || vehicles.length === 0) return null;
  let min = vehicles[0].basePricePaise;
  for (let i = 1; i < vehicles.length; i += 1) {
    if (vehicles[i].basePricePaise < min) {
      min = vehicles[i].basePricePaise;
    }
  }
  return min;
}

export function validateTripConfiguration(
  input: TripConfigurationInput,
): TripConfigurationValidationResult {
  const errors: TripConfigurationValidationResult["errors"] = {};
  const today = input.today ?? todayIsoLocal();

  const selectedVehicle =
    input.vehicleId !== null
      ? input.availableVehicles.find((v) => v.vehicleId === input.vehicleId) ??
        null
      : null;

  if (!input.vehicleId || !selectedVehicle) {
    errors.vehicle =
      input.availableVehicles.length === 0
        ? "No active vehicles are configured for this package yet."
        : "Please select an active vehicle configured for this package.";
  }

  if (!input.startDate) {
    errors.startDate = "Please select a travel start date.";
  } else if (!isValidIsoCalendarDate(input.startDate)) {
    errors.startDate = "Enter a valid travel start date.";
  } else if (input.startDate < today) {
    errors.startDate = "Travel start date cannot be in the past.";
  }

  if (!input.endDate) {
    errors.endDate = "Please select a travel end date.";
  } else if (!isValidIsoCalendarDate(input.endDate)) {
    errors.endDate = "Enter a valid travel end date.";
  } else if (input.endDate < today) {
    errors.endDate = "Travel end date cannot be in the past.";
  } else if (
    input.startDate &&
    isValidIsoCalendarDate(input.startDate) &&
    input.endDate < input.startDate
  ) {
    errors.endDate = "Travel end date cannot precede the start date.";
  }

  const adults = Number.isInteger(input.adults) ? input.adults : -1;
  const children = Number.isInteger(input.children) ? input.children : -1;
  const totalPassengers = Math.max(0, adults) + Math.max(0, children);

  if (adults < 1) {
    errors.passengers = "At least 1 adult passenger is required.";
  } else if (children < 0) {
    errors.passengers = "Children count cannot be negative.";
  } else if (
    selectedVehicle &&
    totalPassengers > selectedVehicle.passengerCapacity
  ) {
    errors.passengers = `Total passengers (${totalPassengers}) exceeds ${selectedVehicle.name}'s capacity of ${selectedVehicle.passengerCapacity} passengers.`;
  }

  if (!input.pickupLocation.trim()) {
    errors.pickupLocation = "Please enter a pickup location.";
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    totalPassengers,
    selectedVehicle,
  };
}
