import { useState } from "react";
import { CalendarCheck, Search } from "lucide-react";
import { trpc } from "@/providers/trpc";
import type {
  UnifiedBookingScope,
  UnifiedBookingStatusFilter,
  UnifiedPaymentStatusFilter,
} from "../../../../contracts/unified-booking";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../ui/AdminUiPrimitives";
import BookingDetailsDrawer from "./BookingDetailsDrawer";
import { formatPaiseInr } from "../local-tours/resources/pricing-format";

interface UnifiedBookingsInboxProps {
  initialScope?: UnifiedBookingScope;
}

function getBookingTone(status: string) {
  switch (status) {
    case "confirmed":
    case "completed":
      return "success" as const;
    case "cancelled":
      return "error" as const;
    case "pending":
      return "warning" as const;
    default:
      return "neutral" as const;
  }
}

export default function UnifiedBookingsInbox({
  initialScope = "all",
}: UnifiedBookingsInboxProps) {
  const [scope, setScope] = useState<UnifiedBookingScope>(initialScope);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<UnifiedBookingStatusFilter>("all");
  const [paymentStatus, setPaymentStatus] =
    useState<UnifiedPaymentStatusFilter>("all");
  const [upcomingOnly, setUpcomingOnly] = useState(false);
  const [travelFrom, setTravelFrom] = useState("");
  const [travelTo, setTravelTo] = useState("");
  const [page, setPage] = useState(1);
  const [selectedUnifiedId, setSelectedUnifiedId] = useState<string | null>(
    null,
  );

  const listQuery = trpc.admin.listUnifiedBookings.useQuery(
    {
      scope,
      status,
      paymentStatus,
      upcomingOnly,
      travelFrom: travelFrom || undefined,
      travelTo: travelTo || undefined,
      search: search.trim() || undefined,
      page,
      pageSize: 20,
    },
    { staleTime: 15_000 },
  );

  const data = listQuery.data;
  const auth = data?.authorizedScopes;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="rp-admin-heading font-bold text-xl sm:text-2xl text-[#102A43]">
            Bookings
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Track confirmed holiday bookings and accepted local tour booking requests.
          </p>
        </div>
      </div>

      {/* Filters */}
      <AdminCard className="p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative lg:col-span-2">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search booking ref (HB-/LB-), customer, phone, destination..."
              aria-label="Search bookings"
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#CBD5E1] text-xs"
            />
          </div>
          <select
            aria-label="Filter by booking type"
            value={scope}
            onChange={(e) => {
              setScope(e.target.value as UnifiedBookingScope);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
          >
            {(!auth || (auth.holidayBookings && auth.localTourBookings)) && (
              <option value="all">All Booking Types</option>
            )}
            {(!auth || auth.holidayBookings) && (
              <option value="holiday_bookings">Holiday Bookings</option>
            )}
            {(!auth || auth.localTourBookings) && (
              <option value="local_tour_bookings">Local Tour Requests</option>
            )}
          </select>
          <select
            aria-label="Filter by booking status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as UnifiedBookingStatusFilter);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
          >
            <option value="all">All Booking Statuses</option>
            <option value="pending">Pending</option>
            <option value="confirmed">Confirmed</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <select
            aria-label="Filter by payment status"
            value={paymentStatus}
            onChange={(e) => {
              setPaymentStatus(e.target.value as UnifiedPaymentStatusFilter);
              setPage(1);
            }}
            className="h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
          >
            <option value="all">All Payment Statuses</option>
            <option value="unpaid">Unpaid</option>
            <option value="pending">Pending</option>
            <option value="authorized">Authorized</option>
            <option value="paid">Paid</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-[#102A43] cursor-pointer">
            <input
              type="checkbox"
              checked={upcomingOnly}
              onChange={(e) => {
                setUpcomingOnly(e.target.checked);
                setPage(1);
              }}
            />
            Upcoming Trips Only
          </label>
          <div className="flex items-center gap-2 text-xs text-[#475569]">
            <span>Travel:</span>
            <input
              type="date"
              aria-label="Travel from date"
              value={travelFrom}
              onChange={(e) => {
                setTravelFrom(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-lg border border-[#CBD5E1] px-2 text-xs"
            />
            <span>to</span>
            <input
              type="date"
              aria-label="Travel to date"
              value={travelTo}
              onChange={(e) => {
                setTravelTo(e.target.value);
                setPage(1);
              }}
              className="h-8 rounded-lg border border-[#CBD5E1] px-2 text-xs"
            />
          </div>
          {data && (
            <span className="text-[11px] text-[#64748B] ml-auto">
              Showing {data.items.length} of {data.total} booking(s)
            </span>
          )}
        </div>
      </AdminCard>

      {listQuery.isLoading ? (
        <AdminCard className="p-5">
          <AdminLoadingSkeleton rows={5} />
        </AdminCard>
      ) : listQuery.isError ? (
        <AdminErrorState
          title="Unable to load bookings"
          message={listQuery.error.message || "Please try again."}
          onRetry={() => listQuery.refetch()}
        />
      ) : !data || data.items.length === 0 ? (
        <AdminEmptyState
          icon={<CalendarCheck className="w-5 h-5" />}
          title="No bookings match your filters"
          description="Accepted local tour quotations and holiday bookings will appear here."
        />
      ) : (
        <>
          <AdminCard className="hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 px-4">Reference</th>
                    <th className="py-3 px-3">Customer</th>
                    <th className="py-3 px-3">Destination &amp; Package</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3">Travel Dates</th>
                    <th className="py-3 px-3">Booking Status</th>
                    <th className="py-3 px-3">Amount</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs">
                  {data.items.map((b) => (
                    <tr
                      key={b.unifiedId}
                      onClick={() => setSelectedUnifiedId(b.unifiedId)}
                      className="hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono font-bold text-[#102A43]">
                        {b.bookingRef}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-[#102A43]">{b.customerName}</p>
                        <p className="text-[11px] text-[#64748B]">{b.phone}</p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-semibold text-[#102A43]">{b.destination}</p>
                        <p className="text-[11px] text-[#64748B] truncate max-w-[220px]">
                          {b.packageTitle}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        <AdminStatusBadge
                          label={
                            b.recordType === "holiday_booking"
                              ? "Holiday"
                              : "Local Tour"
                          }
                          tone={b.recordType === "holiday_booking" ? "info" : "gold"}
                        />
                      </td>
                      <td className="py-3 px-3 text-[#334155] tabular-nums">
                        {b.travelDate ?? "Pending"}
                        {b.returnDate ? ` → ${b.returnDate}` : ""}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-col gap-1 items-start">
                          <AdminStatusBadge
                            label={b.bookingStatus}
                            tone={getBookingTone(b.bookingStatus)}
                          />
                          <span className="text-[10px] text-[#64748B]">
                            Payment: {b.paymentStatus}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-semibold text-[#102A43] tabular-nums">
                        {b.amountPaise !== null
                          ? formatPaiseInr(b.amountPaise)
                          : b.amountInr !== null
                          ? `₹${b.amountInr.toLocaleString("en-IN")}`
                          : "—"}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedUnifiedId(b.unifiedId);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-semibold"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AdminCard>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-2.5">
            {data.items.map((b) => (
              <AdminCard
                key={b.unifiedId}
                className="p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-bold text-[#102A43]">
                      {b.bookingRef}
                    </span>
                    <p className="font-semibold text-sm text-[#102A43]">
                      {b.customerName}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {b.destination} • {b.travelDate ?? "Pending"}
                    </p>
                  </div>
                  <AdminStatusBadge
                    label={b.bookingStatus}
                    tone={getBookingTone(b.bookingStatus)}
                  />
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#F1F5F9]">
                  <span className="text-xs font-bold text-[#102A43] tabular-nums">
                    {b.amountPaise !== null
                      ? formatPaiseInr(b.amountPaise)
                      : "—"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedUnifiedId(b.unifiedId)}
                    className="px-3 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-semibold"
                  >
                    Details
                  </button>
                </div>
              </AdminCard>
            ))}
          </div>

          {data.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-[#64748B]">
                Page {data.page} of {data.totalPages}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={data.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={data.page >= data.totalPages}
                  onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <BookingDetailsDrawer
        unifiedId={selectedUnifiedId}
        onClose={() => setSelectedUnifiedId(null)}
      />
    </div>
  );
}
