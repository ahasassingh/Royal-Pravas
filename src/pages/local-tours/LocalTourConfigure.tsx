import { useMemo, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router";
import { toast } from "sonner";
import {
  ArrowLeft,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  MapPin,
  MessageSquare,
  Phone,
  Route,
  Send,
  Sparkles,
  Users,
  Briefcase,
  AlertTriangle,
} from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/sections/Footer";
import FloatingWhatsAppButton from "@/components/customer/FloatingWhatsAppButton";
import { computeTripDurationLabel } from "@/lib/uploadImage";
import { trpc } from "@/providers/trpc";
import CustomLocalTourConfigurator from "@/components/local-tours/CustomLocalTourConfigurator";
import SafeTourImage from "./SafeTourImage";
import {
  addDaysToIsoDate,
  formatDistanceKm,
  formatDuration,
  formatInrFromPaise,
  generateIdempotencyKey,
  todayIsoLocal,
  validateTripConfiguration,
} from "./utils";

export default function LocalTourConfigure() {
  const { slug } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();

  const {
    data: pkg,
    isLoading: pkgLoading,
    isError: pkgIsError,
    error: pkgError,
  } = trpc.localTour.getBySlug.useQuery(
    { slug: slug ?? "" },
    { enabled: Boolean(slug) },
  );

  const packageId = pkg?.id ?? 0;

  const { data: packageVehicles, isLoading: vehiclesLoading } =
    trpc.localTour.getPackageVehicles.useQuery(
      { packageId },
      { enabled: packageId > 0 },
    );

  const { data: packageAddons, isLoading: addonsLoading } =
    trpc.localTour.getPackageAddons.useQuery(
      { packageId },
      { enabled: packageId > 0 },
    );

  const availableVehicles = useMemo(
    () => packageVehicles ?? [],
    [packageVehicles],
  );
  const availableAddons = useMemo(() => packageAddons ?? [], [packageAddons]);

  const requestedVehicleParam = searchParams.get("vehicle");
  const initialRequestedVehicleId = requestedVehicleParam
    ? Number.parseInt(requestedVehicleParam, 10)
    : null;

  const [selectedVehicleId, setSelectedVehicleId] = useState<number | null>(
    null,
  );
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [adultsInput, setAdultsInput] = useState("2");
  const [childrenInput, setChildrenInput] = useState("0");
  const [pickupLocation, setPickupLocation] = useState("");
  const [selectedAddonIds, setSelectedAddonIds] = useState<number[]>([]);

  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    generateIdempotencyKey("enq"),
  );
  const [submittedResult, setSubmittedResult] = useState<{
    enquiryId: number;
    status: string;
    indicativePricePaise: number;
    confirmationMessage: string;
    whatsappUrl: string;
  } | null>(null);

  const effectiveVehicleId = useMemo(() => {
    if (availableVehicles.length === 0) return null;
    if (
      selectedVehicleId !== null &&
      availableVehicles.some((v) => v.vehicleId === selectedVehicleId)
    ) {
      return selectedVehicleId;
    }
    if (
      initialRequestedVehicleId !== null &&
      availableVehicles.some((v) => v.vehicleId === initialRequestedVehicleId)
    ) {
      return initialRequestedVehicleId;
    }
    return availableVehicles[0].vehicleId;
  }, [availableVehicles, initialRequestedVehicleId, selectedVehicleId]);

  const parsedAdults = Number.parseInt(adultsInput, 10);
  const parsedChildren = Number.parseInt(childrenInput || "0", 10);

  const validation = useMemo(
    () =>
      validateTripConfiguration({
        packageId: pkg?.id ?? null,
        vehicleId: effectiveVehicleId,
        availableVehicles,
        startDate,
        endDate,
        adults: Number.isFinite(parsedAdults) ? parsedAdults : 0,
        children: Number.isFinite(parsedChildren) ? parsedChildren : -1,
        pickupLocation,
      }),
    [
      availableVehicles,
      effectiveVehicleId,
      endDate,
      parsedAdults,
      parsedChildren,
      pickupLocation,
      pkg?.id,
      startDate,
    ],
  );

  const selectedAddonsPayload = useMemo(
    () => selectedAddonIds.map((addonId) => ({ addonId, quantity: 1 })),
    [selectedAddonIds],
  );

  const canFetchPrice = Boolean(
    packageId > 0 &&
      effectiveVehicleId &&
      !validation.errors.vehicle &&
      !validation.errors.startDate &&
      !validation.errors.endDate &&
      !validation.errors.passengers,
  );

  const {
    data: authoritativeQuote,
    isFetching: quoteLoading,
    error: quoteError,
  } = trpc.localTour.calculatePrice.useQuery(
    {
      packageId,
      vehicleId: effectiveVehicleId ?? 0,
      travelDate: startDate,
      returnDate: endDate || null,
      adults: Number.isFinite(parsedAdults) ? parsedAdults : 1,
      children: Number.isFinite(parsedChildren) ? parsedChildren : 0,
      pickupLocation: pickupLocation.trim() || null,
      selectedAddons: selectedAddonsPayload,
    },
    { enabled: canFetchPrice },
  );

  const submitEnquiryMutation = trpc.localTour.submitEnquiry.useMutation({
    onSuccess: (res) => {
      toast.success("Enquiry submitted successfully");
      setSubmittedResult({
        enquiryId: res.enquiryId,
        status: res.status,
        indicativePricePaise: res.indicativePricePaise,
        confirmationMessage: res.confirmationMessage,
        whatsappUrl: res.whatsappUrl,
      });
    },
    onError: (err) => {
      toast.error(err.message);
    },
  });

  const rotateIdempotencyKey = () => {
    setIdempotencyKey(generateIdempotencyKey("enq"));
  };

  const today = todayIsoLocal();
  const computedTripDuration = useMemo(
    () => computeTripDurationLabel(startDate, endDate),
    [startDate, endDate],
  );

  const handleStartDateChange = (nextStart: string) => {
    setStartDate(nextStart);
    if (nextStart && !endDate && pkg) {
      const offsetDays = Math.max(0, pkg.durationDays - 1);
      setEndDate(addDaysToIsoDate(nextStart, offsetDays));
    }
    rotateIdempotencyKey();
  };

  const toggleAddon = (addonId: number) => {
    setSelectedAddonIds((prev) =>
      prev.includes(addonId)
        ? prev.filter((id) => id !== addonId)
        : [...prev, addonId],
    );
    rotateIdempotencyKey();
  };

  const handleSubmitEnquiry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pkg || !effectiveVehicleId || !validation.isValid) {
      toast.error("Please complete all required trip details before submitting.");
      return;
    }
    if (customerName.trim().length < 2) {
      toast.error("Please enter your full name.");
      return;
    }
    if (!/^[+\d][\d\s-]{7,19}$/.test(phone.trim())) {
      toast.error("Please enter a valid contact phone number.");
      return;
    }

    submitEnquiryMutation.mutate({
      packageId: pkg.id,
      vehicleId: effectiveVehicleId,
      customerName: customerName.trim(),
      phone: phone.trim(),
      email: email.trim() || null,
      travelDate: startDate,
      returnDate: endDate || null,
      adults: Number.isFinite(parsedAdults) ? parsedAdults : 1,
      children: Number.isFinite(parsedChildren) ? parsedChildren : 0,
      pickupLocation: pickupLocation.trim(),
      selectedAddons: selectedAddonsPayload,
      message: message.trim() || null,
      idempotencyKey,
    });
  };

  const chosenAddons = useMemo(
    () => availableAddons.filter((addon) => selectedAddonIds.includes(addon.id)),
    [availableAddons, selectedAddonIds],
  );

  if (pkgLoading) {
    return (
      <div className="rp-customer min-h-screen flex items-center justify-center bg-[#F3F8FC]">
        <Loader2 className="w-8 h-8 text-[#102A43] animate-spin" />
      </div>
    );
  }

  if (pkgIsError || !pkg) {
    if (slug === "pune-to-mumbai-darshan-custom-pilot") {
      return (
        <Navigate to="/local-tours/pune-to-mumbai-darshan/configure" replace />
      );
    }
    return (
      <div className="rp-customer min-h-screen flex flex-col bg-[#F3F8FC]">
        <Navigation />
        <div className="flex-1 flex items-center justify-center px-6 pt-28 pb-20">
          <div className="max-w-md text-center space-y-4 bg-white border border-[#E2E8F0] rounded-2xl p-8 shadow-sm">
            <h1 className="rp-heading font-bold text-[#102A43] text-2xl">
              Package Unavailable
            </h1>
            <p className="text-sm text-[#475569]">
              {pkgError?.message ||
                "This local tour package could not be loaded for configuration."}
            </p>
            <Link
              to="/local-tours"
              className="inline-flex items-center gap-2 bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-semibold text-sm px-5 py-2.5 rounded-xl transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Local Tours
            </Link>
          </div>
        </div>
        <Footer />
        <FloatingWhatsAppButton />
      </div>
    );
  }

  if (pkg.isCustomizable) {
    return (
      <div className="rp-customer min-h-screen flex flex-col bg-[#F3F8FC]">
        <Navigation />
        <main className="flex-1">
          <CustomLocalTourConfigurator
            pkg={{
              id: pkg.id,
              title: pkg.title,
              slug: pkg.slug,
              departureCity: pkg.departureCity,
              destination: pkg.destination,
              maxDurationDays: pkg.maxDurationDays ?? 5,
              oneDaySupported: pkg.oneDaySupported ?? true,
              oneDayDisabledReason: pkg.oneDayDisabledReason ?? null,
              customizableAttractions: pkg.customizableAttractions ?? [],
              customizableHotels: pkg.customizableHotels ?? [],
              vehicles: availableVehicles,
              addons: availableAddons,
            }}
          />
        </main>
        <Footer />
        <FloatingWhatsAppButton />
      </div>
    );
  }

  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ backgroundColor: "#001233" }}
    >
      <Navigation />

      <div className="flex-1 pt-28 pb-20 px-6 md:px-12">
        <div className="max-w-6xl mx-auto space-y-8">
          {/* Header Breadcrumb */}
          <div className="space-y-3 border-b border-[#F7FFF7]/10 pb-6">
            <Link
              to={`/local-tours/${pkg.slug}`}
              className="inline-flex items-center gap-2 text-sm font-body text-[#FFD60A] hover:underline"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to {pkg.title}
            </Link>

            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <p className="font-mono-display text-xs uppercase tracking-widest text-[#FFD60A] mb-1">
                  Trip Configurator
                </p>
                <h1
                  className="font-display font-bold text-[#F7FFF7]"
                  style={{ fontSize: "clamp(1.75rem, 3.5vw, 2.8rem)" }}
                >
                  Configure Your {pkg.title}
                </h1>
              </div>

              <div className="flex flex-wrap gap-4 text-xs text-[#CED0CE]">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#FFD60A]" />
                  {pkg.departureCity} → {pkg.destination}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#FFD60A]" />
                  {formatDuration(pkg.durationDays, pkg.durationNights)}
                </span>
                {formatDistanceKm(pkg.totalDistanceKm) && (
                  <span className="inline-flex items-center gap-1.5">
                    <Route className="w-3.5 h-3.5 text-[#FFD60A]" />
                    {formatDistanceKm(pkg.totalDistanceKm)}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left / Configuration Controls */}
            <div className="lg:col-span-8 space-y-8">
              {/* 1. Vehicle Selection */}
              <section className="bg-[#2B2D42]/25 border border-[#F7FFF7]/10 rounded-2xl p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <Car className="w-5 h-5 text-[#FFD60A]" />
                  <h2 className="font-display font-bold text-[#F7FFF7] text-xl">
                    1. Select Your Private Vehicle
                  </h2>
                </div>

                {vehiclesLoading ? (
                  <div className="flex items-center gap-2 py-6 text-sm text-[#CED0CE]">
                    <Loader2 className="w-4 h-4 text-[#FFD60A] animate-spin" />
                    Loading package vehicles...
                  </div>
                ) : availableVehicles.length === 0 ? (
                  <div className="bg-[#001233]/60 border border-[#F7FFF7]/10 rounded-xl p-5 text-sm text-[#CED0CE]">
                    No active vehicle rates are currently published for this
                    package.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {availableVehicles.map((vehicle) => {
                      const isSelected =
                        effectiveVehicleId === vehicle.vehicleId;
                      const features = Array.isArray(vehicle.features)
                        ? vehicle.features
                        : [];

                      return (
                        <button
                          key={vehicle.pricingId}
                          type="button"
                          onClick={() => {
                            setSelectedVehicleId(vehicle.vehicleId);
                            rotateIdempotencyKey();
                          }}
                          aria-pressed={isSelected}
                          className={`text-left rounded-xl border p-4 transition-all flex flex-col justify-between gap-3 ${
                            isSelected
                              ? "bg-[#FFD60A]/10 border-[#FFD60A]"
                              : "bg-[#001233]/50 border-[#F7FFF7]/10 hover:border-[#F7FFF7]/30"
                          }`}
                        >
                          <div className="space-y-3">
                            {vehicle.image && (
                              <div className="h-32 overflow-hidden rounded-lg bg-[#001233]">
                                <SafeTourImage
                                  src={vehicle.image}
                                  alt={vehicle.name}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            )}

                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h3 className="font-display font-bold text-[#F7FFF7] text-base">
                                  {vehicle.name}
                                </h3>
                                <p className="text-[11px] font-mono-display uppercase text-[#FFD60A]">
                                  {vehicle.category}
                                </p>
                              </div>
                              <span
                                className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 ${
                                  isSelected
                                    ? "bg-[#FFD60A] border-[#FFD60A] text-[#001233]"
                                    : "border-[#F7FFF7]/30"
                                }`}
                              >
                                {isSelected && <Check className="w-3.5 h-3.5" />}
                              </span>
                            </div>

                            <div className="flex flex-wrap gap-3 text-xs text-[#CED0CE]">
                              <span className="inline-flex items-center gap-1">
                                <Users className="w-3.5 h-3.5 text-[#FFD60A]" />
                                Max {vehicle.passengerCapacity} passengers
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <Briefcase className="w-3.5 h-3.5 text-[#FFD60A]" />
                                {vehicle.luggageCapacity} bags
                              </span>
                            </div>

                            {features.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {features.slice(0, 4).map((f) => (
                                  <span
                                    key={f}
                                    className="text-[11px] bg-[#2B2D42]/60 text-[#CED0CE] px-2 py-0.5 rounded"
                                  >
                                    {f}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          <div className="pt-3 border-t border-[#F7FFF7]/10 flex items-baseline justify-between gap-2">
                            <span className="text-[11px] text-[#CED0CE]/80">
                              {vehicle.includedKm} km incl. ·{" "}
                              {formatInrFromPaise(vehicle.extraKmRatePaise)}/km
                              extra
                            </span>
                            <span className="font-mono-display font-bold text-[#FFD60A] text-sm">
                              {formatInrFromPaise(vehicle.basePricePaise)}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {validation.errors.vehicle && (
                  <p className="text-xs text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    {validation.errors.vehicle}
                  </p>
                )}
              </section>

              {/* 2. Travel Dates */}
              <section className="bg-[#2B2D42]/25 border border-[#F7FFF7]/10 rounded-2xl p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-5 h-5 text-[#FFD60A]" />
                  <h2 className="font-display font-bold text-[#F7FFF7] text-xl">
                    2. Choose Travel Dates
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="lt-start-date"
                      className="block text-xs font-body text-[#CED0CE] mb-1.5"
                    >
                      Travel Start Date *
                    </label>
                    <input
                      id="lt-start-date"
                      type="date"
                      min={today}
                      value={startDate}
                      onChange={(e) => handleStartDateChange(e.target.value)}
                      className="w-full bg-[#001233]/75 border border-[#F7FFF7]/15 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                    />
                    {validation.errors.startDate && (
                      <p className="text-xs text-red-400 mt-1.5">
                        {validation.errors.startDate}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="lt-end-date"
                      className="block text-xs font-body text-[#CED0CE] mb-1.5"
                    >
                      Travel End Date *
                    </label>
                    <input
                      id="lt-end-date"
                      type="date"
                      min={startDate && startDate >= today ? startDate : today}
                      value={endDate}
                      onChange={(e) => {
                        setEndDate(e.target.value);
                        rotateIdempotencyKey();
                      }}
                      className="w-full bg-[#001233]/75 border border-[#F7FFF7]/15 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                    />
                    {validation.errors.endDate && (
                      <p className="text-xs text-red-400 mt-1.5">
                        {validation.errors.endDate}
                      </p>
                    )}
                  </div>
                </div>

                {computedTripDuration && (
                  <div className="inline-flex items-center gap-2 bg-[#FFD60A]/10 border border-[#FFD60A]/30 text-[#FFD60A] text-xs font-medium px-3.5 py-1.5 rounded-lg">
                    <Clock className="w-3.5 h-3.5" />
                    Selected Trip Duration: {computedTripDuration}
                  </div>
                )}

                <p className="text-xs text-[#CED0CE]/80 flex items-start gap-2">
                  <Info className="w-4 h-4 text-[#FFD60A] shrink-0 mt-0.5" />
                  Vehicle dispatch and hotel stays for your preferred dates are
                  manually confirmed by Royal Pravas.
                </p>
              </section>

              {/* 3. Passengers & Pickup */}
              <section className="bg-[#2B2D42]/25 border border-[#F7FFF7]/10 rounded-2xl p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <Users className="w-5 h-5 text-[#FFD60A]" />
                  <h2 className="font-display font-bold text-[#F7FFF7] text-xl">
                    3. Passengers &amp; Pickup Details
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="lt-adults"
                      className="block text-xs font-body text-[#CED0CE] mb-1.5"
                    >
                      Adults (12+ yrs) *
                    </label>
                    <input
                      id="lt-adults"
                      type="number"
                      min={1}
                      step={1}
                      value={adultsInput}
                      onChange={(e) => {
                        setAdultsInput(e.target.value);
                        rotateIdempotencyKey();
                      }}
                      className="w-full bg-[#001233]/75 border border-[#F7FFF7]/15 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="lt-children"
                      className="block text-xs font-body text-[#CED0CE] mb-1.5"
                    >
                      Children
                    </label>
                    <input
                      id="lt-children"
                      type="number"
                      min={0}
                      step={1}
                      value={childrenInput}
                      onChange={(e) => {
                        setChildrenInput(e.target.value);
                        rotateIdempotencyKey();
                      }}
                      className="w-full bg-[#001233]/75 border border-[#F7FFF7]/15 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
                    />
                  </div>
                </div>

                {validation.errors.passengers && (
                  <div className="bg-red-500/10 border border-red-400/25 rounded-xl px-4 py-3 text-xs text-red-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>{validation.errors.passengers}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="lt-pickup"
                    className="block text-xs font-body text-[#CED0CE] mb-1.5"
                  >
                    Pickup Location in {pkg.departureCity} *
                  </label>
                  <input
                    id="lt-pickup"
                    type="text"
                    value={pickupLocation}
                    onChange={(e) => {
                      setPickupLocation(e.target.value);
                      rotateIdempotencyKey();
                    }}
                    placeholder={`e.g. Railway Station, Airport, or locality in ${pkg.departureCity}`}
                    className="w-full bg-[#001233]/75 border border-[#F7FFF7]/15 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] placeholder:text-[#CED0CE]/50 focus:outline-none focus:border-[#FFD60A]"
                  />
                  {validation.errors.pickupLocation && (
                    <p className="text-xs text-amber-300 mt-1.5">
                      {validation.errors.pickupLocation}
                    </p>
                  )}
                </div>
              </section>

              {/* 4. Optional Add-ons */}
              <section className="bg-[#2B2D42]/25 border border-[#F7FFF7]/10 rounded-2xl p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-5 h-5 text-[#FFD60A]" />
                  <h2 className="font-display font-bold text-[#F7FFF7] text-xl">
                    4. Optional Add-ons
                  </h2>
                </div>

                {addonsLoading ? (
                  <div className="flex items-center gap-2 py-4 text-sm text-[#CED0CE]">
                    <Loader2 className="w-4 h-4 text-[#FFD60A] animate-spin" />
                    Loading optional add-ons...
                  </div>
                ) : availableAddons.length === 0 ? (
                  <p className="text-sm text-[#CED0CE]/80">
                    No optional add-ons are configured for this package.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {availableAddons.map((addon) => {
                      const checked = selectedAddonIds.includes(addon.id);
                      return (
                        <label
                          key={addon.id}
                          className={`flex items-start justify-between gap-4 p-4 rounded-xl border cursor-pointer transition-colors ${
                            checked
                              ? "bg-[#FFD60A]/10 border-[#FFD60A]"
                              : "bg-[#001233]/50 border-[#F7FFF7]/10 hover:border-[#F7FFF7]/25"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleAddon(addon.id)}
                              className="mt-1 rounded border-[#F7FFF7]/20 bg-[#001233] text-[#FFD60A]"
                            />
                            <div>
                              <p className="font-body font-semibold text-[#F7FFF7] text-sm">
                                {addon.name}
                              </p>
                              {addon.description && (
                                <p className="text-xs text-[#CED0CE]/80 mt-0.5">
                                  {addon.description}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <p className="font-mono-display font-bold text-[#FFD60A] text-sm">
                              {formatInrFromPaise(addon.pricePaise)}
                            </p>
                            <p className="text-[11px] text-[#CED0CE]/75">
                              {addon.pricingType === "per_person"
                                ? "per person"
                                : "fixed per booking"}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* 5. Customer Contact Details & Enquiry Submission */}
              <section className="bg-[#2B2D42]/25 border border-[#F7FFF7]/10 rounded-2xl p-6 space-y-5">
                <div className="flex items-center gap-2.5">
                  <Phone className="w-5 h-5 text-[#FFD60A]" />
                  <h2 className="font-display font-bold text-[#F7FFF7] text-xl">
                    5. Your Contact Details
                  </h2>
                </div>

                {submittedResult ? (
                  <div className="bg-emerald-500/10 border border-emerald-400/30 rounded-2xl p-6 space-y-4">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
                      <div className="space-y-1.5">
                        <p className="font-mono-display text-xs uppercase tracking-wider text-emerald-300">
                          Enquiry Reference #{submittedResult.enquiryId}
                        </p>
                        <h3 className="font-display font-bold text-[#F7FFF7] text-xl">
                          {submittedResult.confirmationMessage}
                        </h3>
                        <p className="text-xs text-[#CED0CE]">
                          Indicative Package Estimate:{" "}
                          <strong className="text-[#FFD60A]">
                            {formatInrFromPaise(
                              submittedResult.indicativePricePaise,
                            )}
                          </strong>{" "}
                          (No payment is collected at this stage; final quotation
                          is shared after checking vehicle &amp; hotel
                          availability.)
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3 pt-2">
                      <a
                        href={submittedResult.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 bg-[#25D366] text-[#001233] hover:opacity-90 font-body font-semibold text-xs px-5 py-2.5 rounded-xl"
                      >
                        <MessageSquare className="w-4 h-4" />
                        Chat with Royal Pravas on WhatsApp
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setSubmittedResult(null);
                          rotateIdempotencyKey();
                        }}
                        className="border border-[#F7FFF7]/20 text-[#F7FFF7] hover:border-[#FFD60A] text-xs font-body px-4 py-2.5 rounded-xl"
                      >
                        Modify or Send Another Enquiry
                      </button>
                      <Link
                        to="/local-tours"
                        className="border border-[#FFD60A]/40 text-[#FFD60A] hover:bg-[#FFD60A]/10 text-xs font-body px-4 py-2.5 rounded-xl"
                      >
                        Browse All Local Tours
                      </Link>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitEnquiry} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="lt-customer-name"
                          className="block text-xs font-body text-[#CED0CE] mb-1.5"
                        >
                          Full Name *
                        </label>
                        <input
                          id="lt-customer-name"
                          type="text"
                          required
                          value={customerName}
                          onChange={(e) => {
                            setCustomerName(e.target.value);
                            rotateIdempotencyKey();
                          }}
                          placeholder="e.g. Aarav Deshmukh"
                          className="w-full bg-[#001233]/75 border border-[#F7FFF7]/15 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] placeholder:text-[#CED0CE]/50 focus:outline-none focus:border-[#FFD60A]"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="lt-customer-phone"
                          className="block text-xs font-body text-[#CED0CE] mb-1.5"
                        >
                          Phone / WhatsApp Number *
                        </label>
                        <input
                          id="lt-customer-phone"
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => {
                            setPhone(e.target.value);
                            rotateIdempotencyKey();
                          }}
                          placeholder="e.g. +91 9876543210"
                          className="w-full bg-[#001233]/75 border border-[#F7FFF7]/15 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] placeholder:text-[#CED0CE]/50 focus:outline-none focus:border-[#FFD60A]"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="lt-customer-email"
                        className="block text-xs font-body text-[#CED0CE] mb-1.5"
                      >
                        Email Address (Optional)
                      </label>
                      <input
                        id="lt-customer-email"
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          rotateIdempotencyKey();
                        }}
                        placeholder="you@example.com"
                        className="w-full bg-[#001233]/75 border border-[#F7FFF7]/15 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] placeholder:text-[#CED0CE]/50 focus:outline-none focus:border-[#FFD60A]"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="lt-customer-message"
                        className="block text-xs font-body text-[#CED0CE] mb-1.5"
                      >
                        Notes or Special Requests (Optional)
                      </label>
                      <textarea
                        id="lt-customer-message"
                        rows={3}
                        value={message}
                        onChange={(e) => {
                          setMessage(e.target.value);
                          rotateIdempotencyKey();
                        }}
                        placeholder="Preferred pickup time, senior citizens traveling, room preferences..."
                        className="w-full bg-[#001233]/75 border border-[#F7FFF7]/15 rounded-xl px-4 py-2.5 text-sm text-[#F7FFF7] placeholder:text-[#CED0CE]/50 focus:outline-none focus:border-[#FFD60A]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={
                        !validation.isValid || submitEnquiryMutation.isPending
                      }
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#FFD60A] text-[#001233] hover:bg-[#e6c109] disabled:opacity-45 font-body font-semibold text-sm px-7 py-3 rounded-xl transition-colors"
                    >
                      {submitEnquiryMutation.isPending ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      {submitEnquiryMutation.isPending
                        ? "Submitting Enquiry..."
                        : "Submit Trip Enquiry"}
                    </button>
                  </form>
                )}
              </section>
            </div>

            {/* Right / Review Summary */}
            <aside className="lg:col-span-4">
              <div className="lg:sticky lg:top-24 bg-[#2B2D42]/35 border border-[#F7FFF7]/15 rounded-2xl p-6 space-y-5">
                <div>
                  <p className="text-xs font-mono-display uppercase tracking-widest text-[#FFD60A]">
                    Trip Review Summary
                  </p>
                  <h3 className="font-display font-bold text-[#F7FFF7] text-xl mt-1">
                    {pkg.title}
                  </h3>
                </div>

                <div className="space-y-3 text-xs font-body border-y border-[#F7FFF7]/10 py-4">
                  <div className="flex justify-between gap-3">
                    <span className="text-[#CED0CE]">Route</span>
                    <span className="text-[#F7FFF7] text-right font-medium">
                      {pkg.departureCity} → {pkg.destination}
                    </span>
                  </div>

                  <div className="flex justify-between gap-3">
                    <span className="text-[#CED0CE]">Vehicle</span>
                    <span className="text-[#F7FFF7] text-right font-medium">
                      {validation.selectedVehicle
                        ? `${validation.selectedVehicle.name} (${validation.selectedVehicle.category})`
                        : "Not selected"}
                    </span>
                  </div>

                  <div className="flex justify-between gap-3">
                    <span className="text-[#CED0CE]">Travel Dates</span>
                    <span className="text-[#F7FFF7] text-right font-medium">
                      {startDate && endDate
                        ? `${startDate} to ${endDate}`
                        : "Pending selection"}
                    </span>
                  </div>
                  {computedTripDuration && (
                    <div className="flex justify-between gap-3">
                      <span className="text-[#CED0CE]">Trip Duration</span>
                      <span className="text-[#FFD60A] text-right font-medium">
                        {computedTripDuration}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between gap-3">
                    <span className="text-[#CED0CE]">Passengers</span>
                    <span className="text-[#F7FFF7] text-right font-medium">
                      {Number.isFinite(parsedAdults) ? parsedAdults : 0}{" "}
                      Adults,{" "}
                      {Number.isFinite(parsedChildren) ? parsedChildren : 0}{" "}
                      Children ({validation.totalPassengers} total)
                    </span>
                  </div>

                  <div className="flex justify-between gap-3">
                    <span className="text-[#CED0CE]">Pickup</span>
                    <span className="text-[#F7FFF7] text-right font-medium">
                      {pickupLocation.trim() || "Pending input"}
                    </span>
                  </div>
                </div>

                {authoritativeQuote ? (
                  <div className="bg-[#001233]/55 border border-[#F7FFF7]/10 rounded-xl p-4 space-y-2 text-xs">
                    <div className="flex justify-between text-[#CED0CE]/85">
                      <span>Base Vehicle Rate</span>
                      <span>
                        {formatInrFromPaise(authoritativeQuote.basePricePaise)}
                      </span>
                    </div>
                    {authoritativeQuote.seasonalAdjustmentPaise !== 0 && (
                      <div className="flex justify-between text-[#CED0CE]/85">
                        <span>Seasonal Override Adj.</span>
                        <span>
                          {authoritativeQuote.seasonalAdjustmentPaise > 0
                            ? "+"
                            : ""}
                          {formatInrFromPaise(
                            authoritativeQuote.seasonalAdjustmentPaise,
                          )}
                        </span>
                      </div>
                    )}
                    {authoritativeQuote.surchargePaise > 0 && (
                      <div className="flex justify-between text-[#CED0CE]/85">
                        <span>Seasonal Surcharges</span>
                        <span>
                          +{formatInrFromPaise(authoritativeQuote.surchargePaise)}
                        </span>
                      </div>
                    )}
                    {authoritativeQuote.discountPaise > 0 && (
                      <div className="flex justify-between text-emerald-300">
                        <span>Seasonal Discount</span>
                        <span>
                          -{formatInrFromPaise(authoritativeQuote.discountPaise)}
                        </span>
                      </div>
                    )}
                    {authoritativeQuote.driverAllowancePaise > 0 && (
                      <div className="flex justify-between text-[#CED0CE]/85">
                        <span>Driver Allowance</span>
                        <span>
                          {formatInrFromPaise(
                            authoritativeQuote.driverAllowancePaise,
                          )}
                        </span>
                      </div>
                    )}
                    {authoritativeQuote.additionalChargesPaise > 0 && (
                      <div className="flex justify-between text-[#CED0CE]/85">
                        <span>Additional Charges</span>
                        <span>
                          {formatInrFromPaise(
                            authoritativeQuote.additionalChargesPaise,
                          )}
                        </span>
                      </div>
                    )}
                    {authoritativeQuote.addonsTotalPaise > 0 && (
                      <div className="flex justify-between text-[#CED0CE]/85">
                        <span>Add-ons Total</span>
                        <span>
                          {formatInrFromPaise(
                            authoritativeQuote.addonsTotalPaise,
                          )}
                        </span>
                      </div>
                    )}
                    <div className="pt-2 border-t border-[#F7FFF7]/10 flex justify-between items-baseline">
                      <span className="text-[#F7FFF7] font-semibold">
                        Indicative Server Quote
                      </span>
                      <span className="font-mono-display font-bold text-[#FFD60A] text-base">
                        {formatInrFromPaise(authoritativeQuote.totalQuotedPaise)}
                      </span>
                    </div>
                    {validation.selectedVehicle && (
                      <p className="text-[11px] text-[#CED0CE]/75 pt-1">
                        Includes{" "}
                        {validation.selectedVehicle.includedKm.toLocaleString(
                          "en-IN",
                        )}{" "}
                        km · Extra{" "}
                        {formatInrFromPaise(
                          validation.selectedVehicle.extraKmRatePaise,
                        )}
                        /km
                      </p>
                    )}
                  </div>
                ) : validation.selectedVehicle ? (
                  <div className="bg-[#001233]/55 border border-[#F7FFF7]/10 rounded-xl p-4 space-y-2 text-xs">
                    <div className="flex justify-between items-baseline">
                      <span className="text-[#CED0CE]">
                        {quoteLoading
                          ? "Calculating indicative quote..."
                          : "Listed Base Vehicle Price"}
                      </span>
                      <span className="font-mono-display font-bold text-[#FFD60A] text-base">
                        {formatInrFromPaise(
                          validation.selectedVehicle.basePricePaise,
                        )}
                      </span>
                    </div>
                    {quoteError && (
                      <p className="text-[11px] text-red-400">
                        {quoteError.message}
                      </p>
                    )}
                    <div className="flex justify-between text-[#CED0CE]/85">
                      <span>Included Distance</span>
                      <span>
                        {validation.selectedVehicle.includedKm.toLocaleString(
                          "en-IN",
                        )}{" "}
                        km
                      </span>
                    </div>
                    <div className="flex justify-between text-[#CED0CE]/85">
                      <span>Extra Distance Rate</span>
                      <span>
                        {formatInrFromPaise(
                          validation.selectedVehicle.extraKmRatePaise,
                        )}
                        /km
                      </span>
                    </div>
                    {validation.selectedVehicle.driverAllowancePaise > 0 && (
                      <div className="flex justify-between text-[#CED0CE]/85">
                        <span>Driver Allowance</span>
                        <span>
                          {formatInrFromPaise(
                            validation.selectedVehicle.driverAllowancePaise,
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                ) : null}

                {chosenAddons.length > 0 && (
                  <div className="space-y-2 text-xs">
                    <p className="font-semibold text-[#F7FFF7]">
                      Selected Add-ons ({chosenAddons.length})
                    </p>
                    <ul className="space-y-1.5 text-[#CED0CE]">
                      {chosenAddons.map((addon) => (
                        <li
                          key={addon.id}
                          className="flex justify-between gap-2"
                        >
                          <span>{addon.name}</span>
                          <span className="shrink-0 text-[#FFD60A]">
                            {formatInrFromPaise(addon.pricePaise)}{" "}
                            <span className="text-[#CED0CE]/70">
                              (
                              {addon.pricingType === "per_person"
                                ? "per person"
                                : "fixed"}
                              )
                            </span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div
                  className={`rounded-xl p-4 text-xs leading-relaxed border ${
                    validation.isValid
                      ? "bg-emerald-500/10 border-emerald-400/25 text-emerald-200"
                      : "bg-amber-500/10 border-amber-400/25 text-amber-200"
                  }`}
                >
                  {validation.isValid ? (
                    <p>
                      <strong className="text-[#F7FFF7]">
                        Configuration ready to enquire.
                      </strong>{" "}
                      Final trip quote &amp; availability are confirmed manually
                      by Royal Pravas after checking vehicle dispatch and hotel
                      rooms for your dates.
                    </p>
                  ) : (
                    <p>
                      Complete all highlighted trip fields above to calculate an
                      indicative estimate and submit your enquiry. Final quote
                      &amp; availability are confirmed manually by Royal Pravas.
                    </p>
                  )}
                </div>

                <div className="bg-[#001233]/60 border border-[#F7FFF7]/10 rounded-xl p-3.5 text-[11px] text-[#CED0CE]/85 leading-relaxed">
                  Submitting an enquiry is free and does not create a confirmed
                  booking or charge any payment. Prefer speaking with an agent?
                  Call{" "}
                  <a
                    href="tel:+917709805086"
                    className="text-[#FFD60A] hover:underline"
                  >
                    +91 77098 05086
                  </a>
                  .
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
}
