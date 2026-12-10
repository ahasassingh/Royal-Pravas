import Navigation from '@/components/Navigation';
import Footer from '@/sections/Footer';
import { Award, Compass, Users, Heart } from 'lucide-react';

export default function About() {
  return (
    <div className="min-h-screen" style={{ backgroundColor: '#001233' }}>
      <Navigation />

      <div className="pt-28 pb-20 px-6 md:px-12">
        <div className="max-w-4xl mx-auto">
          {/* Header */}
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 bg-[#FFD60A]/10 text-[#FFD60A] px-4 py-2 rounded-full text-sm font-body mb-4">
              <Compass className="w-4 h-4" />
              Our Story
            </div>
            <h1 className="font-display font-bold text-[#F7FFF7] mb-6" style={{ fontSize: 'clamp(2rem, 4vw, 3.5rem)' }}>
              About Royal Tours & Travels
            </h1>
            <p className="font-body text-[#CED0CE] text-lg max-w-2xl mx-auto leading-relaxed">
              Crafting extraordinary journeys and first-class travel experiences for discerning explorers since 2012.
            </p>
          </div>

          {/* Core Content */}
          <div className="space-y-12 font-body text-[#CED0CE] text-base md:text-lg leading-relaxed">
            <section className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 p-8 rounded-2xl">
              <h2 className="font-display font-bold text-[#F7FFF7] text-2xl mb-4">Our Vision</h2>
              <p>
                At Royal Tours & Travels, we believe travel should be more than just visiting new places—it should be a transformative experience. We combine state-of-the-art AI trip personalization with real human travel experts to design custom itineraries that perfectly match your pace, budget, and curiosity. Whether you are seeking a luxury escape or a curated fixed departure group tour, we handle every detail so you can focus on the journey.
              </p>
            </section>

            {/* Core Values */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-6">
              <div className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 p-6 rounded-2xl text-center">
                <Users className="w-8 h-8 text-[#FFD60A] mx-auto mb-3" />
                <h3 className="font-display font-bold text-[#F7FFF7] text-xl mb-2">Expert Guides</h3>
                <p className="text-sm">Our handpicked guides bring local secrets and cultural depth to every excursion.</p>
              </div>
              <div className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 p-6 rounded-2xl text-center">
                <Award className="w-8 h-8 text-[#FFD60A] mx-auto mb-3" />
                <h3 className="font-display font-bold text-[#F7FFF7] text-xl mb-2">Premium Quality</h3>
                <p className="text-sm">First-class accommodations, seamless logistics, and VIP treatment standard.</p>
              </div>
              <div className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 p-6 rounded-2xl text-center">
                <Heart className="w-8 h-8 text-[#FFD60A] mx-auto mb-3" />
                <h3 className="font-display font-bold text-[#F7FFF7] text-xl mb-2">Customer First</h3>
                <p className="text-sm">24/7 travel concierge support to ensure your trip is safe, smooth, and worry-free.</p>
              </div>
            </div>

            <section className="pt-6">
              <h2 className="font-display font-bold text-[#F7FFF7] text-2xl mb-4">Why Choose Royal Tours?</h2>
              <p>
                With over a decade of experience mapping out unique routes across Asia, Europe, and the Americas, our expertise ensures that every trip is robust and deeply engaging. Our newly introduced AI Travel Concierge enables you to generate a personalized day-by-day plan instantly. Once generated, our dedicated booking consultants take over to customize and finalize the logistics, ensuring your peace of mind from takeoff to landing.
              </p>
            </section>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
}
