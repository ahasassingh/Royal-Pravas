import Navigation from "@/components/Navigation";
import Footer from "@/sections/Footer";
import FloatingWhatsAppButton from "@/components/customer/FloatingWhatsAppButton";
import { CustomerContainer } from "@/components/customer/DesignPrimitives";
import { usePageMeta } from "@/lib/usePageMeta";
import { Shield } from "lucide-react";

export default function PrivacyPolicy() {
  usePageMeta({
    title: "Privacy Policy | Royal Pravas",
    description:
      "How Royal Pravas (Royal Tours & Travels) collects, uses, and safeguards your travel enquiry and booking information.",
  });

  return (
    <div className="rp-customer min-h-screen flex flex-col bg-[#F3F8FC]">
      <Navigation />

      <main id="main-content" className="flex-1 pt-24 pb-20">
        <CustomerContainer className="max-w-3xl pt-6">
          <div className="bg-white border border-[#E2E8F0] rounded-3xl p-6 sm:p-10 shadow-sm space-y-6 text-[#334155]">
            <div className="text-center border-b border-[#E2E8F0] pb-6 space-y-2">
              <div className="inline-flex items-center gap-2 bg-[#FFF8DD] border border-[#FFC928]/50 text-[#102A43] px-3.5 py-1.5 rounded-full text-xs font-bold">
                <Shield className="w-3.5 h-3.5" />
                Privacy Policy
              </div>
              <h1 className="rp-heading font-bold text-[#102A43] text-3xl">
                Privacy Policy
              </h1>
              <p className="text-xs text-[#64748B]">
                Last Updated: June 17, 2026
              </p>
            </div>

            <div className="space-y-5 text-sm sm:text-base leading-relaxed">
              <p>
                At Royal Tours &amp; Travels, we respect your privacy and are
                committed to protecting the personal data we hold about you.
                This Privacy Policy explains how we collect, use, and safeguard
                your information when you visit our website, utilize our AI
                Trip Planner, or submit a tour enquiry.
              </p>

              <h2 className="rp-heading font-bold text-[#102A43] text-xl pt-2">
                1. Information We Collect
              </h2>
              <p>
                We collect information that you voluntarily provide to us,
                including:
              </p>
              <ul className="list-disc pl-6 space-y-2 text-sm">
                <li>
                  <strong>Contact Details:</strong> Name, email address, phone
                  number, and pickup/drop location details.
                </li>
                <li>
                  <strong>Travel Preferences:</strong> Destination choices,
                  budget ranges, departure cities, adult/child counts, travel
                  styles, and trip purposes.
                </li>
                <li>
                  <strong>Payment Information:</strong> Razorpay checkout
                  details when enabled (we do not store full card numbers on our
                  servers).
                </li>
              </ul>

              <h2 className="rp-heading font-bold text-[#102A43] text-xl pt-2">
                2. How We Use Your Information
              </h2>
              <p>
                We utilize your personal information to prepare personalised
                quotations, generate customized itineraries, follow up on quote
                inquiries, provide customer support, and comply with statutory
                regulations.
              </p>

              <h2 className="rp-heading font-bold text-[#102A43] text-xl pt-2">
                3. Data Sharing and Third Parties
              </h2>
              <p>
                We do not sell your personal data to third parties. We share
                details only with verified service partners (e.g., hotels,
                transport providers, local tour partners) as necessary to
                finalize your bookings.
              </p>

              <h2 className="rp-heading font-bold text-[#102A43] text-xl pt-2">
                4. Security of Data
              </h2>
              <p>
                We implement industry-standard administrative, technical, and
                physical security measures designed to protect your personal
                information against unauthorized access, loss, alteration, or
                misuse.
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
