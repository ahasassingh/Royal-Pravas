import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Inbox,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  formatEnquiryDate,
  formatEnquiryDateRange,
  getDisplayStatusLabel,
  type UnifiedEnquiryListItem,
  type UnifiedEnquiryRecordType,
  type UnifiedEnquirySourceFilter,
  type UnifiedOperationalStatusFilter,
} from "../../../../contracts/unified-enquiry";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
  type AdminBadgeTone,
} from "../ui/AdminUiPrimitives";
import EnquiryDetailsDrawer from "./EnquiryDetailsDrawer";

export interface UnifiedEnquiryInboxProps {
  initialScope?: "all" | "leads" | "local_tours";
}

function getStatusBadgeTone(status: string): AdminBadgeTone {
  const s = status.toLowerCase();
  if (s === "new") return "info";
  if (s === "contacted" || s === "quote_sent" || s === "quoted") return "warning";
  if (s === "confirmed" || s === "converted" || s === "booked") return "success";
  if (s === "cancelled" || s === "rejected") return "error";
  return "neutral";
}

function getSourceBadgeTone(source: string): AdminBadgeTone {
  if (source === "local_tour_custom") return "gold";
  if (source === "local_tour_fixed" || source === "trip_planner") return "info";
  if (source === "quick_enquiry") return "success";
  if (source === "ai_planner") return "warning";
  return "neutral";
}

const STATUS_TABS: Array<{
  id: UnifiedOperationalStatusFilter;
  label: string;
}> = [
  { id: "all", label: "All Enquiries" },
  { id: "new", label: "New" },
  { id: "contacted", label: "Contacted" },
  { id: "quoted", label: "Quoted" },
  { id: "booked_converted", label: "Booked / Converted" },
  { id: "closed", label: "Closed" },
];

