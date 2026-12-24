import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router";
import {
  ArrowLeft,
  BedDouble,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  CreditCard,
  Loader2,
  MapPin,
  MessageCircle,
  Shield,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/sections/Footer";
import FloatingWhatsAppButton from "@/components/customer/FloatingWhatsAppButton";
import QuickEnquiryModal from "@/components/customer/QuickEnquiryModal";
import { CustomerContainer } from "@/components/customer/DesignPrimitives";
import { trpc } from "@/providers/trpc";
import { usePageMeta } from "@/lib/usePageMeta";

const FALLBACK_PACKAGE_IMAGE = "/images/kerala.jpg";
const WHATSAPP_NUMBER = "917709805086";

function formatDisplayDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function parsePriceAmount(priceStr: string | null | undefined): number | null {
  if (!priceStr) return null;
  const num = Number.parseFloat(priceStr);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export default function PackageDetail() {
  const { id } = useParams<{ id: string }>();
  const pkgId = Number.parseInt(id || "0", 10);

  const { data: pkg, isLoading } = trpc.package.getById.useQuery({ id: pkgId });
  usePageMeta({
    title: pkg ? `${pkg.title} | Royal Pravas` : "Holiday Package | Royal Pravas",
    description:
      pkg?.description ||
      "Explore itinerary, accommodation, inclusions, and request a personalised quotation from Royal Pravas.",
  });
  const { data: upcomingPackages } = trpc.package.listUpcoming.useQuery();

  const bookingMutation = trpc.booking.create.useMutation();
  const paymentMutation = trpc.payment.createOrder.useMutation();
  const verifyMutation = trpc.booking.verifyPayment.useMutation();

  const [expandedDays, setExpandedDays] = useState<Record<number, boolean>>({
    0: true,
  });
  const [quickEnquiryOpen, setQuickEnquiryOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState(0);

  const [showBookingForm, setShowBookingForm] = useState(false);
  const [bookingData, setBookingData] = useState({
    name: "",
    phone: "",
    email: "",
    travelers: 1,
  });
  const [bookingComplete, setBookingComplete] = useState(false);

  const galleryImages = useMemo(() => {
    const imgs: string[] = [];
    if (pkg?.heroImage) imgs.push(pkg.heroImage);
    return imgs.length > 0 ? imgs : [FALLBACK_PACKAGE_IMAGE];
  }, [pkg]);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxOpen(false);
      if (e.key === "ArrowRight")
        setLightboxIdx((i) => (i + 1) % galleryImages.length);
      if (e.key === "ArrowLeft")
        setLightboxIdx(
          (i) => (i - 1 + galleryImages.length) % galleryImages.length,
        );
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxOpen, galleryImages.length]);

  const relatedPackages = useMemo(() => {
    if (!upcomingPackages || !pkg) return [];
    return upcomingPackages.filter((p) => p.id !== pkg.id).slice(0, 3);
  }, [upcomingPackages, pkg]);

  const handleBooking = (e: React.FormEvent) => {
    e.preventDefault();
    bookingMutation.mutate(
      { ...bookingData, packageId: pkgId },
      {
        onSuccess: (data: { id: number }) => {
          setShowBookingForm(false);
          const confirmationFee = Number.parseInt(
            pkg?.confirmationFee || "0",
            10,
          );
          if (confirmationFee > 0) {
            paymentMutation.mutate(
              { amount: confirmationFee, bookingId: data.id },
              {
                onSuccess: (paymentData: {
                  orderId: string;
                  amount: number;
                  currency: string;
                  keyId: string;
                }) => {
                  handleRazorpayPayment(data.id, paymentData);
                },
              },
            );
          } else {
            setBookingComplete(true);
          }
        },
      },
    );
  };

  const handleRazorpayPayment = (
    bookingId: number,
    paymentData: {
      orderId: string;
      amount: number;
      currency: string;
      keyId: string;
    },
  ) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => {
      const options = {
        key: paymentData.keyId,
        amount: paymentData.amount,
        currency: paymentData.currency,
        name: "Royal Tours & Travels",
        description: `Confirmation fee for ${pkg?.title}`,
        order_id: paymentData.orderId,
        handler: function (response: Record<string, string>) {
          verifyMutation.mutate(
            {
              bookingId,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpayOrderId: response.razorpay_order_id,
              razorpaySignature: response.razorpay_signature,
              amount: (paymentData.amount / 100).toString(),
            },
            {
              onSuccess: () => {
                setBookingComplete(true);
              },
            },
          );
        },
        prefill: {
          name: bookingData.name,
          email: bookingData.email,
          contact: bookingData.phone,
        },
        theme: {
          color: "#FFC928",
        },
      };

      // @ts-expect-error - Razorpay is loaded via script
      const rzp = new window.Razorpay(options);
      rzp.open();
    };
    document.body.appendChild(script);
  };

  if (isLoading) {
    return (
      <div className="rp-customer min-h-screen flex items-center justify-center bg-[#F3F8FC]">
        <Loader2 className="w-8 h-8 text-[#102A43] animate-spin" />
      </div>
    );
  }

  if (!pkg) {
    return (
      <div className="rp-customer min-h-screen flex flex-col bg-[#F3F8FC]">
        <Navigation />
        <div className="flex-1 flex items-center justify-center px-6 pt-28 pb-20">
          <div className="max-w-md text-center bg-white border border-[#E2E8F0] rounded-2xl p-8 shadow-sm space-y-4">
            <h1 className="rp-heading font-bold text-2xl text-[#102A43]">
              Package Not Found
            </h1>
            <p className="text-sm text-[#475569]">
              This holiday package could not be found or is no longer active.
            </p>
            <Link
              to="/packages"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FFC928] text-[#102A43] text-sm font-bold"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Holiday Packages
            </Link>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  const itinerary = (pkg.itinerary as Array<Record<string, unknown>>) || [];
  const hotels = (pkg.hotelDetails as Array<Record<string, unknown>>) || [];
  const inclusions = (pkg.inclusions as string[]) || [];
  const exclusions = (pkg.exclusions as string[]) || [];
  const price = parsePriceAmount(pkg.price);
  const isEnquiryOnly = Boolean(pkg.enquiryOnlyMode || pkg.isDepartureExpired);
  const departureFormatted = formatDisplayDate(pkg.departureDate);
  const returnFormatted = formatDisplayDate(pkg.returnDate);

  const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    `Hi Royal Pravas, I am interested in the "${pkg.title}" (${pkg.destination}, ${pkg.duration}) holiday package. Could you please share the itinerary and quotation?`,
  )}`;

  const sectionLinks = [
    { id: "overview", label: "Overview", show: true },
    { id: "itinerary", label: "Itinerary", show: itinerary.length > 0 },
    { id: "accommodation", label: "Accommodation", show: hotels.length > 0 },
    {
      id: "inclusions",
      label: "Inclusions",
      show: inclusions.length > 0 || exclusions.length > 0,
    },
    { id: "departures", label: "Departure Dates", show: true },
  ].filter((s) => s.show);

  const expandAllDays = () => {
    const next: Record<number, boolean> = {};
    itinerary.forEach((_, idx) => {
      next[idx] = true;
    });
    setExpandedDays(next);
  };

  const collapseAllDays = () => {
    setExpandedDays({});
  };

  return (
    <div className="rp-customer min-h-screen flex flex-col bg-[#F3F8FC]">
      <Navigation />

      {/* Top Breadcrumb + Hero Header */}
      <section className="bg-white border-b border-[#E2E8F0] pt-24 pb-8">
        <CustomerContainer className="space-y-5">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-[#475569]"
          >
            <Link to="/" className="hover:text-[#102A43] hover:underline">
              Home
            </Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <Link
              to="/packages"
              className="hover:text-[#102A43] hover:underline"
            >
              Holiday Packages
            </Link>
            <ChevronRight className="w-3.5 h-3.5" />
            <span className="font-semibold text-[#102A43] truncate max-w-[220px] sm:max-w-none">
              {pkg.title}
            </span>
          </nav>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#102A43]">
              <span className="inline-flex items-center gap-1 bg-[#FFF8DD] border border-[#FFC928]/50 px-3 py-1 rounded-full">
                <MapPin className="w-3.5 h-3.5" />
                {pkg.destination}
              </span>
              <span className="inline-flex items-center gap-1 bg-[#F3F8FC] border border-[#E2E8F0] px-3 py-1 rounded-full">
                <Clock className="w-3.5 h-3.5" />
                {pkg.duration}
              </span>
              {!pkg.isDepartureExpired && departureFormatted && (
                <span className="inline-flex items-center gap-1 bg-emerald-50 border border-emerald-200 text-emerald-800 px-3 py-1 rounded-full">
                  <Calendar className="w-3.5 h-3.5" />
                  Departure: {departureFormatted}
                </span>
              )}
              {pkg.isDepartureExpired && (
                <span className="inline-flex items-center gap-1 bg-[#F3F8FC] border border-[#CBD5E1] text-[#334155] px-3 py-1 rounded-full">
                  Travel dates on request
                </span>
              )}
            </div>

            <h1 className="rp-heading font-bold text-2xl sm:text-4xl text-[#102A43]">
              {pkg.title}
            </h1>
          </div>

          {/* Single-Image or Multi-Image Gallery */}
          <div className="relative rounded-2xl overflow-hidden border border-[#E2E8F0] bg-[#E2E8F0] aspect-[16/9] max-h-[460px] w-full">
            <img
              src={galleryImages[0]}
              alt={pkg.title}
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).src =
                  FALLBACK_PACKAGE_IMAGE;
              }}
              className="w-full h-full object-cover"
            />
            <button
              type="button"
              onClick={() => {
                setLightboxIdx(0);
                setLightboxOpen(true);
              }}
              className="absolute bottom-4 right-4 px-3.5 py-2 rounded-xl bg-white/95 hover:bg-white text-[#102A43] text-xs font-bold shadow-md transition-colors"
            >
              View Photo
            </button>
          </div>
        </CustomerContainer>
      </section>

      {/* Sticky Section Navigation */}
      <div className="sticky top-16 z-20 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
        <CustomerContainer>
          <nav
            aria-label="Package sections"
            className="flex items-center gap-2 overflow-x-auto py-3 no-scrollbar"
          >
            {sectionLinks.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className="shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold text-[#334155] hover:text-[#102A43] hover:bg-[#FFF8DD] border border-transparent hover:border-[#FFC928]/50 transition-colors"
              >
                {sec.label}
              </a>
            ))}
          </nav>
        </CustomerContainer>
      </div>

      {/* Main Two-Column Content */}
      <main id="main-content" className="flex-1 py-10 pb-28 lg:pb-16">
        <CustomerContainer>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Content Column (65–70%) */}
            <div className="lg:col-span-8 space-y-8">
              {/* Overview */}
              <section
                id="overview"
                className="scroll-mt-32 bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-7 shadow-sm space-y-3"
              >
                <h2 className="rp-heading font-bold text-xl text-[#102A43]">
                  Overview
                </h2>
                <p className="text-sm sm:text-base text-[#334155] leading-relaxed">
                  {pkg.description ||
                    `Explore ${pkg.destination} over ${pkg.duration} with Royal Pravas.`}
                </p>
              </section>

              {/* Expandable Day-Wise Itinerary */}
              {itinerary.length > 0 && (
                <section
                  id="itinerary"
                  className="scroll-mt-32 bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-7 shadow-sm space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="rp-heading font-bold text-xl text-[#102A43] flex items-center gap-2">
                      <Calendar className="w-5 h-5 text-[#102A43]" />
                      Day-Wise Itinerary
                    </h2>
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={expandAllDays}
                        className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-[#102A43] font-semibold hover:bg-[#F3F8FC]"
                      >
                        Expand All Days
                      </button>
                      <button
                        type="button"
                        onClick={collapseAllDays}
                        className="px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-[#475569] font-semibold hover:bg-[#F3F8FC]"
                      >
                        Collapse All Days
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {itinerary.map((day, index) => {
                      const isOpen = Boolean(expandedDays[index]);
                      const dayNum = (day.day as number) || index + 1;
                      return (
                        <div
                          key={index}
                          className="border border-[#E2E8F0] rounded-2xl overflow-hidden"
                        >
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            onClick={() =>
                              setExpandedDays((prev) => ({
                                ...prev,
                                [index]: !prev[index],
                              }))
                            }
                            className="w-full px-5 py-4 bg-[#F3F8FC] hover:bg-[#E2E8F0]/50 flex items-center justify-between gap-3 text-left transition-colors"
                          >
                            <div className="flex items-center gap-3">
                              <span className="px-3 py-1 rounded-full bg-[#102A43] text-white text-xs font-bold shrink-0">
                                Day {dayNum}
                              </span>
                              <span className="rp-heading font-bold text-sm sm:text-base text-[#102A43]">
                                {(day.title as string) || `Day ${dayNum}`}
                              </span>
                            </div>
                            {isOpen ? (
                              <ChevronUp className="w-4 h-4 text-[#102A43] shrink-0" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-[#475569] shrink-0" />
                            )}
                          </button>

                          {isOpen && (
                            <div className="p-5 bg-white text-sm text-[#334155] leading-relaxed">
                              {(day.description as string) ||
                                "Details will be shared in your personalised itinerary."}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Accommodation */}
              {hotels.length > 0 && (
                <section
                  id="accommodation"
                  className="scroll-mt-32 bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-7 shadow-sm space-y-4"
                >
                  <div>
                    <h2 className="rp-heading font-bold text-xl text-[#102A43] flex items-center gap-2">
                      <BedDouble className="w-5 h-5 text-[#102A43]" />
                      Accommodation
                    </h2>
                    <p className="text-xs text-[#475569] mt-1">
                      Suggested or equivalent hotels subject to availability at
                      the time of confirmation.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {hotels.map((hotel, index) => (
                      <div
                        key={index}
                        className="border border-[#E2E8F0] rounded-xl p-4 bg-[#F8FAFC] space-y-1"
                      >
                        <h3 className="rp-heading font-bold text-base text-[#102A43]">
                          {hotel.name as string}
                        </h3>
                        {Boolean(hotel.category) && (
                          <p className="text-xs font-semibold text-[#102A43] bg-[#FFF8DD] inline-block px-2.5 py-0.5 rounded-full">
                            {hotel.category as string}
                          </p>
                        )}
                        {Boolean(hotel.location) && (
                          <p className="text-xs text-[#475569] pt-1">
                            {hotel.location as string}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Inclusions & Exclusions */}
              {(inclusions.length > 0 || exclusions.length > 0) && (
                <section
                  id="inclusions"
                  className="scroll-mt-32 grid grid-cols-1 md:grid-cols-2 gap-6"
                >
                  {inclusions.length > 0 && (
                    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm space-y-4">
                      <h2 className="rp-heading font-bold text-lg text-[#102A43] flex items-center gap-2">
                        <Check className="w-5 h-5 text-emerald-600" />
                        Included in Your Trip
                      </h2>
                      <ul className="space-y-2.5 text-sm text-[#334155]">
                        {inclusions.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2.5">
                            <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {exclusions.length > 0 && (
                    <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm space-y-4">
                      <h2 className="rp-heading font-bold text-lg text-[#102A43] flex items-center gap-2">
                        <X className="w-5 h-5 text-[#64748B]" />
                        Not Included
                      </h2>
                      <ul className="space-y-2.5 text-sm text-[#475569]">
                        {exclusions.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2.5">
                            <X className="w-4 h-4 text-[#64748B] shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              )}

              {/* Departure Dates */}
              <section
                id="departures"
                className="scroll-mt-32 bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-7 shadow-sm space-y-4"
              >
                <h2 className="rp-heading font-bold text-xl text-[#102A43] flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-[#102A43]" />
                  Departure Dates
                </h2>

                {!pkg.isDepartureExpired && departureFormatted ? (
                  <div className="border border-[#E2E8F0] rounded-xl p-4 bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 text-sm">
                      <p className="font-bold text-[#102A43]">
                        {departureFormatted}
                        {returnFormatted ? ` – ${returnFormatted}` : ""}
                      </p>
                      <p className="text-xs text-[#475569]">
                        {pkg.duration}
                        {price !== null
                          ? ` • ₹${Math.round(price).toLocaleString("en-IN")} per person`
                          : " • Price on request"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setQuickEnquiryOpen(true)}
                      className="px-4 py-2.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] text-xs font-bold shrink-0"
                    >
                      Enquire for This Date
                    </button>
                  </div>
                ) : (
                  <div className="bg-[#F3F8FC] border border-[#E2E8F0] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <p className="text-sm text-[#334155]">
                      Looking for different travel dates? Our team can help you
                      plan a personalised departure.
                    </p>
                    <button
                      type="button"
                      onClick={() => setQuickEnquiryOpen(true)}
                      className="px-4 py-2.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] text-xs font-bold shrink-0"
                    >
                      Enquire About Your Dates
                    </button>
                  </div>
                )}
              </section>
            </div>

            {/* Right Sticky Quotation Column (30–35%) */}
            <aside className="lg:col-span-4 lg:sticky lg:top-32">
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm space-y-5">
                <div className="border-b border-[#E2E8F0] pb-4">
                  {price !== null ? (
                    <>
                      <p className="text-xs text-[#475569]">Starting from</p>
                      <p className="rp-heading font-bold text-3xl text-[#102A43] mt-0.5">
                        ₹{Math.round(price).toLocaleString("en-IN")}
                      </p>
                      <p className="text-xs text-[#475569]">per person</p>
                    </>
                  ) : (
                    <>
                      <p className="text-xs text-[#475569]">Pricing</p>
                      <p className="rp-heading font-bold text-2xl text-[#102A43] mt-0.5">
                        Price on request
                      </p>
                    </>
                  )}
                </div>

                <div className="space-y-2.5 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[#475569] flex items-center gap-1.5">
                      <Clock className="w-4 h-4" />
                      Duration
                    </span>
                    <span className="font-semibold text-[#102A43]">
                      {pkg.duration}
                    </span>
                  </div>
                  {!pkg.isDepartureExpired && departureFormatted && (
                    <div className="flex items-center justify-between">
                      <span className="text-[#475569] flex items-center gap-1.5">
                        <Calendar className="w-4 h-4" />
                        Departure
                      </span>
                      <span className="font-semibold text-[#102A43]">
                        {departureFormatted}
                      </span>
                    </div>
                  )}
                  {!isEnquiryOnly && (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-[#475569] flex items-center gap-1.5">
                          <Users className="w-4 h-4" />
                          Available Seats
                        </span>
                        <span className="font-bold text-[#102A43]">
                          {pkg.availableSeats} / {pkg.totalSeats}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#475569] flex items-center gap-1.5">
                          <CreditCard className="w-4 h-4" />
                          Confirmation Fee
                        </span>
                        <span className="font-semibold text-[#102A43]">
                          ₹
                          {Number.parseInt(
                            pkg.confirmationFee,
                            10,
                          ).toLocaleString("en-IN")}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                {isEnquiryOnly ? (
                  <div className="space-y-3 pt-1">
                    {pkg.isDepartureExpired && (
                      <p className="text-xs text-[#102A43] bg-[#FFF8DD] border border-[#FFC928]/50 rounded-xl p-3">
                        Scheduled dates have passed. Enquire for custom upcoming
                        travel dates.
                      </p>
                    )}

                    <button
                      type="button"
                      onClick={() => setQuickEnquiryOpen(true)}
                      className="w-full py-3.5 px-5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold text-sm transition-colors"
                    >
                      {pkg.isDepartureExpired
                        ? "Enquire About Future Dates"
                        : "Request a Quote"}
                    </button>

                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-3 px-5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F8FAFC] text-[#102A43] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4 text-emerald-700" />
                      Ask on WhatsApp
                    </a>

                    <p className="text-xs text-[#475569] flex items-center justify-center gap-1.5 text-center pt-1">
                      <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                      No advance payment required.
                    </p>
                  </div>
                ) : !bookingComplete ? (
                  <div className="space-y-3 pt-1">
                    {!showBookingForm ? (
                      <button
                        type="button"
                        onClick={() => setShowBookingForm(true)}
                        className="w-full py-3.5 px-5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold text-sm transition-colors"
                      >
                        Reserve My Seat
                      </button>
                    ) : (
                      <form onSubmit={handleBooking} className="space-y-3">
                        <input
                          type="text"
                          required
                          placeholder="Full Name"
                          value={bookingData.name}
                          onChange={(e) =>
                            setBookingData({
                              ...bookingData,
                              name: e.target.value,
                            })
                          }
                          className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3.5 py-2.5 text-sm text-[#102A43]"
                        />
                        <input
                          type="tel"
                          required
                          placeholder="Phone Number"
                          value={bookingData.phone}
                          onChange={(e) =>
                            setBookingData({
                              ...bookingData,
                              phone: e.target.value,
                            })
                          }
                          className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3.5 py-2.5 text-sm text-[#102A43]"
                        />
                        <input
                          type="email"
                          required
                          placeholder="Email Address"
                          value={bookingData.email}
                          onChange={(e) =>
                            setBookingData({
                              ...bookingData,
                              email: e.target.value,
                            })
                          }
                          className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3.5 py-2.5 text-sm text-[#102A43]"
                        />
                        <input
                          type="number"
                          min={1}
                          max={pkg.availableSeats}
                          placeholder="Number of Travelers"
                          value={bookingData.travelers}
                          onChange={(e) =>
                            setBookingData({
                              ...bookingData,
                              travelers:
                                Number.parseInt(e.target.value, 10) || 1,
                            })
                          }
                          className="w-full bg-white border border-[#CBD5E1] rounded-xl px-3.5 py-2.5 text-sm text-[#102A43]"
                        />
                        <button
                          type="submit"
                          disabled={
                            bookingMutation.isPending ||
                            paymentMutation.isPending
                          }
                          className="w-full py-3 rounded-xl bg-[#FFC928] text-[#102A43] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60"
                        >
                          {bookingMutation.isPending ||
                          paymentMutation.isPending ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <>
                              <CreditCard className="w-4 h-4" />
                              Pay ₹
                              {Number.parseInt(
                                pkg.confirmationFee,
                                10,
                              ).toLocaleString("en-IN")}{" "}
                              &amp; Reserve
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowBookingForm(false)}
                          className="w-full text-xs text-[#475569] py-1.5 hover:text-[#102A43]"
                        >
                          Cancel
                        </button>
                      </form>
                    )}

                    <div className="flex items-center justify-center gap-1.5 text-xs text-[#475569]">
                      <Shield className="w-3.5 h-3.5" />
                      Secure payment powered by Razorpay
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-4 bg-emerald-50 rounded-xl border border-emerald-200">
                    <Check className="w-8 h-8 text-emerald-700 mx-auto mb-1" />
                    <p className="rp-heading font-bold text-[#102A43]">
                      Booking Confirmed!
                    </p>
                    <p className="text-xs text-[#475569] mt-1">
                      We&apos;ll contact you shortly.
                    </p>
                  </div>
                )}
              </div>
            </aside>
          </div>

          {/* Related Packages */}
          {relatedPackages.length > 0 && (
            <section className="mt-14 pt-10 border-t border-[#E2E8F0] space-y-6">
              <h2 className="rp-heading font-bold text-2xl text-[#102A43]">
                You May Also Like
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {relatedPackages.map((rel) => {
                  const relPrice = parsePriceAmount(rel.price);
                  return (
                    <Link
                      key={rel.id}
                      to={`/packages/${rel.id}`}
                      className="group bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all"
                    >
                      <div className="aspect-[16/10] overflow-hidden bg-[#E2E8F0]">
                        <img
                          src={rel.heroImage || FALLBACK_PACKAGE_IMAGE}
                          alt={rel.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500"
                        />
                      </div>
                      <div className="p-4 space-y-1.5">
                        <p className="text-xs text-[#475569]">
                          {rel.destination} • {rel.duration}
                        </p>
                        <h3 className="rp-heading font-bold text-base text-[#102A43]">
                          {rel.title}
                        </h3>
                        <p className="text-xs font-bold text-[#102A43]">
                          {relPrice !== null
                            ? `From ₹${Math.round(relPrice).toLocaleString("en-IN")} / person`
                            : "Price on request"}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
        </CustomerContainer>
      </main>

      {/* Mobile Sticky Enquiry Bar */}
      {!quickEnquiryOpen && !showBookingForm && !lightboxOpen && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#E2E8F0] px-4 py-3 shadow-lg flex items-center justify-between gap-3">
          <div>
            {price !== null ? (
              <p className="rp-heading font-bold text-base text-[#102A43]">
                From ₹{Math.round(price).toLocaleString("en-IN")}
                <span className="text-xs font-normal text-[#475569]">
                  /person
                </span>
              </p>
            ) : (
              <p className="rp-heading font-bold text-sm text-[#102A43]">
                Price on request
              </p>
            )}
            <p className="text-[11px] text-[#475569]">{pkg.duration}</p>
          </div>
          <button
            type="button"
            onClick={() =>
              isEnquiryOnly
                ? setQuickEnquiryOpen(true)
                : setShowBookingForm(true)
            }
            className="px-5 py-2.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold text-xs shrink-0"
          >
            {isEnquiryOnly ? "Get a Quote" : "Reserve Now"}
          </button>
        </div>
      )}

      {/* Fullscreen Lightbox */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Package photo viewer"
          className="fixed inset-0 z-50 bg-[#071D33]/95 flex items-center justify-center p-4"
        >
          <button
            type="button"
            aria-label="Close photo viewer"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white"
          >
            <X className="w-6 h-6" />
          </button>
          {galleryImages.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous photo"
                onClick={() =>
                  setLightboxIdx(
                    (i) =>
                      (i - 1 + galleryImages.length) % galleryImages.length,
                  )
                }
                className="absolute left-4 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
              <button
                type="button"
                aria-label="Next photo"
                onClick={() =>
                  setLightboxIdx((i) => (i + 1) % galleryImages.length)
                }
                className="absolute right-4 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </>
          )}
          <img
            src={galleryImages[lightboxIdx]}
            alt={`${pkg.title} photo ${lightboxIdx + 1}`}
            className="max-h-[85vh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}

      <QuickEnquiryModal
        isOpen={quickEnquiryOpen}
        onClose={() => setQuickEnquiryOpen(false)}
        defaultDestination={pkg.title}
      />
      <Footer />
      {!quickEnquiryOpen && !lightboxOpen && <FloatingWhatsAppButton />}
    </div>
  );
}
