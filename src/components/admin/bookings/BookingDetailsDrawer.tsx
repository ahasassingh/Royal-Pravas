import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Calendar,
  Car,
  Hotel,
  Info,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Users,
  X,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import { AdminStatusBadge } from "../ui/AdminUiPrimitives";
import { formatPaiseInr } from "../local-tours/resources/pricing-format";

interface BookingDetailsDrawerProps {
  unifiedId: string | null;
  onClose: () => void;
}

function getStatusTone(status: string) {
  switch (status) {
    case "confirmed":
    case "completed":
    case "paid":
      return "success" as const;
    case "cancelled":
    case "failed":
      return "error" as const;
    case "pending":
    case "authorized":
      return "warning" as const;
    default:
      return "neutral" as const;
  }
}

export default function BookingDetailsDrawer({
  unifiedId,
  onClose,
}: BookingDetailsDrawerProps) {
  const utils = trpc.useUtils();
  const [adminNotesDraft, setAdminNotesDraft] = useState("");
  const [syncedNotesKey, setSyncedNotesKey] = useState("");

  const detailQuery = trpc.admin.getUnifiedBookingDetail.useQuery(
    { unifiedId: unifiedId ?? "" },
    { enabled: Boolean(unifiedId) },
  );

  if (detailQuery.data?.recordType === "local_tour_booking") {
    const key = `${detailQuery.data.unifiedId}:${detailQuery.data.updatedAt}`;
    if (key !== syncedNotesKey) {
      setAdminNotesDraft(detailQuery.data.adminNotes ?? "");
      setSyncedNotesKey(key);
    }
  }

  useEffect(() => {
    if (!unifiedId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [unifiedId, onClose]);

  const invalidateAll = async () => {
    await Promise.all([
      utils.admin.listUnifiedBookings.invalidate(),
      utils.admin.getUnifiedBookingDetail.invalidate({ unifiedId: unifiedId ?? "" }),
      utils.admin.getDashboardSummary.invalidate(),
    ]);
  };

  const updateHolidayStatus = trpc.booking.updateStatus.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Holiday booking status updated.");
    },
    onError: (err) => toast.error(err.message || "Failed to update booking."),
  });

  const updateLocalBooking = trpc.localTour.admin.updateBooking.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Local tour booking updated.");
    },
    onError: (err) => toast.error(err.message || "Failed to update booking."),
  });

  if (!unifiedId) return null;

  const detail = detailQuery.data;

  const handleHolidayStatusChange = (
    id: number,
    nextStatus: "pending" | "confirmed" | "cancelled",
  ) => {
    if (
      !window.confirm(
        `Change holiday booking HB-${id} status to "${nextStatus}"?`,
      )
    ) {
      return;
    }
    updateHolidayStatus.mutate({ id, status: nextStatus });
  };

  const handleLocalStatusChange = (
    id: number,
    nextStatus: "pending" | "confirmed" | "cancelled" | "completed",
  ) => {
    if (
      !window.confirm(
        `Change local tour booking LB-${id} status to "${nextStatus}"?`,
      )
    ) {
      return;
    }
    updateLocalBooking.mutate({ id, bookingStatus: nextStatus });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#071D33]/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Booking details"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-[#E2E8F0] flex flex-col">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="rp-admin-heading font-bold text-base text-[#102A43]">
                {detail ? `Booking ${detail.bookingRef}` : "Booking Details"}
              </h2>
              {detail && (
                <>
                  <AdminStatusBadge
                    label={
                      detail.recordType === "holiday_booking"
                        ? "Holiday Booking"
                        : "Local Tour Request"
                    }
                    tone="info"
                  />
                  <AdminStatusBadge
                    label={detail.bookingStatus}
                    tone={getStatusTone(detail.bookingStatus)}
                  />
                </>
              )}
            </div>
            {detail && (
              <p className="text-xs text-[#64748B] truncate mt-0.5">
                {detail.packageTitle ?? "Package"}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking details"
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#102A43]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {detailQuery.isLoading ? (
            <div className="flex items-center justify-center py-12 text-xs text-[#64748B] gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading booking details...
            </div>
          ) : detailQuery.isError ? (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#DC2626]">
              {detailQuery.error.message || "Unable to load booking details."}
            </div>
          ) : detail ? (
            <>
              {/* Customer & Contact */}
              <section className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#102A43]">
                      {detail.customerName}
                    </h3>
                    <p className="text-xs text-[#475569] flex items-center gap-3 mt-0.5">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3.5 h-3.5" /> {detail.phone}
                      </span>
                      {detail.email && (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="w-3.5 h-3.5" /> {detail.email}
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={`tel:${detail.phone}`}
                      className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#102A43]"
                    >
                      Call
                    </a>
                    {detail.email && (
                      <a
                        href={`mailto:${detail.email}`}
                        className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#102A43]"
                      >
                        Email
                      </a>
                    )}
                  </div>
                </div>
              </section>

              {/* Status & Financial Separation */}
              <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-[#E2E8F0] p-3">
                  <span className="text-[11px] font-semibold text-[#64748B] block">
                    Booking Status
                  </span>
                  <div className="mt-1">
                    <AdminStatusBadge
                      label={detail.bookingStatus}
                      tone={getStatusTone(detail.bookingStatus)}
                    />
                  </div>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] p-3">
                  <span className="text-[11px] font-semibold text-[#64748B] block">
                    Payment Status
                  </span>
                  <div className="mt-1">
                    <AdminStatusBadge
                      label={detail.paymentStatus}
                      tone={getStatusTone(detail.paymentStatus)}
                    />
                  </div>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] p-3">
                  <span className="text-[11px] font-semibold text-[#64748B] block">
                    {detail.recordType === "holiday_booking"
                      ? "Recorded Payment"
                      : "Frozen Quoted / Final Total"}
                  </span>
                  <span className="text-sm font-bold text-[#102A43] tabular-nums mt-1 block">
                    {detail.recordType === "holiday_booking"
                      ? `₹${Number(detail.amountPaidInr || 0).toLocaleString("en-IN")}`
                      : formatPaiseInr(
                          detail.finalPricePaise ?? detail.quotedPricePaise,
                        )}
                  </span>
                </div>
              </section>

              {/* Holiday Booking Details */}
              {detail.recordType === "holiday_booking" && (
                <>
                  <section className="rounded-2xl border border-[#E2E8F0] p-4 space-y-2 text-xs">
                    <h3 className="font-bold uppercase tracking-wider text-[#475569]">
                      Holiday Trip Summary
                    </h3>
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <span className="text-[#64748B] block">Destination</span>
                        <span className="font-semibold text-[#102A43]">
                          {detail.packageDestination ?? "—"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Travellers</span>
                        <span className="font-semibold text-[#102A43] inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" /> {detail.travelers}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Departure</span>
                        <span className="font-semibold text-[#102A43]">
                          {detail.departureDate ?? "—"}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#64748B] block">Return</span>
                        <span className="font-semibold text-[#102A43]">
                          {detail.returnDate ?? "—"}
                        </span>
                      </div>
                    </div>
                  </section>

                  <section className="rounded-2xl border border-[#E2E8F0] p-4 space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                      Operational Status Actions
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {(["pending", "confirmed", "cancelled"] as const).map(
                        (st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={
                              detail.bookingStatus === st ||
                              updateHolidayStatus.isPending
                            }
                            onClick={() => handleHolidayStatusChange(detail.id, st)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border ${
                              detail.bookingStatus === st
                                ? "bg-[#102A43] text-white border-[#102A43]"
                                : "bg-white text-[#334155] border-[#CBD5E1] hover:bg-[#F8FAFC]"
                            }`}
                          >
                            Mark {st}
                          </button>
                        ),
                      )}
                    </div>
                  </section>
                </>
              )}

              {/* Local Tour Booking Details (Immutable Snapshots) */}
              {detail.recordType === "local_tour_booking" && (
                <>
                  <div className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-3 text-xs text-[#0369A1] flex items-start gap-2">
                    <Info className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Pricing and itinerary snapshots are immutable historical records from
                      the customer&apos;s accepted quotation. Resource edits never alter them.
                    </span>
                  </div>

                  <section className="rounded-2xl border border-[#E2E8F0] p-4 space-y-2.5 text-xs">
                    <h3 className="font-bold uppercase tracking-wider text-[#475569]">
                      Trip &amp; Vehicle Arrangement
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="flex items-start gap-2">
                        <Calendar className="w-4 h-4 text-[#64748B] shrink-0 mt-0.5" />
                        <div>
                          <span className="text-[#64748B] block">Travel Dates</span>
                          <span className="font-semibold text-[#102A43]">
                            {detail.travelDate}
                            {detail.returnDate ? ` → ${detail.returnDate}` : ""}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Users className="w-4 h-4 text-[#64748B] shrink-0 mt-0.5" />
                        <div>
                          <span className="text-[#64748B] block">Travellers</span>
                          <span className="font-semibold text-[#102A43]">
                            {detail.adults} adult(s), {detail.children} child(ren) (
                            {detail.passengerCount} total)
                          </span>
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <Car className="w-4 h-4 text-[#64748B] shrink-0 mt-0.5" />
                        <div>
                          <span className="text-[#64748B] block">Vehicle (Snapshot)</span>
                          <span className="font-semibold text-[#102A43]">
                            {detail.pricingSnapshot?.vehicleName ?? detail.vehicleName ?? "—"}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-start gap-2">
                        <MapPin className="w-4 h-4 text-[#64748B] shrink-0 mt-0.5" />
                        <div>
                          <span className="text-[#64748B] block">Pickup Location</span>
                          <span className="font-semibold text-[#102A43]">
                            {detail.pickupLocation}
                          </span>
                        </div>
                      </div>
                    </div>
                  </section>

                  {/* Frozen Hotel Snapshot */}
                  {detail.itinerarySnapshot?.hotels &&
                    detail.itinerarySnapshot.hotels.length > 0 && (
                      <section className="rounded-2xl border border-[#E2E8F0] p-4 space-y-2 text-xs">
                        <h3 className="font-bold uppercase tracking-wider text-[#475569] flex items-center gap-1.5">
                          <Hotel className="w-4 h-4" /> Hotel Arrangement (Snapshot)
                        </h3>
                        {detail.itinerarySnapshot.hotels.map((h, i) => (
                          <div
                            key={i}
                            className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5"
                          >
                            <p className="font-semibold text-[#102A43]">
                              {h.hotelName} ({h.location})
                            </p>
                            {h.roomInformation && (
                              <p className="text-[#475569]">{h.roomInformation}</p>
                            )}
                          </div>
                        ))}
                      </section>
                    )}

                  {/* Frozen Itinerary Snapshot */}
                  {detail.itinerarySnapshot?.days &&
                    detail.itinerarySnapshot.days.length > 0 && (
                      <section className="rounded-2xl border border-[#E2E8F0] p-4 space-y-2 text-xs">
                        <h3 className="font-bold uppercase tracking-wider text-[#475569]">
                          Frozen Itinerary Snapshot ({detail.itinerarySnapshot.days.length}{" "}
                          day(s))
                        </h3>
                        <div className="space-y-2">
                          {detail.itinerarySnapshot.days.map((d) => (
                            <div
                              key={d.dayNumber}
                              className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-2.5"
                            >
                              <p className="font-bold text-[#102A43]">
                                Day {d.dayNumber}: {d.title}
                              </p>
                              {Array.isArray(d.items) && d.items.length > 0 && (
                                <p className="text-[#475569] mt-0.5">
                                  {d.items.map((it) => it.title).join(" • ")}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </section>
                    )}

                  {/* Admin Notes & Status */}
                  <section className="rounded-2xl border border-[#E2E8F0] p-4 space-y-3 text-xs">
                    <h3 className="font-bold uppercase tracking-wider text-[#475569]">
                      Booking Status &amp; Notes
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {(["pending", "confirmed", "completed", "cancelled"] as const).map(
                        (st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={
                              detail.bookingStatus === st ||
                              updateLocalBooking.isPending
                            }
                            onClick={() => handleLocalStatusChange(detail.id, st)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border ${
                              detail.bookingStatus === st
                                ? "bg-[#102A43] text-white border-[#102A43]"
                                : "bg-white text-[#334155] border-[#CBD5E1] hover:bg-[#F8FAFC]"
                            }`}
                          >
                            Mark {st}
                          </button>
                        ),
                      )}
                    </div>
                    <div className="space-y-1.5 pt-2 border-t border-[#E2E8F0]">
                      <label className="block font-semibold text-[#102A43]">
                        Internal Admin Notes
                      </label>
                      <textarea
                        rows={2}
                        value={adminNotesDraft}
                        onChange={(e) => setAdminNotesDraft(e.target.value)}
                        className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
                      />
                      <button
                        type="button"
                        disabled={updateLocalBooking.isPending}
                        onClick={() =>
                          updateLocalBooking.mutate({
                            id: detail.id,
                            adminNotes: adminNotesDraft,
                          })
                        }
                        className="px-3.5 py-1.5 rounded-lg bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43]"
                      >
                        Save Notes
                      </button>
                    </div>
                  </section>
                </>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
