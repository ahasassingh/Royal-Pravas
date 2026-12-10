import { Link } from 'react-router';
import { trpc } from '@/providers/trpc';
import Navigation from '@/components/Navigation';
import Footer from '@/sections/Footer';
import {
  MapPin,
  Calendar,
  ArrowRight,
  Loader2,
  Plane,
} from 'lucide-react';

export default function Packages() {
  const { data: packages, isLoading } = trpc.package.list.useQuery();

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#001233' }}>
      <Navigation />

      <div className="pt-28 pb-20 px-6 md:px-12">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-2 bg-[#FFD60A]/10 text-[#FFD60A] px-4 py-2 rounded-full text-sm font-body mb-4">
              <Plane className="w-4 h-4" />
              Fixed Departures
            </div>
            <h1 className="font-display font-bold text-[#F7FFF7] mb-4" style={{ fontSize: 'clamp(2rem, 4vw, 3.5rem)' }}>
              Explore Our Packages
            </h1>
            <p className="font-body text-[#CED0CE] text-lg max-w-2xl mx-auto">
              Handcrafted fixed departure tours to the world's most extraordinary destinations. 
              Reserve your seat with a small confirmation fee.
            </p>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-8 h-8 text-[#FFD60A] animate-spin" />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {packages?.map((pkg: any) => (
                <Link
                  key={pkg.id}
                  to={`/packages/${pkg.id}`}
                  className="group relative overflow-hidden rounded-2xl border border-[#F7FFF7]/10 hover:border-[#FFD60A]/30 transition-all duration-500"
                >
                  <div className="relative h-64 overflow-hidden">
                    <img
                      src={pkg.heroImage || '/images/alps-panorama.jpg'}
                      alt={pkg.title}
                      className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#001233] via-[#001233]/30 to-transparent" />
                    <div className="absolute top-4 right-4 bg-[#FFD60A] text-[#001233] px-3 py-1 rounded-full text-xs font-body font-bold">
                      {pkg.availableSeats} seats left
                    </div>
                  </div>

                  <div className="p-6">
                    <div className="flex items-center gap-1 text-[#FFD60A] text-sm mb-2">
                      <MapPin className="w-4 h-4" />
                      <span className="font-body">{pkg.destination}</span>
                    </div>

                    <h3 className="font-display font-bold text-[#F7FFF7] text-xl mb-2 group-hover:text-[#FFD60A] transition-colors">
                      {pkg.title}
                    </h3>

                    <p className="font-body text-[#CED0CE] text-sm line-clamp-2 mb-4">
                      {pkg.description}
                    </p>

                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3 text-[#CED0CE] text-sm">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {pkg.duration}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[#FFD60A] font-mono-display text-sm">
                        <span>From ₹{parseInt(pkg.price).toLocaleString('en-IN')}</span>
                      </div>
                    </div>

                    <div className="mt-4 pt-4 border-t border-[#F7FFF7]/10 flex items-center justify-between">
                      <span className="text-[#CED0CE]/60 text-xs">
                        Departs {new Date(pkg.departureDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                      <span className="flex items-center gap-1 text-[#FFD60A] text-sm font-body font-medium group-hover:gap-2 transition-all">
                        View Details
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <Footer />
    </div>
  );
}