export default function UnifiedEnquiryInbox({
  initialScope = "all",
}: UnifiedEnquiryInboxProps) {
  const defaultSource: UnifiedEnquirySourceFilter =
    initialScope === "local_tours"
      ? "local_tour_fixed"
      : initialScope === "leads"
        ? "all"
        : "all";

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [operationalStatus, setOperationalStatus] =
    useState<UnifiedOperationalStatusFilter>("all");
  const [source, setSource] =
    useState<UnifiedEnquirySourceFilter>(defaultSource);
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [travelFrom, setTravelFrom] = useState("");
  const [travelTo, setTravelTo] = useState("");
  const [notificationStatus, setNotificationStatus] = useState<
    "all" | "pending" | "sent" | "failed"
  >("all");
  const [sort, setSort] = useState<"newest" | "oldest" | "travel_date">(
    "newest",
  );
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<10 | 20 | 50>(20);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [selectedItem, setSelectedItem] = useState<{
    recordType: UnifiedEnquiryRecordType;
    recordId: number;
  } | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const utils = trpc.useUtils();
  const listQuery = trpc.admin.listUnifiedEnquiries.useQuery(
    {
      search: debouncedSearch || undefined,
      source,
      operationalStatus,
      createdFrom: createdFrom || undefined,
      createdTo: createdTo || undefined,
      travelFrom: travelFrom || undefined,
      travelTo: travelTo || undefined,
      notificationStatus,
      sort,
      page,
      pageSize,
    },
    { staleTime: 15_000 },
  );

  const clearFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setOperationalStatus("all");
    setSource("all");
    setCreatedFrom("");
    setCreatedTo("");
    setTravelFrom("");
    setTravelTo("");
    setNotificationStatus("all");
    setSort("newest");
    setPage(1);
  };

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    operationalStatus !== "all" ||
    source !== "all" ||
    Boolean(createdFrom) ||
    Boolean(createdTo) ||
    Boolean(travelFrom) ||
    Boolean(travelTo) ||
    notificationStatus !== "all";

  const data = listQuery.data;
  const perms = data?.permissions;

  const openEnquiry = (item: UnifiedEnquiryListItem) => {
    setSelectedItem({
      recordType: item.recordType,
      recordId: item.recordId,
    });
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="rp-admin-heading font-bold text-2xl text-[#102A43]">
            Enquiries
          </h1>
          <p className="text-sm text-[#475569] mt-0.5">
            Manage customer requests and travel requirements.
          </p>
        </div>

        <button
          type="button"
          onClick={() => listQuery.refetch()}
          disabled={listQuery.isFetching}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-semibold text-[#102A43] self-start sm:self-auto"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${listQuery.isFetching ? "animate-spin" : ""}`}
          />
          Refresh
        </button>
      </div>

      {/* Operational Status Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {STATUS_TABS.map((tab) => {
          const active = operationalStatus === tab.id;
          const count = data?.counts?.[tab.id];
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setOperationalStatus(tab.id);
                setPage(1);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                active
                  ? "bg-[#102A43] text-white border-[#102A43]"
                  : "bg-white text-[#334155] border-[#E2E8F0] hover:bg-[#F8FAFC]"
              }`}
            >
              <span>{tab.label}</span>
              {typeof count === "number" && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] tabular-nums ${
                    active
                      ? "bg-white/20 text-white"
                      : "bg-[#F1F5F9] text-[#475569]"
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Search & Filter Bar */}
      <AdminCard className="p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, phone, email or destination"
              aria-label="Search enquiries"
              className="w-full h-10 pl-10 pr-3 rounded-xl border border-[#E2E8F0] bg-white text-sm text-[#102A43] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by source"
              value={source}
              onChange={(e) => {
                setSource(e.target.value as UnifiedEnquirySourceFilter);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#102A43]"
            >
              <option value="all">All Sources</option>
              {(perms?.canLeads ?? true) && (
                <>
                  <option value="quick_enquiry">Quick Enquiry</option>
                  <option value="ai_planner">AI Trip Planner</option>
                  <option value="trip_planner">Trip Planning Form</option>
                  <option value="legacy">Other / Legacy Enquiry</option>
                </>
              )}
              {(perms?.canLocalTours ?? true) && (
                <>
                  <option value="local_tour_fixed">Local Tour (Fixed)</option>
                  <option value="local_tour_custom">Local Tour (Custom)</option>
                </>
              )}
            </select>

            <select
              aria-label="Sort enquiries"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as "newest" | "oldest" | "travel_date");
                setPage(1);
              }}
              className="h-10 rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#102A43]"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="travel_date">Travel Date</option>
            </select>

            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              aria-expanded={filtersOpen}
              className={`h-10 px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                filtersOpen
                  ? "bg-[#FFF8DD] border-[#FFC928] text-[#102A43]"
                  : "bg-white border-[#E2E8F0] text-[#102A43] hover:bg-[#F8FAFC]"
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Filters
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="h-10 px-3 rounded-xl text-xs font-semibold text-[#64748B] hover:text-[#102A43] inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                Clear Filters
              </button>
            )}
          </div>
        </div>

        {filtersOpen && (
          <div className="pt-3 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                Received From
              </label>
              <input
                type="date"
                value={createdFrom}
                onChange={(e) => {
                  setCreatedFrom(e.target.value);
                  setPage(1);
                }}
                className="w-full h-9 rounded-xl border border-[#E2E8F0] px-2.5 text-xs text-[#102A43]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                Received To
              </label>
              <input
                type="date"
                value={createdTo}
                onChange={(e) => {
                  setCreatedTo(e.target.value);
                  setPage(1);
                }}
                className="w-full h-9 rounded-xl border border-[#E2E8F0] px-2.5 text-xs text-[#102A43]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                Travel Date From
              </label>
              <input
                type="date"
                value={travelFrom}
                onChange={(e) => {
                  setTravelFrom(e.target.value);
                  setPage(1);
                }}
                className="w-full h-9 rounded-xl border border-[#E2E8F0] px-2.5 text-xs text-[#102A43]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                Travel Date To
              </label>
              <input
                type="date"
                value={travelTo}
                onChange={(e) => {
                  setTravelTo(e.target.value);
                  setPage(1);
                }}
                className="w-full h-9 rounded-xl border border-[#E2E8F0] px-2.5 text-xs text-[#102A43]"
              />
            </div>
            {(perms?.canLocalTours ?? true) && (
              <div>
                <label className="block text-[11px] font-semibold text-[#64748B] mb-1">
                  Notification Status
                </label>
                <select
                  value={notificationStatus}
                  onChange={(e) => {
                    setNotificationStatus(
                      e.target.value as "all" | "pending" | "sent" | "failed",
                    );
                    setPage(1);
                  }}
                  className="w-full h-9 rounded-xl border border-[#E2E8F0] px-2.5 text-xs text-[#102A43]"
                >
                  <option value="all">All Notifications</option>
                  <option value="sent">Sent</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                </select>
              </div>
            )}
          </div>
        )}
      </AdminCard>

      {/* Error State (Sanitized) */}
      {listQuery.isError && (
        <AdminErrorState
          title="Unable to load enquiries"
          message="Please try again. If the problem continues, contact the administrator."
          onRetry={() => listQuery.refetch()}
        />
      )}

      {/* Results Card */}
      <AdminCard className="overflow-hidden">
        {listQuery.isLoading ? (
          <div className="p-5">
            <AdminLoadingSkeleton rows={6} />
          </div>
        ) : !data || data.items.length === 0 ? (
          <AdminEmptyState
            icon={<Inbox className="w-5 h-5" />}
            title="No matching enquiries"
            description="Try adjusting your search or filter criteria."
            action={
              hasActiveFilters ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="px-4 py-2 rounded-xl bg-[#FFC928] text-xs font-bold text-[#102A43]"
                >
                  Clear Filters
                </button>
              ) : undefined
            }
          />
        ) : (
          <>
            {/* Desktop CRM Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Destination</th>
                    <th className="py-3 px-4">Source</th>
                    <th className="py-3 px-4">Travel Date</th>
                    <th className="py-3 px-4">Travellers</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Received</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {data.items.map((item) => (
                    <tr
                      key={item.uniqueKey}
                      tabIndex={0}
                      onClick={() => openEnquiry(item)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          openEnquiry(item);
                        }
                      }}
                      className="hover:bg-[#F8FAFC] cursor-pointer focus-visible:outline-none focus-visible:bg-[#FFF8DD]/50 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-[#102A43]">
                          {item.customerName}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {item.enquiryReference}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-[#334155] max-w-[220px] truncate">
                        {item.destinationSummary}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <AdminStatusBadge
                          label={item.sourceLabel}
                          tone={getSourceBadgeTone(item.source)}
                        />
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#475569] whitespace-nowrap">
                        {formatEnquiryDateRange(
                          item.travelStartDate,
                          item.travelEndDate,
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#475569] tabular-nums whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-[#64748B]" />
                          {item.travellerCount}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <AdminStatusBadge
                          label={getDisplayStatusLabel(item.originalStatus)}
                          tone={getStatusBadgeTone(item.originalStatus)}
                        />
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#64748B] whitespace-nowrap">
                        {formatEnquiryDate(item.createdAt.slice(0, 10))}
                      </td>
                      <td
                        className="py-3.5 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => openEnquiry(item)}
                          className="px-3 py-1.5 rounded-lg bg-white border border-[#E2E8F0] hover:bg-[#FFF8DD] hover:border-[#FFC928] text-xs font-semibold text-[#102A43]"
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Compact Cards */}
            <div className="md:hidden divide-y divide-[#E2E8F0]">
              {data.items.map((item) => (
                <div key={item.uniqueKey} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[#102A43] truncate">
                        {item.customerName}
                      </p>
                      <p className="text-xs text-[#475569] truncate">
                        {item.destinationSummary}
                      </p>
                    </div>
                    <AdminStatusBadge
                      label={getDisplayStatusLabel(item.originalStatus)}
                      tone={getStatusBadgeTone(item.originalStatus)}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <AdminStatusBadge
                        label={item.sourceLabel}
                        tone={getSourceBadgeTone(item.source)}
                      />
                      <span className="text-xs text-[#64748B] whitespace-nowrap">
                        {formatEnquiryDateRange(
                          item.travelStartDate,
                          item.travelEndDate,
                        )}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openEnquiry(item)}
                      className="px-3 py-1.5 rounded-lg bg-[#FFC928] text-xs font-bold text-[#102A43]"
                    >
                      Open
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination Footer */}
            <div className="px-4 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 text-xs text-[#475569]">
              <div className="flex items-center gap-2">
                <span>
                  Showing{" "}
                  <strong className="text-[#102A43]">
                    {(data.page - 1) * data.pageSize + 1}
                  </strong>
                  –
                  <strong className="text-[#102A43]">
                    {Math.min(data.page * data.pageSize, data.totalCount)}
                  </strong>{" "}
                  of{" "}
                  <strong className="text-[#102A43]">{data.totalCount}</strong>{" "}
                  enquiries
                </span>
                <select
                  aria-label="Page size"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value) as 10 | 20 | 50);
                    setPage(1);
                  }}
                  className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2 text-xs font-semibold text-[#102A43]"
                >
                  <option value={10}>10 / page</option>
                  <option value={20}>20 / page</option>
                  <option value={50}>50 / page</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={data.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] disabled:opacity-40 inline-flex items-center gap-1 font-semibold text-[#102A43]"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Previous
                </button>
                <span className="px-2 font-semibold text-[#102A43]">
                  Page {data.page} of {data.totalPages}
                </span>
                <button
                  type="button"
                  disabled={data.page >= data.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(data.totalPages, p + 1))
                  }
                  className="h-8 px-2.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F1F5F9] disabled:opacity-40 inline-flex items-center gap-1 font-semibold text-[#102A43]"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}
      </AdminCard>

      <EnquiryDetailsDrawer
        open={selectedItem !== null}
        recordType={selectedItem?.recordType ?? null}
        recordId={selectedItem?.recordId ?? null}
        canTripPlanning={Boolean(perms?.canTripPlanning)}
        onClose={() => setSelectedItem(null)}
        onMutated={() => {
          listQuery.refetch();
          utils.admin.getDashboardSummary.invalidate();
        }}
      />
    </div>
  );
}
