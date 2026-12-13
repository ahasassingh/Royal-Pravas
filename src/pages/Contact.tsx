import Navigation from '@/components/Navigation';
import Footer from '@/sections/Footer';
import { TripPlanningEnquiryForm } from '@/components/TripPlanningEnquiryForm';
import { Mail, Phone, MapPin, Compass, ExternalLink } from 'lucide-react';

export default function Contact() {
  return (
    <div className="min-h-screen" style={{ backgroundColor: '#001233' }}>
      <Navigation />

      <div className="pt-28 pb-20 px-6 md:px-12">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="text-center mb-14">
            <div className="inline-flex items-center gap-2 bg-[#FFD60A]/10 text-[#FFD60A] px-4 py-2 rounded-full text-sm font-body mb-4">
              <Compass className="w-4 h-4" />
              Plan Your Journey
            </div>
            <h1 className="font-display font-bold text-[#F7FFF7] mb-5" style={{ fontSize: 'clamp(2rem, 4vw, 3.5rem)' }}>
              Trip Planning Enquiry
            </h1>
            <p className="font-body text-[#CED0CE] text-lg max-w-2xl mx-auto">
              Tell us where you want to go, who is travelling, and what kind of experience you are looking for. Our travel team will craft a personalised itinerary and quotation.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            {/* Info Column */}
            <div className="lg:col-span-4 space-y-6 text-[#CED0CE] font-body">
              <div className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 p-7 rounded-3xl space-y-6">
                <h3 className="font-display font-bold text-[#F7FFF7] text-2xl mb-4">Office Details</h3>
                <div className="flex items-start gap-4">
                  <MapPin className="w-6 h-6 text-[#FFD60A] shrink-0 mt-1" />
                  <div>
                    <h4 className="text-[#F7FFF7] font-semibold">Headquarters</h4>
                    <p className="text-sm mt-1">Near Hotel Good Luck, Chakan - Ambethan Road, Biradvadi, Maharashtra, 410501</p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <Phone className="w-6 h-6 text-[#FFD60A] shrink-0 mt-1" />
                  <div>
                    <h4 className="text-[#F7FFF7] font-semibold">Phone</h4>
                    <p className="text-sm mt-1">
                      <a href="tel:+919552074752" className="hover:text-[#FFD60A] transition-colors">+91 95520 74752</a>
                    </p>
                    <p className="text-sm mt-1">
                      <a href="tel:+917709805086" className="hover:text-[#FFD60A] transition-colors">+91 77098 05086</a>
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <Mail className="w-6 h-6 text-[#FFD60A] shrink-0 mt-1" />
                  <div>
                    <h4 className="text-[#F7FFF7] font-semibold">Email</h4>
                    <p className="text-sm mt-1">royaltourtravels37@gmail.com</p>
                  </div>
                </div>
              </div>
            </div>

            {/* 4-Step Trip Planning Enquiry Form */}
            <div className="lg:col-span-8">
              <TripPlanningEnquiryForm />
            </div>
          </div>

          {/* Embedded Google Map */}
          <div className="mt-12 bg-[#2B2D42]/20 border border-[#F7FFF7]/10 p-6 md:p-8 rounded-2xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h3 className="font-display font-bold text-[#F7FFF7] text-2xl">Find Us</h3>
                <p className="font-body text-sm text-[#CED0CE] mt-1">
                  Near Hotel Good Luck, Chakan - Ambethan Road, Biradvadi, Maharashtra, 410501
                </p>
              </div>
              <a
                href="https://maps.app.goo.gl/PGomRa2d9ayHTfH29?g_st=aw"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-body font-medium text-[#FFD60A] hover:underline shrink-0"
              >
                Open in Google Maps
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
            <div className="w-full h-[350px] md:h-[420px] rounded-xl overflow-hidden border border-[#F7FFF7]/10">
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
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
}
