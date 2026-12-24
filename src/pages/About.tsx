import Navigation from "@/components/Navigation";
import Footer from "@/sections/Footer";
import FloatingWhatsAppButton from "@/components/customer/FloatingWhatsAppButton";
import { CustomerContainer } from "@/components/customer/DesignPrimitives";
import { usePageMeta } from "@/lib/usePageMeta";
import { Award, Compass, Heart, Users } from "lucide-react";

export default function About() {
  usePageMeta({
    title: "About Us | Royal Pravas",
    description:
      "Learn about Royal Pravas (Royal Tours & Travels) — private local sightseeing tours from Pune, custom holiday packages, and personalised trip planning.",
  });

  return (
    <div className="rp-customer min-h-screen flex flex-col bg-[#F3F8FC]">
      <Navigation />

      <main id="main-content" className="flex-1 pt-24 pb-20">
        <section className="bg-white border-b border-[#E2E8F0] py-10 sm:py-12">
          <CustomerContainer className="max-w-4xl text-center space-y-3">
            <div className="inline-flex items-center gap-2 bg-[#FFF8DD] border border-[#FFC928]/50 text-[#102A43] px-3.5 py-1.5 rounded-full text-xs font-bold">
              <Compass className="w-3.5 h-3.5" />
              Our Story
            </div>
            <h1 className="rp-heading font-bold text-3xl sm:text-4xl text-[#102A43]">
              About Royal Pravas (Royal Tours &amp; Travels)
            </h1>
            <p className="text-sm sm:text-base text-[#475569] max-w-2xl mx-auto">
              Thoughtfully planned private road journeys, local sightseeing tours
              from Pune, and customised holidays across India.
            </p>
          </CustomerContainer>
        </section>

        <CustomerContainer className="max-w-4xl pt-10 space-y-8">
          <section className="bg-white border border-[#E2E8F0] p-6 sm:p-8 rounded-2xl shadow-sm space-y-3">
            <h2 className="rp-heading font-bold text-[#102A43] text-2xl">
              Our Vision
            </h2>
            <p className="text-sm sm:text-base text-[#334155] leading-relaxed">
              At Royal Pravas, we believe travel should be comfortable,
              transparent, and tailored to your family&apos;s pace. We combine
              smart itinerary planning with experienced local travel experts to
              design custom road trips and holiday packages that match your
              schedule, group size, and preferences.
            </p>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white border border-[#E2E8F0] p-6 rounded-2xl shadow-sm text-center space-y-2">
              <Users className="w-8 h-8 text-[#102A43] mx-auto" />
              <h3 className="rp-heading font-bold text-[#102A43] text-lg">
                Local Expertise
              </h3>
              <p className="text-xs sm:text-sm text-[#475569]">
                Practical route planning and verified sightseeing timings across
                Maharashtra and India.
              </p>
            </div>
            <div className="bg-white border border-[#E2E8F0] p-6 rounded-2xl shadow-sm text-center space-y-2">
              <Award className="w-8 h-8 text-[#102A43] mx-auto" />
              <h3 className="rp-heading font-bold text-[#102A43] text-lg">
                Comfortable Vehicles
              </h3>
              <p className="text-xs sm:text-sm text-[#475569]">
                Well-maintained private AC hatchbacks, sedans, MPVs, and SUVs
                for families and groups.
              </p>
            </div>
            <div className="bg-white border border-[#E2E8F0] p-6 rounded-2xl shadow-sm text-center space-y-2">
              <Heart className="w-8 h-8 text-[#102A43] mx-auto" />
              <h3 className="rp-heading font-bold text-[#102A43] text-lg">
                Personalised Support
              </h3>
              <p className="text-xs sm:text-sm text-[#475569]">
                Direct assistance from our Pune travel team via phone, WhatsApp,
                and email.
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
