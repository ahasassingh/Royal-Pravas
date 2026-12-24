import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
  ArrowRight,
  BedDouble,
  Calendar,
  Car,
  ChevronRight,
  Clock,
  Compass,
  Filter,
  MapPin,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Utensils,
  X,
} from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/sections/Footer";
import FloatingWhatsAppButton from "@/components/customer/FloatingWhatsAppButton";
import QuickEnquiryModal from "@/components/customer/QuickEnquiryModal";
import {
  CustomerContainer,
  EmptyStateCard,
  LoadingSkeletonGrid,
} from "@/components/customer/DesignPrimitives";
import { trpc } from "@/providers/trpc";
import { usePageMeta } from "@/lib/usePageMeta";

type SortOption =
  | "recommended"
  | "price_asc"
  | "price_desc"
  | "duration_asc"
  | "departure_asc";

type DurationFilter = "all" | "1_3" | "4_6" | "7_9" | "10_plus";
type BudgetFilter = "all" | "under_15k" | "15k_30k" | "30k_50k" | "above_50k";

const FALLBACK_PACKAGE_IMAGE = "/images/kerala.jpg";

function parseDurationDays(durationStr: string | null | undefined): number {
  if (!durationStr) return 0;
  const match = durationStr.match(/(\d+)\s*day/i) || durationStr.match(/(\d+)/);
  return match ? Number.parseInt(match[1], 10) || 0 : 0;
}

