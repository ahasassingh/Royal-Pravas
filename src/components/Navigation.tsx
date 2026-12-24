import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import {
  Calendar,
  ChevronDown,
  Compass,
  Home,
  MapPin,
  Menu,
  Package,
  Phone,
  Sparkles,
  X,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import QuickEnquiryModal from "./customer/QuickEnquiryModal";

type DropdownKey = "local-tours" | "packages" | "customize" | null;

export default function Navigation({
  defaultEnquiryDestination = "",
}: {
  defaultEnquiryDestination?: string;
}) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpenPath, setMobileOpenPath] = useState<string | null>(null);
  const [openDropdown, setOpenDropdown] = useState<DropdownKey>(null);
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const location = useLocation();
  const navRef = useRef<HTMLElement | null>(null);
  const mobileOpen = mobileOpenPath === location.pathname;

  const { data: localTourData } = trpc.localTour.list.useQuery(
    { packageType: "all", limit: 30 },
    { staleTime: 5 * 60 * 1000 },
  );

  // Deduplicate active destinations for the Local Tours dropdown
  const localDestinations = useMemo(() => {
    const map = new Map<string, { title: string; slug: string }>();
    for (const row of localTourData?.items ?? []) {
      const key = row.destination.trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          title: row.destination,
          slug: row.slug,
        });
      }
    }
    return Array.from(map.values()).slice(0, 7);
  }, [localTourData]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 12);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenDropdown(null);
        setMobileOpenPath(null);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const hideBottomBar =
    location.pathname.includes("/configure") ||
    location.pathname.startsWith("/contact") ||
    location.pathname.startsWith("/admin");

  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-xl focus:bg-[#102A43] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <header
        ref={navRef}
        className={`sticky top-0 left-0 right-0 z-50 bg-white transition-shadow duration-200 border-b border-[#E2E8F0] ${
          scrolled ? "shadow-sm" : ""
        }`}
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-12 h-16 md:h-[72px] flex items-center justify-between gap-4">
          {/* Left: Royal Pravas Logo */}
          <Link
            to="/"
            className="flex items-center gap-2.5 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#102A43] rounded-lg py-1"
          >
            <div className="w-9 h-9 rounded-xl bg-[#102A43] flex items-center justify-center">
              <Compass className="w-5 h-5 text-[#FFC928]" />
            </div>
            <div className="leading-tight">
              <span className="rp-heading block font-extrabold text-[#102A43] text-base sm:text-lg tracking-tight">
                Royal Pravas
              </span>
              <span className="hidden sm:block text-[11px] font-medium text-[#64748B]">
                Holidays &amp; Private Tours
              </span>
            </div>
          </Link>

          {/* Centre: Desktop Links */}
          <nav
            aria-label="Main navigation"
            className="hidden lg:flex items-center gap-1"
          >
            {/* Local Tours Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenDropdown("local-tours")}
              onMouseLeave={() => setOpenDropdown(null)}
            >
              <button
                type="button"
                aria-expanded={openDropdown === "local-tours"}
                onClick={() =>
                  setOpenDropdown((prev) =>
                    prev === "local-tours" ? null : "local-tours",
                  )
                }
                className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-[15px] font-semibold transition-colors min-h-[44px] ${
                  location.pathname.startsWith("/local-tours")
                    ? "text-[#102A43] bg-[#FFF8DD]"
                    : "text-[#102A43] hover:bg-[#F3F8FC]"
                }`}
              >
                Local Tours
                <ChevronDown className="w-4 h-4 text-[#64748B]" />
              </button>
              {openDropdown === "local-tours" && (
                <div className="absolute left-0 top-full pt-1.5 w-64 z-50">
                  <div className="rounded-2xl bg-white border border-[#E2E8F0] shadow-xl p-2 space-y-0.5">
                    {localDestinations.map((item) => (
                      <Link
                        key={item.slug}
                        to={`/local-tours/${item.slug}`}
                        className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-[#334155] hover:bg-[#F3F8FC] hover:text-[#102A43]"
                      >
                        <MapPin className="w-3.5 h-3.5 text-[#102A43] shrink-0" />
                        <span className="truncate">{item.title}</span>
                      </Link>
                    ))}
                    <div className="border-t border-[#E2E8F0] pt-1 mt-1">
                      <Link
                        to="/local-tours"
                        className="flex items-center justify-between px-3 py-2 rounded-xl text-sm font-semibold text-[#102A43] bg-[#FFF8DD]/60 hover:bg-[#FFF8DD]"
                      >
                        <span>View All Local Tours</span>
                        <Compass className="w-4 h-4" />
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Holiday Packages Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenDropdown("packages")}
              onMouseLeave={() => setOpenDropdown(null)}
            >
              <button
                type="button"
                aria-expanded={openDropdown === "packages"}
                onClick={() =>
                  setOpenDropdown((prev) =>
                    prev === "packages" ? null : "packages",
                  )
                }
                className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-[15px] font-semibold transition-colors min-h-[44px] ${
                  location.pathname.startsWith("/packages")
                    ? "text-[#102A43] bg-[#FFF8DD]"
                    : "text-[#102A43] hover:bg-[#F3F8FC]"
                }`}
              >
                Holiday Packages
                <ChevronDown className="w-4 h-4 text-[#64748B]" />
              </button>
              {openDropdown === "packages" && (
                <div className="absolute left-0 top-full pt-1.5 w-56 z-50">
                  <div className="rounded-2xl bg-white border border-[#E2E8F0] shadow-xl p-2 space-y-0.5">
                    <Link
                      to="/packages"
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-[#334155] hover:bg-[#F3F8FC] hover:text-[#102A43]"
                    >
                      <Package className="w-3.5 h-3.5 text-[#102A43]" />
                      Domestic Tours
                    </Link>
                    <Link
                      to="/packages?type=fixed"
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-[#334155] hover:bg-[#F3F8FC] hover:text-[#102A43]"
                    >
                      <Calendar className="w-3.5 h-3.5 text-[#102A43]" />
                      Fixed Departures
                    </Link>
                    <Link
                      to="/packages?category=family"
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-[#334155] hover:bg-[#F3F8FC] hover:text-[#102A43]"
                    >
                      <Package className="w-3.5 h-3.5 text-[#102A43]" />
                      Family Holidays
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Customize Trip Dropdown */}
            <div
              className="relative"
              onMouseEnter={() => setOpenDropdown("customize")}
              onMouseLeave={() => setOpenDropdown(null)}
            >
              <button
                type="button"
                aria-expanded={openDropdown === "customize"}
                onClick={() =>
                  setOpenDropdown((prev) =>
                    prev === "customize" ? null : "customize",
                  )
                }
                className={`inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-[15px] font-semibold transition-colors min-h-[44px] ${
                  location.pathname.startsWith("/ai-planner")
                    ? "text-[#102A43] bg-[#FFF8DD]"
                    : "text-[#102A43] hover:bg-[#F3F8FC]"
                }`}
              >
                Customize Trip
                <ChevronDown className="w-4 h-4 text-[#64748B]" />
              </button>
              {openDropdown === "customize" && (
                <div className="absolute left-0 top-full pt-1.5 w-60 z-50">
                  <div className="rounded-2xl bg-white border border-[#E2E8F0] shadow-xl p-2 space-y-0.5">
                    <Link
                      to="/local-tours"
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-[#334155] hover:bg-[#F3F8FC] hover:text-[#102A43]"
                    >
                      <Compass className="w-3.5 h-3.5 text-[#102A43]" />
                      Build Your Local Tour
                    </Link>
                    <Link
                      to="/ai-planner"
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-[#334155] hover:bg-[#F3F8FC] hover:text-[#102A43]"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#102A43]" />
                      Plan with AI
                    </Link>
                    <Link
                      to="/contact"
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-[#334155] hover:bg-[#F3F8FC] hover:text-[#102A43]"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#102A43]" />
                      Request a Personalised Trip
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <Link
              to="/about"
              className={`px-3.5 py-2 rounded-xl text-[15px] font-semibold transition-colors min-h-[44px] inline-flex items-center ${
                location.pathname === "/about"
                  ? "text-[#102A43] bg-[#FFF8DD]"
                  : "text-[#102A43] hover:bg-[#F3F8FC]"
              }`}
            >
              About Us
            </Link>
            <Link
              to="/contact"
              className={`px-3.5 py-2 rounded-xl text-[15px] font-semibold transition-colors min-h-[44px] inline-flex items-center ${
                location.pathname === "/contact"
                  ? "text-[#102A43] bg-[#FFF8DD]"
                  : "text-[#102A43] hover:bg-[#F3F8FC]"
              }`}
            >
              Contact
            </Link>
          </nav>

          {/* Right: Primary Gold Enquire Now + Mobile Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              data-testid="nav-enquire-now"
              onClick={() => setEnquiryOpen(true)}
              className="min-h-[44px] px-3 sm:px-5 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-semibold text-xs sm:text-[15px] transition-colors shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#102A43]"
            >
              Enquire Now
            </button>

            <button
              type="button"
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
              data-testid="nav-mobile-toggle"
              onClick={() =>
                setMobileOpenPath((prev) =>
                  prev === location.pathname ? null : location.pathname,
                )
              }
              className="lg:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl border border-[#E2E8F0] text-[#102A43] hover:bg-[#F3F8FC]"
            >
              {mobileOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div
            data-testid="nav-mobile-drawer"
            className="lg:hidden border-t border-[#E2E8F0] bg-white px-4 py-4 space-y-2 shadow-lg max-h-[80vh] overflow-y-auto"
          >
            <Link
              to="/local-tours"
              className="flex items-center justify-between px-3.5 py-3 rounded-xl text-base font-semibold text-[#102A43] hover:bg-[#F3F8FC]"
            >
              <span>Local Tours from Pune</span>
              <Compass className="w-4 h-4 text-[#64748B]" />
            </Link>
            <Link
              to="/packages"
              className="flex items-center justify-between px-3.5 py-3 rounded-xl text-base font-semibold text-[#102A43] hover:bg-[#F3F8FC]"
            >
              <span>Holiday Packages</span>
              <Package className="w-4 h-4 text-[#64748B]" />
            </Link>
            <Link
              to="/ai-planner"
              className="flex items-center justify-between px-3.5 py-3 rounded-xl text-base font-semibold text-[#102A43] hover:bg-[#F3F8FC]"
            >
              <span>Plan with AI</span>
              <Sparkles className="w-4 h-4 text-[#64748B]" />
            </Link>
            <Link
              to="/about"
              className="flex items-center justify-between px-3.5 py-3 rounded-xl text-base font-semibold text-[#102A43] hover:bg-[#F3F8FC]"
            >
              <span>About Us</span>
            </Link>
            <Link
              to="/contact"
              className="flex items-center justify-between px-3.5 py-3 rounded-xl text-base font-semibold text-[#102A43] hover:bg-[#F3F8FC]"
            >
              <span>Contact</span>
              <Phone className="w-4 h-4 text-[#64748B]" />
            </Link>
          </div>
        )}
      </header>

      {/* Mobile Bottom Navigation (hidden on multi-step configurator/contact/admin) */}
      {!hideBottomBar && (
        <nav
          aria-label="Mobile quick navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-[#E2E8F0] px-2 py-1 flex items-center justify-around shadow-[0_-2px_10px_rgba(16,42,67,0.06)] pb-[env(safe-area-inset-bottom)]"
        >
          <Link
            to="/"
            className={`flex flex-col items-center justify-center py-1.5 px-2 rounded-lg text-[11px] font-semibold min-h-[44px] ${
              location.pathname === "/" ? "text-[#102A43]" : "text-[#64748B]"
            }`}
          >
            <Home className="w-4 h-4 mb-0.5" />
            Home
          </Link>
          <Link
            to="/local-tours"
            className={`flex flex-col items-center justify-center py-1.5 px-2 rounded-lg text-[11px] font-semibold min-h-[44px] ${
              location.pathname.startsWith("/local-tours")
                ? "text-[#102A43]"
                : "text-[#64748B]"
            }`}
          >
            <Compass className="w-4 h-4 mb-0.5" />
            Local Tours
          </Link>
          <Link
            to="/packages"
            className={`flex flex-col items-center justify-center py-1.5 px-2 rounded-lg text-[11px] font-semibold min-h-[44px] ${
              location.pathname.startsWith("/packages")
                ? "text-[#102A43]"
                : "text-[#64748B]"
            }`}
          >
            <Package className="w-4 h-4 mb-0.5" />
            Packages
          </Link>
          <Link
            to="/ai-planner"
            className={`flex flex-col items-center justify-center py-1.5 px-2 rounded-lg text-[11px] font-semibold min-h-[44px] ${
              location.pathname.startsWith("/ai-planner")
                ? "text-[#102A43]"
                : "text-[#64748B]"
            }`}
          >
            <Sparkles className="w-4 h-4 mb-0.5" />
            Plan Trip
          </Link>
          <Link
            to="/contact"
            className={`flex flex-col items-center justify-center py-1.5 px-2 rounded-lg text-[11px] font-semibold min-h-[44px] ${
              location.pathname.startsWith("/contact")
                ? "text-[#102A43]"
                : "text-[#64748B]"
            }`}
          >
            <Phone className="w-4 h-4 mb-0.5" />
            Contact
          </Link>
        </nav>
      )}

      {enquiryOpen && (
        <QuickEnquiryModal
          isOpen={enquiryOpen}
          onClose={() => setEnquiryOpen(false)}
          defaultDestination={defaultEnquiryDestination}
        />
      )}
    </>
  );
}
