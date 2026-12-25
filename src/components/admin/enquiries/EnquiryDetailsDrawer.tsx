import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  Route,
  Sparkles,
  X,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import type { Lead } from "../../../../db/schema";
import {
  calculateTripDurationFromDates,
  LEAD_STATUSES,
  type LeadStatus,
} from "../../../../contracts/trip-enquiry";
import {
  formatEnquiryDate,
  formatEnquiryDateRange,
  getDisplayStatusLabel,
  getUnifiedSourcePresentation,
  type UnifiedEnquiryRecordType,
} from "../../../../contracts/unified-enquiry";
import {
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
  type AdminBadgeTone,
} from "../ui/AdminUiPrimitives";
import {
  paiseToRupeesInput,
  rupeesToPaise,
} from "../local-tours/utils";

interface EnquiryDetailsDrawerProps {
  open: boolean;
  recordType: UnifiedEnquiryRecordType | null;
  recordId: number | null;
  canTripPlanning: boolean;
  onClose: () => void;
  onMutated: () => void;
}

function getStatusTone(status: string): AdminBadgeTone {
  const s = status.toLowerCase();
  if (s === "new") return "info";
  if (s === "contacted" || s === "quote_sent" || s === "quoted") return "warning";
  if (s === "confirmed" || s === "converted" || s === "booked" || s === "accepted") {
    return "success";
  }
  if (s === "cancelled" || s === "rejected" || s === "failed") return "error";
  return "neutral";
}

