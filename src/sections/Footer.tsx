import { Link } from 'react-router';
import { Mail, Phone, MapPin, ArrowRight } from 'lucide-react';

export default function Footer() {
  return (
    <footer id="footer" className="relative w-full" style={{ backgroundColor: '#001233' }}>
      {/* CTA Section */}
      <div className="w-full px-6 md:px-12 py-20 border-t border-[#F7FFF7]/10">
        <div className="max-w-6xl mx-auto flex flex-col lg:flex-row items-center justify-between gap-12">
          {/* Boarding Pass Card */}
          <div
            className="relative p-8 md:p-10 w-full max-w-md"
            style={{
              background: 'linear-gradient(135deg, #FFD60A 0%, #e6c109 100%)',
              borderRadius: '4px',
              clipPath: 'polygon(0 0, 100% 0, 100% 85%, 85% 100%, 0 100%)',
            }}
          >
            <div className="border-2 border-dashed border-[#001233]/20 p-6">
              <p className="font-mono-display text-[#001233]/60 text-xs uppercase tracking-widest mb-1">
                Royal Tours & Travels
              </p>
              <h4 className="font-display font-bold text-[#001233] text-2xl mb-4">
                FIRST CLASS
              </h4>
              <div className="space-y-2 font-mono-display text-[#001233]/80 text-sm">
                <div className="flex justify-between">
                  <span>GATE</span>
                  <span className="font-bold">LUXURY</span>
                </div>
                <div className="flex justify-between">
                  <span>SEAT</span>
                  <span className="font-bold">1A</span>
                </div>
                <div className="flex justify-between">
                  <span>DESTINATION</span>
                  <span className="font-bold">YOUR DREAM</span>
                </div>
              </div>
            </div>
          </div>

          {/* Contact Info */}
          <div className="text-center lg:text-left">
            <h3 className="font-display font-bold text-[#F7FFF7] text-3xl md:text-4xl mb-6">
              Ready to Begin Your Journey?
            </h3>
            <p className="font-body text-[#CED0CE] text-lg mb-8 max-w-lg">
              Let our travel experts craft the perfect itinerary for your next adventure. 
              From luxury escapes to cultural immersions, we make travel dreams a reality.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 justify-center lg:justify-start">
              <Link
                to="/ai-planner"
                className="bg-[#FFD60A] text-[#001233] px-8 py-3.5 rounded-full font-body font-semibold flex items-center justify-center gap-2 hover:scale-105 transition-transform duration-300"
              >
                Start Planning
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/packages"
                className="border border-[#F7FFF7]/30 text-[#F7FFF7] px-8 py-3.5 rounded-full font-body font-medium hover:bg-[#F7FFF7]/10 transition-all duration-300"
              >
                View Packages
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Links */}
      <div className="w-full px-6 md:px-12 py-12 border-t border-[#F7FFF7]/10">
        <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-10">
          <div>
            <h5 className="font-mono-display text-[#FFD60A] text-sm uppercase tracking-widest mb-4">
              Contact
            </h5>
            <div className="space-y-3">
              <a href="mailto:royaltourtravels37@gmail.com" className="flex items-center gap-2 text-[#CED0CE] hover:text-[#FFD60A] transition-colors">
                <Mail className="w-4 h-4" />
                royaltourtravels37@gmail.com
              </a>
              <a href="tel:+919552074752" className="flex items-center gap-2 text-[#CED0CE] hover:text-[#FFD60A] transition-colors">
                <Phone className="w-4 h-4" />
                +91 95520 74752
              </a>
              <a href="tel:+917709805086" className="flex items-center gap-2 text-[#CED0CE] hover:text-[#FFD60A] transition-colors">
                <Phone className="w-4 h-4" />
                +91 77098 05086
              </a>
              <div className="flex items-start gap-2 text-[#CED0CE]">
                <MapPin className="w-4 h-4 mt-1 shrink-0" />
                <span>Near Hotel Good Luck, Chakan - Ambethan Road, Biradvadi, Maharashtra, 410501</span>
              </div>
            </div>
          </div>

          <div>
            <h5 className="font-mono-display text-[#FFD60A] text-sm uppercase tracking-widest mb-4">
              Quick Links
            </h5>
            <div className="space-y-2">
              <Link to="/" className="block text-[#CED0CE] hover:text-[#FFD60A] transition-colors">Home</Link>
              <Link to="/ai-planner" className="block text-[#CED0CE] hover:text-[#FFD60A] transition-colors">AI Trip Planner</Link>
              <Link to="/packages" className="block text-[#CED0CE] hover:text-[#FFD60A] transition-colors">Packages</Link>
              <Link to="/about" className="block text-[#CED0CE] hover:text-[#FFD60A] transition-colors">About Us</Link>
              <Link to="/contact" className="block text-[#CED0CE] hover:text-[#FFD60A] transition-colors">Contact Us</Link>
            </div>
          </div>

          <div>
            <h5 className="font-mono-display text-[#FFD60A] text-sm uppercase tracking-widest mb-4">
              Services
            </h5>
            <div className="space-y-2">
              <span className="block text-[#CED0CE]">Custom Itineraries</span>
              <span className="block text-[#CED0CE]">Fixed Departures</span>
              <span className="block text-[#CED0CE]">Honeymoon Packages</span>
              <span className="block text-[#CED0CE]">Corporate Travel</span>
            </div>
          </div>
        </div>
      </div>

      {/* Copyright */}
      <div className="w-full px-6 md:px-12 py-6 border-t border-[#F7FFF7]/10">
        <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="font-body text-[#CED0CE]/60 text-sm">
            © 2025 Royal Tour & Travels. All rights reserved.
          </p>
          <div className="flex gap-6">
            <Link to="/privacy-policy" className="text-[#CED0CE]/60 text-sm hover:text-[#FFD60A] transition-colors">Privacy Policy</Link>
            <Link to="/terms-and-conditions" className="text-[#CED0CE]/60 text-sm hover:text-[#FFD60A] transition-colors">Terms & Conditions</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
