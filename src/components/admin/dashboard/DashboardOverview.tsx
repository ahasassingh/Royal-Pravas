import { useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  AlertTriangle,
  CalendarCheck,
  Car,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  Hotel,
  Inbox,
  Info,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  Route,
  Users,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminMetricCard,
  AdminStatusBadge,
  type AdminBadgeTone,
} from "../ui/AdminUiPrimitives";
import { getEnquirySourceMeta } from "../../../../contracts/enquiry-source";

function getIndiaGreetingAndDate(userName?: string): {
  greetingTitle: string;
  dateLabel: string;
} {
  const now = new Date();
  const hourStr = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    hour12: false,
  }).format(now);
  const hour = Number.parseInt(hourStr, 10) || 9;
  const greeting =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const trimmed = (userName ?? "").trim();
  const hasReliableName =
    trimmed.length > 0 &&
    !trimmed.includes("@") &&
    trimmed.toLowerCase() !== "admin" &&
    trimmed.toLowerCase() !== "administrator";
  const greetingTitle = hasReliableName ? `${greeting}, ${trimmed}` : greeting;

  const dateLabel = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);

  return { greetingTitle, dateLabel };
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

function parseIsoDateOnly(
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

function formatDisplayDate(value: string | null | undefined): string {
  const parsed = parseIsoDateOnly(value);
  if (!parsed) return value?.trim() || "Flexible";
  return `${parsed.day} ${MONTHS_SHORT[parsed.month - 1]} ${parsed.year}`;
}

function formatStatusLabel(status: string): string {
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

function getSourceDisplay(source: string): { label: string; tone: AdminBadgeTone } {
  if (source === "local_tour_custom") {
    return { label: "Local Tour (Custom)", tone: "gold" };
  }
  if (source === "local_tour_fixed") {
    return { label: "Local Tour (Fixed)", tone: "info" };
  }
  const meta = getEnquirySourceMeta(source);
  const toneMap: Record<string, AdminBadgeTone> = {
    navy: "info",
    gold: "gold",
    teal: "success",
    slate: "neutral",
  };
  return { label: meta.label, tone: toneMap[meta.badgeTone] ?? "neutral" };
}

function getStatusTone(status: string): AdminBadgeTone {
  const s = status.toLowerCase();
  if (s === "new") return "info";
  if (s === "contacted" || s === "quote_sent" || s === "quoted") return "warning";
  if (s === "confirmed" || s === "converted" || s === "booked") return "success";
  if (s === "cancelled" || s === "rejected") return "error";
  return "neutral";
}

function getSafeDashboardErrorMessage(err: unknown): string {
  const code =
    err && typeof err === "object" && "data" in err
      ? (err as { data?: { code?: string } }).data?.code
      : undefined;
  if (code === "UNAUTHORIZED" || code === "FORBIDDEN") {
    const raw = err instanceof Error ? err.message : "";
    if (
      raw === "Administrator access required." ||
      raw === "No administrative modules are assigned to this account."
    ) {
      return raw;
    }
    return "You do not have permission to view this dashboard.";
  }
  return "Please try again. If the problem continues, contact the administrator.";
}

export default function DashboardOverview({
  userName,
}: {
  userName: string;
}) {
  const navigate = useNavigate();
  const [createMenuOpen, setCreateMenuOpen] = useState(false);

  const { data, isLoading, isError, error, refetch, isFetching } =
    trpc.admin.getDashboardSummary.useQuery(undefined, {
      staleTime: 30_000,
    });

  const { greetingTitle, dateLabel } = getIndiaGreetingAndDate(userName);
  const perms = data?.permissions;
  const sectionErrors = data?.sectionErrors ?? {};

  const quickActions = [
    perms?.canPackages
      ? { label: "Holiday Package", route: "/admin/holiday-packages", icon: Package }
      : null,
    perms?.canLocalTours
      ? { label: "Local Tour Package", route: "/admin/local-tours/packages", icon: Compass }
      : null,
    perms?.canLocalTours
      ? { label: "Add Vehicle", route: "/admin/resources/vehicles", icon: Car }
      : null,
    perms?.canLocalTours
      ? { label: "Add Hotel", route: "/admin/resources/hotels", icon: Hotel }
      : null,
    perms?.canLocalTours
      ? { label: "Trip Planning", route: "/admin/trip-planning", icon: Route }
      : null,
  ].filter(Boolean) as Array<{
    label: string;
    route: string;
    icon: typeof Package;
  }>;

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#64748B]">{dateLabel}</p>
          <h1 className="rp-admin-heading font-bold text-2xl sm:text-[28px] text-[#102A43] mt-0.5">
            {greetingTitle}
          </h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Here&apos;s what needs your attention today.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-semibold text-[#102A43] transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Refresh
          </button>

          {quickActions.length > 0 && (
            <div className="relative">
              <button
                type="button"
                onClick={() => setCreateMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs sm:text-sm font-bold text-[#102A43] shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                Create
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {createMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setCreateMenuOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-52 rounded-2xl bg-white border border-[#E2E8F0] shadow-xl p-1.5 z-30 text-xs">
                    {quickActions.map((act) => {
                      const Icon = act.icon;
                      return (
                        <button
                          key={act.route}
                          type="button"
                          onClick={() => {
                            setCreateMenuOpen(false);
                            navigate(act.route);
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-[#102A43] hover:bg-[#F5F7FA] font-medium text-left"
                        >
                          <Icon className="w-3.5 h-3.5 text-[#64748B]" />
                          {act.label}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {isError && (
        <AdminErrorState
          title="Unable to load dashboard information"
          message={getSafeDashboardErrorMessage(error)}
          onRetry={() => refetch()}
        />
      )}

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <AdminCard key={i} className="p-5">
              <AdminLoadingSkeleton rows={2} />
            </AdminCard>
          ))}
        </div>
      ) : (
        data && (
          <>
            {/* 4 Actionable Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              <AdminMetricCard
                label="New Enquiries"
                value={data.metrics.newEnquiriesTotal}
                sublabel={
                  perms?.canLeads && perms?.canLocalTours
                    ? `${data.metrics.newGeneralLeads ?? "—"} trip • ${data.metrics.newLocalEnquiries ?? "—"} local`
                    : perms?.canLocalTours
                      ? "Local tour enquiries"
                      : "Trip & AI enquiries"
                }
                icon={<Inbox className="w-5 h-5" />}
                onRetry={() => refetch()}
                onViewDetails={() =>
                  navigate(
                    perms?.canLeads
                      ? "/admin/enquiries/leads"
                      : "/admin/enquiries/local-tours",
                  )
                }
              />

              <AdminMetricCard
                label="Contacted & Quoted"
                value={data.metrics.contactedOrInProgressTotal}
                sublabel={
                  perms?.canLeads && perms?.canLocalTours
                    ? `${data.metrics.contactedGeneralLeads ?? "—"} trip • ${data.metrics.inProgressLocalEnquiries ?? "—"} local`
                    : "Active follow-ups"
                }
                icon={<Clock className="w-5 h-5" />}
                onRetry={() => refetch()}
                onViewDetails={() =>
                  navigate(
                    perms?.canLocalTours
                      ? "/admin/enquiries/local-tours"
                      : "/admin/enquiries/leads",
                  )
                }
              />

              <AdminMetricCard
                label="Upcoming Trips (30 Days)"
                value={data.metrics.upcomingTripsTotal}
                sublabel={
                  perms?.canBookings && perms?.canLocalTours
                    ? `${data.metrics.upcomingHolidayBookings ?? "—"} holiday • ${data.metrics.upcomingLocalBookings ?? "—"} local`
                    : "Confirmed departures"
                }
                icon={<MapPin className="w-5 h-5" />}
                onRetry={() => refetch()}
                onViewDetails={() =>
                  navigate(
                    perms?.canLocalTours
                      ? "/admin/bookings/local-tours"
                      : "/admin/bookings/holidays",
                  )
                }
              />

              <AdminMetricCard
                label="Confirmed Bookings"
                value={data.metrics.confirmedBookingsTotal}
                sublabel={
                  perms?.canBookings && perms?.canLocalTours
                    ? `${data.metrics.confirmedHolidayBookings ?? "—"} holiday • ${data.metrics.confirmedLocalBookings ?? "—"} local`
                    : "Confirmed reservations"
                }
                icon={<CalendarCheck className="w-5 h-5" />}
                onRetry={() => refetch()}
                onViewDetails={() =>
                  navigate(
                    perms?.canLocalTours
                      ? "/admin/bookings/local-tours"
                      : "/admin/bookings/holidays",
                  )
                }
              />
            </div>

            {/* Needs Your Attention + Quick Actions / Financial Summary */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <AdminCard className="lg:col-span-7 p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="rp-admin-heading font-bold text-lg text-[#102A43]">
                    Needs Your Attention
                  </h2>
                  <span className="text-xs text-[#64748B]">
                    {data.attentionItems.length}{" "}
                    {data.attentionItems.length === 1 ? "item" : "items"}
                  </span>
                </div>

                {sectionErrors.attentionItems && (
                  <AdminErrorState
                    title="Some attention alerts could not be loaded"
                    message="Please retry to refresh all operational alerts."
                    referenceId={sectionErrors.attentionItems.referenceId}
                    onRetry={() => refetch()}
                  />
                )}

                {!sectionErrors.attentionItems && data.attentionItems.length === 0 ? (
                  <div className="bg-[#ECFDF5] border border-emerald-200 rounded-xl p-4 flex items-center gap-3 text-sm text-[#047857]">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <span className="font-semibold">
                      You&apos;re all caught up.
                    </span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {data.attentionItems.map((item) => {
                      const toneClasses =
                        item.severity === "red"
                          ? "bg-[#FEF2F2] border-rose-200 text-[#991B1B]"
                          : item.severity === "amber"
                            ? "bg-[#FFFBEB] border-amber-200 text-[#92400E]"
                            : "bg-[#EFF6FF] border-blue-200 text-[#1E40AF]";
                      return (
                        <div
                          key={item.id}
                          className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${toneClasses}`}
                        >
                          <div className="flex items-start gap-3">
                            {item.severity === "blue" ? (
                              <Info className="w-4 h-4 shrink-0 mt-0.5" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <p className="text-sm font-bold">{item.title}</p>
                              <p className="text-xs opacity-90 mt-0.5">
                                {item.description}
                              </p>
                            </div>
                          </div>
                          <Link
                            to={item.route}
                            className="px-3.5 py-2 rounded-lg bg-white border border-current/20 text-xs font-bold hover:bg-white/80 shrink-0 text-center"
                          >
                            {item.actionLabel}
                          </Link>
                        </div>
                      );
                    })}
                  </div>
                )}
              </AdminCard>

              <div className="lg:col-span-5 space-y-6">
                <AdminCard className="p-5 sm:p-6 space-y-4">
                  <h2 className="rp-admin-heading font-bold text-lg text-[#102A43]">
                    Quick Actions
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {quickActions.slice(0, 6).map((act) => {
                      const Icon = act.icon;
                      return (
                        <Link
                          key={act.route}
                          to={act.route}
                          className="flex items-center gap-2.5 p-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-[#FFF8DD] hover:border-[#FFC928] text-xs font-semibold text-[#102A43] transition-colors"
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{act.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </AdminCard>

                {(perms?.canBookings || perms?.canLocalTours) && (
                  <AdminCard className="p-5 sm:p-6 space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="rp-admin-heading font-bold text-base text-[#102A43]">
                        Financial Summary
                      </h2>
                      <AdminStatusBadge
                        label={
                          data.financials.enquiryOnlyMode
                            ? "Enquiry-Only Mode"
                            : "Online Payments On"
                        }
                        tone={data.financials.enquiryOnlyMode ? "gold" : "success"}
                      />
                    </div>
                    {sectionErrors.financials && (
                      <AdminErrorState
                        title="Financial summary partially unavailable"
                        message="Unable to load all financial totals."
                        referenceId={sectionErrors.financials.referenceId}
                        onRetry={() => refetch()}
                      />
                    )}
                    <div className="space-y-2 text-xs">
                      {perms?.canBookings && (
                        <div className="flex items-center justify-between py-1.5 border-b border-[#E2E8F0]">
                          <span className="text-[#64748B]">
                            Collected Holiday Payments
                          </span>
                          <strong className="text-[#102A43] tabular-nums">
                            {data.financials.collectedHolidayRevenueInr !== null
                              ? `₹${Math.round(
                                  data.financials.collectedHolidayRevenueInr,
                                ).toLocaleString("en-IN")}`
                              : "Unavailable"}
                          </strong>
                        </div>
                      )}
                      {perms?.canLocalTours && (
                        <div className="flex items-center justify-between py-1.5">
                          <span className="text-[#64748B]">
                            Confirmed Local Tour Quoted Value
                          </span>
                          <strong className="text-[#102A43] tabular-nums">
                            {data.financials.confirmedLocalQuotedPaise !== null
                              ? `₹${Math.round(
                                  data.financials.confirmedLocalQuotedPaise / 100,
                                ).toLocaleString("en-IN")}`
                              : "Unavailable"}
                          </strong>
                        </div>
                      )}
                    </div>
                  </AdminCard>
                )}
              </div>
            </div>

            {/* Recent Enquiries */}
            <AdminCard className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="rp-admin-heading font-bold text-lg text-[#102A43]">
                  Recent Enquiries
                </h2>
                <div className="flex gap-3 text-xs font-semibold">
                  {perms?.canLeads && (
                    <Link
                      to="/admin/enquiries/leads"
                      className="text-[#102A43] hover:underline"
                    >
                      All Trip Enquiries →
                    </Link>
                  )}
                  {perms?.canLocalTours && (
                    <Link
                      to="/admin/enquiries/local-tours"
                      className="text-[#102A43] hover:underline"
                    >
                      All Local Enquiries →
                    </Link>
                  )}
                </div>
              </div>

              {sectionErrors.recentEnquiries && (
                <AdminErrorState
                  title="Recent enquiries partially unavailable"
                  message="Some enquiry records could not be loaded."
                  referenceId={sectionErrors.recentEnquiries.referenceId}
                  onRetry={() => refetch()}
                />
              )}

              {!sectionErrors.recentEnquiries && data.recentEnquiries.length === 0 ? (
                <AdminEmptyState
                  icon={<Inbox className="w-5 h-5" />}
                  title="No enquiries yet"
                  description="New customer trip and local tour enquiries will appear here."
                />
              ) : (
                <>
                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
                          <th className="py-2.5 pr-4">Customer</th>
                          <th className="py-2.5 pr-4">Destination</th>
                          <th className="py-2.5 pr-4">Source</th>
                          <th className="py-2.5 pr-4">Travel Date</th>
                          <th className="py-2.5 pr-4">Status</th>
                          <th className="py-2.5 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {data.recentEnquiries.map((enq) => {
                          const src = getSourceDisplay(enq.source);
                          const targetRoute =
                            enq.domain === "local_tour"
                              ? "/admin/enquiries/local-tours"
                              : "/admin/enquiries/leads";
                          return (
                            <tr key={enq.compositeId} className="hover:bg-[#F8FAFC]">
                              <td className="py-3 pr-4 font-semibold text-[#102A43]">
                                {enq.customerName}
                              </td>
                              <td className="py-3 pr-4 text-[#334155]">
                                {enq.destination}
                              </td>
                              <td className="py-3 pr-4">
                                <AdminStatusBadge
                                  label={src.label}
                                  tone={src.tone}
                                />
                              </td>
                              <td className="py-3 pr-4 text-[#475569] text-xs whitespace-nowrap">
                                {formatDisplayDate(enq.travelDate)}
                              </td>
                              <td className="py-3 pr-4 whitespace-nowrap">
                                <AdminStatusBadge
                                  label={formatStatusLabel(enq.status)}
                                  tone={getStatusTone(enq.status)}
                                />
                              </td>
                              <td className="py-3 text-right">
                                <Link
                                  to={targetRoute}
                                  className="text-xs font-semibold text-[#102A43] hover:underline"
                                >
                                  Open →
                                </Link>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards */}
                  <div className="md:hidden space-y-3">
                    {data.recentEnquiries.map((enq) => {
                      const src = getSourceDisplay(enq.source);
                      const targetRoute =
                        enq.domain === "local_tour"
                          ? "/admin/enquiries/local-tours"
                          : "/admin/enquiries/leads";
                      return (
                        <div
                          key={enq.compositeId}
                          className="border border-[#E2E8F0] rounded-xl p-3.5 bg-[#F8FAFC] space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-sm text-[#102A43]">
                              {enq.customerName}
                            </p>
                            <AdminStatusBadge
                              label={formatStatusLabel(enq.status)}
                              tone={getStatusTone(enq.status)}
                            />
                          </div>
                          <p className="text-xs text-[#475569]">
                            {enq.destination} • {formatDisplayDate(enq.travelDate)}
                          </p>
                          <div className="flex items-center justify-between pt-1">
                            <AdminStatusBadge label={src.label} tone={src.tone} />
                            <Link
                              to={targetRoute}
                              className="text-xs font-bold text-[#102A43]"
                            >
                              Open →
                            </Link>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </AdminCard>

            {/* Upcoming Trips */}
            <AdminCard className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="rp-admin-heading font-bold text-lg text-[#102A43]">
                  Upcoming Confirmed Trips (Next 30 Days)
                </h2>
              </div>

              {sectionErrors.upcomingTrips && (
                <AdminErrorState
                  title="Upcoming trips partially unavailable"
                  message="Some upcoming trip records could not be loaded."
                  referenceId={sectionErrors.upcomingTrips.referenceId}
                  onRetry={() => refetch()}
                />
              )}

              {!sectionErrors.upcomingTrips && data.upcomingTrips.length === 0 ? (
                <AdminEmptyState
                  icon={<CalendarCheck className="w-5 h-5" />}
                  title="No confirmed trips scheduled for the next 30 days."
                  description="Confirmed holiday and local tour bookings with upcoming travel dates will appear here."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {data.upcomingTrips.map((trip) => {
                    const targetRoute =
                      trip.domain === "local_tour_booking"
                        ? "/admin/bookings/local-tours"
                        : "/admin/bookings/holidays";
                    return (
                      <div
                        key={trip.compositeId}
                        className="border border-[#E2E8F0] rounded-xl p-4 bg-[#F8FAFC] flex items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <p className="font-semibold text-sm text-[#102A43] truncate">
                            {trip.destination}
                          </p>
                          <p className="text-xs text-[#475569] flex flex-wrap items-center gap-2">
                            <span className="whitespace-nowrap">
                              {formatDisplayDate(trip.travelDate)}
                            </span>
                            <span>•</span>
                            <span>{trip.customerName}</span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3 h-3" />
                              {trip.travellers}
                            </span>
                          </p>
                        </div>
                        <Link
                          to={targetRoute}
                          className="px-3 py-1.5 rounded-lg bg-white border border-[#E2E8F0] text-xs font-semibold text-[#102A43] hover:bg-[#FFF8DD] shrink-0"
                        >
                          Open
                        </Link>
                      </div>
                    );
                  })}
                </div>
              )}
            </AdminCard>
          </>
        )
      )}
    </div>
  );
}
