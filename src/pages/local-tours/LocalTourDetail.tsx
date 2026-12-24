import { useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Car,
  Check,
  Clock,
  Compass,
  Loader2,
  MapPin,
  MessageCircle,
  Route,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/sections/Footer";
import FloatingWhatsAppButton from "@/components/customer/FloatingWhatsAppButton";
import {
  Breadcrumbs,
  CustomerContainer,
} from "@/components/customer/DesignPrimitives";
import { trpc } from "@/providers/trpc";
import { usePageMeta } from "@/lib/usePageMeta";
import SafeTourImage from "./SafeTourImage";
import {
  formatDistanceKm,
  formatDuration,
  formatInrFromPaise,
  getStartingVehiclePricePaise,
} from "./utils";
import { normalizeDestinationKey } from "../../../contracts/local-tour-customizer";

const ACTIVITY_LABELS: Record<string, string> = {
  sightseeing: "Sightseeing",
  travel: "Travel",
  meal: "Meal Stop",
  check_in: "Hotel Check-In",
  check_out: "Hotel Check-Out",
  leisure: "Leisure",
  other: "Activity",
};

export default function LocalTourDetail() {
  const { slug } = useParams<{ slug: string }>();
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    caption?: string;
  } | null>(null);

  const {
    data: pkg,
    isLoading,
    isError,
    error,
  } = trpc.localTour.getBySlug.useQuery(
    { slug: slug ?? "" },
    { enabled: Boolean(slug) },
  );

  usePageMeta({
    title: pkg ? `${pkg.title} | Royal Pravas` : "Local Tour | Royal Pravas",
    description:
      pkg?.shortDescription ||
      "View itinerary, vehicle options, and customise your private local tour from Pune with Royal Pravas.",
  });

  const { data: allLocalTours } = trpc.localTour.list.useQuery(
    { packageType: "customizable", limit: 30 },
    { staleTime: 5 * 60 * 1000 },
  );

  const matchingCustomVariant = useMemo(() => {
    if (!pkg || pkg.isCustomizable) return null;
    const key = normalizeDestinationKey(pkg.destination);
    return (
      allLocalTours?.items.find(
        (item) =>
          item.isCustomizable &&
          normalizeDestinationKey(item.destination) === key,
      ) ?? null
    );
  }, [allLocalTours?.items, pkg]);

  if (isLoading) {
    return (
      <div className="rp-customer min-h-screen flex flex-col bg-white">
        <Navigation />
        <div className="flex-1 flex items-center justify-center py-24">
          <Loader2 className="w-8 h-8 text-[#102A43] animate-spin" />
        </div>
        <Footer />
      </div>
    );
  }

  if (isError || !pkg) {
    if (slug === "pune-to-mumbai-darshan-custom-pilot") {
      return <Navigate to="/local-tours/pune-to-mumbai-darshan" replace />;
    }
    return (
      <div className="rp-customer min-h-screen flex flex-col bg-white">
        <Navigation />
        <div className="flex-1 flex items-center justify-center px-6 py-24">
          <div className="max-w-md text-center space-y-4 bg-[#F3F8FC] border border-[#E2E8F0] rounded-2xl p-8">
            <h1 className="rp-heading font-bold text-[#102A43] text-2xl">
              Tour Package Not Found
            </h1>
            <p className="text-sm text-[#475569]">
              {error?.message ||
                "This tour package may be unpublished or unavailable."}
            </p>
            <Link
              to="/local-tours"
              className="inline-flex items-center gap-2 bg-[#FFC928] text-[#102A43] hover:bg-[#F5B800] font-semibold text-sm px-5 py-2.5 rounded-xl"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Local Tours
            </Link>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  const galleryImages = Array.isArray(pkg.galleryImages)
    ? pkg.galleryImages
    : [];
  const inclusions = Array.isArray(pkg.inclusions) ? pkg.inclusions : [];
  const exclusions = Array.isArray(pkg.exclusions) ? pkg.exclusions : [];
  const startingPricePaise = getStartingVehiclePricePaise(pkg.vehicles);
  const cleanTitle = pkg.title.replace(/^customizable\s+/i, "").trim();

  const whatsappMessage = encodeURIComponent(
    `Hi Royal Pravas, I am interested in the ${pkg.destination} tour from ${pkg.departureCity}. Could you please share the itinerary and quotation?`,
  );

  return (
    <div className="rp-customer min-h-screen flex flex-col bg-white text-[#334155]">
      <Navigation defaultEnquiryDestination={pkg.destination} />

      <main id="main-content" className="flex-1">
        {/* Compact Light Header + Hero Image */}
        <section className="bg-[#F3F8FC] border-b border-[#E2E8F0] py-8 md:py-12">
          <CustomerContainer className="space-y-6">
            <Breadcrumbs
              items={[
                { label: "Home", to: "/" },
                { label: "Local Tours", to: "/local-tours" },
                { label: pkg.destination },
              ]}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-4">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#E2E8F0] px-3 py-1 text-[#102A43]">
                    <MapPin className="w-3.5 h-3.5 text-[#047857]" />
                    From {pkg.departureCity} to {pkg.destination}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#E2E8F0] px-3 py-1 text-[#102A43]">
                    <Clock className="w-3.5 h-3.5 text-[#102A43]" />
                    {pkg.isCustomizable
                      ? "Flexible Duration (One-Day or Multi-Day)"
                      : formatDuration(pkg.durationDays, pkg.durationNights)}
                  </span>
                  {formatDistanceKm(pkg.totalDistanceKm) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#E2E8F0] px-3 py-1 text-[#102A43]">
                      <Route className="w-3.5 h-3.5 text-[#102A43]" />
                      {formatDistanceKm(pkg.totalDistanceKm)}
                    </span>
                  )}
                </div>

                <h1
                  className="rp-heading font-extrabold text-[#102A43]"
                  style={{
                    fontSize: "clamp(1.75rem, 3.5vw, 2.75rem)",
                    lineHeight: 1.15,
                  }}
                >
                  {pkg.isCustomizable
                    ? `Explore ${pkg.destination} Your Way`
                    : cleanTitle}
                </h1>

                <p className="text-base text-[#475569] leading-relaxed">
                  {pkg.isCustomizable
                    ? "Choose the places you want to visit and we'll prepare a personalised itinerary around your schedule."
                    : pkg.shortDescription ||
                      `Private sightseeing tour from ${pkg.departureCity} to ${pkg.destination}.`}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    to={`/local-tours/${pkg.slug}/configure`}
                    data-testid="detail-primary-cta"
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] px-6 py-3 text-sm sm:text-base font-semibold text-[#102A43] shadow-sm transition-colors"
                  >
                    {pkg.isCustomizable
                      ? "Start Customizing"
                      : "Request Quote / Configure"}
                    <ArrowRight className="w-4 h-4" />
                  </Link>

                  <a
                    href={`https://wa.me/917709805086?text=${whatsappMessage}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#ECFDF5] px-5 py-3 text-sm font-semibold text-[#047857] transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Ask on WhatsApp
                  </a>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#E2E8F0] shadow-md bg-white">
                  <SafeTourImage
                    src={pkg.heroImage}
                    alt={cleanTitle}
                    loading="eager"
                    className="h-full w-full object-cover"
                  />
                </div>
              </div>
            </div>
          </CustomerContainer>
        </section>

        {/* Main Content */}
        <section className="py-10 md:py-14">
          <CustomerContainer className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            {/* Left Column */}
            <div className="lg:col-span-8 space-y-10">
              {/* Overview */}
              {pkg.description && (
                <div className="space-y-3">
                  <h2 className="rp-heading text-2xl font-bold text-[#102A43]">
                    Overview
                  </h2>
                  <p className="text-base text-[#475569] leading-relaxed whitespace-pre-line">
                    {pkg.description}
                  </p>
                </div>
              )}

              {/* Customizable Attraction Preview */}
              {pkg.isCustomizable &&
                pkg.customizableAttractions &&
                pkg.customizableAttractions.length > 0 && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="rp-heading text-2xl font-bold text-[#102A43]">
                          Places You Can Include (
                          {pkg.customizableAttractions.length} available)
                        </h2>
                        <p className="text-sm text-[#475569] mt-1">
                          Select any combination in the trip customizer—we will
                          plan timings and breaks automatically.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {pkg.customizableAttractions.slice(0, 8).map((attr) => (
                        <div
                          key={attr.attractionId}
                          className="rounded-2xl border border-[#E2E8F0] bg-white p-4 flex items-start gap-3"
                        >
                          <div className="w-10 h-10 rounded-xl bg-[#FFF8DD] flex items-center justify-center shrink-0">
                            <Compass className="w-5 h-5 text-[#102A43]" />
                          </div>
                          <div className="min-w-0">
                            <h3 className="rp-heading text-sm font-bold text-[#102A43] truncate">
                              {attr.name}
                            </h3>
                            <p className="text-xs text-[#64748B] mt-0.5">
                              {attr.zone} • ~{attr.estimatedVisitMinutes} min
                              visit
                            </p>
                            {attr.shortDescription && (
                              <p className="text-xs text-[#475569] mt-1.5 line-clamp-2">
                                {attr.shortDescription}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {/* Fixed Day-Wise Itinerary */}
              {!pkg.isCustomizable && (
                <div className="space-y-5">
                  <h2 className="rp-heading text-2xl font-bold text-[#102A43]">
                    Day-Wise Itinerary
                  </h2>

                  {pkg.itineraryDays.length === 0 ? (
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F3F8FC] p-6 text-sm text-[#475569]">
                      Itinerary details for this tour are being finalized.
                      Contact our team for the complete day-wise schedule.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {pkg.itineraryDays.map((day) => (
                        <div
                          key={day.id}
                          className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden"
                        >
                          <div className="px-5 py-4 bg-[#F3F8FC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-3">
                              <span className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-[#102A43] text-white text-xs font-bold">
                                Day {day.dayNumber}
                              </span>
                              <h3 className="rp-heading font-bold text-[#102A43] text-base">
                                {day.title}
                              </h3>
                            </div>
                          </div>

                          <div className="p-5 space-y-4">
                            {day.description && (
                              <p className="text-sm text-[#475569] leading-relaxed">
                                {day.description}
                              </p>
                            )}
                            {day.items.length > 0 && (
                              <div className="space-y-3 pt-1">
                                {day.items.map((item) => {
                                  const timeText =
                                    item.arrivalTime && item.departureTime
                                      ? `${item.arrivalTime} – ${item.departureTime}`
                                      : item.arrivalTime || item.departureTime;
                                  return (
                                    <div
                                      key={item.id}
                                      className="flex items-start gap-3 border-l-2 border-[#FFC928] pl-3.5"
                                    >
                                      <div className="flex-1 space-y-0.5">
                                        <div className="flex flex-wrap items-center gap-2">
                                          {timeText && (
                                            <span className="text-xs font-semibold text-[#102A43] bg-[#FFF8DD] px-2 py-0.5 rounded">
                                              {timeText}
                                            </span>
                                          )}
                                          <span className="text-xs font-medium text-[#64748B]">
                                            {ACTIVITY_LABELS[
                                              item.activityType
                                            ] ?? "Activity"}
                                          </span>
                                        </div>
                                        <p className="text-sm font-semibold text-[#102A43]">
                                          {item.title}
                                        </p>
                                        {item.description && (
                                          <p className="text-xs text-[#475569]">
                                            {item.description}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Inclusions & Exclusions */}
              {(inclusions.length > 0 || exclusions.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {inclusions.length > 0 && (
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#ECFDF5]/50 p-6 space-y-3">
                      <h3 className="rp-heading text-lg font-bold text-[#102A43]">
                        Inclusions
                      </h3>
                      <ul className="space-y-2">
                        {inclusions.map((item, idx) => (
                          <li
                            key={`${item}-${idx}`}
                            className="flex items-start gap-2 text-sm text-[#334155]"
                          >
                            <Check className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {exclusions.length > 0 && (
                    <div className="rounded-2xl border border-[#E2E8F0] bg-[#FEF2F2]/40 p-6 space-y-3">
                      <h3 className="rp-heading text-lg font-bold text-[#102A43]">
                        Exclusions
                      </h3>
                      <ul className="space-y-2">
                        {exclusions.map((item, idx) => (
                          <li
                            key={`${item}-${idx}`}
                            className="flex items-start gap-2 text-sm text-[#334155]"
                          >
                            <X className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Gallery */}
              {galleryImages.length > 0 && (
                <div className="space-y-4">
                  <h2 className="rp-heading text-2xl font-bold text-[#102A43]">
                    Destination Gallery
                  </h2>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    {galleryImages.map((img, idx) => (
                      <button
                        key={`${img.url}-${idx}`}
                        type="button"
                        onClick={() => setLightboxImage(img)}
                        className="group relative aspect-[4/3] rounded-2xl overflow-hidden border border-[#E2E8F0]"
                      >
                        <SafeTourImage
                          src={img.url}
                          alt={img.caption || `${pkg.destination} view`}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right Sidebar */}
            <aside className="lg:col-span-4 space-y-6">
              <div className="lg:sticky lg:top-24 space-y-5">
                <div className="rounded-2xl border border-[#E2E8F0] bg-white shadow-sm p-6 space-y-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                      Private Vehicle Options
                    </p>
                    {!pkg.isCustomizable && startingPricePaise !== null ? (
                      <p className="rp-heading text-2xl font-extrabold text-[#102A43] mt-1">
                        From {formatInrFromPaise(startingPricePaise)}
                      </p>
                    ) : (
                      <p className="rp-heading text-xl font-bold text-[#102A43] mt-1">
                        Personalised Quotation
                      </p>
                    )}
                    <p className="text-xs text-[#64748B] mt-1">
                      No advance payment required to enquire.
                    </p>
                  </div>

                  {pkg.vehicles.length > 0 && (
                    <div className="space-y-2.5">
                      {pkg.vehicles.slice(0, 4).map((v) => (
                        <div
                          key={v.vehicleId}
                          className="rounded-xl border border-[#E2E8F0] bg-[#F3F8FC]/60 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-[#102A43] flex items-center gap-1.5">
                              <Car className="w-3.5 h-3.5" />
                              {v.name}
                            </p>
                            <p className="text-[#64748B] mt-0.5 flex items-center gap-2">
                              <span className="inline-flex items-center gap-1">
                                <Users className="w-3 h-3" />
                                {v.passengerCapacity} seats
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Briefcase className="w-3 h-3" />
                                {v.luggageCapacity} bags
                              </span>
                            </p>
                          </div>
                          {!pkg.isCustomizable && v.basePricePaise > 0 && (
                            <span className="font-bold text-[#102A43]">
                              {formatInrFromPaise(v.basePricePaise)}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  <Link
                    to={`/local-tours/${pkg.slug}/configure`}
                    className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] px-5 py-3 text-sm font-semibold text-[#102A43] transition-colors"
                  >
                    {pkg.isCustomizable
                      ? "Start Customizing"
                      : "Request Quote / Configure"}
                    <ArrowRight className="w-4 h-4" />
                  </Link>

                  {matchingCustomVariant && (
                    <div className="pt-3 border-t border-[#E2E8F0] text-center space-y-2">
                      <p className="text-xs text-[#475569]">
                        Want to choose your own places?
                      </p>
                      <Link
                        to={`/local-tours/${matchingCustomVariant.slug}/configure`}
                        data-testid="detail-customize-variant-link"
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#102A43] hover:underline"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#F5B800]" />
                        Customize this tour →
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            </aside>
          </CustomerContainer>
        </section>
      </main>

      {/* Lightbox Modal */}
      {lightboxImage && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#071D33]/85 flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div className="max-w-3xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl">
            <SafeTourImage
              src={lightboxImage.url}
              alt={lightboxImage.caption || pkg.destination}
              className="w-full max-h-[75vh] object-contain bg-[#071D33]"
            />
            {lightboxImage.caption && (
              <p className="p-3 text-sm text-[#102A43] text-center font-medium">
                {lightboxImage.caption}
              </p>
            )}
          </div>
        </div>
      )}

      <Footer />
      <FloatingWhatsAppButton contextDestination={pkg.destination} />
    </div>
  );
}
