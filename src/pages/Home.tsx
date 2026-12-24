import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { Link, useNavigate } from "react-router";
import {
  ArrowRight,
  Calendar,
  Car,
  ChevronDown,
  Compass,
  Headphones,
  MapPin,
  Package,
  Pause,
  Play,
  Route,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/sections/Footer";
import FloatingWhatsAppButton from "@/components/customer/FloatingWhatsAppButton";
import QuickEnquiryModal from "@/components/customer/QuickEnquiryModal";
import {
  CustomerContainer,
  EmptyStateCard,
  HolidayPackageCard,
  LoadingSkeletonGrid,
  LocalTourCard,
  SectionHeading,
} from "@/components/customer/DesignPrimitives";
import {
  FadeContent,
  SplitText,
} from "@/components/customer/ReactBitsPrimitives";
import { trpc } from "@/providers/trpc";
import { usePageMeta } from "@/lib/usePageMeta";
import { groupLocalToursByDestination } from "@/pages/local-tours/destination-grouping";

const HERO_SLIDES = [
  {
    src: "/images/local-tours/mahabaleshwar.jpg",
    alt: "Scenic misty valleys of Mahabaleshwar and Panchgani",
    label: "Mahabaleshwar & Panchgani",
  },
  {
    src: "/images/kashmir.jpg",
    alt: "Dal Lake and snow-capped mountains in Kashmir",
    label: "Kashmir Valley",
  },
  {
    src: "/images/kerala.jpg",
    alt: "Lush palm-lined backwaters of Kerala",
    label: "Kerala Backwaters",
  },
  {
    src: "/images/goa.jpg",
    alt: "Golden coastal shoreline of Goa",
    label: "Goa Beaches",
  },
];

const FAQ_ITEMS = [
  {
    q: "How do I customize a local tour from Pune?",
    a: "Choose any customizable local tour, pick One-Day or Multi-Day mode, enter your pickup and drop locations, and select the places you want to visit. Our planner builds a realistic day-wise schedule with estimated travel times.",
  },
  {
    q: "How do quotations work?",
    a: "After you submit your trip preferences, our travel team verifies vehicle availability, route timings, and any overnight accommodation requirements before sharing a clear, transparent quotation.",
  },
  {
    q: "Can I choose my own pickup and drop-off location?",
    a: "Yes. You can search your address, use your current device location, or pin your exact pickup and drop-off point on the interactive map.",
  },
  {
    q: "What vehicles are available for local tours?",
    a: "We offer private vehicles suited to your group size, including hatchbacks, sedans, SUVs, and larger family vehicles, subject to availability for your travel dates.",
  },
  {
    q: "What is the difference between One-Day and Multi-Day trips?",
    a: "One-Day tours are planned for same-evening return by approximately 8:00 PM with no overnight stay. If your selected places need more time, you can switch to a Multi-Day itinerary with overnight accommodation options.",
  },
  {
    q: "Is advance payment required to submit an enquiry?",
    a: "No advance payment is required to submit a trip enquiry or request a personalised quotation.",
  },
  {
    q: "What about accommodation and cancellation policies?",
    a: "For Multi-Day tours, you can request agency-arranged hotels or arrange your own stay. Cancellation terms depend on your confirmed itinerary and hotel/transport partners, and are shared clearly with your quotation.",
  },
];

interface SearchItem {
  id: string;
  label: string;
  sublabel: string;
  group: "Local Tours" | "Holiday Packages";
  to: string;
}

export default function Home() {
  usePageMeta({
    title: "Royal Pravas | Private Local Tours & Custom Holidays from Pune",
    description:
      "Explore private local sightseeing tours from Pune, customised multi-day road trips, holiday packages, and AI trip planning with Royal Pravas.",
  });
  const navigate = useNavigate();
  const [slideIdx, setSlideIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [travelMonth, setTravelMonth] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [quickEnquiryOpen, setQuickEnquiryOpen] = useState(false);

  const { data: localTourData, isLoading: loadingLocal } =
    trpc.localTour.list.useQuery(
      { packageType: "all", limit: 30 },
      { staleTime: 5 * 60 * 1000 },
    );

  const { data: upcomingPackages, isLoading: loadingPackages } =
    trpc.package.listUpcoming.useQuery(undefined, {
      staleTime: 5 * 60 * 1000,
    });

  const { data: allPackages } = trpc.package.list.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
  });

  // Hero gentle crossfade (respects reduced motion via pause control & CSS)
  useEffect(() => {
    if (isPaused) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  // Group local tours using shared canonical destination grouping utility
  const groupedLocalDestinations = useMemo(() => {
    return groupLocalToursByDestination(localTourData?.items ?? []).map((g) => ({
      key: g.key,
      title: g.title,
      destination: g.destination,
      departureCity: g.departureCity,
      primarySlug: g.primarySlug,
      image: g.heroImage,
      hasFixed: Boolean(g.fixedVariant),
      hasCustom: Boolean(g.customVariant),
      attractionCount: g.attractionCount,
    }));
  }, [localTourData]);

  // Unified search items across real active inventory
  const searchItems = useMemo<SearchItem[]>(() => {
    const items: SearchItem[] = [];
    for (const d of groupedLocalDestinations) {
      items.push({
        id: `lt-${d.key}`,
        label: d.title,
        sublabel: `From ${d.departureCity} • Local Sightseeing`,
        group: "Local Tours",
        to: `/local-tours/${d.primarySlug}`,
      });
    }
    for (const p of allPackages ?? []) {
      items.push({
        id: `pkg-${p.id}`,
        label: p.destination,
        sublabel: `${p.title} • ${p.duration}`,
        group: "Holiday Packages",
        to: `/packages/${p.id}`,
      });
    }
    return items;
  }, [allPackages, groupedLocalDestinations]);

  const filteredSearchItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return searchItems.slice(0, 6);
    return searchItems
      .filter(
        (item) =>
          item.label.toLowerCase().includes(q) ||
          item.sublabel.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [searchItems, searchQuery]);

  const popularSearchTags = useMemo(() => {
    const tags = ["Mumbai", "Mahabaleshwar", "Shirdi", "Goa", "Kerala", "Kashmir"];
    return tags;
  }, []);

  const handleSearchSubmit = () => {
    if (activeSuggestion >= 0 && filteredSearchItems[activeSuggestion]) {
      navigate(filteredSearchItems[activeSuggestion]!.to);
      return;
    }
    if (filteredSearchItems.length > 0 && searchQuery.trim().length > 0) {
      navigate(filteredSearchItems[0]!.to);
      return;
    }
    navigate(
      searchQuery.trim()
        ? `/local-tours?search=${encodeURIComponent(searchQuery.trim())}`
        : "/local-tours",
    );
  };

  const handleSearchKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!searchOpen) setSearchOpen(true);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveSuggestion((prev) =>
        Math.min(prev + 1, filteredSearchItems.length - 1),
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveSuggestion((prev) => Math.max(prev - 1, -1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      handleSearchSubmit();
    } else if (e.key === "Escape") {
      setSearchOpen(false);
    }
  };

  // Derive experience categories backed by actual inventory
  const availableExperiences = useMemo(() => {
    const list: Array<{ title: string; desc: string; to: string }> = [];
    if (groupedLocalDestinations.length > 0) {
      list.push(
        {
          title: "Hill Stations",
          desc: "Mahabaleshwar & Panchgani escapes",
          to: "/local-tours/pune-to-mahabaleshwar-custom",
        },
        {
          title: "Religious Tours",
          desc: "Shirdi, Trimbakeshwar & Bhimashankar",
          to: "/local-tours/pune-to-shirdi-and-shani-shingnapur-custom",
        },
        {
          title: "Heritage Tours",
          desc: "Ajanta, Ellora & Pune landmarks",
          to: "/local-tours/pune-to-ajanta-ellora-and-grishneshwar-custom",
        },
        {
          title: "Weekend Getaways",
          desc: "One-day & 2-day trips from Pune",
          to: "/local-tours",
        },
      );
    }
    if ((allPackages?.length ?? 0) > 0) {
      list.push(
        {
          title: "Family Holidays",
          desc: "Kashmir, Kerala & Rajasthan",
          to: "/packages",
        },
        {
          title: "Beaches",
          desc: "Goa & coastal retreats",
          to: "/packages",
        },
      );
    }
    return list;
  }, [allPackages?.length, groupedLocalDestinations.length]);

  return (
    <div className="rp-customer min-h-screen flex flex-col bg-white text-[#334155]">
      <Navigation />

      <main id="main-content" className="flex-1">
        {/* SECTION 1 — HERO */}
        <section
          aria-label="Featured destinations"
          className="relative w-full overflow-hidden bg-[#071D33] min-h-[430px] md:h-[64vh] md:min-h-[480px] md:max-h-[640px] flex items-center"
        >
          {HERO_SLIDES.map((slide, idx) => (
            <img
              key={slide.src}
              src={slide.src}
              alt={slide.alt}
              loading={idx === 0 ? "eager" : "lazy"}
              fetchPriority={idx === 0 ? "high" : "auto"}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 ${
                idx === slideIdx ? "opacity-100" : "opacity-0 pointer-events-none"
              }`}
            />
          ))}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#071D33]/85 via-[#071D33]/65 to-[#071D33]/35"
          />

          <CustomerContainer className="relative z-10 py-14 md:py-20">
            <div className="max-w-2xl space-y-5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur-sm border border-white/25 px-3.5 py-1.5 text-xs font-semibold text-white">
                <MapPin className="w-3.5 h-3.5 text-[#FFC928]" />
                {HERO_SLIDES[slideIdx]?.label} • Departing from Pune
              </span>

              <h1
                className="rp-heading font-extrabold text-white tracking-tight"
                style={{
                  fontSize: "clamp(2rem, 4.2vw, 3.75rem)",
                  lineHeight: 1.1,
                }}
              >
                <SplitText text="Your Next Journey Starts Here." className="text-white" />
              </h1>

              <p className="text-base sm:text-lg text-slate-100 leading-relaxed max-w-xl">
                Explore unforgettable holidays, private sightseeing tours and
                personalised travel experiences from Pune.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  to="/packages"
                  data-testid="hero-explore-packages"
                  className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] px-6 py-3 text-[15px] font-semibold text-[#102A43] shadow-sm transition-colors"
                >
                  Explore Packages
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  to="/local-tours"
                  data-testid="hero-customize-trip"
                  className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 backdrop-blur-sm px-6 py-3 text-[15px] font-semibold text-white transition-colors"
                >
                  Customize Your Trip
                </Link>
              </div>
            </div>

            {/* Subtle Slide Controls */}
            <div className="mt-8 flex items-center gap-2">
              {HERO_SLIDES.map((s, idx) => (
                <button
                  key={s.src}
                  type="button"
                  aria-label={`Show ${s.label}`}
                  onClick={() => setSlideIdx(idx)}
                  className={`h-2 rounded-full transition-all ${
                    idx === slideIdx
                      ? "w-7 bg-[#FFC928]"
                      : "w-2 bg-white/50 hover:bg-white/80"
                  }`}
                />
              ))}
              <button
                type="button"
                aria-label={isPaused ? "Resume hero slideshow" : "Pause hero slideshow"}
                onClick={() => setIsPaused((p) => !p)}
                className="ml-2 inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                {isPaused ? (
                  <Play className="w-3.5 h-3.5" />
                ) : (
                  <Pause className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </CustomerContainer>
        </section>

        {/* SECTION 2 — DESTINATION SEARCH */}
        <section
          aria-label="Destination search"
          className="relative z-20 -mt-7 md:-mt-10 pb-8"
        >
          <CustomerContainer>
            <div className="rounded-2xl bg-white border border-[#E2E8F0] shadow-xl p-4 sm:p-6">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-6 relative">
                  <label
                    htmlFor="home-destination-search"
                    className="block text-sm font-semibold text-[#102A43] mb-1.5"
                  >
                    Where do you want to go?
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="home-destination-search"
                      type="text"
                      role="combobox"
                      aria-expanded={searchOpen}
                      aria-autocomplete="list"
                      data-testid="home-search-input"
                      value={searchQuery}
                      onFocus={() => setSearchOpen(true)}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setSearchOpen(true);
                        setActiveSuggestion(-1);
                      }}
                      onKeyDown={handleSearchKeyDown}
                      placeholder="Search Mahabaleshwar, Mumbai, Shirdi, Kashmir..."
                      className="w-full min-h-[48px] rounded-xl border border-[#CBD5E1] bg-white pl-10 pr-4 py-2.5 text-base text-[#102A43] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#102A43]"
                    />
                  </div>

                  {searchOpen && filteredSearchItems.length > 0 && (
                    <div
                      role="listbox"
                      data-testid="home-search-results"
                      className="absolute left-0 right-0 top-full mt-1.5 rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden z-40 max-h-72 overflow-y-auto"
                    >
                      {filteredSearchItems.map((item, idx) => (
                        <button
                          key={item.id}
                          type="button"
                          role="option"
                          aria-selected={idx === activeSuggestion}
                          onClick={() => {
                            setSearchOpen(false);
                            navigate(item.to);
                          }}
                          className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 border-b border-[#F1F5F9] last:border-b-0 ${
                            idx === activeSuggestion
                              ? "bg-[#FFF8DD] text-[#102A43]"
                              : "hover:bg-[#F3F8FC] text-[#102A43]"
                          }`}
                        >
                          <div>
                            <p className="text-sm font-semibold">{item.label}</p>
                            <p className="text-xs text-[#64748B]">
                              {item.sublabel}
                            </p>
                          </div>
                          <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#F3F8FC] text-[#102A43] shrink-0">
                            {item.group}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="md:col-span-3">
                  <label
                    htmlFor="home-travel-month"
                    className="block text-sm font-semibold text-[#102A43] mb-1.5"
                  >
                    Travel Month (optional)
                  </label>
                  <input
                    id="home-travel-month"
                    type="month"
                    value={travelMonth}
                    onChange={(e) => setTravelMonth(e.target.value)}
                    className="w-full min-h-[48px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#102A43]"
                  />
                </div>

                <div className="md:col-span-3">
                  <button
                    type="button"
                    data-testid="home-search-submit"
                    onClick={handleSearchSubmit}
                    className="w-full min-h-[48px] rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-semibold text-base inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Search className="w-4 h-4" />
                    Search Tours
                  </button>
                </div>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-[#64748B]">Popular:</span>
                {popularSearchTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      setSearchQuery(tag);
                      setSearchOpen(true);
                    }}
                    className="rounded-full bg-[#F3F8FC] hover:bg-[#FFF8DD] border border-[#E2E8F0] px-3 py-1 font-medium text-[#102A43] transition-colors"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
          </CustomerContainer>
        </section>

        {/* SECTION 3 — EXPLORE OUR SERVICES */}
        <section className="py-12 md:py-16 bg-white">
          <CustomerContainer>
            <FadeContent>
              <SectionHeading
                eyebrow="Plan Your Way"
                title="How Would You Like to Travel?"
                subtitle="Choose between ready-made sightseeing routes, custom itineraries, or personal assistance from our Pune travel team."
              />
              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {[
                  {
                    title: "Local Tours",
                    desc: "Private sightseeing trips from Pune.",
                    to: "/local-tours",
                    icon: Car,
                    cta: "Browse Local Tours",
                  },
                  {
                    title: "Holiday Packages",
                    desc: "Explore our planned holidays across India.",
                    to: "/packages",
                    icon: Package,
                    cta: "View Packages",
                  },
                  {
                    title: "Customize Your Trip",
                    desc: "Choose the places you want to visit.",
                    to: "/local-tours",
                    icon: Route,
                    cta: "Build My Tour",
                  },
                  {
                    title: "AI Trip Planner",
                    desc: "Generate a personalised itinerary.",
                    to: "/ai-planner",
                    icon: Sparkles,
                    cta: "Start AI Planner",
                  },
                ].map((card) => {
                  const Icon = card.icon;
                  return (
                    <Link
                      key={card.title}
                      to={card.to}
                      className="group rounded-2xl border border-[#E2E8F0] bg-[#F3F8FC]/60 hover:bg-white p-6 transition-all duration-200 hover:shadow-md flex flex-col justify-between"
                    >
                      <div>
                        <div className="w-11 h-11 rounded-xl bg-[#FFF8DD] border border-[#FFC928]/40 flex items-center justify-center mb-4">
                          <Icon className="w-5 h-5 text-[#102A43]" />
                        </div>
                        <h3 className="rp-heading text-lg font-bold text-[#102A43]">
                          {card.title}
                        </h3>
                        <p className="mt-1.5 text-sm text-[#475569]">
                          {card.desc}
                        </p>
                      </div>
                      <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#102A43] group-hover:gap-2 transition-all">
                        {card.cta}
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    </Link>
                  );
                })}
              </div>
            </FadeContent>
          </CustomerContainer>
        </section>

        {/* SECTION 4 — POPULAR LOCAL TOURS */}
        <section className="py-12 md:py-20 bg-[#F3F8FC] border-y border-[#E2E8F0]">
          <CustomerContainer>
            <FadeContent>
              <SectionHeading
                eyebrow="Private Sightseeing"
                title="Popular Local Tours from Pune"
                subtitle="Explore Maharashtra with private vehicles and flexible itineraries."
                action={
                  <Link
                    to="/local-tours"
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#FFF8DD] px-4 py-2 text-sm font-semibold text-[#102A43] transition-colors"
                  >
                    View All Local Tours
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                }
              />

              <div className="mt-8">
                {loadingLocal ? (
                  <LoadingSkeletonGrid count={3} />
                ) : groupedLocalDestinations.length === 0 ? (
                  <EmptyStateCard
                    title="Local Tours Coming Soon"
                    description="Contact our team to arrange a private sightseeing trip from Pune."
                  />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {groupedLocalDestinations.slice(0, 6).map((dest) => {
                      const types: string[] = [];
                      if (dest.hasFixed) types.push("Ready-Made");
                      if (dest.hasCustom) types.push("Customizable");
                      return (
                        <LocalTourCard
                          key={dest.key}
                          title={dest.title}
                          slug={dest.primarySlug}
                          departureCity={dest.departureCity}
                          destination={dest.destination}
                          image={dest.image}
                          attractionCount={dest.attractionCount}
                          tourTypesLabel={types.join(" • ")}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            </FadeContent>
          </CustomerContainer>
        </section>

        {/* SECTION 5 — FEATURED HOLIDAY PACKAGES */}
        <section className="py-12 md:py-20 bg-white">
          <CustomerContainer>
            <FadeContent>
              <SectionHeading
                eyebrow="Holiday Escapes"
                title="Featured Holiday Packages"
                subtitle="Multi-day Indian holidays with hotels, transfers, and dedicated support."
                action={
                  <Link
                    to="/packages"
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F3F8FC] px-4 py-2 text-sm font-semibold text-[#102A43] transition-colors"
                  >
                    Explore All Packages
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                }
              />

              <div className="mt-8">
                {loadingPackages ? (
                  <LoadingSkeletonGrid count={3} />
                ) : !upcomingPackages || upcomingPackages.length === 0 ? (
                  <EmptyStateCard
                    title="Plan Your Preferred Dates"
                    description="No upcoming departures are currently available. Contact us to plan your preferred dates."
                    action={
                      <button
                        type="button"
                        onClick={() => setQuickEnquiryOpen(true)}
                        className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] px-6 py-3 text-sm font-semibold text-[#102A43] transition-colors"
                      >
                        Enquire About Future Dates
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    }
                  />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {upcomingPackages.slice(0, 3).map((pkg) => (
                      <HolidayPackageCard
                        key={pkg.id}
                        id={pkg.id}
                        title={pkg.title}
                        destination={pkg.destination}
                        duration={pkg.duration}
                        price={pkg.price}
                        departureDate={pkg.departureDate}
                        image={pkg.heroImage}
                        inclusions={pkg.inclusions}
                        isDepartureExpired={pkg.isDepartureExpired}
                      />
                    ))}
                  </div>
                )}
              </div>
            </FadeContent>
          </CustomerContainer>
        </section>

        {/* SECTION 6 — WHY CHOOSE ROYAL PRAVAS? */}
        <section className="py-12 md:py-16 bg-[#F3F8FC] border-y border-[#E2E8F0]">
          <CustomerContainer>
            <FadeContent>
              <SectionHeading
                title="Why Choose Royal Pravas?"
                subtitle="Straightforward planning, comfortable private vehicles, and real human support."
                align="center"
              />
              <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {[
                  {
                    icon: Car,
                    title: "Private Vehicle Options",
                    desc: "Choose sedans, SUVs, or larger vehicles suited to your family.",
                  },
                  {
                    icon: Compass,
                    title: "Personalised Itineraries",
                    desc: "Pick the attractions you care about with practical travel times.",
                  },
                  {
                    icon: Headphones,
                    title: "Dedicated Travel Assistance",
                    desc: "Speak directly with our Pune travel team by phone or WhatsApp.",
                  },
                  {
                    icon: ShieldCheck,
                    title: "Transparent Quotations",
                    desc: "Clear trip quotes shared after verifying availability—no advance required.",
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="rounded-2xl bg-white border border-[#E2E8F0] p-6 space-y-2.5"
                    >
                      <div className="w-10 h-10 rounded-xl bg-[#FFF8DD] flex items-center justify-center">
                        <Icon className="w-5 h-5 text-[#102A43]" />
                      </div>
                      <h3 className="rp-heading text-base font-bold text-[#102A43]">
                        {item.title}
                      </h3>
                      <p className="text-sm text-[#475569] leading-relaxed">
                        {item.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
            </FadeContent>
          </CustomerContainer>
        </section>

        {/* SECTION 7 — EXPLORE BY EXPERIENCE */}
        {availableExperiences.length > 0 && (
          <section className="py-12 md:py-16 bg-white">
            <CustomerContainer>
              <FadeContent>
                <SectionHeading
                  eyebrow="Travel Themes"
                  title="Explore by Experience"
                  subtitle="Find trips matched to how your family loves to travel."
                />
                <div className="mt-8 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
                  {availableExperiences.map((exp) => (
                    <Link
                      key={exp.title}
                      to={exp.to}
                      className="rounded-2xl border border-[#E2E8F0] bg-white hover:bg-[#FFF8DD]/50 hover:border-[#FFC928] p-4 transition-colors"
                    >
                      <p className="rp-heading text-sm font-bold text-[#102A43]">
                        {exp.title}
                      </p>
                      <p className="mt-1 text-xs text-[#64748B]">{exp.desc}</p>
                    </Link>
                  ))}
                </div>
              </FadeContent>
            </CustomerContainer>
          </section>
        )}

        {/* SECTION 8 — CUSTOM TOUR PROMOTION */}
        <section className="py-12 md:py-20 bg-[#F3F8FC] border-t border-[#E2E8F0]">
          <CustomerContainer>
            <FadeContent>
              <div className="rounded-3xl bg-white border border-[#E2E8F0] overflow-hidden shadow-sm grid grid-cols-1 lg:grid-cols-2 items-center">
                <div className="aspect-[16/10] lg:aspect-auto lg:h-full w-full overflow-hidden">
                  <img
                    src="/images/local-tours/pune-darshan.jpg"
                    alt="Scenic heritage and sightseeing routes around Pune"
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-8 md:p-12 space-y-5">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF8DD] px-3 py-1 text-xs font-semibold text-[#102A43]">
                    <Calendar className="w-3.5 h-3.5" />
                    Personalised Local Tours
                  </span>
                  <h2
                    className="rp-heading font-bold text-[#102A43]"
                    style={{ fontSize: "clamp(1.6rem, 2.8vw, 2.25rem)" }}
                  >
                    Your Trip. Your Choices.
                  </h2>
                  <p className="text-base text-[#475569] leading-relaxed">
                    Choose your favourite places, select your pickup location and
                    receive a personalised day-wise itinerary with estimated
                    travel times.
                  </p>
                  <div className="pt-1">
                    <Link
                      to="/local-tours"
                      className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] px-6 py-3 text-base font-semibold text-[#102A43] transition-colors"
                    >
                      Build My Trip
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  </div>
                </div>
              </div>
            </FadeContent>
          </CustomerContainer>
        </section>

        {/* SECTION 9 — CUSTOMER REVIEWS (Hidden gracefully until verified reviews are configured) */}

        {/* SECTION 10 — FREQUENTLY ASKED QUESTIONS */}
        <section className="py-12 md:py-20 bg-white border-t border-[#E2E8F0]">
          <CustomerContainer>
            <FadeContent>
              <SectionHeading
                title="Frequently Asked Questions"
                subtitle="Clear answers about customizing local tours, pickup points, vehicles, and quotations."
                align="center"
              />
              <div className="mt-8 max-w-3xl mx-auto divide-y divide-[#E2E8F0] rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  return (
                    <div key={item.q}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 hover:bg-[#F3F8FC]/60 transition-colors min-h-[56px]"
                      >
                        <span className="rp-heading text-base font-semibold text-[#102A43]">
                          {item.q}
                        </span>
                        <ChevronDown
                          className={`w-5 h-5 text-[#64748B] shrink-0 transition-transform duration-200 ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="px-6 pb-5 text-sm text-[#475569] leading-relaxed">
                          {item.a}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </FadeContent>
          </CustomerContainer>
        </section>
      </main>

      {/* SECTION 11 — FOOTER */}
      <Footer />
      <FloatingWhatsAppButton />
      <QuickEnquiryModal
        isOpen={quickEnquiryOpen}
        onClose={() => setQuickEnquiryOpen(false)}
      />
    </div>
  );
}
