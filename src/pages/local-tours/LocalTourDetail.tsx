import { useState } from "react";
import { Link, Navigate, useParams } from "react-router";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Car,
  Check,
  Clock,
  Hotel,
  Info,
  Loader2,
  MapPin,
  Route,
  ShieldAlert,
  Sparkles,
  Users,
  Briefcase,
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

  if (isLoading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ backgroundColor: "#001233" }}
      >
        <Loader2 className="w-8 h-8 text-[#FFD60A] animate-spin" />
      </div>
    );
  }

  if (isError || !pkg) {
    if (slug === "pune-to-mumbai-darshan-custom-pilot") {
      return <Navigate to="/local-tours/pune-to-mumbai-darshan" replace />;
    }
    return (
      <div
        className="min-h-screen flex flex-col"
        style={{ backgroundColor: "#001233" }}
      >
        <Navigation />
        <div className="flex-1 flex items-center justify-center px-6 pt-24 pb-20">
          <div className="max-w-md text-center space-y-4 bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-2xl p-8">
            <h1 className="font-display font-bold text-[#F7FFF7] text-2xl">
              Tour Package Not Found
            </h1>
            <p className="font-body text-sm text-[#CED0CE]">
              {error?.message ||
                "This tour package may be unpublished or unavailable."}
            </p>
            <Link
              to="/local-tours"
              className="inline-flex items-center gap-2 bg-[#FFD60A] text-[#001233] hover:bg-[#e6c109] font-body font-semibold text-sm px-5 py-2.5 rounded-xl"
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

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: "#001233" }}
    >
      <Navigation />

      {/* Header / Hero Section */}
      <header className="relative min-h-[420px] h-[54vh] max-h-[600px] overflow-hidden">
        <SafeTourImage
          src={pkg.heroImage}
          alt={pkg.title}
          loading="eager"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#001233] via-[#001233]/65 to-[#001233]/35" />

        <div className="absolute inset-x-0 bottom-0 px-6 md:px-12 pb-10">
          <div className="max-w-6xl mx-auto space-y-4">
            <Link
              to="/local-tours"
              className="inline-flex items-center gap-2 text-sm font-body text-[#FFD60A] hover:underline"
            >
              <ArrowLeft className="w-4 h-4" />
              All Local Tours
            </Link>

            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="space-y-3 max-w-3xl">
                <div className="flex flex-wrap items-center gap-4 text-xs font-mono-display uppercase tracking-wider text-[#FFD60A]">
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5" />
                    {pkg.departureCity} → {pkg.destination}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[#F7FFF7]/90">
                    <Clock className="w-3.5 h-3.5 text-[#FFD60A]" />
                    {pkg.isCustomizable
                      ? "Flexible Duration"
                      : formatDuration(pkg.durationDays, pkg.durationNights)}
                  </span>
                  {formatDistanceKm(pkg.totalDistanceKm) && (
                    <span className="inline-flex items-center gap-1.5 text-[#F7FFF7]/90">
                      <Route className="w-3.5 h-3.5 text-[#FFD60A]" />
                      {formatDistanceKm(pkg.totalDistanceKm)}
                    </span>
                  )}
                  {pkg.isCustomizable && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FFD60A]/15 border border-[#FFD60A]/40 text-[#FFD60A]">
                      <Sparkles className="w-3 h-3" />
                      Customizable Tour
                    </span>
                  )}
                </div>

                <h1
                  className="font-display font-bold text-[#F7FFF7] leading-tight"
                  style={{ fontSize: "clamp(2rem, 4.4vw, 3.6rem)" }}
                >
                  {pkg.title}
                </h1>

                {pkg.shortDescription && (
                  <p className="font-body text-[#CED0CE] text-base md:text-lg leading-relaxed">
                    {pkg.shortDescription}
                  </p>
                )}
              </div>

              <div className="shrink-0">
                <Link
                  to={`/local-tours/${pkg.slug}/configure`}
                  className="inline-flex items-center justify-center gap-2 bg-[#FFD60A] text-[#001233] hover:bg-[#e6c109] font-body font-semibold text-sm px-7 py-3.5 rounded-full shadow-lg transition-transform hover:scale-[1.02]"
                >
                  {pkg.isCustomizable ? "Configure Your Trip" : "Configure This Trip"}
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-6 md:px-12 py-12">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Left / Main Column */}
          <div className="lg:col-span-8 space-y-12">
            {/* Overview & Policies */}
            <section className="space-y-6">
              <h2 className="font-display font-bold text-[#F7FFF7] text-2xl md:text-3xl">
                Journey Overview
              </h2>

              {pkg.description ? (
                <p className="font-body text-[#CED0CE] leading-relaxed whitespace-pre-line">
                  {pkg.description}
                </p>
              ) : (
                <p className="font-body text-[#CED0CE]/80 text-sm">
                  Detailed description for this route is curated directly by our
                  Pune operations team.
                </p>
              )}

              {(inclusions.length > 0 || exclusions.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
                  {inclusions.length > 0 && (
                    <div className="bg-[#2B2D42]/25 border border-[#F7FFF7]/10 rounded-2xl p-6 space-y-3">
                      <h3 className="font-display font-bold text-[#F7FFF7] text-lg">
                        Inclusions
                      </h3>
                      <ul className="space-y-2.5">
                        {inclusions.map((item, idx) => (
                          <li
                            key={`${item}-${idx}`}
                            className="flex items-start gap-2.5 text-sm font-body text-[#CED0CE]"
                          >
                            <Check className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {exclusions.length > 0 && (
                    <div className="bg-[#2B2D42]/25 border border-[#F7FFF7]/10 rounded-2xl p-6 space-y-3">
                      <h3 className="font-display font-bold text-[#F7FFF7] text-lg">
                        Exclusions
                      </h3>
                      <ul className="space-y-2.5">
                        {exclusions.map((item, idx) => (
                          <li
                            key={`${item}-${idx}`}
                            className="flex items-start gap-2.5 text-sm font-body text-[#CED0CE]"
                          >
                            <X className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {(pkg.importantInformation || pkg.cancellationPolicy) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {pkg.importantInformation && (
                    <div className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 rounded-2xl p-5 space-y-2">
                      <h3 className="font-display font-semibold text-[#F7FFF7] text-base flex items-center gap-2">
                        <Info className="w-4 h-4 text-[#FFD60A]" />
                        Important Information
                      </h3>
                      <p className="text-sm font-body text-[#CED0CE] whitespace-pre-line leading-relaxed">
                        {pkg.importantInformation}
                      </p>
                    </div>
                  )}

                  {pkg.cancellationPolicy && (
                    <div className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 rounded-2xl p-5 space-y-2">
                      <h3 className="font-display font-semibold text-[#F7FFF7] text-base flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-[#FFD60A]" />
                        Cancellation Policy
                      </h3>
                      <p className="text-sm font-body text-[#CED0CE] whitespace-pre-line leading-relaxed">
                        {pkg.cancellationPolicy}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Image Gallery */}
            {galleryImages.length > 0 && (
              <section className="space-y-4">
                <h2 className="font-display font-bold text-[#F7FFF7] text-2xl">
                  Route Gallery
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {galleryImages.map((img, index) => (
                    <button
                      key={`${img.url}-${index}`}
                      type="button"
                      onClick={() =>
                        setLightboxImage({
                          url: img.url,
                          caption: img.caption || img.alt || pkg.title,
                        })
                      }
                      className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-[#F7FFF7]/10 text-left"
                    >
                      <SafeTourImage
                        src={img.url}
                        alt={img.alt || `${pkg.title} gallery ${index + 1}`}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      {img.caption && (
                        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#001233]/90 to-transparent px-3 py-2 text-xs text-[#F7FFF7] line-clamp-1">
                          {img.caption}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Day-Wise Itinerary */}
            <section className="space-y-5">
              <div className="flex items-center justify-between gap-4">
                <h2 className="font-display font-bold text-[#F7FFF7] text-2xl md:text-3xl">
                  Day-Wise Itinerary
                </h2>
                <span className="text-xs font-mono-display text-[#CED0CE]">
                  {pkg.itineraryDays.length}{" "}
                  {pkg.itineraryDays.length === 1 ? "Day" : "Days"}
                </span>
              </div>

              {pkg.itineraryDays.length === 0 ? (
                <div className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 rounded-2xl p-6 text-sm text-[#CED0CE]">
                  Detailed day schedule will be shared by Royal Pravas based on
                  your pickup timing.
                </div>
              ) : (
                <div className="space-y-6">
                  {pkg.itineraryDays.map((day) => (
                    <div
                      key={day.id}
                      className="relative pl-6 md:pl-8 border-l border-[#FFD60A]/30 space-y-4"
                    >
                      <span className="absolute -left-[9px] top-1.5 w-4 h-4 rounded-full bg-[#FFD60A] border-4 border-[#001233]" />

                      <div className="bg-[#2B2D42]/25 border border-[#F7FFF7]/10 rounded-2xl p-5 md:p-6 space-y-4">
                        <div className="space-y-1.5">
                          <span className="inline-block font-mono-display text-xs uppercase tracking-widest text-[#FFD60A]">
                            Day {day.dayNumber}
                          </span>
                          <h3 className="font-display font-bold text-[#F7FFF7] text-xl">
                            {day.title}
                          </h3>
                          {day.description && (
                            <p className="text-sm font-body text-[#CED0CE] leading-relaxed">
                              {day.description}
                            </p>
                          )}
                        </div>

                        {day.items.length > 0 && (
                          <div className="space-y-3 pt-2 border-t border-[#F7FFF7]/10">
                            {day.items.map((item) => (
                              <div
                                key={item.id}
                                className="bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl p-4 space-y-2"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <h4 className="font-body font-semibold text-[#F7FFF7] text-sm">
                                    {item.title}
                                  </h4>
                                  <span className="text-[11px] font-mono-display uppercase px-2.5 py-0.5 rounded-full bg-[#FFD60A]/10 text-[#FFD60A]">
                                    {ACTIVITY_LABELS[item.activityType] ??
                                      item.activityType}
                                  </span>
                                </div>

                                {(item.location ||
                                  item.arrivalTime ||
                                  item.departureTime) && (
                                  <div className="flex flex-wrap gap-4 text-xs text-[#CED0CE]/85">
                                    {item.location && (
                                      <span className="inline-flex items-center gap-1">
                                        <MapPin className="w-3.5 h-3.5 text-[#FFD60A]" />
                                        {item.location}
                                      </span>
                                    )}
                                    {(item.arrivalTime || item.departureTime) && (
                                      <span className="inline-flex items-center gap-1">
                                        <Clock className="w-3.5 h-3.5 text-[#FFD60A]" />
                                        {item.arrivalTime && item.departureTime
                                          ? `${item.arrivalTime} – ${item.departureTime}`
                                          : item.arrivalTime
                                            ? `Arrival ${item.arrivalTime}`
                                            : `Departure ${item.departureTime}`}
                                      </span>
                                    )}
                                  </div>
                                )}

                                {item.description && (
                                  <p className="text-xs font-body text-[#CED0CE] leading-relaxed">
                                    {item.description}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Hotels Information */}
            <section className="space-y-5">
              <div className="flex items-center gap-2.5">
                <Hotel className="w-6 h-6 text-[#FFD60A]" />
                <h2 className="font-display font-bold text-[#F7FFF7] text-2xl md:text-3xl">
                  Accommodation &amp; Hotel Stays
                </h2>
              </div>

              <div className="bg-amber-500/10 border border-amber-400/25 rounded-xl p-4 flex items-start gap-3">
                <Info className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                <p className="text-xs md:text-sm font-body text-[#CED0CE] leading-relaxed">
                  Hotel stays listed here reflect planned itinerary options and
                  are subject to{" "}
                  <strong className="text-[#F7FFF7]">
                    manual confirmation by Royal Pravas
                  </strong>{" "}
                  based on your selected travel dates and room availability.
                </p>
              </div>

              {pkg.hotels.length === 0 ? (
                <div className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 rounded-2xl p-6 text-sm text-[#CED0CE]">
                  {pkg.durationNights === 0
                    ? "This is a same-day tour with no overnight hotel stay required."
                    : "Hotel stay options are arranged and confirmed manually by Royal Pravas upon enquiry."}
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {pkg.hotels.map((hotel) => {
                    const amenities = Array.isArray(hotel.amenities)
                      ? hotel.amenities
                      : [];
                    return (
                      <div
                        key={hotel.id}
                        className="bg-[#2B2D42]/25 border border-[#F7FFF7]/10 rounded-2xl overflow-hidden flex flex-col"
                      >
                        {hotel.image && (
                          <div className="h-44 overflow-hidden">
                            <SafeTourImage
                              src={hotel.image}
                              alt={hotel.name}
                              className="w-full h-full object-cover"
                            />
                          </div>
                        )}

                        <div className="p-5 space-y-3 flex-1">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="font-display font-bold text-[#F7FFF7] text-lg">
                                {hotel.name}
                              </h3>
                              <p className="text-xs text-[#CED0CE] flex items-center gap-1 mt-0.5">
                                <MapPin className="w-3.5 h-3.5 text-[#FFD60A]" />
                                {hotel.location}
                              </p>
                            </div>
                            {hotel.hotelCategory && (
                              <span className="text-[11px] font-mono-display px-2.5 py-0.5 rounded-full bg-[#FFD60A]/15 text-[#FFD60A] shrink-0">
                                {hotel.hotelCategory}
                              </span>
                            )}
                          </div>

                          {hotel.roomInformation && (
                            <p className="text-xs text-[#F7FFF7]/90">
                              <strong>Room Type:</strong> {hotel.roomInformation}
                            </p>
                          )}

                          {(hotel.checkInTime || hotel.checkOutTime) && (
                            <div className="flex flex-wrap gap-4 text-xs text-[#CED0CE]">
                              {hotel.checkInTime && (
                                <span>Check-in: {hotel.checkInTime}</span>
                              )}
                              {hotel.checkOutTime && (
                                <span>Check-out: {hotel.checkOutTime}</span>
                              )}
                            </div>
                          )}

                          {hotel.notes && (
                            <p className="text-xs text-[#CED0CE]/85 leading-relaxed">
                              {hotel.notes}
                            </p>
                          )}

                          {amenities.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {amenities.slice(0, 6).map((a) => (
                                <span
                                  key={a}
                                  className="text-[11px] bg-[#001233]/60 border border-[#F7FFF7]/10 text-[#CED0CE] px-2 py-0.5 rounded-md"
                                >
                                  {a}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Optional Add-ons */}
            {pkg.addons.length > 0 && (
              <section className="space-y-4">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-5 h-5 text-[#FFD60A]" />
                  <h2 className="font-display font-bold text-[#F7FFF7] text-2xl">
                    Available Add-ons &amp; Experiences
                  </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {pkg.addons.map((addon) => (
                    <div
                      key={addon.id}
                      className="bg-[#2B2D42]/25 border border-[#F7FFF7]/10 rounded-xl p-5 flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-body font-semibold text-[#F7FFF7] text-sm">
                            {addon.name}
                          </h3>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#F7FFF7]/10 text-[#CED0CE]">
                            {addon.isOptional ? "Optional" : "Included Add-on"}
                          </span>
                        </div>
                        {addon.description && (
                          <p className="text-xs text-[#CED0CE]/85 leading-relaxed">
                            {addon.description}
                          </p>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <p className="font-mono-display font-bold text-[#FFD60A] text-sm">
                          {formatInrFromPaise(addon.pricePaise)}
                        </p>
                        <p className="text-[11px] text-[#CED0CE]/75">
                          {addon.pricingType === "per_person"
                            ? "per person"
                            : "fixed"}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Vehicle Preview Section */}
            <section className="space-y-5">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <Car className="w-6 h-6 text-[#FFD60A]" />
                  <h2 className="font-display font-bold text-[#F7FFF7] text-2xl md:text-3xl">
                    Vehicle Options &amp; Listed Rates
                  </h2>
                </div>
                <p className="text-xs md:text-sm font-body text-[#CED0CE]">
                  Listed amounts reflect base package vehicle tariffs. Final
                  booking quotes depend on selected travel dates, seasonal rules,
                  add-ons, and manual confirmation by Royal Pravas.
                </p>
              </div>

              {pkg.vehicles.length === 0 ? (
                <div className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 rounded-2xl p-6 text-sm text-[#CED0CE]">
                  Vehicle rates for this route are provided upon request by our
                  Pune operations team.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {pkg.vehicles.map((vehicle) => {
                    const features = Array.isArray(vehicle.features)
                      ? vehicle.features
                      : [];
                    return (
                      <div
                        key={vehicle.pricingId}
                        className="bg-[#2B2D42]/25 border border-[#F7FFF7]/10 rounded-2xl overflow-hidden flex flex-col justify-between"
                      >
                        <div>
                          {vehicle.image && (
                            <div className="h-44 overflow-hidden bg-[#001233]/50">
                              <SafeTourImage
                                src={vehicle.image}
                                alt={vehicle.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                          )}

                          <div className="p-5 space-y-3">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h3 className="font-display font-bold text-[#F7FFF7] text-lg">
                                  {vehicle.name}
                                </h3>
                                <p className="text-xs text-[#FFD60A] font-mono-display uppercase tracking-wider">
                                  {vehicle.category}
                                </p>
                              </div>
                              <div className="text-right">
                                <p className="text-[11px] text-[#CED0CE]/70">
                                  Listed Base Rate
                                </p>
                                <p className="font-mono-display font-bold text-[#FFD60A] text-lg">
                                  {formatInrFromPaise(vehicle.basePricePaise)}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-4 text-xs text-[#CED0CE]">
                              <span className="inline-flex items-center gap-1.5">
                                <Users className="w-3.5 h-3.5 text-[#FFD60A]" />
                                Up to {vehicle.passengerCapacity} passengers
                              </span>
                              <span className="inline-flex items-center gap-1.5">
                                <Briefcase className="w-3.5 h-3.5 text-[#FFD60A]" />
                                {vehicle.luggageCapacity} luggage bags
                              </span>
                            </div>

                            {vehicle.description && (
                              <p className="text-xs text-[#CED0CE]/85 leading-relaxed">
                                {vehicle.description}
                              </p>
                            )}

                            <div className="bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl p-3 text-xs text-[#CED0CE] space-y-1">
                              <div className="flex justify-between">
                                <span>Included Distance</span>
                                <span className="text-[#F7FFF7] font-semibold">
                                  {vehicle.includedKm.toLocaleString("en-IN")} km
                                </span>
                              </div>
                              <div className="flex justify-between">
                                <span>Extra km Rate</span>
                                <span className="text-[#F7FFF7] font-semibold">
                                  {formatInrFromPaise(vehicle.extraKmRatePaise)}
                                  /km
                                </span>
                              </div>
                              {vehicle.driverAllowancePaise > 0 && (
                                <div className="flex justify-between">
                                  <span>Driver Allowance</span>
                                  <span className="text-[#F7FFF7]">
                                    {formatInrFromPaise(
                                      vehicle.driverAllowancePaise,
                                    )}
                                  </span>
                                </div>
                              )}
                              {vehicle.additionalChargesPaise > 0 && (
                                <div className="flex justify-between">
                                  <span>Additional Listed Charges</span>
                                  <span className="text-[#F7FFF7]">
                                    {formatInrFromPaise(
                                      vehicle.additionalChargesPaise,
                                    )}
                                  </span>
                                </div>
                              )}
                            </div>

                            {features.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {features.map((feat) => (
                                  <span
                                    key={feat}
                                    className="text-[11px] bg-[#001233]/60 border border-[#F7FFF7]/10 text-[#CED0CE] px-2 py-0.5 rounded-md"
                                  >
                                    {feat}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="px-5 pb-5">
                          <Link
                            to={`/local-tours/${pkg.slug}/configure?vehicle=${vehicle.vehicleId}`}
                            className="w-full inline-flex items-center justify-center gap-2 border border-[#FFD60A]/45 text-[#FFD60A] hover:bg-[#FFD60A] hover:text-[#001233] font-body font-semibold text-xs py-2.5 rounded-xl transition-colors"
                          >
                            Configure with {vehicle.name}
                            <ArrowRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Right / Sticky Trip Summary Sidebar */}
          <aside className="lg:col-span-4">
            <div className="lg:sticky lg:top-24 bg-[#2B2D42]/30 border border-[#F7FFF7]/15 rounded-2xl p-6 space-y-6">
              <div>
                <p className="text-xs font-mono-display uppercase tracking-widest text-[#FFD60A] mb-1">
                  Private Vehicle Package
                </p>
                <h3 className="font-display font-bold text-[#F7FFF7] text-2xl">
                  {pkg.title}
                </h3>
              </div>

              <div className="space-y-3 text-sm border-y border-[#F7FFF7]/10 py-4">
                <div className="flex justify-between text-[#CED0CE]">
                  <span>Departure City</span>
                  <span className="text-[#F7FFF7] font-medium">
                    {pkg.departureCity}
                  </span>
                </div>
                <div className="flex justify-between text-[#CED0CE]">
                  <span>Destination</span>
                  <span className="text-[#F7FFF7] font-medium">
                    {pkg.destination}
                  </span>
                </div>
                <div className="flex justify-between text-[#CED0CE]">
                  <span>Duration</span>
                  <span className="text-[#F7FFF7] font-medium">
                    {pkg.isCustomizable
                      ? "Flexible Duration"
                      : formatDuration(pkg.durationDays, pkg.durationNights)}
                  </span>
                </div>
                {formatDistanceKm(pkg.totalDistanceKm) && (
                  <div className="flex justify-between text-[#CED0CE]">
                    <span>Estimated Route</span>
                    <span className="text-[#F7FFF7] font-medium">
                      {formatDistanceKm(pkg.totalDistanceKm)}
                    </span>
                  </div>
                )}
              </div>

              {pkg.isCustomizable && !pkg.customerPricingEnabled ? (
                <p className="text-xs text-[#CED0CE]">
                  Personalized quotation provided after reviewing your selected
                  attractions, vehicle, and travel dates.
                </p>
              ) : startingPricePaise !== null ? (
                <div className="space-y-1">
                  <p className="text-xs text-[#CED0CE]">
                    Listed vehicle options starting from
                  </p>
                  <p className="font-mono-display font-bold text-[#FFD60A] text-2xl">
                    {formatInrFromPaise(startingPricePaise)}
                  </p>
                  <p className="text-[11px] text-[#CED0CE]/75">
                    Excludes seasonal adjustments &amp; optional add-ons until
                    final confirmation.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-[#CED0CE]">
                  Select your travel dates and preferences in the trip
                  configurator for a custom quote.
                </p>
              )}

              <Link
                to={`/local-tours/${pkg.slug}/configure`}
                className="w-full bg-[#FFD60A] text-[#001233] hover:bg-[#e6c109] font-body font-semibold text-sm py-3.5 px-6 rounded-xl inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Calendar className="w-4 h-4" />
                {pkg.isCustomizable ? "Configure Your Trip" : "Configure Trip"}
              </Link>
            </div>
          </aside>
        </div>
      </main>

      {/* Lightbox Modal for Gallery */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-[#001233] border border-[#F7FFF7]/15 rounded-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              aria-label="Close image preview"
              onClick={() => setLightboxImage(null)}
              className="absolute top-3 right-3 z-10 bg-[#001233]/80 text-[#F7FFF7] hover:text-[#FFD60A] p-2 rounded-full"
            >
              <X className="w-5 h-5" />
            </button>
            <SafeTourImage
              src={lightboxImage.url}
              alt={lightboxImage.caption || pkg.title}
              className="w-full max-h-[75vh] object-contain bg-black"
            />
            {lightboxImage.caption && (
              <p className="p-4 text-sm font-body text-[#CED0CE]">
                {lightboxImage.caption}
              </p>
            )}
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
