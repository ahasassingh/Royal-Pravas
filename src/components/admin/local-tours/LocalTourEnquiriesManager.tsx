import { useState } from "react";
import { toast } from "sonner";
import {
  MessageSquare,
  Search,
  Eye,
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  X,
  Phone,
  Mail,
  Calendar,
  MapPin,
  Users,
  Car,
  AlertCircle,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  formatInrFromPaise,
  paiseToRupeesInput,
  rupeesToPaise,
} from "./utils";

type EnquiryStatusFilter =
  | "all"
  | "new"
  | "contacted"
  | "quoted"
  | "converted"
  | "closed";

type EditableEnquiryStatus = "new" | "contacted" | "quoted" | "closed";
type AcceptanceMethod = "whatsapp" | "phone" | "email" | "in_person";

const STATUS_BADGE: Record<string, string> = {
  new: "bg-blue-500/20 text-blue-300",
  contacted: "bg-yellow-500/20 text-yellow-300",
  quoted: "bg-purple-500/20 text-purple-300",
  converted: "bg-emerald-500/20 text-emerald-300",
  closed: "bg-gray-500/20 text-gray-300",
};

interface LocalTourEnquiriesManagerProps {
  onJumpToBookings?: () => void;
}

export default function LocalTourEnquiriesManager({
  onJumpToBookings,
}: LocalTourEnquiriesManagerProps) {
  const utils = trpc.useUtils();
  const [statusFilter, setStatusFilter] = useState<EnquiryStatusFilter>("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const [editStatus, setEditStatus] = useState<EditableEnquiryStatus>("new");
  const [vehicleConfirmed, setVehicleConfirmed] = useState(false);
  const [hotelConfirmed, setHotelConfirmed] = useState(false);
  const [quotedRupees, setQuotedRupees] = useState("");
  const [quoteAdjustmentReason, setQuoteAdjustmentReason] = useState("");
  const [acceptanceMethod, setAcceptanceMethod] =
    useState<AcceptanceMethod>("whatsapp");
  const [rejectionReason, setRejectionReason] = useState("");
  const [adminNotes, setAdminNotes] = useState("");
  const [agencyRevisionNotes, setAgencyRevisionNotes] = useState("");
  const [bookingIdempotencyKey, setBookingIdempotencyKey] = useState("");

  const { data: enquiryPage, isLoading } =
    trpc.localTour.admin.listEnquiries.useQuery({
      status: statusFilter,
      search: search.trim() || undefined,
      page: 1,
      limit: 50,
    });

  const { data: selectedEnquiry, isLoading: detailLoading } =
    trpc.localTour.admin.getEnquiry.useQuery(
      { id: selectedId ?? 0 },
      { enabled: selectedId !== null },
    );

  const invalidateEnquiries = async () => {
    await utils.localTour.admin.listEnquiries.invalidate();
    if (selectedId) {
      await utils.localTour.admin.getEnquiry.invalidate({ id: selectedId });
    }
    await utils.localTour.admin.listBookings.invalidate();
  };

  const updateEnquiry = trpc.localTour.admin.updateEnquiry.useMutation({
    onSuccess: async () => {
      toast.success("Enquiry & quotation updated");
      await invalidateEnquiries();
    },
    onError: (err) => toast.error(err.message),
  });

  const recordQuoteDecision =
    trpc.localTour.admin.recordQuoteDecision.useMutation({
      onSuccess: async (updated) => {
        toast.success(
          updated.quoteAcceptanceStatus === "accepted"
            ? "Customer quote acceptance recorded"
            : "Customer quote rejection recorded",
        );
        await invalidateEnquiries();
      },
      onError: (err) => toast.error(err.message),
    });

  const createBooking =
    trpc.localTour.admin.createBookingFromEnquiry.useMutation({
      onSuccess: async (res) => {
        toast.success(
          `Booking request #${res.booking.id} created (status: pending, payment: unpaid).`,
        );
        await invalidateEnquiries();
      },
      onError: (err) => toast.error(err.message),
    });

  const retryNotification =
    trpc.localTour.admin.retryCustomEnquiryNotification.useMutation({
      onSuccess: async (res) => {
        toast.success(
          res.status === "already_sent"
            ? "Notification was already sent."
            : "Enquiry notification sent.",
        );
        await invalidateEnquiries();
      },
      onError: (err) => toast.error(err.message),
    });

  const saveAgencyRevision =
    trpc.localTour.admin.saveAgencyCustomRevision.useMutation({
      onSuccess: async () => {
        toast.success(
          "Agency revision saved separately (customer snapshot preserved).",
        );
        await invalidateEnquiries();
      },
      onError: (err) => toast.error(err.message),
    });

  const openDetail = (item: NonNullable<typeof enquiryPage>["items"][number]) => {
    setSelectedId(item.id);
    setEditStatus(
      item.status === "converted"
        ? "quoted"
        : (item.status as EditableEnquiryStatus),
    );
    setVehicleConfirmed(Boolean(item.vehicleAvailabilityConfirmed));
    setHotelConfirmed(Boolean(item.hotelAvailabilityConfirmed));
    const initialQuotePaise =
      item.quotedPricePaise ?? item.indicativePricePaise ?? null;
    setQuotedRupees(
      initialQuotePaise !== null ? paiseToRupeesInput(initialQuotePaise) : "",
    );
    setQuoteAdjustmentReason(item.quoteAdjustmentReason ?? "");
    setAcceptanceMethod(item.quoteAcceptanceMethod ?? "whatsapp");
    setRejectionReason(item.quoteRejectionReason ?? "");
    setAdminNotes(item.adminNotes ?? "");
    setAgencyRevisionNotes(
      (item as { agencyRevisionNotes?: string | null }).agencyRevisionNotes ??
        "",
    );
    setBookingIdempotencyKey(`convert-enq-${item.id}`);
  };

  const handleSaveEnquiry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEnquiry) return;

    if (selectedEnquiry.status === "converted") {
      updateEnquiry.mutate({
        id: selectedEnquiry.id,
        adminNotes: adminNotes.trim() || null,
      });
      return;
    }

    let quotedPricePaise: number | null = null;
    try {
      if (quotedRupees.trim()) {
        quotedPricePaise = rupeesToPaise(quotedRupees);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid quote INR amount");
      return;
    }

    if (editStatus === "quoted") {
      if (!vehicleConfirmed || !hotelConfirmed) {
        toast.error(
          "Confirm both vehicle and hotel availability before marking status as Quoted.",
        );
        return;
      }
      if (quotedPricePaise === null) {
        toast.error(
          "Enter a confirmed INR quotation before setting status to Quoted.",
        );
        return;
      }
    }

    updateEnquiry.mutate({
      id: selectedEnquiry.id,
      status: editStatus,
      vehicleAvailabilityConfirmed: vehicleConfirmed,
      hotelAvailabilityConfirmed: hotelConfirmed,
      quotedPricePaise,
      quoteAdjustmentReason: quoteAdjustmentReason.trim() || null,
      adminNotes: adminNotes.trim() || null,
    });
  };

  const handleConvert = () => {
    if (!selectedEnquiry) return;
    createBooking.mutate({
      enquiryId: selectedEnquiry.id,
      adminNotes: adminNotes.trim() || null,
      idempotencyKey: bookingIdempotencyKey || undefined,
    });
  };

  const items = enquiryPage?.items ?? [];

  const canConvert = Boolean(
    selectedEnquiry &&
      selectedEnquiry.status === "quoted" &&
      selectedEnquiry.vehicleAvailabilityConfirmed &&
      selectedEnquiry.hotelAvailabilityConfirmed &&
      selectedEnquiry.quotedPricePaise !== null &&
      selectedEnquiry.quoteAcceptanceStatus === "accepted" &&
      selectedEnquiry.quoteAcceptedAt !== null &&
      selectedEnquiry.convertedBookingId === null,
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-[#F7FFF7] text-2xl">
          Local Tour Enquiries
        </h1>
        <p className="text-sm text-[#CED0CE] mt-1">
          Review customer enquiries, confirm vehicle and hotel availability
          manually, record final quotes, and convert accepted quotes into
          booking requests.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {(
            ["all", "new", "contacted", "quoted", "converted", "closed"] as const
          ).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-1.5 rounded-full text-xs capitalize transition-colors ${
                statusFilter === st
                  ? "bg-[#FFD60A] text-[#001233] font-semibold"
                  : "bg-[#001233]/60 text-[#CED0CE] hover:text-[#F7FFF7]"
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-[#CED0CE]/60 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, pickup..."
            className="w-full bg-[#001233]/70 border border-[#F7FFF7]/15 rounded-xl pl-9 pr-3 py-2 text-xs text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-7 h-7 text-[#FFD60A] animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <div className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 rounded-xl p-12 text-center space-y-2">
          <MessageSquare className="w-8 h-8 text-[#FFD60A] mx-auto" />
          <p className="text-[#F7FFF7] font-semibold">No Enquiries Found</p>
          <p className="text-sm text-[#CED0CE]">
            Customer enquiries submitted from the Local Tours configurator will
            appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-display text-xs text-[#FFD60A]">
                    #{item.id}
                  </span>
                  <h3 className="font-display font-bold text-[#F7FFF7] text-base">
                    {item.customerName}
                  </h3>
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full capitalize ${
                      STATUS_BADGE[item.status] ?? "bg-gray-500/20 text-gray-300"
                    }`}
                  >
                    {item.status}
                  </span>
                  {item.vehicleAvailabilityConfirmed &&
                    item.hotelAvailabilityConfirmed && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">
                        Availability Confirmed
                      </span>
                    )}
                  {item.quoteAcceptanceStatus === "accepted" && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-green-500/20 text-green-300">
                      Quote Accepted
                    </span>
                  )}
                  {item.quoteAcceptanceStatus === "rejected" && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-red-500/20 text-red-300">
                      Quote Rejected
                    </span>
                  )}
                  {item.status === "quoted" &&
                    item.quoteAcceptanceStatus === "pending" && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                        Awaiting Acceptance
                      </span>
                    )}
                </div>

                <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#CED0CE]">
                  <span className="inline-flex items-center gap-1">
                    <Phone className="w-3.5 h-3.5 text-[#FFD60A]" />
                    {item.phone}
                  </span>
                  {item.email && (
                    <span className="inline-flex items-center gap-1">
                      <Mail className="w-3.5 h-3.5 text-[#FFD60A]" />
                      {item.email}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#FFD60A]" />
                    {item.packageTitle}
                  </span>
                  {item.vehicleName && (
                    <span className="inline-flex items-center gap-1">
                      <Car className="w-3.5 h-3.5 text-[#FFD60A]" />
                      {item.vehicleName}
                    </span>
                  )}
                  {item.travelDate && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#FFD60A]" />
                      {item.travelDate}
                      {item.returnDate ? ` → ${item.returnDate}` : ""}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-[#FFD60A]" />
                    {item.adults}A + {item.children}C
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <div className="text-right">
                  <p className="text-[11px] text-[#CED0CE]/70">
                    {item.quotedPricePaise !== null
                      ? "Confirmed Quote"
                      : "Indicative"}
                  </p>
                  <p className="font-mono-display font-bold text-[#FFD60A] text-sm">
                    {item.quotedPricePaise !== null
                      ? formatInrFromPaise(item.quotedPricePaise)
                      : item.indicativePricePaise !== null
                        ? formatInrFromPaise(item.indicativePricePaise)
                        : "N/A"}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openDetail(item)}
                  className="inline-flex items-center gap-1.5 bg-[#001233]/70 border border-[#F7FFF7]/15 hover:border-[#FFD60A] text-[#F7FFF7] text-xs px-3.5 py-2 rounded-xl"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Manage
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Enquiry Detail & Conversion Modal */}
      {selectedId !== null && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#001233] border border-[#F7FFF7]/15 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-[#F7FFF7]/10 pb-4">
              <div>
                <h2 className="font-display font-bold text-[#F7FFF7] text-lg">
                  Enquiry #{selectedId} Details
                </h2>
                <p className="text-xs text-[#CED0CE]">
                  {selectedEnquiry?.packageTitle} ·{" "}
                  {selectedEnquiry?.vehicleName || "Vehicle"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="text-[#CED0CE] hover:text-[#F7FFF7]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {detailLoading || !selectedEnquiry ? (
              <div className="flex justify-center py-10">
                <Loader2 className="w-6 h-6 text-[#FFD60A] animate-spin" />
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-4 space-y-1.5">
                    <p className="font-semibold text-[#FFD60A] uppercase tracking-wider text-[11px]">
                      Customer Details
                    </p>
                    <p className="text-[#F7FFF7] font-semibold">
                      {selectedEnquiry.customerName}
                    </p>
                    <p className="text-[#CED0CE]">{selectedEnquiry.phone}</p>
                    {selectedEnquiry.email && (
                      <p className="text-[#CED0CE]">{selectedEnquiry.email}</p>
                    )}
                    {selectedEnquiry.message && (
                      <p className="text-[#CED0CE]/85 pt-2 border-t border-[#F7FFF7]/10">
                        {selectedEnquiry.message}
                      </p>
                    )}
                  </div>

                  <div className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-4 space-y-1.5">
                    <p className="font-semibold text-[#FFD60A] uppercase tracking-wider text-[11px]">
                      Trip Configuration
                    </p>
                    <p className="text-[#F7FFF7]">
                      Dates: {selectedEnquiry.travelDate} →{" "}
                      {selectedEnquiry.returnDate}
                    </p>
                    <p className="text-[#CED0CE]">
                      Passengers: {selectedEnquiry.adults} Adults,{" "}
                      {selectedEnquiry.children} Children (
                      {selectedEnquiry.passengerCount} total)
                    </p>
                    <p className="text-[#CED0CE]">
                      Pickup: {selectedEnquiry.pickupLocation || "Not set"}
                    </p>
                    <p className="text-[#CED0CE]">
                      Indicative Price:{" "}
                      <strong className="text-[#FFD60A]">
                        {selectedEnquiry.indicativePricePaise != null
                          ? formatInrFromPaise(
                              selectedEnquiry.indicativePricePaise,
                            )
                          : "Final quotation required"}
                      </strong>
                    </p>
                    {selectedEnquiry.isCustomized && (
                      <p className="text-[#FFD60A] font-semibold">
                        {(
                          selectedEnquiry.customItinerarySnapshot as {
                            requestedTourMode?: string;
                          } | null
                        )?.requestedTourMode === "one_day"
                          ? "One-Day Tour"
                          : (
                                selectedEnquiry.customItinerarySnapshot as {
                                  requestedTourMode?: string;
                                } | null
                              )?.requestedTourMode === "multi_day"
                            ? "Multi-Day Tour"
                            : "Customized Itinerary"}{" "}
                        ({selectedEnquiry.recommendedDays ?? 1}D /{" "}
                        {selectedEnquiry.recommendedNights ?? 0}N) •{" "}
                        {selectedEnquiry.pricingCompletenessStatus ?? "pending"}
                      </p>
                    )}
                  </div>
                </div>

                {/* Customized Itinerary & Snapshot Details (LT-C4) */}
                {selectedEnquiry.isCustomized && (
                  <div className="bg-[#2B2D42]/30 border border-[#FFD60A]/30 rounded-xl p-4 space-y-2 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-[#FFD60A]">
                        Customized Itinerary &amp; Confirmation Snapshot (Immutable)
                      </p>
                      <span className="font-mono text-[10px] text-[#CED0CE]">
                        Itinerary: {selectedEnquiry.confirmedItineraryRevision ?? "n/a"} | Pricing:{" "}
                        {selectedEnquiry.acknowledgedPricingFingerprint ?? "n/a"}
                      </span>
                    </div>
                    <p className="text-[#CED0CE]">
                      Pickup/Drop: {selectedEnquiry.pickupLocation} →{" "}
                      {selectedEnquiry.dropLocation ?? "Same as pickup"} | Pace:{" "}
                      {selectedEnquiry.travelPace ?? "balanced"}
                    </p>
                    {selectedEnquiry.accommodationArrangement && (
                      <p className="text-[#CED0CE]">
                        Accommodation:{" "}
                        <strong className="text-[#F7FFF7]">
                          {selectedEnquiry.accommodationArrangement}
                        </strong>
                        {selectedEnquiry.preferredHotelCategory
                          ? ` • ${selectedEnquiry.preferredHotelCategory}`
                          : ""}
                        {selectedEnquiry.roomsRequested
                          ? ` • ${selectedEnquiry.roomsRequested} room(s)`
                          : ""}
                      </p>
                    )}
                    {Array.isArray(selectedEnquiry.attractionSnapshots) &&
                      selectedEnquiry.attractionSnapshots.length > 0 && (
                        <div className="pt-1">
                          <p className="text-[#F7FFF7] font-semibold mb-1">
                            Selected Attractions (
                            {selectedEnquiry.attractionSnapshots.length}):
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {selectedEnquiry.attractionSnapshots.map((a) => (
                              <span
                                key={a.attractionId}
                                className={`px-2 py-0.5 rounded-full text-[11px] border ${
                                  a.isMustVisit
                                    ? "bg-[#FFD60A]/15 border-[#FFD60A]/40 text-[#FFD60A]"
                                    : "bg-[#001233]/70 border-white/10 text-[#CED0CE]"
                                }`}
                              >
                                {a.name} ({a.zone}, {a.estimatedVisitMinutes}m)
                                {a.isMustVisit ? " ★" : ""}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[#CED0CE]">
                        Notification Status:{" "}
                        <strong className="text-[#F7FFF7] uppercase">
                          {selectedEnquiry.notificationStatus ?? "pending"}
                        </strong>
                        {selectedEnquiry.notificationError && (
                          <span className="ml-2 text-rose-300">
                            ({selectedEnquiry.notificationError})
                          </span>
                        )}
                      </div>
                      {(selectedEnquiry.notificationStatus === "pending" ||
                        selectedEnquiry.notificationStatus === "failed" ||
                        !selectedEnquiry.notificationStatus) && (
                        <button
                          type="button"
                          disabled={retryNotification.isPending}
                          onClick={() =>
                            retryNotification.mutate({ id: selectedEnquiry.id })
                          }
                          className="px-3 py-1 rounded-lg bg-[#FFD60A]/15 border border-[#FFD60A]/40 text-[#FFD60A] hover:bg-[#FFD60A]/25 disabled:opacity-50"
                        >
                          {retryNotification.isPending
                            ? "Retrying..."
                            : "Retry Notification"}
                        </button>
                      )}
                    </div>
                    <div className="pt-2 border-t border-white/10 space-y-2">
                      <label className="block text-[#F7FFF7] font-semibold">
                        Agency Revision Notes (stored separately; customer snapshot stays immutable)
                      </label>
                      <textarea
                        rows={2}
                        value={agencyRevisionNotes}
                        onChange={(e) => setAgencyRevisionNotes(e.target.value)}
                        placeholder="Record internal agency adjustments to day sequence, timings, or supplier notes..."
                        className="w-full rounded-lg bg-[#001233]/80 border border-white/15 px-3 py-2 text-xs text-[#F7FFF7]"
                      />
                      <button
                        type="button"
                        disabled={saveAgencyRevision.isPending}
                        onClick={() =>
                          saveAgencyRevision.mutate({
                            id: selectedEnquiry.id,
                            agencyRevisionNotes:
                              agencyRevisionNotes.trim() || null,
                          })
                        }
                        className="px-3 py-1 rounded-lg bg-white/10 border border-white/20 text-[#F7FFF7] hover:bg-white/20 disabled:opacity-50"
                      >
                        {saveAgencyRevision.isPending
                          ? "Saving Revision..."
                          : "Save Agency Revision"}
                      </button>
                    </div>
                  </div>
                )}

                {/* Frozen Snapshot Summary */}
                {selectedEnquiry.pricingSnapshot && (
                  <div className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 rounded-xl p-4 space-y-2 text-xs">
                    <p className="font-semibold text-[#F7FFF7]">
                      Captured Pricing Snapshot (Immutable)
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[#CED0CE]">
                      <span>
                        Base:{" "}
                        {formatInrFromPaise(
                          selectedEnquiry.pricingSnapshot.basePricePaise,
                        )}
                      </span>
                      <span>
                        Override Adj.:{" "}
                        {formatInrFromPaise(
                          selectedEnquiry.pricingSnapshot
                            .seasonalAdjustmentPaise ?? 0,
                        )}
                      </span>
                      <span>
                        Surcharges:{" "}
                        {formatInrFromPaise(
                          selectedEnquiry.pricingSnapshot.surchargePaise ?? 0,
                        )}
                      </span>
                      <span>
                        Discount:{" "}
                        {formatInrFromPaise(
                          selectedEnquiry.pricingSnapshot.discountPaise ?? 0,
                        )}
                      </span>
                      <span>
                        Add-ons:{" "}
                        {formatInrFromPaise(
                          selectedEnquiry.pricingSnapshot.addonsTotalPaise ?? 0,
                        )}
                      </span>
                      <span>
                        Rules Applied:{" "}
                        {selectedEnquiry.pricingSnapshot.appliedPricingRuleIds
                          ?.length ?? 0}
                      </span>
                    </div>
                  </div>
                )}

                <form onSubmit={handleSaveEnquiry} className="space-y-5">
                  {/* Step 1: Availability Confirmation */}
                  <div className="bg-[#2B2D42]/25 border border-[#F7FFF7]/10 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-[#FFD60A] uppercase tracking-wider text-[11px]">
                        1. Availability Confirmation
                      </p>
                      {selectedEnquiry.availabilityConfirmedAt && (
                        <span className="text-[11px] text-emerald-300">
                          Verified by{" "}
                          {selectedEnquiry.availabilityConfirmedBy || "admin"}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-6">
                      <label className="flex items-center gap-2 text-xs text-[#F7FFF7] cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={selectedEnquiry.status === "converted"}
                          checked={vehicleConfirmed}
                          onChange={(e) => setVehicleConfirmed(e.target.checked)}
                          className="rounded border-[#F7FFF7]/20 bg-[#001233] text-[#FFD60A]"
                        />
                        Vehicle Availability Confirmed
                      </label>
                      <label className="flex items-center gap-2 text-xs text-[#F7FFF7] cursor-pointer">
                        <input
                          type="checkbox"
                          disabled={selectedEnquiry.status === "converted"}
                          checked={hotelConfirmed}
                          onChange={(e) => setHotelConfirmed(e.target.checked)}
                          className="rounded border-[#F7FFF7]/20 bg-[#001233] text-[#FFD60A]"
                        />
                        Hotel Availability Confirmed
                      </label>
                    </div>
                  </div>

                  {/* Step 2 & 3: Quote Preparation & Sent */}
                  <div className="bg-[#2B2D42]/25 border border-[#F7FFF7]/10 rounded-xl p-4 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-[#FFD60A] uppercase tracking-wider text-[11px]">
                        2. Quote Preparation &amp; Quote Sent Status
                      </p>
                      {selectedEnquiry.quoteConfirmedAt && (
                        <span className="text-[11px] text-[#CED0CE]">
                          Quote timestamp:{" "}
                          {new Date(
                            selectedEnquiry.quoteConfirmedAt,
                          ).toLocaleString("en-IN")}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs text-[#CED0CE] mb-1">
                          Enquiry Status
                        </label>
                        <select
                          value={
                            selectedEnquiry.status === "converted"
                              ? "converted"
                              : editStatus
                          }
                          disabled={selectedEnquiry.status === "converted"}
                          onChange={(e) =>
                            setEditStatus(
                              e.target.value as EditableEnquiryStatus,
                            )
                          }
                          className="w-full bg-[#001233]/70 border border-[#F7FFF7]/15 rounded-xl px-3.5 py-2 text-sm text-[#F7FFF7] disabled:opacity-60"
                        >
                          {selectedEnquiry.status === "converted" ? (
                            <option value="converted">
                              Converted to Booking
                            </option>
                          ) : (
                            <>
                              <option value="new">New</option>
                              <option value="contacted">Contacted</option>
                              <option value="quoted">
                                Quoted (Sent to Customer)
                              </option>
                              <option value="closed">Closed</option>
                            </>
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs text-[#CED0CE] mb-1">
                          Final Quoted Price (INR)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          disabled={selectedEnquiry.status === "converted"}
                          value={quotedRupees}
                          onChange={(e) => setQuotedRupees(e.target.value)}
                          className="w-full bg-[#001233]/70 border border-[#F7FFF7]/15 rounded-xl px-3.5 py-2 text-sm text-[#F7FFF7] disabled:opacity-60"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs text-[#CED0CE] mb-1">
                        Manual Adjustment Reason (if different from indicative)
                      </label>
                      <input
                        type="text"
                        disabled={selectedEnquiry.status === "converted"}
                        value={quoteAdjustmentReason}
                        onChange={(e) =>
                          setQuoteAdjustmentReason(e.target.value)
                        }
                        placeholder="e.g. Toll/permit adjustment or seasonal hotel surcharge"
                        className="w-full bg-[#001233]/70 border border-[#F7FFF7]/15 rounded-xl px-3.5 py-2 text-sm text-[#F7FFF7] disabled:opacity-60"
                      />
                    </div>

                    <div>
                      <label className="block text-xs text-[#CED0CE] mb-1">
                        Internal Admin Notes
                      </label>
                      <textarea
                        rows={2}
                        value={adminNotes}
                        onChange={(e) => setAdminNotes(e.target.value)}
                        placeholder="Availability checks, hotel remarks, internal coordination notes..."
                        className="w-full bg-[#001233]/70 border border-[#F7FFF7]/15 rounded-xl px-3.5 py-2 text-sm text-[#F7FFF7]"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="submit"
                        disabled={updateEnquiry.isPending}
                        className="bg-[#FFD60A] text-[#001233] hover:bg-[#e6c109] disabled:opacity-50 font-semibold text-xs px-5 py-2.5 rounded-xl"
                      >
                        {updateEnquiry.isPending
                          ? "Saving..."
                          : "Save Availability & Quote"}
                      </button>
                      <span className="text-[11px] text-[#CED0CE]/75">
                        Changing quoted price resets prior customer acceptance.
                      </span>
                    </div>
                  </div>
                </form>

                {/* Step 4: Customer Acceptance Recording */}
                <div className="bg-[#2B2D42]/25 border border-[#F7FFF7]/10 rounded-xl p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[#FFD60A] uppercase tracking-wider text-[11px]">
                      3. Customer Quote Acceptance
                    </p>
                    <span
                      className={`px-2.5 py-0.5 rounded-full capitalize font-medium ${
                        selectedEnquiry.quoteAcceptanceStatus === "accepted"
                          ? "bg-green-500/20 text-green-300"
                          : selectedEnquiry.quoteAcceptanceStatus === "rejected"
                            ? "bg-red-500/20 text-red-300"
                            : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {selectedEnquiry.quoteAcceptanceStatus}
                    </span>
                  </div>

                  {selectedEnquiry.quoteAcceptanceStatus === "accepted" ? (
                    <div className="bg-green-500/10 border border-green-400/25 rounded-lg p-3 space-y-1 text-green-200">
                      <p>
                        <strong>Accepted</strong> via{" "}
                        <span className="uppercase">
                          {selectedEnquiry.quoteAcceptanceMethod}
                        </span>{" "}
                        by{" "}
                        <strong>
                          {selectedEnquiry.quoteAcceptanceRecordedBy}
                        </strong>
                      </p>
                      {selectedEnquiry.quoteAcceptedAt && (
                        <p className="text-[11px] text-green-200/80">
                          Timestamp:{" "}
                          {new Date(
                            selectedEnquiry.quoteAcceptedAt,
                          ).toLocaleString("en-IN")}
                        </p>
                      )}
                    </div>
                  ) : selectedEnquiry.quoteAcceptanceStatus === "rejected" ? (
                    <div className="bg-red-500/10 border border-red-400/25 rounded-lg p-3 space-y-1 text-red-200">
                      <p>
                        <strong>Rejected</strong> via{" "}
                        <span className="uppercase">
                          {selectedEnquiry.quoteAcceptanceMethod}
                        </span>{" "}
                        (recorded by{" "}
                        {selectedEnquiry.quoteAcceptanceRecordedBy})
                      </p>
                      {selectedEnquiry.quoteRejectionReason && (
                        <p className="text-[11px]">
                          Reason: {selectedEnquiry.quoteRejectionReason}
                        </p>
                      )}
                      <p className="text-[11px] text-[#CED0CE]">
                        Update the Final Quoted Price above to issue a revised
                        quote and reset decision status.
                      </p>
                    </div>
                  ) : selectedEnquiry.status !== "quoted" ||
                    !selectedEnquiry.vehicleAvailabilityConfirmed ||
                    !selectedEnquiry.hotelAvailabilityConfirmed ||
                    selectedEnquiry.quotedPricePaise === null ? (
                    <p className="text-[#CED0CE]/80">
                      Confirm availability, set Final Quoted Price, and save
                      status as &quot;Quoted&quot; first before recording
                      customer acceptance.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] text-[#CED0CE] mb-1">
                            Acceptance / Decision Channel
                          </label>
                          <select
                            value={acceptanceMethod}
                            onChange={(e) =>
                              setAcceptanceMethod(
                                e.target.value as AcceptanceMethod,
                              )
                            }
                            className="w-full bg-[#001233]/70 border border-[#F7FFF7]/15 rounded-xl px-3 py-2 text-xs text-[#F7FFF7]"
                          >
                            <option value="whatsapp">WhatsApp</option>
                            <option value="phone">Phone Call</option>
                            <option value="email">Email</option>
                            <option value="in_person">In Person</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] text-[#CED0CE] mb-1">
                            Rejection Reason (if rejected)
                          </label>
                          <input
                            type="text"
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                            placeholder="Optional if customer rejects quote"
                            className="w-full bg-[#001233]/70 border border-[#F7FFF7]/15 rounded-xl px-3 py-2 text-xs text-[#F7FFF7]"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          disabled={recordQuoteDecision.isPending}
                          onClick={() =>
                            recordQuoteDecision.mutate({
                              enquiryId: selectedEnquiry.id,
                              decision: "accepted",
                              acceptanceMethod,
                            })
                          }
                          className="bg-emerald-500 text-[#001233] hover:bg-emerald-400 disabled:opacity-50 font-semibold text-xs px-4 py-2 rounded-xl"
                        >
                          Record Customer Acceptance
                        </button>
                        <button
                          type="button"
                          disabled={recordQuoteDecision.isPending}
                          onClick={() =>
                            recordQuoteDecision.mutate({
                              enquiryId: selectedEnquiry.id,
                              decision: "rejected",
                              acceptanceMethod,
                              rejectionReason: rejectionReason.trim() || null,
                            })
                          }
                          className="bg-red-500/20 text-red-300 border border-red-400/30 hover:bg-red-500/30 disabled:opacity-50 font-semibold text-xs px-4 py-2 rounded-xl"
                        >
                          Record Rejection
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Step 5: Booking Conversion */}
                <div className="bg-[#2B2D42]/25 border border-[#F7FFF7]/10 rounded-xl p-4 space-y-3">
                  <p className="font-semibold text-[#FFD60A] uppercase tracking-wider text-[11px]">
                    4. Booking Request Conversion
                  </p>

                  {selectedEnquiry.convertedBookingId ? (
                    <div className="flex items-center gap-3 text-xs text-emerald-300">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        Converted to Booking #{selectedEnquiry.convertedBookingId}
                      </span>
                      {onJumpToBookings && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(null);
                            onJumpToBookings();
                          }}
                          className="text-[#FFD60A] underline"
                        >
                          View Bookings
                        </button>
                      )}
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={!canConvert || createBooking.isPending}
                        onClick={handleConvert}
                        className="inline-flex items-center gap-2 bg-emerald-500 text-[#001233] hover:bg-emerald-400 disabled:opacity-40 font-semibold text-xs px-5 py-2.5 rounded-xl"
                      >
                        <ClipboardCheck className="w-4 h-4" />
                        {createBooking.isPending
                          ? "Creating Booking..."
                          : "Create Booking Request"}
                      </button>

                      {!canConvert && (
                        <p className="text-[11px] text-amber-300 flex items-center gap-1.5">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          Requires confirmed vehicle &amp; hotel availability,
                          final quoted price sent (&quot;Quoted&quot;), and
                          explicit customer acceptance before conversion.
                        </p>
                      )}
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