function formatDateTimeIndia(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

function sanitizePhoneForTel(phone: string, countryCode?: string | null): string {
  const combined = `${countryCode ?? ""}${phone}`.replace(/[^\d+]/g, "");
  return combined;
}

function sanitizePhoneForWhatsApp(
  phone: string,
  countryCode?: string | null,
): string {
  return `${countryCode ?? "91"}${phone}`.replace(/\D/g, "");
}

function CollapsibleSection({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-[#E2E8F0] rounded-2xl bg-white overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-4 py-3 flex items-center justify-between gap-2 bg-[#F8FAFC] hover:bg-[#F1F5F9] text-left transition-colors"
      >
        <span className="rp-admin-heading font-bold text-xs uppercase tracking-wider text-[#102A43]">
          {title}
        </span>
        {open ? (
          <ChevronDown className="w-4 h-4 text-[#64748B]" />
        ) : (
          <ChevronRight className="w-4 h-4 text-[#64748B]" />
        )}
      </button>
      {open && <div className="p-4 text-xs text-[#334155] space-y-2.5">{children}</div>}
    </div>
  );
}

function KeyValueGrid({
  entries,
}: {
  entries: Array<{ label: string; value: string | number | null | undefined }>;
}) {
  const present = entries.filter(
    (e) =>
      e.value !== null &&
      e.value !== undefined &&
      String(e.value).trim().length > 0,
  );
  const missingCount = entries.length - present.length;

  if (present.length === 0) {
    return (
      <p className="text-xs text-[#64748B] italic">
        No optional details provided in this section.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
        {present.map((item) => (
          <div key={item.label} className="min-w-0">
            <dt className="text-[11px] font-medium text-[#64748B]">
              {item.label}
            </dt>
            <dd className="text-xs font-semibold text-[#102A43] break-words mt-0.5">
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
      {missingCount > 0 && (
        <p className="text-[11px] text-[#64748B] pt-1">
          {missingCount} optional {missingCount === 1 ? "field" : "fields"} not
          specified by customer.
        </p>
      )}
    </div>
  );
}

function AiItineraryPreview({ itinerary }: { itinerary: unknown }) {
  if (!itinerary) return null;
  if (typeof itinerary === "string") {
    return (
      <div className="whitespace-pre-wrap text-xs text-[#334155] leading-relaxed bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3">
        {itinerary}
      </div>
    );
  }
  if (typeof itinerary === "object") {
    const obj = itinerary as {
      title?: string;
      summary?: string;
      days?: Array<{
        day?: number;
        title?: string;
        description?: string;
        activities?: string[];
      }>;
    };
    return (
      <div className="space-y-2.5">
        {obj.title && (
          <p className="font-bold text-xs text-[#102A43]">{obj.title}</p>
        )}
        {obj.summary && (
          <p className="text-xs text-[#475569] leading-relaxed">{obj.summary}</p>
        )}
        {Array.isArray(obj.days) && obj.days.length > 0 ? (
          <div className="space-y-2">
            {obj.days.map((d, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1"
              >
                <p className="font-semibold text-xs text-[#102A43]">
                  Day {d.day ?? idx + 1}
                  {d.title ? ` — ${d.title}` : ""}
                </p>
                {d.description && (
                  <p className="text-xs text-[#475569]">{d.description}</p>
                )}
                {Array.isArray(d.activities) && d.activities.length > 0 && (
                  <ul className="list-disc pl-4 space-y-0.5 text-xs text-[#334155]">
                    {d.activities.map((act, i) => (
                      <li key={i}>{act}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        ) : (
          <pre className="text-[11px] text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-3 overflow-x-auto whitespace-pre-wrap">
            {JSON.stringify(itinerary, null, 2)}
          </pre>
        )}
      </div>
    );
  }
  return null;
}

function LeadDetailBody({
  lead,
  tripPlanId,
  canTripPlanning,
  onMutated,
  onDirtyChange,
}: {
  lead: Lead;
  tripPlanId: number | null;
  canTripPlanning: boolean;
  onMutated: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const navigate = useNavigate();
  const [selectedStatus, setSelectedStatus] = useState<LeadStatus>(
    (LEAD_STATUSES.includes(lead.status as LeadStatus)
      ? lead.status
      : "new") as LeadStatus,
  );
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const updateLeadStatus = trpc.lead.updateStatus.useMutation({
    onSuccess: () => {
      toast.success("Enquiry status updated.");
      onDirtyChange(false);
      onMutated();
    },
    onError: (err) => {
      toast.error(err.message || "Failed to update enquiry status.");
    },
  });

  const startPlanningMutation = trpc.tripPlan.createFromLead.useMutation({
    onSuccess: (res) => {
      onMutated();
      navigate(`/admin/trip-planning/${res.tripPlan.id}`);
    },
    onError: (err) => {
      toast.error(err.message || "Could not open Trip Planning Workspace.");
    },
  });

  const src = getUnifiedSourcePresentation("lead", lead.enquirySource);
  const phoneDisplay = lead.phone
    ? `${lead.countryCode ?? ""} ${lead.phone}`.trim()
    : "";
  const hasPhone = Boolean(lead.phone && lead.phone.trim().length > 0);
  const hasEmail = Boolean(lead.email && lead.email.trim().length > 0);

  const copyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1500);
    } catch {
      toast.error(`Could not copy ${label}.`);
    }
  };

  const calculatedDuration = calculateTripDurationFromDates(
    lead.departureDate,
    lead.returnDate,
  );

  const datesDisplay =
    lead.departureDate || lead.returnDate
      ? formatEnquiryDateRange(lead.departureDate, lead.returnDate)
      : lead.flexibleDates
        ? "Flexible Dates"
        : lead.travelDates || null;

  const destinationSummary =
    Array.isArray(lead.destinations) && lead.destinations.length > 0
      ? lead.destinations.join(", ")
      : lead.destination;

  return (
    <div className="space-y-4">
      {/* Header Summary Card */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold text-[#64748B]">
              TR-{lead.id} • Received {formatDateTimeIndia(lead.createdAt)}
            </p>
            <h3 className="rp-admin-heading font-bold text-lg text-[#102A43] mt-0.5">
              {lead.name}
            </h3>
          </div>
          <AdminStatusBadge
            label={getDisplayStatusLabel(lead.status)}
            tone={getStatusTone(lead.status)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AdminStatusBadge label={src.sourceLabel} tone="info" />
          <span className="text-xs font-medium text-[#475569] flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-[#64748B]" />
            {destinationSummary}
          </span>
        </div>

        {/* Contact Quick Actions (hide unavailable) */}
        {(hasPhone || hasEmail) && (
          <div className="flex flex-wrap gap-2 pt-1">
            {hasPhone && (
              <>
                <a
                  href={`tel:${sanitizePhoneForTel(lead.phone, lead.countryCode)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs font-semibold text-[#102A43]"
                >
                  <Phone className="w-3.5 h-3.5" />
                  Call
                </a>
                <a
                  href={`https://wa.me/${sanitizePhoneForWhatsApp(lead.phone, lead.countryCode)}?text=${encodeURIComponent(
                    `Namaste ${lead.name}, thank you for contacting Royal Pravas regarding your ${destinationSummary} trip.`,
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ECFDF5] border border-emerald-200 hover:bg-emerald-100 text-xs font-semibold text-[#047857]"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => copyText("phone", phoneDisplay)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs font-semibold text-[#334155]"
                >
                  {copiedField === "phone" ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedField === "phone" ? "Copied" : "Copy Phone"}
                </button>
              </>
            )}
            {hasEmail && (
              <button
                type="button"
                onClick={() => copyText("email", lead.email)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs font-semibold text-[#334155]"
              >
                <Mail className="w-3.5 h-3.5" />
                {copiedField === "email" ? "Copied Email" : "Copy Email"}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Primary Operational Actions */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 space-y-3">
        <p className="rp-admin-heading font-bold text-xs uppercase tracking-wider text-[#102A43]">
          Actions & Status
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Update enquiry status"
            value={selectedStatus}
            onChange={(e) => {
              const next = e.target.value as LeadStatus;
              setSelectedStatus(next);
              onDirtyChange(next !== lead.status);
            }}
            className="h-9 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#102A43]"
          >
            {LEAD_STATUSES.map((st) => (
              <option key={st} value={st}>
                {getDisplayStatusLabel(st)}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={
              selectedStatus === lead.status || updateLeadStatus.isPending
            }
            onClick={() =>
              updateLeadStatus.mutate({ id: lead.id, status: selectedStatus })
            }
            className="h-9 px-3.5 rounded-xl bg-[#102A43] hover:bg-[#173B59] disabled:opacity-50 text-xs font-semibold text-white transition-colors"
          >
            {updateLeadStatus.isPending ? "Saving..." : "Save Status"}
          </button>

          {canTripPlanning && (
            <button
              type="button"
              disabled={startPlanningMutation.isPending}
              onClick={() =>
                tripPlanId
                  ? navigate(`/admin/trip-planning/${tripPlanId}`)
                  : startPlanningMutation.mutate({ leadId: lead.id })
              }
              className="h-9 px-4 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] inline-flex items-center gap-1.5 ml-auto transition-colors disabled:opacity-60"
            >
              {startPlanningMutation.isPending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Route className="w-3.5 h-3.5" />
              )}
              {tripPlanId ? "Continue Planning" : "Start Planning"}
            </button>
          )}
        </div>
      </div>

      <CollapsibleSection title="Customer Information">
        <KeyValueGrid
          entries={[
            { label: "Full Name", value: lead.name },
            { label: "Phone", value: phoneDisplay || null },
            { label: "Email", value: lead.email || null },
            { label: "Departure City", value: lead.departureCity },
          ]}
        />
      </CollapsibleSection>

      <CollapsibleSection title="Trip Overview">
        <KeyValueGrid
          entries={[
            { label: "Destinations", value: destinationSummary },
            { label: "Travel Dates", value: datesDisplay },
            {
              label: "Trip Duration",
              value: calculatedDuration || lead.tripDuration,
            },
            {
              label: "Open to Suggestions",
              value: lead.openToSuggestions ? "Yes" : "No",
            },
            {
              label: "Trip Type",
              value:
                lead.tripType === "Other" && lead.customTripType
                  ? `Other (${lead.customTripType})`
                  : lead.tripType || lead.tripPurpose || lead.travelStyle,
            },
          ]}
        />
      </CollapsibleSection>

      <CollapsibleSection title="Traveller Details">
        <KeyValueGrid
          entries={[
            { label: "Adults", value: lead.adults },
            { label: "Children", value: lead.children },
            { label: "Senior Citizens", value: lead.seniorCitizens },
            {
              label: "Children Ages",
              value:
                Array.isArray(lead.childrenAges) && lead.childrenAges.length > 0
                  ? lead.childrenAges.join(", ")
                  : null,
            },
          ]}
        />
      </CollapsibleSection>

      <CollapsibleSection title="Budget, Transport & Accommodation">
        <KeyValueGrid
          entries={[
            {
              label: "Budget",
              value: lead.budget
                ? lead.budgetType
                  ? `${lead.budget} (${lead.budgetType})`
                  : lead.budget
                : lead.estimatedBudget,
            },
            {
              label: "Accommodation Preference",
              value: lead.accommodationPreference,
            },
            { label: "Rooms Required", value: lead.roomsRequired },
            {
              label: "Transport Preferences",
              value:
                Array.isArray(lead.transportationPreferences) &&
                lead.transportationPreferences.length > 0
                  ? lead.transportationPreferences.join(", ")
                  : null,
            },
            { label: "Travel Style", value: lead.travelStyle },
          ]}
        />
      </CollapsibleSection>

      {(lead.mustVisitPlaces ||
        lead.specialRequirements ||
        lead.accessibilityRequirements ||
        lead.dietaryPreference ||
        (Array.isArray(lead.travelExperiences) &&
          lead.travelExperiences.length > 0)) && (
        <CollapsibleSection title="Experiences & Additional Requirements">
          <KeyValueGrid
            entries={[
              {
                label: "Travel Experiences",
                value:
                  Array.isArray(lead.travelExperiences) &&
                  lead.travelExperiences.length > 0
                    ? lead.travelExperiences.join(", ")
                    : null,
              },
              { label: "Must-Visit Places", value: lead.mustVisitPlaces },
              { label: "Dietary Preference", value: lead.dietaryPreference },
              {
                label: "Accessibility Requirements",
                value: lead.accessibilityRequirements,
              },
              {
                label: "Special Occasion",
                value:
                  lead.specialOccasion && lead.specialOccasion !== "None"
                    ? lead.specialOccasionDetails
                      ? `${lead.specialOccasion} — ${lead.specialOccasionDetails}`
                      : lead.specialOccasion
                    : null,
              },
              {
                label: "Special Requirements",
                value: lead.specialRequirements,
              },
            ]}
          />
        </CollapsibleSection>
      )}

      {Boolean(lead.generatedItinerary) && (
        <CollapsibleSection title="Customer's AI-Generated Itinerary">
          <AiItineraryPreview itinerary={lead.generatedItinerary} />
        </CollapsibleSection>
      )}
    </div>
  );
}

function LocalTourEnquiryDetailBody({
  detail,
  onMutated,
  onDirtyChange,
}: {
  detail: {
    enquiry: Record<string, unknown>;
    packageTitle: string | null;
    packageSlug: string | null;
    vehicleName: string | null;
    vehicleCategory: string | null;
    bookingId: number | null;
  };
  onMutated: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const navigate = useNavigate();
  const enq = detail.enquiry as {
    id: number;
    customerName: string;
    phone: string;
    email: string | null;
    travelDate: string | null;
    returnDate: string | null;
    adults: number;
    children: number;
    passengerCount: number;
    pickupLocation: string | null;
    dropLocation: string | null;
    indicativePricePaise: number | null;
    quotedPricePaise: number | null;
    vehicleAvailabilityConfirmed: boolean;
    hotelAvailabilityConfirmed: boolean;
    quoteAdjustmentReason: string | null;
    quoteAcceptanceStatus: "pending" | "accepted" | "rejected";
    quoteAcceptanceMethod: string | null;
    quoteRejectionReason: string | null;
    recommendedDays: number | null;
    recommendedNights: number | null;
    preferredHotelCategory: string | null;
    roomsRequested: number | null;
    isCustomized: boolean;
    accommodationArrangement: string | null;
    pricingCompletenessStatus: string | null;
    notificationStatus: "pending" | "sent" | "failed";
    notificationError: string | null;
    agencyRevisionNotes: string | null;
    acknowledgedPricingFingerprint: string | null;
    confirmedItineraryRevision: string | null;
    status: "new" | "contacted" | "quoted" | "converted" | "closed";
    adminNotes: string | null;
    message: string | null;
    createdAt: string | Date;
    attractionSnapshots?: Array<{ name?: string; zone?: string }> | null;
    customItinerarySnapshot?: Record<string, unknown> | null;
    itinerarySnapshot?: Record<string, unknown> | null;
  };

  const isLocked = enq.status === "converted";
  const [vehicleConfirmed, setVehicleConfirmed] = useState(
    enq.vehicleAvailabilityConfirmed,
  );
  const [hotelConfirmed, setHotelConfirmed] = useState(
    enq.hotelAvailabilityConfirmed,
  );
  const [quoteRupees, setQuoteRupees] = useState(
    paiseToRupeesInput(enq.quotedPricePaise ?? enq.indicativePricePaise),
  );
  const [quoteReason, setQuoteReason] = useState(
    enq.quoteAdjustmentReason ?? "",
  );
  const [adminNotes, setAdminNotes] = useState(enq.adminNotes ?? "");
  const [revisionNotes, setRevisionNotes] = useState(
    enq.agencyRevisionNotes ?? "",
  );
  const [decisionMethod, setDecisionMethod] = useState<
    "whatsapp" | "phone" | "email" | "in_person"
  >("whatsapp");
  const [rejectionReason, setRejectionReason] = useState("");
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const updateEnquiry = trpc.localTour.admin.updateEnquiry.useMutation({
    onSuccess: () => {
      toast.success("Local tour enquiry updated.");
      onDirtyChange(false);
      onMutated();
    },
    onError: (err) => toast.error(err.message || "Failed to update enquiry."),
  });

  const recordDecision = trpc.localTour.admin.recordQuoteDecision.useMutation({
    onSuccess: () => {
      toast.success("Customer quotation decision recorded.");
      onMutated();
    },
    onError: (err) =>
      toast.error(err.message || "Failed to record customer decision."),
  });

  const saveRevision =
    trpc.localTour.admin.saveAgencyCustomRevision.useMutation({
      onSuccess: () => {
        toast.success("Agency revision saved.");
        onDirtyChange(false);
        onMutated();
      },
      onError: (err) => toast.error(err.message || "Failed to save revision."),
    });

  const retryNotify =
    trpc.localTour.admin.retryCustomEnquiryNotification.useMutation({
      onSuccess: () => {
        toast.success("Notification retried.");
        onMutated();
      },
      onError: (err) =>
        toast.error(err.message || "Failed to retry notification."),
    });

  const createBooking =
    trpc.localTour.admin.createBookingFromEnquiry.useMutation({
      onSuccess: () => {
        toast.success("Booking request created from accepted quotation.");
        onMutated();
      },
      onError: (err) =>
        toast.error(err.message || "Failed to create booking request."),
    });

  const hasPhone = Boolean(enq.phone?.trim());
  const hasEmail = Boolean(enq.email?.trim());
  const overnightNeedsAgencyHotel =
    enq.accommodationArrangement !== "not_required" &&
    enq.accommodationArrangement !== "customer_arranged" &&
    ((enq.recommendedNights ?? 0) > 0 || (enq.recommendedDays ?? 1) > 1);

  const copyText = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1500);
    } catch {
      toast.error(`Could not copy ${label}.`);
    }
  };

  const handleSaveAvailabilityAndQuote = (markQuoted: boolean) => {
    let parsedPaise: number | null = null;
    if (quoteRupees.trim()) {
      try {
        parsedPaise = rupeesToPaise(quoteRupees.trim());
      } catch {
        toast.error("Enter a valid quote amount in INR.");
        return;
      }
    }
    if (markQuoted && (!vehicleConfirmed || !hotelConfirmed)) {
      toast.error(
        "Confirm required vehicle and hotel availability before sending a quote.",
      );
      return;
    }
    updateEnquiry.mutate({
      id: enq.id,
      vehicleAvailabilityConfirmed: vehicleConfirmed,
      hotelAvailabilityConfirmed: hotelConfirmed,
      quotedPricePaise: parsedPaise,
      quoteAdjustmentReason: quoteReason.trim() || null,
      adminNotes: adminNotes.trim() || null,
      status: markQuoted ? "quoted" : enq.status === "new" ? "contacted" : undefined,
    });
  };

  const canConvertLegacyBooking =
    !enq.isCustomized &&
    !detail.bookingId &&
    enq.status === "quoted" &&
    enq.quoteAcceptanceStatus === "accepted" &&
    enq.vehicleAvailabilityConfirmed &&
    enq.hotelAvailabilityConfirmed;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold text-[#64748B]">
              LT-{enq.id} • Received {formatDateTimeIndia(enq.createdAt)}
            </p>
            <h3 className="rp-admin-heading font-bold text-lg text-[#102A43] mt-0.5">
              {enq.customerName}
            </h3>
          </div>
          <AdminStatusBadge
            label={getDisplayStatusLabel(enq.status)}
            tone={getStatusTone(enq.status)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AdminStatusBadge
            label={enq.isCustomized ? "Local Tour (Custom)" : "Local Tour (Fixed)"}
            tone={enq.isCustomized ? "gold" : "info"}
          />
          <AdminStatusBadge
            label={`Quote: ${enq.quoteAcceptanceStatus}`}
            tone={getStatusTone(enq.quoteAcceptanceStatus)}
          />
          <AdminStatusBadge
            label={`Email: ${enq.notificationStatus}`}
            tone={getStatusTone(enq.notificationStatus)}
          />
        </div>

        {(hasPhone || hasEmail) && (
          <div className="flex flex-wrap gap-2 pt-1">
            {hasPhone && (
              <>
                <a
                  href={`tel:${sanitizePhoneForTel(enq.phone)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] hover:bg-[#F1F5F9] text-xs font-semibold text-[#102A43]"
                >
                  <Phone className="w-3.5 h-3.5" />
                  Call
                </a>
                <a
                  href={`https://wa.me/${sanitizePhoneForWhatsApp(enq.phone)}?text=${encodeURIComponent(
                    `Namaste ${enq.customerName}, regarding your ${detail.packageTitle ?? "Local Tour"} enquiry (LT-${enq.id}).`,
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ECFDF5] border border-emerald-200 hover:bg-emerald-100 text-xs font-semibold text-[#047857]"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => copyText("phone", enq.phone)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] text-xs font-semibold text-[#334155]"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedField === "phone" ? "Copied" : "Copy Phone"}
                </button>
              </>
            )}
            {hasEmail && (
              <button
                type="button"
                onClick={() => copyText("email", enq.email ?? "")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[#E2E8F0] text-xs font-semibold text-[#334155]"
              >
                <Mail className="w-3.5 h-3.5" />
                {copiedField === "email" ? "Copied Email" : "Copy Email"}
              </button>
            )}
            {enq.notificationStatus === "failed" && (
              <button
                type="button"
                disabled={retryNotify.isPending}
                onClick={() => retryNotify.mutate({ id: enq.id })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FEF2F2] border border-rose-200 text-xs font-semibold text-[#B91C1C]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Notification
              </button>
            )}
          </div>
        )}
      </div>

      <CollapsibleSection title="Tour & Schedule Details">
        <KeyValueGrid
          entries={[
            { label: "Package / Destination", value: detail.packageTitle },
            {
              label: "Travel Dates",
              value: formatEnquiryDateRange(enq.travelDate, enq.returnDate),
            },
            {
              label: "Duration",
              value: enq.recommendedDays
                ? `${enq.recommendedDays} Day(s) / ${enq.recommendedNights ?? 0} Night(s)`
                : formatEnquiryDate(enq.travelDate),
            },
            { label: "Travellers", value: `${enq.passengerCount} (${enq.adults}A, ${enq.children}C)` },
            { label: "Pickup Location", value: enq.pickupLocation },
            { label: "Drop Location", value: enq.dropLocation },
            {
              label: "Vehicle Preference",
              value: detail.vehicleName
                ? `${detail.vehicleName}${detail.vehicleCategory ? ` (${detail.vehicleCategory})` : ""}`
                : null,
            },
            {
              label: "Accommodation",
              value: enq.accommodationArrangement?.replace(/_/g, " "),
            },
            {
              label: "Hotel Category / Rooms",
              value: enq.preferredHotelCategory
                ? `${enq.preferredHotelCategory}${enq.roomsRequested ? ` • ${enq.roomsRequested} room(s)` : ""}`
                : null,
            },
            {
              label: "Indicative Estimate",
              value:
                enq.indicativePricePaise !== null
                  ? `₹${Math.round(enq.indicativePricePaise / 100).toLocaleString("en-IN")}`
                  : null,
            },
            {
              label: "Pricing Completeness",
              value: enq.pricingCompletenessStatus?.replace(/_/g, " "),
            },
            { label: "Customer Message", value: enq.message },
          ]}
        />
      </CollapsibleSection>

      {Array.isArray(enq.attractionSnapshots) &&
        enq.attractionSnapshots.length > 0 && (
          <CollapsibleSection title="Selected Attractions">
            <div className="flex flex-wrap gap-1.5">
              {enq.attractionSnapshots.map((a, idx) => (
                <span
                  key={idx}
                  className="px-2.5 py-1 rounded-full bg-[#F5F7FA] border border-[#E2E8F0] text-xs font-medium text-[#102A43]"
                >
                  {a.name ?? `Attraction #${idx + 1}`}
                </span>
              ))}
            </div>
          </CollapsibleSection>
        )}

      {(enq.customItinerarySnapshot || enq.itinerarySnapshot) && (
        <CollapsibleSection
          title="Original Customer Itinerary Snapshot"
          defaultOpen={false}
        >
          <AiItineraryPreview
            itinerary={enq.customItinerarySnapshot ?? enq.itinerarySnapshot}
          />
        </CollapsibleSection>
      )}

      {/* Availability & Quotation Management */}
      <CollapsibleSection title="Availability & Quotation">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#102A43]">
              <input
                type="checkbox"
                disabled={isLocked}
                checked={vehicleConfirmed}
                onChange={(e) => {
                  setVehicleConfirmed(e.target.checked);
                  onDirtyChange(true);
                }}
              />
              Vehicle availability confirmed
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#102A43]">
              <input
                type="checkbox"
                disabled={isLocked}
                checked={hotelConfirmed}
                onChange={(e) => {
                  setHotelConfirmed(e.target.checked);
                  onDirtyChange(true);
                }}
              />
              Hotel availability confirmed
              {!overnightNeedsAgencyHotel && (
                <span className="text-[11px] font-normal text-[#64748B]">
                  (no agency hotel stay)
                </span>
              )}
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                Final Quoted Price (INR)
              </label>
              <input
                type="text"
                disabled={isLocked}
                value={quoteRupees}
                onChange={(e) => {
                  setQuoteRupees(e.target.value);
                  onDirtyChange(true);
                }}
                placeholder="e.g. 12500"
                className="w-full h-9 rounded-xl border border-[#E2E8F0] px-3 text-xs text-[#102A43]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                Adjustment Reason
              </label>
              <input
                type="text"
                disabled={isLocked}
                value={quoteReason}
                onChange={(e) => {
                  setQuoteReason(e.target.value);
                  onDirtyChange(true);
                }}
                placeholder="Optional note on price adjustment"
                className="w-full h-9 rounded-xl border border-[#E2E8F0] px-3 text-xs text-[#102A43]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
              Internal Admin Notes
            </label>
            <textarea
              rows={2}
              value={adminNotes}
              onChange={(e) => {
                setAdminNotes(e.target.value);
                onDirtyChange(true);
              }}
              className="w-full rounded-xl border border-[#E2E8F0] p-2.5 text-xs text-[#102A43]"
              placeholder="Internal notes for operations team..."
            />
          </div>

          {!isLocked && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={updateEnquiry.isPending}
                onClick={() => handleSaveAvailabilityAndQuote(false)}
                className="h-9 px-3.5 rounded-xl bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-semibold text-[#102A43]"
              >
                Save Progress
              </button>
              <button
                type="button"
                disabled={updateEnquiry.isPending}
                onClick={() => handleSaveAvailabilityAndQuote(true)}
                className="h-9 px-4 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43]"
              >
                Save & Mark Quoted
              </button>
            </div>
          )}
        </div>
      </CollapsibleSection>

      {/* Quote Acceptance & Booking Conversion */}
      {enq.status === "quoted" && enq.quoteAcceptanceStatus === "pending" && (
        <CollapsibleSection title="Record Customer Quotation Decision">
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                  Confirmation Channel
                </label>
                <select
                  value={decisionMethod}
                  onChange={(e) =>
                    setDecisionMethod(
                      e.target.value as
                        | "whatsapp"
                        | "phone"
                        | "email"
                        | "in_person",
                    )
                  }
                  className="w-full h-9 rounded-xl border border-[#E2E8F0] px-3 text-xs text-[#102A43]"
                >
                  <option value="whatsapp">WhatsApp</option>
                  <option value="phone">Phone</option>
                  <option value="email">Email</option>
                  <option value="in_person">In Person</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                  Rejection Reason (if rejected)
                </label>
                <input
                  type="text"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Optional reason"
                  className="w-full h-9 rounded-xl border border-[#E2E8F0] px-3 text-xs text-[#102A43]"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={recordDecision.isPending}
                onClick={() =>
                  recordDecision.mutate({
                    enquiryId: enq.id,
                    decision: "accepted",
                    acceptanceMethod: decisionMethod,
                  })
                }
                className="h-9 px-3.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-xs font-semibold text-white"
              >
                Record Quote Accepted
              </button>
              <button
                type="button"
                disabled={recordDecision.isPending}
                onClick={() =>
                  recordDecision.mutate({
                    enquiryId: enq.id,
                    decision: "rejected",
                    acceptanceMethod: decisionMethod,
                    rejectionReason: rejectionReason.trim() || undefined,
                  })
                }
                className="h-9 px-3.5 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-xs font-semibold text-[#B91C1C]"
              >
                Record Quote Rejected
              </button>
            </div>
          </div>
        </CollapsibleSection>
      )}

      {/* Agency Revision Notes */}
      <CollapsibleSection title="Agency Revision Notes" defaultOpen={false}>
        <div className="space-y-2.5">
          <textarea
            rows={3}
            value={revisionNotes}
            onChange={(e) => {
              setRevisionNotes(e.target.value);
              onDirtyChange(true);
            }}
            placeholder="Add agency itinerary revision notes without overwriting the customer's original snapshot..."
            className="w-full rounded-xl border border-[#E2E8F0] p-2.5 text-xs text-[#102A43]"
          />
          <button
            type="button"
            disabled={saveRevision.isPending}
            onClick={() =>
              saveRevision.mutate({
                id: enq.id,
                agencyRevisionNotes: revisionNotes.trim() || undefined,
              })
            }
            className="h-9 px-3.5 rounded-xl bg-[#102A43] text-white text-xs font-semibold"
          >
            {saveRevision.isPending ? "Saving..." : "Save Agency Revision"}
          </button>
        </div>
      </CollapsibleSection>

      {/* Booking Conversion or View Booking */}
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        {detail.bookingId ? (
          <>
            <span className="text-xs font-semibold text-[#047857] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Converted to Booking Request #{detail.bookingId}
            </span>
            <button
              type="button"
              onClick={() => navigate("/admin/bookings/local-tours")}
              className="h-9 px-3.5 rounded-xl bg-[#102A43] text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              View Booking Request
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </>
        ) : enq.isCustomized ? (
          <p className="text-xs text-[#64748B]">
            Customized local tour enquiries remain enquiry-only and are managed
            through quotation &amp; agency revision workflows.
          </p>
        ) : (
          <>
            <span className="text-xs text-[#64748B]">
              {canConvertLegacyBooking
                ? "Customer accepted quotation. Ready to convert to booking request."
                : "Accept customer quotation after confirming availability to enable booking conversion."}
            </span>
            <button
              type="button"
              disabled={!canConvertLegacyBooking || createBooking.isPending}
              onClick={() => createBooking.mutate({ enquiryId: enq.id })}
              className="h-9 px-4 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] disabled:opacity-50 text-xs font-bold text-[#102A43]"
            >
              {createBooking.isPending
                ? "Converting..."
                : "Convert to Booking Request"}
            </button>
          </>
        )}
      </div>

      {/* Technical metadata disclosure */}
      {(enq.acknowledgedPricingFingerprint || enq.confirmedItineraryRevision) && (
        <details className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-[11px] text-[#64748B]">
          <summary className="cursor-pointer font-semibold text-[#334155]">
            Technical Verification Metadata
          </summary>
          <div className="mt-2 space-y-1 font-mono break-all">
            {enq.acknowledgedPricingFingerprint && (
              <p>Pricing Fingerprint: {enq.acknowledgedPricingFingerprint}</p>
            )}
            {enq.confirmedItineraryRevision && (
              <p>Itinerary Revision: {enq.confirmedItineraryRevision}</p>
            )}
          </div>
        </details>
      )}
    </div>
  );
}

export default function EnquiryDetailsDrawer({
  open,
  recordType,
  recordId,
  canTripPlanning,
  onClose,
  onMutated,
}: EnquiryDetailsDrawerProps) {
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const attemptClose = () => {
    if (hasUnsavedChanges) {
      const ok = window.confirm(
        "You have unsaved changes in this enquiry. Discard changes and close?",
      );
      if (!ok) return;
    }
    setHasUnsavedChanges(false);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        attemptClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const detailQuery = trpc.admin.getUnifiedEnquiryDetail.useQuery(
    {
      recordType: recordType ?? "lead",
      recordId: recordId ?? 1,
    },
    {
      enabled: open && recordType !== null && recordId !== null && recordId > 0,
    },
  );

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-[#071D33]/50 backdrop-blur-[1px]"
        onClick={attemptClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Enquiry details drawer"
        className="relative z-10 w-full sm:w-[540px] lg:w-[600px] h-full bg-[#F5F7FA] border-l border-[#E2E8F0] shadow-2xl flex flex-col"
      >
        <div className="h-14 px-5 bg-white border-b border-[#E2E8F0] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-[#FFC928] shrink-0" />
            <h2 className="rp-admin-heading font-bold text-sm text-[#102A43] truncate">
              {recordType === "local_tour_enquiry"
                ? `Local Tour Enquiry #${recordId}`
                : `Trip Enquiry #${recordId}`}
            </h2>
          </div>
          <button
            type="button"
            onClick={attemptClose}
            aria-label="Close enquiry details"
            className="p-2 rounded-xl text-[#64748B] hover:text-[#102A43] hover:bg-[#F5F7FA]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {detailQuery.isLoading ? (
            <AdminLoadingSkeleton rows={6} />
          ) : detailQuery.isError ? (
            <AdminErrorState
              title="Unable to load enquiry details"
              message="Please try again. If the problem continues, contact the administrator."
              onRetry={() => detailQuery.refetch()}
            />
          ) : detailQuery.data?.recordType === "lead" ? (
            <LeadDetailBody
              key={`lead-${detailQuery.data.lead.id}-${detailQuery.data.lead.status}`}
              lead={detailQuery.data.lead}
              tripPlanId={detailQuery.data.tripPlanId}
              canTripPlanning={canTripPlanning}
              onMutated={() => {
                detailQuery.refetch();
                onMutated();
              }}
              onDirtyChange={setHasUnsavedChanges}
            />
          ) : detailQuery.data?.recordType === "local_tour_enquiry" ? (
            <LocalTourEnquiryDetailBody
              key={`lt-${(detailQuery.data.enquiry as { id: number }).id}-${String((detailQuery.data.enquiry as { updatedAt?: unknown }).updatedAt ?? "")}`}
              detail={detailQuery.data}
              onMutated={() => {
                detailQuery.refetch();
                onMutated();
              }}
              onDirtyChange={setHasUnsavedChanges}
            />
          ) : null}
        </div>
      </aside>
    </div>
  );
}
