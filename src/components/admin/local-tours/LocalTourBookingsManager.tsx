import { useState } from "react";
import { toast } from "sonner";
import {
  ClipboardCheck,
  Search,
  Eye,
  Loader2,
  X,
  Phone,
  Mail,
  Calendar,
  MapPin,
  Users,
  Car,
  ShieldAlert,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import { formatInrFromPaise } from "./utils";

type BookingStatusFilter =
  | "all"
  | "pending"
  | "confirmed"
  | "cancelled"
  | "completed";

type EditableBookingStatus = "pending" | "confirmed" | "cancelled" | "completed";

const BOOKING_BADGE: Record<string, string> = {
  pending: "bg-yellow-500/20 text-yellow-300",
  confirmed: "bg-emerald-500/20 text-emerald-300",
  cancelled: "bg-red-500/20 text-red-300",
  completed: "bg-blue-500/20 text-blue-300",
};

const PAYMENT_BADGE: Record<string, string> = {
  unpaid: "bg-amber-500/20 text-amber-300",
  pending: "bg-amber-500/20 text-amber-300",
  authorized: "bg-blue-500/20 text-blue-300",
  paid: "bg-emerald-500/20 text-emerald-300",
  failed: "bg-red-500/20 text-red-300",
  refunded: "bg-gray-500/20 text-gray-300",
};

export default function LocalTourBookingsManager() {
  const utils = trpc.useUtils();
  const [statusFilter, setStatusFilter] = useState<BookingStatusFilter>("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [editStatus, setEditStatus] =
    useState<EditableBookingStatus>("pending");
  const [adminNotes, setAdminNotes] = useState("");

  const { data: bookingPage, isLoading } =
    trpc.localTour.admin.listBookings.useQuery({
      bookingStatus: statusFilter,
      search: search.trim() || undefined,
      page: 1,
      limit: 50,
    });

  const { data: selectedBooking, isLoading: detailLoading } =
    trpc.localTour.admin.getBooking.useQuery(
      { id: selectedId ?? 0 },
      { enabled: selectedId !== null },
    );

  const updateBooking = trpc.localTour.admin.updateBooking.useMutation({
    onSuccess: async () => {
      toast.success("Booking request updated");
      await utils.localTour.admin.listBookings.invalidate();
      if (selectedId) {
        await utils.localTour.admin.getBooking.invalidate({ id: selectedId });
      }
    },
    onError: (err) => toast.error(err.message),
  });

  const openDetail = (item: NonNullable<typeof bookingPage>["items"][number]) => {
    setSelectedId(item.id);
    setEditStatus(item.bookingStatus);
    setAdminNotes(item.adminNotes ?? "");
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBooking) return;

    updateBooking.mutate({
      id: selectedBooking.id,
      bookingStatus: editStatus,
      adminNotes: adminNotes.trim() || null,
    });
  };

  const items = bookingPage?.items ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-[#F7FFF7] text-2xl">
          Local Tour Booking Requests
        </h1>
        <p className="text-sm text-[#CED0CE] mt-1">
          Booking requests converted from agency-approved enquiries preserving
          the original customer itinerary and quotation. Online payment
          collection is currently disabled (enquiry-only mode).
        </p>
      </div>

      {/* Filters */}
      <div className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {(["all", "pending", "confirmed", "completed", "cancelled"] as const).map(
            (st) => (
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
            ),
          )}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="w-4 h-4 text-[#CED0CE]/60 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, phone, pickup..."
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
          <ClipboardCheck className="w-8 h-8 text-[#FFD60A] mx-auto" />
          <p className="text-[#F7FFF7] font-semibold">
            No Booking Requests Yet
          </p>
          <p className="text-sm text-[#CED0CE]">
            Approve an enquiry with confirmed availability and final quote in
            Local Tours → Enquiries to create a booking request.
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
                    Booking #{item.id}
                  </span>
                  {item.enquiryId && (
                    <span className="text-[11px] text-[#CED0CE]/75">
                      (From Enquiry #{item.enquiryId})
                    </span>
                  )}
                  <h3 className="font-display font-bold text-[#F7FFF7] text-base">
                    {item.customerName}
                  </h3>
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full capitalize ${
                      BOOKING_BADGE[item.bookingStatus] ??
                      "bg-gray-500/20 text-gray-300"
                    }`}
                  >
                    {item.bookingStatus}
                  </span>
                  <span
                    className={`text-xs px-2.5 py-0.5 rounded-full capitalize ${
                      PAYMENT_BADGE[item.paymentStatus] ??
                      "bg-gray-500/20 text-gray-300"
                    }`}
                  >
                    Payment: {item.paymentStatus}
                  </span>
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
                  <span className="inline-flex items-center gap-1">
                    <Car className="w-3.5 h-3.5 text-[#FFD60A]" />
                    {item.vehicleName}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-[#FFD60A]" />
                    {item.travelDate}
                    {item.returnDate ? ` → ${item.returnDate}` : ""}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5 text-[#FFD60A]" />
                    {item.adults}A + {item.children}C
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <div className="text-right">
                  <p className="text-[11px] text-[#CED0CE]/70">
                    Immutable Quote
                  </p>
                  <p className="font-mono-display font-bold text-[#FFD60A] text-sm">
                    {formatInrFromPaise(item.quotedPricePaise)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openDetail(item)}
                  className="inline-flex items-center gap-1.5 bg-[#001233]/70 border border-[#F7FFF7]/15 hover:border-[#FFD60A] text-[#F7FFF7] text-xs px-3.5 py-2 rounded-xl"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Details
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {selectedId !== null && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-[#001233] border border-[#F7FFF7]/15 rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-[#F7FFF7]/10 pb-4">
              <div>
                <h2 className="font-display font-bold text-[#F7FFF7] text-lg">
                  Booking Request #{selectedId}
                </h2>
                <p className="text-xs text-[#CED0CE]">
                  {selectedBooking?.pricingSnapshot.packageTitle} ·{" "}
                  {selectedBooking?.pricingSnapshot.vehicleName}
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

            {detailLoading || !selectedBooking ? (
              <div className="flex justify-center py-10">
                <Loader2 className="w-6 h-6 text-[#FFD60A] animate-spin" />
              </div>
            ) : (
              <>
                <div className="bg-blue-500/10 border border-blue-400/20 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-[#CED0CE]">
                  <ShieldAlert className="w-4 h-4 text-blue-300 shrink-0 mt-0.5" />
                  <span>
                    Itinerary, hotel snapshot, and agreed quotation (
                    <strong className="text-[#F7FFF7]">
                      {formatInrFromPaise(selectedBooking.quotedPricePaise)}
                    </strong>
                    ) are frozen and immutable. Payment remains{" "}
                    <strong className="text-amber-300 uppercase">
                      {selectedBooking.paymentStatus}
                    </strong>{" "}
                    until Phase 6 Razorpay settlement.
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-4 space-y-1.5">
                    <p className="font-semibold text-[#FFD60A] uppercase tracking-wider text-[11px]">
                      Customer &amp; Pickup
                    </p>
                    <p className="text-[#F7FFF7] font-semibold">
                      {selectedBooking.customerName}
                    </p>
                    <p className="text-[#CED0CE]">{selectedBooking.phone}</p>
                    {selectedBooking.email && (
                      <p className="text-[#CED0CE]">{selectedBooking.email}</p>
                    )}
                    <p className="text-[#CED0CE]">
                      Pickup: {selectedBooking.pickupLocation}
                    </p>
                  </div>

                  <div className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-4 space-y-1.5">
                    <p className="font-semibold text-[#FFD60A] uppercase tracking-wider text-[11px]">
                      Travel &amp; Frozen Quotation
                    </p>
                    <p className="text-[#F7FFF7]">
                      Dates: {selectedBooking.travelDate} →{" "}
                      {selectedBooking.returnDate || selectedBooking.travelDate}
                    </p>
                    <p className="text-[#CED0CE]">
                      Passengers: {selectedBooking.adults} Adults,{" "}
                      {selectedBooking.children} Children (
                      {selectedBooking.passengerCount} total)
                    </p>
                    <p className="text-[#CED0CE]">
                      Agreed Final Quote:{" "}
                      <strong className="text-[#FFD60A]">
                        {formatInrFromPaise(selectedBooking.quotedPricePaise)}
                      </strong>
                    </p>
                    {selectedBooking.pricingSnapshot.indicativeTotalPaise !==
                      undefined && (
                      <p className="text-[#CED0CE]">
                        Original Indicative:{" "}
                        {formatInrFromPaise(
                          selectedBooking.pricingSnapshot.indicativeTotalPaise,
                        )}
                        {(selectedBooking.pricingSnapshot
                          .quoteAdjustmentDeltaPaise ?? 0) !== 0 && (
                          <span className="ml-1.5 text-amber-300">
                            (
                            {(selectedBooking.pricingSnapshot
                              .quoteAdjustmentDeltaPaise ?? 0) > 0
                              ? "+"
                              : ""}
                            {formatInrFromPaise(
                              selectedBooking.pricingSnapshot
                                .quoteAdjustmentDeltaPaise,
                            )}
                            )
                          </span>
                        )}
                      </p>
                    )}
                    {selectedBooking.pricingSnapshot.quoteAdjustmentReason && (
                      <p className="text-[#CED0CE]/90">
                        Adjustment Reason:{" "}
                        {selectedBooking.pricingSnapshot.quoteAdjustmentReason}
                      </p>
                    )}
                    <p className="text-[#CED0CE]">
                      Snapshot Days:{" "}
                      {selectedBooking.itinerarySnapshot.days.length} · Hotels:{" "}
                      {selectedBooking.itinerarySnapshot.hotels.length}
                    </p>
                  </div>
                </div>

                {selectedBooking.pricingSnapshot.quoteAcceptedAt && (
                  <div className="bg-green-500/10 border border-green-400/20 rounded-xl p-3.5 text-xs text-green-200 space-y-1">
                    <p>
                      <strong>Customer Quote Acceptance:</strong> Verified via{" "}
                      <span className="uppercase">
                        {selectedBooking.pricingSnapshot.quoteAcceptanceMethod ||
                          "agency"}
                      </span>{" "}
                      by{" "}
                      <strong>
                        {selectedBooking.pricingSnapshot
                          .quoteAcceptanceRecordedBy || "admin"}
                      </strong>
                    </p>
                    <p className="text-[11px] text-green-200/80">
                      Accepted at:{" "}
                      {new Date(
                        selectedBooking.pricingSnapshot.quoteAcceptedAt,
                      ).toLocaleString("en-IN")}
                      {selectedBooking.pricingSnapshot.quoteCreatedAt &&
                        ` · Quote sent: ${new Date(
                          selectedBooking.pricingSnapshot.quoteCreatedAt,
                        ).toLocaleString("en-IN")}`}
                    </p>
                  </div>
                )}

                {(selectedBooking.pricingSnapshot.addons?.length ?? 0) > 0 && (
                  <div className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 rounded-xl p-4 space-y-2 text-xs">
                    <p className="font-semibold text-[#F7FFF7]">
                      Captured Add-ons Snapshot
                    </p>
                    {selectedBooking.pricingSnapshot.addons?.map((a) => (
                      <div
                        key={a.addonId}
                        className="flex justify-between text-[#CED0CE]"
                      >
                        <span>
                          {a.name} × {a.quantity} ({a.pricingType})
                        </span>
                        <span className="text-[#FFD60A]">
                          {formatInrFromPaise(a.totalPaise)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleSave} className="space-y-4">
                  <div>
                    <label className="block text-xs text-[#CED0CE] mb-1">
                      Booking Status
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) =>
                        setEditStatus(e.target.value as EditableBookingStatus)
                      }
                      className="w-full sm:w-64 bg-[#2B2D42]/40 border border-[#F7FFF7]/15 rounded-xl px-3.5 py-2 text-sm text-[#F7FFF7]"
                    >
                      <option value="pending">Pending</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs text-[#CED0CE] mb-1">
                      Internal Admin Notes
                    </label>
                    <textarea
                      rows={3}
                      value={adminNotes}
                      onChange={(e) => setAdminNotes(e.target.value)}
                      className="w-full bg-[#2B2D42]/40 border border-[#F7FFF7]/15 rounded-xl px-3.5 py-2 text-sm text-[#F7FFF7]"
                    />
                  </div>

                  <div className="flex justify-end gap-3 pt-2 border-t border-[#F7FFF7]/10">
                    <button
                      type="button"
                      onClick={() => setSelectedId(null)}
                      className="px-4 py-2 rounded-xl border border-[#F7FFF7]/15 text-xs text-[#CED0CE]"
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      disabled={updateBooking.isPending}
                      className="bg-[#FFD60A] text-[#001233] hover:bg-[#e6c109] disabled:opacity-50 font-semibold text-xs px-5 py-2.5 rounded-xl"
                    >
                      {updateBooking.isPending
                        ? "Saving..."
                        : "Save Booking Status"}
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