function parsePriceAmount(priceStr: string | null | undefined): number | null {
  if (!priceStr) return null;
  const num = Number.parseFloat(priceStr);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function formatDepartureMonth(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
}

function formatDepartureFull(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function extractInclusionBadges(
  inclusions: string[] | null | undefined,
): Array<{ key: string; label: string; icon: "hotel" | "transport" | "sightseeing" | "meals" }> {
  if (!Array.isArray(inclusions) || inclusions.length === 0) return [];
  const joined = inclusions.join(" ").toLowerCase();
  const badges: Array<{
    key: string;
    label: string;
    icon: "hotel" | "transport" | "sightseeing" | "meals";
  }> = [];

  if (/\b(hotel|stay|resort|accommodation|room)\b/.test(joined)) {
    badges.push({ key: "hotel", label: "Hotel", icon: "hotel" });
  }
  if (/\b(transport|cab|car|vehicle|transfer|bus|coach|flight|train)\b/.test(joined)) {
    badges.push({ key: "transport", label: "Transport", icon: "transport" });
  }
  if (/\b(sightseeing|tour|excursion|entry|darshan|guide)\b/.test(joined)) {
    badges.push({ key: "sightseeing", label: "Sightseeing", icon: "sightseeing" });
  }
  if (/\b(meal|breakfast|dinner|lunch|food|mapai|cpai)\b/.test(joined)) {
    badges.push({ key: "meals", label: "Meals", icon: "meals" });
  }
  return badges;
}

function extractHighlights(
  itinerary: Array<Record<string, unknown>> | null | undefined,
  description: string | null | undefined,
): string {
  if (Array.isArray(itinerary) && itinerary.length > 0) {
    const titles = itinerary
      .map((d) => (typeof d.title === "string" ? d.title.trim() : ""))
      .filter(Boolean)
      .slice(0, 3);
    if (titles.length > 0) return titles.join(" • ");
  }
  return (description || "").trim();
}

export default function Packages() {
  usePageMeta({
    title: "Holiday Packages | Royal Pravas",
    description:
      "Discover curated holiday packages across India with transparent itineraries, inclusions, and personalised quotations from Royal Pravas.",
  });
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [quickEnquiryOpen, setQuickEnquiryOpen] = useState(false);
  const [quickEnquiryDest, setQuickEnquiryDest] = useState<string | undefined>(
    undefined,
  );

  const searchQuery = searchParams.get("q") ?? "";
  const durationFilter = (searchParams.get("duration") as DurationFilter) || "all";
  const budgetFilter = (searchParams.get("budget") as BudgetFilter) || "all";
  const monthFilter = searchParams.get("month") || "all";
  const sortBy = (searchParams.get("sort") as SortOption) || "recommended";

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === "all" || value === "recommended") {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const clearAllFilters = () => {
    setSearchParams({}, { replace: true });
  };

  const {
    data: upcomingPackages,
    isLoading: upcomingLoading,
    isError: upcomingError,
    refetch: refetchUpcoming,
  } = trpc.package.listUpcoming.useQuery();

  const { data: allActivePackages } = trpc.package.list.useQuery();

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const pkg of upcomingPackages ?? []) {
      const m = formatDepartureMonth(pkg.departureDate);
      if (m) set.add(m);
    }
    return Array.from(set);
  }, [upcomingPackages]);

  const hasValidPrices = useMemo(
    () => (upcomingPackages ?? []).some((p) => parsePriceAmount(p.price) !== null),
    [upcomingPackages],
  );

  const filteredUpcoming = useMemo(() => {
    const list = [...(upcomingPackages ?? [])];
    const q = searchQuery.trim().toLowerCase();

    const filtered = list.filter((pkg) => {
      if (q) {
        const itineraryText = Array.isArray(pkg.itinerary)
          ? pkg.itinerary
              .map((d) => `${String(d.title ?? "")} ${String(d.description ?? "")}`)
              .join(" ")
          : "";
        const haystack =
          `${pkg.title} ${pkg.destination} ${pkg.description ?? ""} ${itineraryText}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      if (durationFilter !== "all") {
        const days = parseDurationDays(pkg.duration);
        if (durationFilter === "1_3" && (days < 1 || days > 3)) return false;
        if (durationFilter === "4_6" && (days < 4 || days > 6)) return false;
        if (durationFilter === "7_9" && (days < 7 || days > 9)) return false;
        if (durationFilter === "10_plus" && days < 10) return false;
      }

      if (budgetFilter !== "all") {
        const price = parsePriceAmount(pkg.price);
        if (price === null) return false;
        if (budgetFilter === "under_15k" && price >= 15000) return false;
        if (budgetFilter === "15k_30k" && (price < 15000 || price > 30000))
          return false;
        if (budgetFilter === "30k_50k" && (price <= 30000 || price > 50000))
          return false;
        if (budgetFilter === "above_50k" && price <= 50000) return false;
      }

      if (monthFilter !== "all") {
        if (formatDepartureMonth(pkg.departureDate) !== monthFilter) {
          return false;
        }
      }

      return true;
    });

    filtered.sort((a, b) => {
      if (sortBy === "price_asc") {
        return (
          (parsePriceAmount(a.price) ?? Number.MAX_SAFE_INTEGER) -
          (parsePriceAmount(b.price) ?? Number.MAX_SAFE_INTEGER)
        );
      }
      if (sortBy === "price_desc") {
        return (
          (parsePriceAmount(b.price) ?? -1) - (parsePriceAmount(a.price) ?? -1)
        );
      }
      if (sortBy === "duration_asc") {
        return parseDurationDays(a.duration) - parseDurationDays(b.duration);
      }
      if (sortBy === "departure_asc") {
        return (
          new Date(a.departureDate).getTime() -
          new Date(b.departureDate).getTime()
        );
      }
      return 0;
    });

    return filtered;
  }, [
    upcomingPackages,
    searchQuery,
    durationFilter,
    budgetFilter,
    monthFilter,
    sortBy,
  ]);

  // Active packages whose scheduled departure date has already passed -> enquiry-only inspiration
  const futureDateInspiration = useMemo(() => {
    const upcomingIds = new Set((upcomingPackages ?? []).map((p) => p.id));
    return (allActivePackages ?? []).filter(
      (p) => p.isDepartureExpired && !upcomingIds.has(p.id),
    );
  }, [allActivePackages, upcomingPackages]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
      durationFilter !== "all" ||
      budgetFilter !== "all" ||
      monthFilter !== "all" ||
      sortBy !== "recommended",
  );

  return (
    <div className="rp-customer min-h-screen flex flex-col bg-[#F3F8FC]">
      <Navigation />

      <main id="main-content" className="flex-1 pt-24 pb-20">
        {/* Compact Page Introduction */}
        <section className="bg-white border-b border-[#E2E8F0] py-8 sm:py-10">
          <CustomerContainer>
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-xs text-[#475569] mb-3"
            >
              <Link to="/" className="hover:text-[#102A43] hover:underline">
                Home
              </Link>
              <ChevronRight className="w-3.5 h-3.5" />
              <span className="font-semibold text-[#102A43]">
                Holiday Packages
              </span>
            </nav>

            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-2xl">
                <h1 className="rp-heading font-bold text-3xl sm:text-4xl text-[#102A43]">
                  Discover Your Next Holiday
                </h1>
                <p className="text-sm sm:text-base text-[#475569] mt-2">
                  Explore handpicked destinations, unforgettable experiences and
                  thoughtfully planned journeys.
                </p>
              </div>

              <div className="w-full lg:w-96">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => updateParam("q", e.target.value)}
                    placeholder="Search destinations or holiday packages"
                    aria-label="Search destinations or holiday packages"
                    className="w-full min-h-[46px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl pl-10 pr-4 py-2.5 text-sm text-[#102A43] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#FFC928] focus:bg-white"
                  />
                </div>
              </div>
            </div>
          </CustomerContainer>
        </section>

        <CustomerContainer className="pt-8 space-y-8">
          {/* Compact Filter & Sort Bar (only shown when upcoming inventory exists) */}
          {(upcomingPackages?.length ?? 0) > 0 && (
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 shadow-sm space-y-3">
              {/* Desktop horizontal filter bar */}
              <div className="hidden md:flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    aria-label="Filter by duration"
                    value={durationFilter}
                    onChange={(e) => updateParam("duration", e.target.value)}
                    className="min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2 text-xs font-semibold text-[#102A43]"
                  >
                    <option value="all">All Durations</option>
                    <option value="1_3">Up to 3 days</option>
                    <option value="4_6">4–6 days</option>
                    <option value="7_9">7–9 days</option>
                    <option value="10_plus">10+ days</option>
                  </select>

                  {hasValidPrices && (
                    <select
                      aria-label="Filter by budget per person"
                      value={budgetFilter}
                      onChange={(e) => updateParam("budget", e.target.value)}
                      className="min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2 text-xs font-semibold text-[#102A43]"
                    >
                      <option value="all">Any Budget</option>
                      <option value="under_15k">Under ₹15,000</option>
                      <option value="15k_30k">₹15,000–₹30,000</option>
                      <option value="30k_50k">₹30,000–₹50,000</option>
                      <option value="above_50k">Above ₹50,000</option>
                    </select>
                  )}

                  {availableMonths.length > 0 && (
                    <select
                      aria-label="Filter by departure month"
                      value={monthFilter}
                      onChange={(e) => updateParam("month", e.target.value)}
                      className="min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2 text-xs font-semibold text-[#102A43]"
                    >
                      <option value="all">All Departure Months</option>
                      {availableMonths.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-xs font-medium text-[#475569]">
                    {filteredUpcoming.length} package
                    {filteredUpcoming.length === 1 ? "" : "s"}
                  </span>
                  <select
                    aria-label="Sort packages"
                    value={sortBy}
                    onChange={(e) => updateParam("sort", e.target.value)}
                    className="min-h-[40px] bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2 text-xs font-semibold text-[#102A43]"
                  >
                    <option value="recommended">Sort: Recommended</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                    <option value="duration_asc">
                      Duration: Shortest First
                    </option>
                    <option value="departure_asc">Upcoming Departure</option>
                  </select>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="text-xs font-semibold text-rose-700 hover:underline"
                    >
                      Clear All
                    </button>
                  )}
                </div>
              </div>

              {/* Mobile filter + sort trigger row */}
              <div className="flex md:hidden items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-semibold text-[#102A43]"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  Filters
                </button>
                <span className="text-xs text-[#475569]">
                  {filteredUpcoming.length} found
                </span>
                <select
                  aria-label="Sort packages mobile"
                  value={sortBy}
                  onChange={(e) => updateParam("sort", e.target.value)}
                  className="bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-2.5 py-2 text-xs font-semibold text-[#102A43]"
                >
                  <option value="recommended">Recommended</option>
                  <option value="price_asc">Price: Low–High</option>
                  <option value="price_desc">Price: High–Low</option>
                  <option value="duration_asc">Shortest</option>
                  <option value="departure_asc">Soonest</option>
                </select>
              </div>
            </div>
          )}

          {/* Error State */}
          {upcomingError && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center space-y-3">
              <p className="text-sm font-semibold text-rose-900">
                Unable to load holiday packages right now.
              </p>
              <button
                type="button"
                onClick={() => refetchUpcoming()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] text-[#102A43] text-xs font-bold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Try Again
              </button>
            </div>
          )}

          {/* Loading State */}
          {upcomingLoading && <LoadingSkeletonGrid count={3} />}

          {/* Primary Upcoming Inventory */}
          {!upcomingLoading &&
            !upcomingError &&
            (upcomingPackages?.length ?? 0) === 0 && (
              <div className="bg-white border border-[#E2E8F0] rounded-3xl p-8 sm:p-12 text-center max-w-2xl mx-auto shadow-sm space-y-5">
                <div className="w-14 h-14 rounded-2xl bg-[#FFF8DD] border border-[#FFC928]/50 flex items-center justify-center mx-auto text-[#102A43]">
                  <Calendar className="w-7 h-7" />
                </div>
                <h2 className="rp-heading font-bold text-2xl sm:text-3xl text-[#102A43]">
                  Planning Your Next Holiday?
                </h2>
                <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
                  Our upcoming departure schedule is being updated. Tell us
                  where you&apos;d like to travel and we&apos;ll help you plan
                  your preferred dates.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setQuickEnquiryDest(undefined);
                      setQuickEnquiryOpen(true);
                    }}
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold text-sm transition-colors"
                  >
                    Request a Personalised Holiday
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <Link
                    to="/local-tours"
                    className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#102A43] font-semibold text-sm transition-colors"
                  >
                    Explore Local Tours
                  </Link>
                </div>
              </div>
            )}

          {!upcomingLoading &&
            !upcomingError &&
            (upcomingPackages?.length ?? 0) > 0 &&
            filteredUpcoming.length === 0 && (
              <EmptyStateCard
                title="No Matching Holiday Packages"
                description="Try adjusting your search or filter criteria to see more holiday options."
                action={
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="px-5 py-2.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] text-xs font-bold"
                  >
                    Clear All Filters
                  </button>
                }
              />
            )}

          {!upcomingLoading &&
            !upcomingError &&
            filteredUpcoming.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredUpcoming.map((pkg) => {
                  const price = parsePriceAmount(pkg.price);
                  const highlights = extractHighlights(
                    pkg.itinerary,
                    pkg.description,
                  );
                  const inclusions = extractInclusionBadges(pkg.inclusions);
                  const departureLabel = formatDepartureFull(pkg.departureDate);

                  return (
                    <article
                      key={pkg.id}
                      className="group bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
                    >
                      <div>
                        <Link
                          to={`/packages/${pkg.id}`}
                          className="block relative aspect-[16/10] overflow-hidden bg-[#E2E8F0]"
                        >
                          <img
                            src={pkg.heroImage || FALLBACK_PACKAGE_IMAGE}
                            alt={pkg.title}
                            loading="lazy"
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src =
                                FALLBACK_PACKAGE_IMAGE;
                            }}
                            className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500"
                          />
                          <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 text-[#102A43] text-[11px] font-bold shadow-sm">
                            {pkg.duration}
                          </div>
                        </Link>

                        <div className="p-5 space-y-3">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#475569]">
                            <MapPin className="w-3.5 h-3.5 text-[#102A43] shrink-0" />
                            <span className="truncate">{pkg.destination}</span>
                          </div>

                          <h2 className="rp-heading font-bold text-lg text-[#102A43] leading-snug">
                            <Link
                              to={`/packages/${pkg.id}`}
                              className="hover:underline"
                            >
                              {pkg.title}
                            </Link>
                          </h2>

                          {highlights && (
                            <p className="text-xs text-[#475569] line-clamp-2 leading-relaxed">
                              {highlights}
                            </p>
                          )}

                          {inclusions.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {inclusions.map((inc) => (
                                <span
                                  key={inc.key}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#334155] bg-[#F3F8FC] border border-[#E2E8F0] px-2.5 py-1 rounded-full"
                                >
                                  {inc.icon === "hotel" && (
                                    <BedDouble className="w-3 h-3 text-[#102A43]" />
                                  )}
                                  {inc.icon === "transport" && (
                                    <Car className="w-3 h-3 text-[#102A43]" />
                                  )}
                                  {inc.icon === "sightseeing" && (
                                    <Compass className="w-3 h-3 text-[#102A43]" />
                                  )}
                                  {inc.icon === "meals" && (
                                    <Utensils className="w-3 h-3 text-[#102A43]" />
                                  )}
                                  {inc.label}
                                </span>
                              ))}
                            </div>
                          )}

                          {departureLabel && (
                            <p className="text-xs text-[#475569] flex items-center gap-1.5 pt-1">
                              <Clock className="w-3.5 h-3.5 text-[#102A43]" />
                              Next departure:{" "}
                              <strong className="text-[#102A43]">
                                {departureLabel}
                              </strong>
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="px-5 pb-5 pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-3">
                        <div>
                          {price !== null ? (
                            <>
                              <p className="text-[11px] text-[#475569]">
                                Starting from
                              </p>
                              <p className="rp-heading font-bold text-lg text-[#102A43]">
                                ₹{Math.round(price).toLocaleString("en-IN")}
                                <span className="text-xs font-normal text-[#475569]">
                                  {" "}
                                  / person
                                </span>
                              </p>
                            </>
                          ) : (
                            <p className="text-sm font-bold text-[#102A43]">
                              Price on request
                            </p>
                          )}
                        </div>

                        <Link
                          to={`/packages/${pkg.id}`}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] text-xs font-bold transition-colors shrink-0"
                        >
                          View Details
                          <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

          {/* Separated Destination Inspiration for Active Packages Without Upcoming Dates */}
          {!upcomingLoading && futureDateInspiration.length > 0 && (
            <section className="pt-8 border-t border-[#E2E8F0] space-y-5">
              <div>
                <h2 className="rp-heading font-bold text-2xl text-[#102A43]">
                  Destination Inspiration
                </h2>
                <p className="text-sm text-[#475569] mt-1">
                  Popular holiday routes available for custom future dates on
                  request.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {futureDateInspiration.map((pkg) => (
                  <article
                    key={pkg.id}
                    className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-sm flex flex-col justify-between"
                  >
                    <div>
                      <div className="relative aspect-[16/10] overflow-hidden bg-[#E2E8F0]">
                        <img
                          src={pkg.heroImage || FALLBACK_PACKAGE_IMAGE}
                          alt={pkg.title}
                          loading="lazy"
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src =
                              FALLBACK_PACKAGE_IMAGE;
                          }}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/95 text-[#102A43] text-[11px] font-bold shadow-sm">
                          Travel dates on request
                        </span>
                      </div>
                      <div className="p-5 space-y-2">
                        <p className="text-xs font-semibold text-[#475569] flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#102A43]" />
                          {pkg.destination} • {pkg.duration}
                        </p>
                        <h3 className="rp-heading font-bold text-lg text-[#102A43]">
                          {pkg.title}
                        </h3>
                      </div>
                    </div>
                    <div className="px-5 pb-5 pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                      <Link
                        to={`/packages/${pkg.id}`}
                        className="text-xs font-semibold text-[#102A43] hover:underline"
                      >
                        View Itinerary
                      </Link>
                      <button
                        type="button"
                        onClick={() => {
                          setQuickEnquiryDest(pkg.title);
                          setQuickEnquiryOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] text-xs font-bold transition-colors"
                      >
                        Enquire About Future Dates
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}
        </CustomerContainer>
      </main>

      {/* Mobile Bottom-Sheet Filters */}
      {mobileFiltersOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filter holiday packages"
          className="fixed inset-0 z-50 bg-[#102A43]/60 backdrop-blur-sm flex items-end md:hidden"
        >
          <div className="w-full bg-white rounded-t-3xl p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="rp-heading font-bold text-lg text-[#102A43] flex items-center gap-2">
                <Filter className="w-4 h-4" />
                Filter Packages
              </h3>
              <button
                type="button"
                aria-label="Close filters"
                onClick={() => setMobileFiltersOpen(false)}
                className="p-2 rounded-full hover:bg-[#F3F8FC] text-[#475569]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Duration
                </label>
                <select
                  value={durationFilter}
                  onChange={(e) => updateParam("duration", e.target.value)}
                  className="w-full bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2.5 text-[#102A43]"
                >
                  <option value="all">All Durations</option>
                  <option value="1_3">Up to 3 days</option>
                  <option value="4_6">4–6 days</option>
                  <option value="7_9">7–9 days</option>
                  <option value="10_plus">10+ days</option>
                </select>
              </div>

              {hasValidPrices && (
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Budget per person
                  </label>
                  <select
                    value={budgetFilter}
                    onChange={(e) => updateParam("budget", e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2.5 text-[#102A43]"
                  >
                    <option value="all">Any Budget</option>
                    <option value="under_15k">Under ₹15,000</option>
                    <option value="15k_30k">₹15,000–₹30,000</option>
                    <option value="30k_50k">₹30,000–₹50,000</option>
                    <option value="above_50k">Above ₹50,000</option>
                  </select>
                </div>
              )}

              {availableMonths.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Departure Month
                  </label>
                  <select
                    value={monthFilter}
                    onChange={(e) => updateParam("month", e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#CBD5E1] rounded-xl px-3 py-2.5 text-[#102A43]"
                  >
                    <option value="all">All Months</option>
                    {availableMonths.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  clearAllFilters();
                  setMobileFiltersOpen(false);
                }}
                className="flex-1 py-3 rounded-xl border border-[#CBD5E1] text-[#102A43] text-sm font-semibold"
              >
                Clear All
              </button>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="flex-1 py-3 rounded-xl bg-[#FFC928] text-[#102A43] text-sm font-bold"
              >
                Show {filteredUpcoming.length} Results
              </button>
            </div>
          </div>
        </div>
      )}

      <QuickEnquiryModal
        isOpen={quickEnquiryOpen}
        onClose={() => setQuickEnquiryOpen(false)}
        defaultDestination={quickEnquiryDest}
      />
      <Footer />
      <FloatingWhatsAppButton />
    </div>
  );
}
