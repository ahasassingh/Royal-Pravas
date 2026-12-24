import { Link } from "react-router";
import { Compass, Mail, MapPin, MessageCircle, Phone } from "lucide-react";

export default function Footer() {
  const currentYear = new Date().getFullYear();

  return (
    <footer
      id="footer"
      className="w-full bg-[#071D33] text-white border-t border-white/10 pb-20 md:pb-0"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-12 py-12 md:py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Brand */}
          <div className="space-y-4">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FFC928] flex items-center justify-center">
                <Compass className="w-5 h-5 text-[#102A43]" />
              </div>
              <span className="font-bold text-lg text-white tracking-tight">
                Royal Pravas
              </span>
            </Link>
            <p className="text-sm text-slate-300 leading-relaxed">
              Personalised holiday packages, private local sightseeing tours from
              Pune, and reliable travel assistance across India.
            </p>
            <a
              href="https://wa.me/917709805086?text=Hi%20Royal%20Pravas%2C%20I%20would%20like%20to%20plan%20a%20trip."
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-[#047857] hover:bg-[#065F46] px-4 py-2.5 text-sm font-semibold text-white transition-colors min-h-[44px]"
            >
              <MessageCircle className="w-4 h-4" />
              Chat on WhatsApp
            </a>
          </div>

          {/* Local Tours */}
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-[#FFC928] mb-4">
              Local Tours from Pune
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li>
                <Link to="/local-tours/pune-to-mahabaleshwar-custom" className="hover:text-[#FFC928] transition-colors">
                  Mahabaleshwar &amp; Panchgani
                </Link>
              </li>
              <li>
                <Link to="/local-tours/pune-to-mumbai-darshan-custom-pilot" className="hover:text-[#FFC928] transition-colors">
                  Mumbai Darshan
                </Link>
              </li>
              <li>
                <Link to="/local-tours/pune-to-shirdi-and-shani-shingnapur-custom" className="hover:text-[#FFC928] transition-colors">
                  Shirdi &amp; Shani Shingnapur
                </Link>
              </li>
              <li>
                <Link to="/local-tours/pune-to-trimbakeshwar-and-nashik-custom" className="hover:text-[#FFC928] transition-colors">
                  Trimbakeshwar &amp; Nashik
                </Link>
              </li>
              <li>
                <Link to="/local-tours" className="text-white font-semibold hover:text-[#FFC928] transition-colors">
                  View All Local Tours →
                </Link>
              </li>
            </ul>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-[#FFC928] mb-4">
              Quick Links
            </h3>
            <ul className="space-y-2.5 text-sm text-slate-300">
              <li>
                <Link to="/packages" className="hover:text-[#FFC928] transition-colors">
                  Holiday Packages
                </Link>
              </li>
              <li>
                <Link to="/ai-planner" className="hover:text-[#FFC928] transition-colors">
                  AI Trip Planner
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-[#FFC928] transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[#FFC928] transition-colors">
                  Contact Us
                </Link>
              </li>
              <li>
                <Link to="/privacy-policy" className="hover:text-[#FFC928] transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms-and-conditions" className="hover:text-[#FFC928] transition-colors">
                  Terms &amp; Conditions
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-[#FFC928] mb-4">
              Contact Us
            </h3>
            <div className="space-y-3 text-sm text-slate-300">
              <a
                href="tel:+917709805086"
                className="flex items-center gap-2.5 hover:text-[#FFC928] transition-colors"
              >
                <Phone className="w-4 h-4 text-[#FFC928] shrink-0" />
                +91 77098 05086
              </a>
              <a
                href="tel:+919552074752"
                className="flex items-center gap-2.5 hover:text-[#FFC928] transition-colors"
              >
                <Phone className="w-4 h-4 text-[#FFC928] shrink-0" />
                +91 95520 74752
              </a>
              <a
                href="mailto:royaltourtravels37@gmail.com"
                className="flex items-center gap-2.5 hover:text-[#FFC928] transition-colors break-all"
              >
                <Mail className="w-4 h-4 text-[#FFC928] shrink-0" />
                royaltourtravels37@gmail.com
              </a>
              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#FFC928] shrink-0 mt-0.5" />
                <span>
                  Near Hotel Good Luck, Chakan - Ambethan Road, Biradvadi,
                  Maharashtra, 410501
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <p>
            &copy; {currentYear} Royal Pravas (Royal Tours &amp; Travels). All
            rights reserved.
          </p>
          <p>Chakan, Pune • Maharashtra, India</p>
        </div>
      </div>
    </footer>
  );
}
