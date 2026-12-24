import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import {
  CheckCircle2,
  ChevronRight,
  Compass,
  ExternalLink,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  PhoneCall,
  ShieldCheck,
} from "lucide-react";
import Navigation from "@/components/Navigation";
import Footer from "@/sections/Footer";
import FloatingWhatsAppButton from "@/components/customer/FloatingWhatsAppButton";
import { CustomerContainer } from "@/components/customer/DesignPrimitives";
import { TripPlanningEnquiryForm } from "@/components/TripPlanningEnquiryForm";
import { trpc } from "@/providers/trpc";
import { usePageMeta } from "@/lib/usePageMeta";
import { generateEnquiryIdempotencyKey } from "../../contracts/trip-enquiry";

const WHATSAPP_NUMBER = "917709805086";

export default function Contact() {
  usePageMeta({
    title: "Contact Us & Trip Enquiry | Royal Pravas",
    description:
      "Contact Royal Pravas in Pune by phone, WhatsApp, email, or submit a quick callback or 4-step trip planning enquiry.",
  });
  const [searchParams] = useSearchParams();
  const initialDest = searchParams.get("destination") || "";
  const initialMode =
    searchParams.get("mode") === "detailed" || Boolean(initialDest)
      ? "detailed"
      : "quick";

  const [enquiryMode, setEnquiryMode] = useState<"quick" | "detailed">(
    initialMode,
  );
  const [quickName, setQuickName] = useState("");
  const [quickPhone, setQuickPhone] = useState("");
  const [quickDestination, setQuickDestination] = useState(initialDest);
  const [quickIdempotencyKey, setQuickIdempotencyKey] = useState(() =>
    generateEnquiryIdempotencyKey(),
  );
  const [quickSubmittedId, setQuickSubmittedId] = useState<number | null>(null);
  const [quickError, setQuickError] = useState<string | null>(null);

  const quickMutation = trpc.lead.submitQuickEnquiry.useMutation({
    onSuccess: (data) => {
      setQuickError(null);
      setQuickSubmittedId(data.id);
    },
    onError: (err) => {
      setQuickError(
        err.message || "Could not submit your callback request. Please try again.",
      );
    },
  });

  const handleQuickSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (quickMutation.isPending) return;
    setQuickError(null);
    quickMutation.mutate({
      name: quickName.trim(),
      phone: quickPhone.trim(),
      destination: quickDestination.trim() || undefined,
      idempotencyKey: quickIdempotencyKey,
    });
  };

  const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    "Hi Royal Pravas, I would like to enquire about a trip or request a quotation.",
  )}`;

  return (
    <div className="rp-customer min-h-screen flex flex-col bg-[#F3F8FC]">
      <Navigation />

      <main id="main-content" className="flex-1 pt-24 pb-20">
        {/* Compact Introduction */}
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
              <span className="font-semibold text-[#102A43]">Contact</span>
            </nav>

            <div className="max-w-2xl space-y-2">
              <h1 className="rp-heading font-bold text-3xl sm:text-4xl text-[#102A43]">
                Let&apos;s Plan Your Next Journey
              </h1>
              <p className="text-sm sm:text-base text-[#475569]">
                Have a destination in mind or need help deciding? Our travel
                team is here to assist you.
              </p>
            </div>
          </CustomerContainer>
        </section>

        <CustomerContainer className="pt-8 space-y-10">
          {/* 3 Contact Method Cards */}
          <section
            aria-label="Direct contact methods"
            className="grid grid-cols-1 md:grid-cols-3 gap-5"
          >
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-xl bg-[#FFF8DD] border border-[#FFC928]/50 flex items-center justify-center text-[#102A43]">
                  <Phone className="w-5 h-5" />
                </div>
                <h2 className="rp-heading font-bold text-lg text-[#102A43]">
                  Call Us
                </h2>
                <p className="text-sm text-[#475569]">
                  Speak directly with our travel team.
                </p>
                <div className="text-xs font-semibold text-[#102A43] space-y-1 pt-1">
                  <p>+91 77098 05086</p>
                  <p>+91 95520 74752</p>
                </div>
              </div>
              <a
                href="tel:+917709805086"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#102A43] hover:bg-[#071D33] text-white text-xs font-bold transition-colors"
              >
                <PhoneCall className="w-3.5 h-3.5" />
                Call Now
              </a>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <h2 className="rp-heading font-bold text-lg text-[#102A43]">
                  WhatsApp Us
                </h2>
                <p className="text-sm text-[#475569]">
                  Ask about packages, availability or quotations.
                </p>
                <p className="text-xs font-semibold text-[#102A43] pt-1">
                  +91 77098 05086
                </p>
              </div>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Chat on WhatsApp
              </a>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="w-11 h-11 rounded-xl bg-[#F3F8FC] border border-[#E2E8F0] flex items-center justify-center text-[#102A43]">
                  <Mail className="w-5 h-5" />
                </div>
                <h2 className="rp-heading font-bold text-lg text-[#102A43]">
                  Email Us
                </h2>
                <p className="text-sm text-[#475569]">
                  Send us your travel requirements.
                </p>
                <p className="text-xs font-semibold text-[#102A43] pt-1 break-all">
                  royaltourtravels37@gmail.com
                </p>
              </div>
              <a
                href="mailto:royaltourtravels37@gmail.com"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F3F8FC] text-[#102A43] text-xs font-bold transition-colors"
              >
                <Mail className="w-3.5 h-3.5" />
                Send Email
              </a>
            </div>
          </section>

          {/* Quick vs Detailed Enquiry Switcher */}
          <section className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => setEnquiryMode("quick")}
                className={`text-left rounded-2xl border-2 p-6 transition-all ${
                  enquiryMode === "quick"
                    ? "bg-[#FFF8DD] border-[#FFC928] shadow-sm"
                    : "bg-white border-[#E2E8F0] hover:border-[#102A43]/30"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="rp-heading font-bold text-lg text-[#102A43]">
                    Quick Enquiry
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white border border-[#E2E8F0] text-[#102A43]">
                    30 sec
                  </span>
                </div>
                <p className="text-sm text-[#475569] mt-1">
                  Leave your contact details and our team will get in touch.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setEnquiryMode("detailed")}
                className={`text-left rounded-2xl border-2 p-6 transition-all ${
                  enquiryMode === "detailed"
                    ? "bg-[#FFF8DD] border-[#FFC928] shadow-sm"
                    : "bg-white border-[#E2E8F0] hover:border-[#102A43]/30"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="rp-heading font-bold text-lg text-[#102A43] flex items-center gap-2">
                    <Compass className="w-5 h-5 text-[#102A43]" />
                    Detailed Trip Planning
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white border border-[#E2E8F0] text-[#102A43]">
                    4 Steps
                  </span>
                </div>
                <p className="text-sm text-[#475569] mt-1">
                  Share your travel preferences to receive a personalised
                  itinerary and quotation.
                </p>
              </button>
            </div>

            {enquiryMode === "quick" ? (
              quickSubmittedId !== null ? (
                <div className="max-w-2xl mx-auto bg-white border border-emerald-200 rounded-3xl p-8 text-center shadow-sm space-y-4">
                  <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto" />
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                    Enquiry Reference #{quickSubmittedId}
                  </p>
                  <h3 className="rp-heading font-bold text-2xl text-[#102A43]">
                    Thank You for Reaching Out!
                  </h3>
                  <p className="text-sm text-[#475569]">
                    Our travel team has received your enquiry and will contact
                    you shortly.
                  </p>
                  <div className="flex flex-wrap justify-center gap-3 pt-2">
                    <Link
                      to="/"
                      className="px-4 py-2.5 rounded-xl border border-[#CBD5E1] text-[#102A43] text-xs font-semibold"
                    >
                      Return Home
                    </Link>
                    <Link
                      to="/local-tours"
                      className="px-4 py-2.5 rounded-xl bg-[#FFC928] text-[#102A43] text-xs font-bold"
                    >
                      Explore Local Tours
                    </Link>
                    <Link
                      to="/packages"
                      className="px-4 py-2.5 rounded-xl border border-[#CBD5E1] text-[#102A43] text-xs font-semibold"
                    >
                      Explore Holiday Packages
                    </Link>
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                    >
                      Contact on WhatsApp
                    </a>
                  </div>
                </div>
              ) : (
                <form
                  onSubmit={handleQuickSubmit}
                  className="max-w-2xl mx-auto bg-white border border-[#E2E8F0] rounded-3xl p-6 sm:p-8 shadow-sm space-y-4"
                >
                  <div>
                    <h3 className="rp-heading font-bold text-xl text-[#102A43]">
                      Request a Callback
                    </h3>
                    <p className="text-xs sm:text-sm text-[#475569] mt-1">
                      Share your name and phone number—we&apos;ll call you back
                      to help plan your trip.
                    </p>
                  </div>

                  {quickError && (
                    <div
                      role="alert"
                      className="bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-xs text-rose-900"
                    >
                      {quickError}
                    </div>
                  )}

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        minLength={2}
                        value={quickName}
                        onChange={(e) => {
                          setQuickName(e.target.value);
                          setQuickIdempotencyKey(
                            generateEnquiryIdempotencyKey(),
                          );
                        }}
                        placeholder="Enter your full name"
                        className="w-full bg-white border border-[#CBD5E1] rounded-xl px-4 py-3 text-sm text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Phone / WhatsApp *
                      </label>
                      <input
                        type="tel"
                        required
                        value={quickPhone}
                        onChange={(e) => {
                          setQuickPhone(e.target.value);
                          setQuickIdempotencyKey(
                            generateEnquiryIdempotencyKey(),
                          );
                        }}
                        placeholder="e.g., +91 98765 43210"
                        className="w-full bg-white border border-[#CBD5E1] rounded-xl px-4 py-3 text-sm text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#334155] mb-1">
                        Destination (Optional)
                      </label>
                      <input
                        type="text"
                        value={quickDestination}
                        onChange={(e) => setQuickDestination(e.target.value)}
                        placeholder="e.g., Mahabaleshwar, Kerala, Goa"
                        className="w-full bg-white border border-[#CBD5E1] rounded-xl px-4 py-3 text-sm text-[#102A43] focus:outline-none focus:ring-2 focus:ring-[#FFC928]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                    <p className="text-xs text-[#475569] flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-700" />
                      No advance payment required.
                    </p>
                    <button
                      type="submit"
                      disabled={quickMutation.isPending}
                      className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-bold text-sm disabled:opacity-50 transition-colors"
                    >
                      {quickMutation.isPending && (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      )}
                      Request a Callback
                    </button>
                  </div>
                </form>
              )
            ) : (
              <div>
                <TripPlanningEnquiryForm />
              </div>
            )}
          </section>

          {/* Office Location & Map */}
          <section className="bg-white border border-[#E2E8F0] rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2 className="rp-heading font-bold text-2xl text-[#102A43] flex items-center gap-2">
                  <MapPin className="w-5 h-5 text-[#102A43]" />
                  Visit Our Office
                </h2>
                <p className="text-sm text-[#475569]">
                  Near Hotel Good Luck, Chakan - Ambethan Road, Biradvadi,
                  Maharashtra, 410501
                </p>
              </div>
              <a
                href="https://maps.app.goo.gl/PGomRa2d9ayHTfH29?g_st=aw"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] text-xs font-bold shrink-0 transition-colors"
              >
                Get Directions
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="w-full h-[320px] md:h-[380px] rounded-2xl overflow-hidden border border-[#E2E8F0]">
              <iframe
                title="Royal Tours & Travels Location"
                src="https://maps.google.com/maps?q=18.7716357,73.8456945&z=16&output=embed"
                width="100%"
                height="100%"
                style={{ border: 0 }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </section>
        </CustomerContainer>
      </main>

      <Footer />
      <FloatingWhatsAppButton />
    </div>
  );
}
