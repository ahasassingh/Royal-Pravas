import { z } from "zod";
import type {
  LocalTourItinerarySnapshot,
  LocalTourPricingSnapshot,
} from "../db/schema.js";

export const UNIFIED_BOOKING_SCOPES = [
  "all",
  "holiday_bookings",
  "local_tour_bookings",
] as const;
export type UnifiedBookingScope = (typeof UNIFIED_BOOKING_SCOPES)[number];

export const UNIFIED_BOOKING_RECORD_TYPES = [
  "holiday_booking",
  "local_tour_booking",
] as const;
export type UnifiedBookingRecordType =
  (typeof UNIFIED_BOOKING_RECORD_TYPES)[number];

export const UNIFIED_BOOKING_STATUS_FILTERS = [
  "all",
  "pending",
  "confirmed",
  "completed",
  "cancelled",
] as const;
export type UnifiedBookingStatusFilter =
  (typeof UNIFIED_BOOKING_STATUS_FILTERS)[number];

export const UNIFIED_PAYMENT_STATUS_FILTERS = [
  "all",
  "unpaid",
  "pending",
  "authorized",
  "paid",
  "failed",
  "refunded",
] as const;
export type UnifiedPaymentStatusFilter =
  (typeof UNIFIED_PAYMENT_STATUS_FILTERS)[number];

export function buildUnifiedBookingId(
  recordType: UnifiedBookingRecordType,
  recordId: number,
): string {
  return `${recordType}:${recordId}`;
}

export function formatUnifiedBookingRef(
  recordType: UnifiedBookingRecordType,
  recordId: number,
): string {
  return recordType === "holiday_booking" ? `HB-${recordId}` : `LB-${recordId}`;
}

export function parseUnifiedBookingId(
  unifiedId: string,
): { recordType: UnifiedBookingRecordType; recordId: number } | null {
  const trimmed = unifiedId.trim();
  const match = /^(holiday_booking|local_tour_booking):(\d+)$/.exec(trimmed);
  if (!match) return null;
  const recordId = Number.parseInt(match[2]!, 10);
  if (!Number.isInteger(recordId) || recordId <= 0) return null;
  return {
    recordType: match[1] as UnifiedBookingRecordType,
    recordId,
  };
}

export const listUnifiedBookingsInputSchema = z.object({
  scope: z.enum(UNIFIED_BOOKING_SCOPES).default("all"),
  status: z.enum(UNIFIED_BOOKING_STATUS_FILTERS).default("all"),
  paymentStatus: z.enum(UNIFIED_PAYMENT_STATUS_FILTERS).default("all"),
  upcomingOnly: z.boolean().default(false),
  travelFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  travelTo: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  search: z.string().trim().max(120).optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.union([z.literal(10), z.literal(20), z.literal(50)]).default(20),
});

export interface UnifiedBookingListItem {
  unifiedId: string;
  bookingRef: string;
  recordType: UnifiedBookingRecordType;
  recordId: number;
  customerName: string;
  phone: string;
  email: string | null;
  destination: string;
  packageTitle: string;
  travelDate: string | null;
  returnDate: string | null;
  passengerCount: number;
  bookingStatus: string;
  paymentStatus: string;
  amountInr: number | null;
  amountPaise: number | null;
  createdAt: string;
}

export interface UnifiedBookingListResponse {
  items: UnifiedBookingListItem[];
  total: number;
  page: number;
  pageSize: 10 | 20 | 50;
  totalPages: number;
  authorizedScopes: {
    holidayBookings: boolean;
    localTourBookings: boolean;
  };
}

export type UnifiedBookingDetail =
  | {
      recordType: "holiday_booking";
      unifiedId: string;
      bookingRef: string;
      id: number;
      packageId: number;
      packageTitle: string | null;
      packageDestination: string | null;
      packageDuration: string | null;
      departureDate: string | null;
      returnDate: string | null;
      packagePriceInr: string | null;
      customerName: string;
      phone: string;
      email: string;
      travelers: number;
      bookingStatus: string;
      paymentStatus: string;
      amountPaidInr: string;
      razorpayOrderId: string | null;
      razorpayPaymentId: string | null;
      createdAt: string;
    }
  | {
      recordType: "local_tour_booking";
      unifiedId: string;
      bookingRef: string;
      id: number;
      enquiryId: number | null;
      packageId: number;
      packageTitle: string;
      packageDestination: string | null;
      selectedVehicleId: number;
      vehicleName: string | null;
      vehicleCategory: string | null;
      customerName: string;
      phone: string;
      email: string | null;
      travelDate: string;
      returnDate: string | null;
      adults: number;
      children: number;
      passengerCount: number;
      pickupLocation: string;
      totalDistanceKm: number | null;
      quotedPricePaise: number;
      finalPricePaise: number | null;
      bookingStatus: string;
      paymentStatus: string;
      itinerarySnapshot: LocalTourItinerarySnapshot;
      pricingSnapshot: LocalTourPricingSnapshot;
      customerNotes: string | null;
      adminNotes: string | null;
      createdAt: string;
      updatedAt: string;
    };
