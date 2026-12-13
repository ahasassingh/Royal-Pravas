import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import { Compass, Menu, X } from 'lucide-react';

export default function Navigation() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 100);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const isHome = location.pathname === '/';

  useEffect(() => {
    if (isHome && location.hash) {
      const targetId = location.hash.slice(1);
      const timer = setTimeout(() => {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [isHome, location.hash]);

  const handleDestinationsClick = (e: React.MouseEvent) => {
    setMobileOpen(false);
    if (isHome) {
      e.preventDefault();
      document.getElementById('destinations')?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
        scrolled
          ? 'bg-[#001233]/90 backdrop-blur-md shadow-lg'
          : 'bg-transparent'
      }`}
    >
      <div className="w-full px-6 lg:px-12 py-4 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2 group">
          <Compass className="w-6 h-6 text-[#FFD60A] group-hover:rotate-45 transition-transform duration-500" />
          <span className="font-mono-display text-[#F7FFF7] text-sm tracking-[0.15em] uppercase">
            Royal Tours
          </span>
        </Link>

        {/* Desktop Links */}
        <div className="hidden md:flex items-center gap-8">
          <Link
            to="/#destinations"
            onClick={handleDestinationsClick}
            className="font-heading text-[#F7FFF7]/80 hover:text-[#FFD60A] text-lg transition-colors duration-300"
          >
            Destinations
          </Link>
          <Link
            to="/ai-planner"
            className="font-heading text-[#F7FFF7]/80 hover:text-[#FFD60A] text-lg transition-colors duration-300"
          >
            AI Planner
          </Link>
          <Link
            to="/local-tours"
            className={`font-heading text-lg transition-colors duration-300 ${
              location.pathname.startsWith('/local-tours')
                ? 'text-[#FFD60A]'
                : 'text-[#F7FFF7]/80 hover:text-[#FFD60A]'
            }`}
          >
            Local Tours
          </Link>
          <Link
            to="/packages"
            className="font-heading text-[#F7FFF7]/80 hover:text-[#FFD60A] text-lg transition-colors duration-300"
          >
            Packages
          </Link>
          <Link
            to="/contact"
            className="font-heading text-[#F7FFF7]/80 hover:text-[#FFD60A] text-lg transition-colors duration-300"
          >
            Contact
          </Link>
        </div>

        <div className="hidden md:block">
          <Link
            to="/ai-planner"
            className="bg-[#FFD60A] text-[#001233] px-6 py-2.5 rounded-full font-body font-semibold text-sm hover:scale-105 transition-transform duration-300"
          >
            Plan Your Trip
          </Link>
        </div>

        {/* Mobile Toggle */}
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="md:hidden text-[#F7FFF7]"
        >
          {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="md:hidden bg-[#001233]/95 backdrop-blur-md px-6 py-6 space-y-4">
          <Link
            to="/#destinations"
            onClick={handleDestinationsClick}
            className="block font-heading text-[#F7FFF7] text-xl"
          >
            Destinations
          </Link>
          <Link
            to="/ai-planner"
            onClick={() => setMobileOpen(false)}
            className="block font-heading text-[#F7FFF7] text-xl"
          >
            AI Planner
          </Link>
          <Link
            to="/local-tours"
            onClick={() => setMobileOpen(false)}
            className="block font-heading text-[#F7FFF7] text-xl"
          >
            Local Tours
          </Link>
          <Link
            to="/packages"
            onClick={() => setMobileOpen(false)}
            className="block font-heading text-[#F7FFF7] text-xl"
          >
            Packages
          </Link>
          <Link
            to="/contact"
            onClick={() => setMobileOpen(false)}
            className="block font-heading text-[#F7FFF7] text-xl"
          >
            Contact
          </Link>
          <Link
            to="/ai-planner"
            onClick={() => setMobileOpen(false)}
            className="inline-block bg-[#FFD60A] text-[#001233] px-6 py-2.5 rounded-full font-body font-semibold text-sm"
          >
            Plan Your Trip
          </Link>
        </div>
      )}
    </nav>
  );
}
