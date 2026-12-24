import Navigation from "@/components/Navigation";
import Footer from "@/sections/Footer";
import FloatingWhatsAppButton from "@/components/customer/FloatingWhatsAppButton";
import { CustomerContainer } from "@/components/customer/DesignPrimitives";
import { usePageMeta } from "@/lib/usePageMeta";
import { Compass } from "lucide-react";

export default function TermsAndConditions() {
  usePageMeta({
    title: "Terms & Conditions | Royal Pravas",
    description:
      "Terms and Conditions for using the Royal Pravas website, AI Trip Planner, local tour configurator, and holiday enquiries.",
  });

  return (
    <div className="rp-customer min-h-screen flex flex-col bg-[#F3F8FC]">
      <Navigation />

      <main id="main-content" className="flex-1 pt-24 pb-20">
        <CustomerContainer className="max-w-3xl pt-6">
          <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 sm:p-10 shadow-sm space-y-6 text-[#334155]">
            <div className="text-center border-b border-[#E2E8F0] pb-6 space-y-2">
              <div className="inline-flex items-center gap-2 bg-[#FFF8DD] border border-[#FFC928]/50 text-[#102A43] px-3.5 py-1.5 rounded-full text-xs font-bold">
                <Compass className="w-3.5 h-3.5" />
                Terms of Service
              </div>
              <h1 className="rp-heading font-bold text-[#102A43] text-3xl">
                Terms &amp; Conditions
              </h1>
              <p className="text-xs text-[#64748B]">
                Last Updated: June 17, 2026
              </p>
            </div>

            <div className="space-y-5 text-sm sm:text-base leading-relaxed">
              <p>
                Welcome to Royal Tours &amp; Travels (Royal Pravas). By
                accessing our platform, generating AI itineraries, customizing
                local tours, or requesting quotes, you agree to comply with and
                be bound by the following Terms and Conditions.
              </p>

              <h2 className="rp-heading font-bold text-[#102A43] text-xl pt-2">
                1. AI-Generated &amp; Indicative Travel Plans
              </h2>
              <p>
                All day-by-day itineraries, suggested hotels, estimated travel
                timings, and indicative budgets are for informational and
                planning purposes only. They do not constitute a binding
                contract or guaranteed quote until confirmed by a Royal Pravas
                representative.
              </p>

              <h2 className="rp-heading font-bold text-[#102A43] text-xl pt-2">
                2. Enquiries &amp; Quotations
              </h2>
              <p>
                Submitting a trip enquiry does not require advance payment or
                create an automatic reservation. Our team verifies vehicle,
                driver, and hotel availability before issuing a formal
                quotation.
              </p>

              <h2 className="rp-heading font-bold text-[#102A43] text-xl pt-2">
                3. Cancellations &amp; Refunds
              </h2>
              <p>
                Cancellation policies vary by tour package, vehicle, and
                destination and will be clearly communicated in your formal
                quotation prior to confirmation.
              </p>

              <h2 className="rp-heading font-bold text-[#102A43] text-xl pt-2">
                4. Liability
              </h2>
              <p>
                Royal Tours &amp; Travels acts as an agent for transport
                companies, hotels, and local activity operators. We are not
                liable for injury, damage, loss, accident, delay, or
                irregularity caused by third-party travel service providers or
                force majeure events.
              </p>
            </div>
          </div>
        </CustomerContainer>
      </main>

      <Footer />
      <FloatingWhatsAppButton />
    </div>
  );
}
