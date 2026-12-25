import { getEnquirySourceMeta } from "./enquiry-source.js";

export const UNIFIED_OPERATIONAL_STATUSES = [
  "all",
  "new",
  "contacted",
  "quoted",
  "booked_converted",
  "closed",
] as const;

export type UnifiedOperationalStatusFilter =
  (typeof UNIFIED_OPERATIONAL_STATUSES)[number];

export type UnifiedNormalizedStatus = Exclude<
  UnifiedOperationalStatusFilter,
  "all"
>;

export const UNIFIED_ENQUIRY_SOURCES = [
  "all",
  "quick_enquiry",
  "ai_planner",
  "trip_planner",
  "local_tour_fixed",
  "local_tour_custom",
  "legacy",
] as const;

export type UnifiedEnquirySourceFilter =
  (typeof UNIFIED_ENQUIRY_SOURCES)[number];

export type UnifiedEnquiryRecordType = "lead" | "local_tour_enquiry";

export type UnifiedEnquiryAction =
  | "update_lead_status"
  | "start_planning"
  | "continue_planning"
  | "manage_availability"
  | "manage_quote"
  | "record_quote_decision"
  | "view_booking_request"
  | "retry_notification"
  | "edit_agency_revision";

export interface UnifiedEnquiryListItem {
  recordType: UnifiedEnquiryRecordType;
  recordId: number;
  uniqueKey: `${UnifiedEnquiryRecordType}:${number}`;
  enquiryReference: string;
  customerName: string;
  destinationSummary: string;
  source: string;
  sourceLabel: string;
  createdAt: string;
  travelStartDate: string | null;
  travelEndDate: string | null;
  travellerCount: number;
  budgetSummary: string | null;
  originalStatus: string;
  normalizedDisplayStatus: UnifiedNormalizedStatus;
  quoteAcceptanceStatus: "pending" | "accepted" | "rejected" | null;
  tripPlanId: number | null;
  notificationStatus: "pending" | "sent" | "failed" | null;
  availableActions: UnifiedEnquiryAction[];
}

export interface UnifiedEnquiryListResponse {
  items: UnifiedEnquiryListItem[];
  totalCount: number;
  page: number;
  pageSize: 10 | 20 | 50;
  totalPages: number;
  permissions: {
    canLeads: boolean;
    canLocalTours: boolean;
    canTripPlanning: boolean;
    isMasterAdmin: boolean;
  };
  counts: {
    all: number;
    new: number;
    contacted: number;
    quoted: number;
    booked_converted: number;
    closed: number;
  };
}

const MONTHS_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function parseDateOnlyParts(
  value: string | null | undefined,
): { year: number; month: number; day: number } | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

export function formatEnquiryDate(value: string | null | undefined): string {
  const parts = parseDateOnlyParts(value);
  if (!parts) return value?.trim() || "Flexible";
  return `${parts.day} ${MONTHS_SHORT[parts.month - 1]} ${parts.year}`;
}

export function formatEnquiryDateRange(
  start: string | null | undefined,
  end: string | null | undefined,
): string {
  const s = parseDateOnlyParts(start);
  const e = parseDateOnlyParts(end);
  if (!s && !e) return start?.trim() || "Flexible";
  if (s && !e) return formatEnquiryDate(start);
  if (!s && e) return formatEnquiryDate(end);
  if (!s || !e) return "Flexible";
  if (s.year === e.year && s.month === e.month && s.day === e.day) {
    return `${s.day} ${MONTHS_SHORT[s.month - 1]} ${s.year}`;
  }
  if (s.year === e.year && s.month === e.month) {
    return `${s.day}–${e.day} ${MONTHS_SHORT[s.month - 1]} ${s.year}`;
  }
  if (s.year === e.year) {
    return `${s.day} ${MONTHS_SHORT[s.month - 1]} – ${e.day} ${MONTHS_SHORT[e.month - 1]} ${s.year}`;
  }
  return `${s.day} ${MONTHS_SHORT[s.month - 1]} ${s.year} – ${e.day} ${MONTHS_SHORT[e.month - 1]} ${e.year}`;
}

export function getDisplayStatusLabel(status: string): string {
  const map: Record<string, string> = {
    new: "New",
    contacted: "Contacted",
    quote_sent: "Quotation Sent",
    quoted: "Quoted",
    converted: "Converted",
    booked: "Booked",
    closed: "Closed",
    confirmed: "Confirmed",
    pending: "Pending",
    cancelled: "Cancelled",
    completed: "Completed",
  };
  return map[status.toLowerCase()] ?? status.replace(/_/g, " ");
}

export function normalizeLeadStatus(status: string): UnifiedNormalizedStatus {
  switch (status) {
    case "new":
      return "new";
    case "contacted":
      return "contacted";
    case "quote_sent":
      return "quoted";
    case "booked":
      return "booked_converted";
    case "closed":
      return "closed";
    default:
      return "contacted";
  }
}

export function normalizeLocalEnquiryStatus(
  status: string,
): UnifiedNormalizedStatus {
  switch (status) {
    case "new":
      return "new";
    case "contacted":
      return "contacted";
    case "quoted":
      return "quoted";
    case "converted":
      return "booked_converted";
    case "closed":
      return "closed";
    default:
      return "contacted";
  }
}

export function getUnifiedSourcePresentation(
  recordType: UnifiedEnquiryRecordType,
  rawSource: string,
): { source: string; sourceLabel: string } {
  if (recordType === "local_tour_enquiry") {
    return rawSource === "local_tour_custom"
      ? { source: "local_tour_custom", sourceLabel: "Local Tour (Custom)" }
      : { source: "local_tour_fixed", sourceLabel: "Local Tour (Fixed)" };
  }
  const meta = getEnquirySourceMeta(rawSource);
  return { source: meta.key, sourceLabel: meta.label };
}
