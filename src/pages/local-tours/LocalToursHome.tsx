import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useQueries } from "@tanstack/react-query";
import {
  MapPin,
  Clock,
  Route,
  Search,
  Car,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Loader2,
  AlertCircle,
  Compass,
  X,
} from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/sections/Footer";
import { trpc } from "@/providers/trpc";
import SafeTourImage from "./SafeTourImage";
import {
  formatDistanceKm,
  formatDuration,
  formatInrFromPaise,
  getStartingVehiclePricePaise,
} from "./utils";

const PAGE_LIMIT = 18;

export default function LocalToursHome() {
  const utils = trpc.useUtils();
  const [departureCity, setDepartureCity] = useState("");
  const [packageType, setPackageType] = useState<
    "all" | "fixed" | "customizable"
  >("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const { data: departureCities, isLoading: citiesLoading } =
    trpc.localTour.listDepartureCities.useQuery();

  const {
    data: packagePage,
    isLoading,
    isError,
    error,
    refetch,
  } = trpc.localTour.list.useQuery({
    page,
    limit: PAGE_LIMIT,
    departureCity: departureCity || undefined,
    search: debouncedSearch || undefined,
    packageType,
  });

  const packages = packagePage?.items ?? [];

  const vehicleQueries = useQueries({
    queries: packages.map((pkg) => ({
      queryKey: ["localTourPublic", "packageVehicles", pkg.id],
      queryFn: () =>
        utils.localTour.getPackageVehicles.fetch({ packageId: pkg.id }),
      staleTime: 60_000,
    })),
  });

  const handleSelectCity = (city: string) => {
    setDepartureCity(city);
    setPage(1);
  };

  const handleClearFilters = () => {
    setDepartureCity("");
    setPackageType("all");
    setSearchInput("");
    setDebouncedSearch("");
    setPage(1);
  };

  const scrollToCatalogue = () => {
    const el = document.getElementById("local-tour-catalogue");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: "#001233" }}
    >
      <Navigation />

      {/* Hero Section */}
      <section className="relative pt-28 pb-16 md:pt-36 md:pb-24 px-6 md:px-12 overflow-hidden">
        <div className="absolute inset-0">
          <SafeTourImage
            src="/images/rajasthan.jpg"
            alt="Royal Pravas private local road trips and heritage tours"
            loading="eager"
            className="w-full h-full object-cover opacity-30"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#001233]/90 via-[#001233]/80 to-[#001233]" />
        </div>

        <div className="relative z-10 max-w-6xl mx-auto text-center space-y-6">
          <div className="inline-flex items-center gap-2 bg-[#FFD60A]/10 border border-[#FFD60A]/25 text-[#FFD60A] px-4 py-1.5 rounded-full text-xs font-mono-display uppercase tracking-widest">
            <Car className="w-3.5 h-3.5" />
            Private Vehicle Tours
          </div>

          <h1
            className="font-display font-bold text-[#F7FFF7] leading-tight"
            style={{ fontSize: "clamp(2.1rem, 4.8vw, 3.9rem)" }}
          >
            Curated Local &amp; Weekend Road Journeys
          </h1>

          <p className="font-body text-[#CED0CE] text-base md:text-lg max-w-2xl mx-auto leading-relaxed">
            Explore handpicked regional getaways, sacred circuits, and scenic
            hill retreats with dedicated private vehicles, transparent route
            allowances, and customisable itineraries.
          </p>

          {/* Search & Departure City Bar */}
          <div className="max-w-3xl mx-auto bg-[#2B2D42]/45 border border-[#F7FFF7]/15 rounded-2xl p-3 md:p-4 shadow-xl">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-4 relative">
                <MapPin className="w-4 h-4 text-[#FFD60A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  aria-label="Departure City"
                  value={departureCity}
                  onChange={(e) => handleSelectCity(e.target.value)}
                  className="w-full bg-[#001233]/85 border border-[#F7FFF7]/15 rounded-xl pl-10 pr-4 py-3 text-sm font-body text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                >
                  <option value="">
                    {citiesLoading
                      ? "Loading cities..."
                      : "All Departure Cities"}
                  </option>
                  {(departureCities ?? []).map((city) => (
                    <option key={city} value={city}>
                      From {city}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-5 relative">
                <Search className="w-4 h-4 text-[#CED0CE]/70 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  aria-label="Search destinations or package names"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Search destination or tour..."
                  className="w-full bg-[#001233]/85 border border-[#F7FFF7]/15 rounded-xl pl-10 pr-9 py-3 text-sm font-body text-[#F7FFF7] placeholder:text-[#CED0CE]/50 focus:outline-none focus:border-[#FFD60A]"
                />
                {searchInput && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setSearchInput("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#CED0CE]/70 hover:text-[#F7FFF7]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="md:col-span-3">
                <button
                  type="button"
                  onClick={scrollToCatalogue}
                  className="w-full h-full min-h-[44px] bg-[#FFD60A] text-[#001233] hover:bg-[#e6c109] font-body font-semibold text-sm rounded-xl px-5 py-3 inline-flex items-center justify-center gap-2 transition-colors"
                >
                  Explore Tours
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Catalogue Section */}
      <main
        id="local-tour-catalogue"
        className="flex-1 px-6 md:px-12 pb-20 pt-4"
      >
        <div className="max-w-6xl mx-auto space-y-8">
          {/* Tour Type + City Filter Chips + Result Meta */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#F7FFF7]/10 pb-5">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", label: "All Tours" },
                  { id: "fixed", label: "Fixed Tours" },
                  { id: "customizable", label: "Customizable Tours" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setPackageType(tab.id);
                    setPage(1);
                  }}
                  className={`px-4 py-1.5 rounded-full text-xs font-body font-semibold transition-colors border ${
                    packageType === tab.id
                      ? "bg-[#FFD60A] text-[#001233] border-[#FFD60A]"
                      : "bg-[#2B2D42]/45 text-[#F7FFF7] border-[#F7FFF7]/15 hover:border-[#FFD60A]/50"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
              <span className="h-4 w-px bg-[#F7FFF7]/15 mx-1 hidden sm:inline-block" />
              <button
                type="button"
                onClick={() => handleSelectCity("")}
                className={`px-4 py-1.5 rounded-full text-xs font-body font-medium transition-colors border ${
                  departureCity === ""
                    ? "bg-[#FFD60A] text-[#001233] border-[#FFD60A]"
                    : "bg-[#2B2D42]/35 text-[#CED0CE] border-[#F7FFF7]/10 hover:border-[#FFD60A]/40 hover:text-[#F7FFF7]"
                }`}
              >
                All Cities
              </button>
              {(departureCities ?? []).map((city) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => handleSelectCity(city)}
                  className={`px-4 py-1.5 rounded-full text-xs font-body font-medium transition-colors border ${
                    departureCity === city
                      ? "bg-[#FFD60A] text-[#001233] border-[#FFD60A]"
                      : "bg-[#2B2D42]/35 text-[#CED0CE] border-[#F7FFF7]/10 hover:border-[#FFD60A]/40 hover:text-[#F7FFF7]"
                  }`}
                >
                  {city}
                </button>
              ))}
            </div>

            {packagePage && (
              <p className="text-xs font-mono-display text-[#CED0CE]/80">
                Showing {packages.length} of {packagePage.total}{" "}
                {packagePage.total === 1 ? "tour" : "tours"}
              </p>
            )}
          </div>

          {/* Content States */}
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-24 space-y-3">
              <Loader2 className="w-8 h-8 text-[#FFD60A] animate-spin" />
              <p className="text-sm font-body text-[#CED0CE]">
                Loading curated local tours...
              </p>
            </div>
          ) : isError ? (
            <div className="bg-[#2B2D42]/30 border border-red-400/25 rounded-2xl p-10 text-center max-w-xl mx-auto space-y-4">
              <AlertCircle className="w-10 h-10 text-red-400 mx-auto" />
              <div className="space-y-1">
                <h2 className="font-display font-bold text-[#F7FFF7] text-xl">
                  Unable to load Local Tours
                </h2>
                <p className="text-sm font-body text-[#CED0CE]">
                  {error?.message ||
                    "Something went wrong while fetching packages."}
                </p>
              </div>
              <button
                type="button"
                onClick={() => refetch()}
                className="bg-[#FFD60A] text-[#001233] hover:bg-[#e6c109] font-body font-semibold text-sm px-6 py-2.5 rounded-xl"
              >
                Try Again
              </button>
            </div>
          ) : packages.length === 0 ? (
            <div className="bg-[#2B2D42]/25 border border-[#F7FFF7]/10 rounded-2xl p-12 text-center max-w-xl mx-auto space-y-4">
              <Compass className="w-10 h-10 text-[#FFD60A] mx-auto" />
              <div className="space-y-2">
                <h2 className="font-display font-bold text-[#F7FFF7] text-xl">
                  No Local Tours Found
                </h2>
                <p className="text-sm font-body text-[#CED0CE]">
                  {departureCity || debouncedSearch
                    ? "No published local tours matched your current filter or search criteria."
                    : "Published local tour packages will appear here as soon as our team activates routes."}
                </p>
              </div>
              {(departureCity || debouncedSearch) && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="border border-[#FFD60A]/40 text-[#FFD60A] hover:bg-[#FFD60A]/10 font-body font-semibold text-sm px-5 py-2 rounded-xl transition-colors"
                >
                  Clear All Filters
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                {packages.map((pkg, idx) => {
                  const vehicleQuery = vehicleQueries[idx];
                  const startingPricePaise = getStartingVehiclePricePaise(
                    vehicleQuery?.data,
                  );

                  return (
                    <article
                      key={pkg.id}
                      className="group flex flex-col overflow-hidden rounded-2xl bg-[#2B2D42]/25 border border-[#F7FFF7]/10 hover:border-[#FFD60A]/35 transition-all duration-300"
                    >
                      <Link
                        to={`/local-tours/${pkg.slug}`}
                        className="relative h-60 overflow-hidden block"
                      >
                        <SafeTourImage
                          src={pkg.heroImage}
                          alt={pkg.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#001233] via-[#001233]/25 to-transparent" />
                        <div className="absolute top-4 left-4 bg-[#001233]/85 border border-[#F7FFF7]/15 text-[#F7FFF7] px-3 py-1 rounded-full text-xs font-body">
                          From {pkg.departureCity}
                        </div>
                        {pkg.isCustomizable && (
                          <div className="absolute top-4 right-4 bg-[#FFD60A]/90 text-[#001233] px-3 py-1 rounded-full text-[11px] font-bold">
                            Customizable Tour
                          </div>
                        )}
                      </Link>

                      <div className="flex-1 p-6 flex flex-col justify-between space-y-5">
                        <div className="space-y-3">
                          <div className="flex items-center gap-1.5 text-[#FFD60A] text-xs font-mono-display uppercase tracking-wider">
                            <MapPin className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {pkg.departureCity} → {pkg.destination}
                            </span>
                          </div>

                          <Link to={`/local-tours/${pkg.slug}`}>
                            <h2 className="font-display font-bold text-[#F7FFF7] text-xl leading-snug group-hover:text-[#FFD60A] transition-colors">
                              {pkg.title}
                            </h2>
                          </Link>

                          {pkg.shortDescription && (
                            <p className="font-body text-[#CED0CE] text-sm line-clamp-2 leading-relaxed">
                              {pkg.shortDescription}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center gap-4 text-xs text-[#CED0CE] pt-1">
                            <span className="inline-flex items-center gap-1.5">
                              <Clock className="w-3.5 h-3.5 text-[#FFD60A]" />
                              {pkg.isCustomizable
                                ? "Flexible Duration"
                                : formatDuration(
                                    pkg.durationDays,
                                    pkg.durationNights,
                                  )}
                            </span>
                            {pkg.isCustomizable ? (
                              <span className="inline-flex items-center gap-1.5">
                                <Compass className="w-3.5 h-3.5 text-[#FFD60A]" />
                                {pkg.attractionCount} Attractions
                              </span>
                            ) : (
                              formatDistanceKm(pkg.totalDistanceKm) && (
                                <span className="inline-flex items-center gap-1.5">
                                  <Route className="w-3.5 h-3.5 text-[#FFD60A]" />
                                  {formatDistanceKm(pkg.totalDistanceKm)}
                                </span>
                              )
                            )}
                          </div>
                        </div>

                        <div className="pt-4 border-t border-[#F7FFF7]/10 flex items-center justify-between gap-3">
                          <div>
                            {pkg.isCustomizable ? (
                              <span className="text-xs text-[#CED0CE]/80">
                                Personalized quotation
                              </span>
                            ) : vehicleQuery?.isLoading ? (
                              <span className="text-xs text-[#CED0CE]/60">
                                Checking vehicles...
                              </span>
                            ) : startingPricePaise !== null ? (
                              <div>
                                <p className="text-[11px] text-[#CED0CE]/70 uppercase tracking-wider font-mono-display">
                                  Vehicles from
                                </p>
                                <p className="text-[#FFD60A] font-mono-display font-bold text-base">
                                  {formatInrFromPaise(startingPricePaise)}
                                </p>
                              </div>
                            ) : (
                              <span className="text-xs text-[#CED0CE]/75">
                                Custom vehicle quote
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3">
                            {pkg.isCustomizable && (
                              <Link
                                to={`/local-tours/${pkg.slug}/configure`}
                                className="inline-flex items-center gap-1.5 text-xs font-body font-bold bg-[#FFD60A] text-[#001233] hover:bg-[#e6c109] px-3 py-1.5 rounded-lg transition-colors"
                              >
                                Configure Your Trip
                              </Link>
                            )}
                            <Link
                              to={`/local-tours/${pkg.slug}`}
                              className="inline-flex items-center gap-1.5 text-sm font-body font-semibold text-[#FFD60A] hover:gap-2.5 transition-all"
                            >
                              View Details
                              <ArrowRight className="w-4 h-4" />
                            </Link>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Pagination */}
              {packagePage && packagePage.totalPages > 1 && (
                <div className="flex items-center justify-center gap-4 pt-6">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#F7FFF7]/15 text-sm font-body text-[#F7FFF7] hover:border-[#FFD60A] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Previous
                  </button>
                  <span className="text-xs font-mono-display text-[#CED0CE]">
                    Page {packagePage.page} of {packagePage.totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= packagePage.totalPages}
                    onClick={() =>
                      setPage((p) => Math.min(packagePage.totalPages, p + 1))
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#F7FFF7]/15 text-sm font-body text-[#F7FFF7] hover:border-[#FFD60A] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                  >
                    Next
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
