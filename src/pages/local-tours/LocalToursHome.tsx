import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import {
  ArrowRight,
  Car,
  Compass,
  MapPin,
  Route,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/sections/Footer";
import FloatingWhatsAppButton from "@/components/customer/FloatingWhatsAppButton";
import {
  CustomerContainer,
  EmptyStateCard,
  ErrorStateCard,
  LoadingSkeletonGrid,
  PageHeader,
} from "@/components/customer/DesignPrimitives";
import { FadeContent } from "@/components/customer/ReactBitsPrimitives";
import { trpc } from "@/providers/trpc";
import { usePageMeta } from "@/lib/usePageMeta";
import SafeTourImage from "./SafeTourImage";
import {
  groupLocalToursByDestination,
  type DestinationGroup,
} from "./destination-grouping";

const FILTER_CATEGORIES = [
  "All Destinations",
  "One-Day Trips",
  "Multi-Day Trips",
  "Hill Stations",
  "Religious Tours",
  "Heritage",
  "Sightseeing",
] as const;

export default function LocalToursHome() {
  usePageMeta({
    title: "Local Sightseeing Tours from Pune | Royal Pravas",
    description:
      "Explore private local tours from Pune to Mumbai, Mahabaleshwar, Shirdi, Ajanta-Ellora, Nashik, Bhimashankar, and Pune Darshan.",
  });
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState(
    () => searchParams.get("search") ?? "",
  );
  const [debouncedSearch, setDebouncedSearch] = useState(
    () => searchParams.get("search")?.trim() ?? "",
  );
  const [selectedCategory, setSelectedCategory] =
    useState<string>("All Destinations");
  const [selectedDepartureCity, setSelectedDepartureCity] = useState("");
  const [choiceGroup, setChoiceGroup] = useState<DestinationGroup | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!choiceGroup) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setChoiceGroup(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [choiceGroup]);

  const { data: departureCities } =
    trpc.localTour.listDepartureCities.useQuery();

  const {
    data: packagePage,
    isLoading,
    isError,
    error,
    refetch,
  } = trpc.localTour.list.useQuery({
    page: 1,
    limit: 50,
    packageType: "all",
  });

  const allGroups = useMemo(
    () => groupLocalToursByDestination(packagePage?.items ?? []),
    [packagePage?.items],
  );

  // Only show categories supported by actual inventory
  const availableCategories = useMemo(() => {
    const present = new Set<string>(["All Destinations"]);
    for (const g of allGroups) {
      for (const c of g.categories) present.add(c);
    }
    return FILTER_CATEGORIES.filter((c) => present.has(c));
  }, [allGroups]);

  const filteredGroups = useMemo(() => {
    const q = debouncedSearch.toLowerCase();
    return allGroups.filter((g) => {
      if (
        selectedDepartureCity &&
        g.departureCity.toLowerCase() !== selectedDepartureCity.toLowerCase()
      ) {
        return false;
      }
      if (
        selectedCategory !== "All Destinations" &&
        !g.categories.includes(selectedCategory)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        g.title.toLowerCase().includes(q) ||
        g.destination.toLowerCase().includes(q) ||
        g.departureCity.toLowerCase().includes(q) ||
        g.representativeHighlights.some((h) => h.toLowerCase().includes(q)) ||
        (g.fixedVariant?.title.toLowerCase().includes(q) ?? false) ||
        (g.customVariant?.title.toLowerCase().includes(q) ?? false)
      );
    });
  }, [allGroups, debouncedSearch, selectedCategory, selectedDepartureCity]);

  const handleOpenDestination = (group: DestinationGroup) => {
    if (group.fixedVariant && group.customVariant) {
      setChoiceGroup(group);
      return;
    }
    if (group.customVariant) {
      navigate(`/local-tours/${group.customVariant.slug}/configure`);
      return;
    }
    if (group.fixedVariant) {
      navigate(`/local-tours/${group.fixedVariant.slug}`);
    }
  };

  const handleClearFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setSelectedCategory("All Destinations");
    setSelectedDepartureCity("");
  };

  const hasMultipleDepartureCities = (departureCities?.length ?? 0) > 1;

  return (
    <div className="rp-customer min-h-screen flex flex-col bg-white text-[#334155]">
      <Navigation />

      <main id="main-content" className="flex-1">
        <PageHeader
          title="Explore Local Tours from Pune"
          subtitle="Discover beautiful destinations with private vehicles and itineraries designed around you."
          breadcrumbs={[{ label: "Home", to: "/" }, { label: "Local Tours" }]}
        />

        {/* Search & Filter Controls */}
        <section className="py-6 border-b border-[#E2E8F0] bg-white">
          <CustomerContainer className="space-y-4">
            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  aria-label="Search local tour destinations"
                  data-testid="local-tours-search-input"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Where would you like to go?"
                  className="w-full min-h-[48px] rounded-xl border border-[#CBD5E1] bg-white pl-10 pr-10 py-2.5 text-base text-[#102A43] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#102A43]"
                />
                {searchInput && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => {
                      setSearchInput("");
                      setDebouncedSearch("");
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#102A43]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {hasMultipleDepartureCities && departureCities && (
                <select
                  aria-label="Filter by departure city"
                  value={selectedDepartureCity}
                  onChange={(e) => setSelectedDepartureCity(e.target.value)}
                  className="min-h-[48px] rounded-xl border border-[#CBD5E1] bg-white px-4 py-2.5 text-sm font-semibold text-[#102A43]"
                >
                  <option value="">All Departure Cities</option>
                  {departureCities.map((city) => (
                    <option key={city} value={city}>
                      From {city}
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* Category Chips (horizontally scrollable on mobile) */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {availableCategories.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    data-testid={`local-tours-filter-${cat.toLowerCase().replace(/\s+/g, "-")}`}
                    onClick={() => setSelectedCategory(cat)}
                    className={`shrink-0 min-h-[40px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold border transition-colors ${
                      active
                        ? "bg-[#FFC928] text-[#102A43] border-[#FFC928]"
                        : "bg-[#F3F8FC] text-[#334155] border-[#E2E8F0] hover:border-[#CBD5E1] hover:text-[#102A43]"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}

              {(debouncedSearch ||
                selectedCategory !== "All Destinations" ||
                selectedDepartureCity) && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="shrink-0 min-h-[40px] px-3 py-1.5 text-xs font-semibold text-[#102A43] underline underline-offset-2"
                >
                  Clear filters
                </button>
              )}
            </div>

            {!isLoading && !isError && (
              <p
                data-testid="local-tours-results-count"
                className="text-xs font-medium text-[#64748B]"
              >
                Showing {filteredGroups.length} destination
                {filteredGroups.length === 1 ? "" : "s"}
              </p>
            )}
          </CustomerContainer>
        </section>

        {/* Destination Cards Grid */}
        <section id="local-tour-catalogue" className="py-10 md:py-14 bg-[#F3F8FC]">
          <CustomerContainer>
            {isLoading ? (
              <LoadingSkeletonGrid count={6} />
            ) : isError ? (
              <ErrorStateCard
                message={
                  error?.message ||
                  "Unable to load local tour destinations right now."
                }
                onRetry={() => void refetch()}
              />
            ) : filteredGroups.length === 0 ? (
              <EmptyStateCard
                title="No matching destinations found"
                description="Try clearing your filters or searching for another nearby destination."
                action={
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] text-sm font-semibold"
                  >
                    Show All Destinations
                  </button>
                }
              />
            ) : (
              <FadeContent>
                <div
                  data-testid="local-tours-destination-grid"
                  className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
                >
                  {filteredGroups.map((group) => (
                    <article
                      key={group.groupId}
                      data-testid={`destination-card-${group.key}`}
                      className="group flex flex-col overflow-hidden rounded-[20px] border border-[#E2E8F0] bg-white shadow-sm hover:shadow-md hover:-translate-y-1 transition-all duration-200"
                    >
                      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#E2E8F0]">
                        <SafeTourImage
                          src={group.heroImage}
                          alt={`${group.title} — private local tour from ${group.departureCity}`}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                        />
                        {group.customVariant && (
                          <span className="absolute top-3 right-3 rounded-full bg-white/95 px-3 py-1 text-[11px] font-semibold text-[#102A43] shadow-sm">
                            {group.fixedVariant
                              ? "Planned & Custom"
                              : "Flexible Itinerary"}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                        <div className="space-y-2">
                          <h2 className="rp-heading text-xl font-bold text-[#102A43]">
                            {group.title}
                          </h2>
                          <p className="text-xs font-medium text-[#475569] flex items-center gap-1.5">
                            <Car className="w-3.5 h-3.5 text-[#102A43]" />
                            From {group.departureCity} • Private Vehicle
                          </p>
                          {group.attractionCount > 0 && (
                            <p className="text-xs font-semibold text-[#102A43] flex items-center gap-1.5">
                              <Compass className="w-3.5 h-3.5 text-[#047857]" />
                              {group.attractionCount} attractions available
                            </p>
                          )}
                          {group.representativeHighlights.length > 0 && (
                            <p className="text-xs text-[#64748B] line-clamp-1 pt-0.5">
                              {group.representativeHighlights.join(" • ")}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          data-testid={`explore-destination-${group.key}`}
                          onClick={() => handleOpenDestination(group)}
                          className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] px-4 py-2.5 text-sm font-semibold text-[#102A43] transition-colors"
                        >
                          <span>Explore {group.title}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              </FadeContent>
            )}
          </CustomerContainer>
        </section>
      </main>

      {/* Destination Experience Choice Modal (Ready-Made vs Customize My Tour) */}
      {choiceGroup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="destination-choice-title"
          data-testid="destination-choice-modal"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#071D33]/65 backdrop-blur-sm p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setChoiceGroup(null);
          }}
        >
          <div className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-3xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto">
            <div className="relative h-40 sm:h-48 w-full overflow-hidden bg-[#102A43]">
              <SafeTourImage
                src={choiceGroup.heroImage}
                alt={choiceGroup.title}
                className="h-full w-full object-cover opacity-85"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#071D33]/85 via-[#071D33]/35 to-transparent" />
              <button
                type="button"
                aria-label="Close destination options"
                onClick={() => setChoiceGroup(null)}
                className="absolute top-3 right-3 min-w-[44px] min-h-[44px] rounded-full bg-white/90 text-[#102A43] inline-flex items-center justify-center shadow"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="absolute bottom-4 left-5 right-5">
                <p className="text-xs font-semibold text-[#FFC928] flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5" />
                  From {choiceGroup.departureCity} • Private Vehicle
                </p>
                <h2
                  id="destination-choice-title"
                  className="rp-heading text-xl sm:text-2xl font-bold text-white mt-0.5"
                >
                  How would you like to explore {choiceGroup.title}?
                </h2>
              </div>
            </div>

            <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {choiceGroup.fixedVariant && (
                <div className="rounded-2xl border border-[#E2E8F0] bg-[#F3F8FC]/60 p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="w-10 h-10 rounded-xl bg-white border border-[#E2E8F0] flex items-center justify-center">
                      <Route className="w-5 h-5 text-[#102A43]" />
                    </div>
                    <h3 className="rp-heading text-lg font-bold text-[#102A43]">
                      Ready-Made Tour
                    </h3>
                    <p className="text-sm text-[#475569]">
                      Follow our planned sightseeing itinerary and enjoy a
                      hassle-free journey.
                    </p>
                    <ul className="space-y-1.5 text-xs text-[#334155] pt-1">
                      <li>• Pre-planned sightseeing</li>
                      <li>• Defined tour duration</li>
                      <li>• Available vehicle options</li>
                    </ul>
                  </div>
                  <Link
                    to={`/local-tours/${choiceGroup.fixedVariant.slug}`}
                    data-testid="choice-ready-made"
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#102A43] bg-white hover:bg-[#F3F8FC] text-[#102A43] font-semibold text-sm transition-colors"
                  >
                    View Planned Tour
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              )}

              {choiceGroup.customVariant && (
                <div className="rounded-2xl border-2 border-[#FFC928] bg-[#FFF8DD]/40 p-5 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <div className="w-10 h-10 rounded-xl bg-[#FFC928] flex items-center justify-center">
                      <Sparkles className="w-5 h-5 text-[#102A43]" />
                    </div>
                    <h3 className="rp-heading text-lg font-bold text-[#102A43]">
                      Customize My Tour
                    </h3>
                    <p className="text-sm text-[#475569]">
                      Choose your favourite places and create a journey that
                      suits your schedule.
                    </p>
                    <ul className="space-y-1.5 text-xs text-[#334155] pt-1">
                      <li>• Choose your own attractions</li>
                      <li>• Select your pickup location</li>
                      <li>• Receive a personalised itinerary</li>
                    </ul>
                  </div>
                  <Link
                    to={`/local-tours/${choiceGroup.customVariant.slug}/configure`}
                    data-testid="choice-customize"
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-semibold text-sm transition-colors"
                  >
                    Build My Tour
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <Footer />
      <FloatingWhatsAppButton />
    </div>
  );
}
