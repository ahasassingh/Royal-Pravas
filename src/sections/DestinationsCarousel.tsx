import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router';
import gsap from 'gsap';
import { MapPin, Calendar, Users, ChevronLeft, ChevronRight } from 'lucide-react';

const destinations = [
  {
    id: 1,
    title: 'Royal Rajasthan Heritage',
    location: 'Udaipur & Jaipur, Rajasthan',
    image: '/images/rajasthan.jpg',
    duration: '6 Days',
    price: '₹45,000',
  },
  {
    id: 2,
    title: 'Kerala Backwaters Escape',
    location: 'Alleppey & Munnar, Kerala',
    image: '/images/kerala.jpg',
    duration: '5 Days',
    price: '₹38,000',
  },
  {
    id: 3,
    title: 'Kashmir Valley Paradise',
    location: 'Srinagar & Gulmarg, Kashmir',
    image: '/images/kashmir.jpg',
    duration: '6 Days',
    price: '₹52,000',
  },
  {
    id: 4,
    title: 'Goa Coastal Getaway',
    location: 'North & South Goa',
    image: '/images/goa.jpg',
    duration: '4 Days',
    price: '₹28,000',
  },
  {
    id: 5,
    title: 'Ladakh Himalayan Expedition',
    location: 'Leh & Pangong, Ladakh',
    image: '/images/ladakh.jpg',
    duration: '7 Days',
    price: '₹62,000',
  },
  {
    id: 6,
    title: 'Taj Mahal & Heritage Tour',
    location: 'Agra, Uttar Pradesh',
    image: '/images/agra.jpg',
    duration: '4 Days',
    price: '₹32,000',
  },
];

export default function DestinationsCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const cardsRef = useRef<HTMLDivElement[]>([]);
  const navigate = useNavigate();
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const updateCarousel = useCallback((animate = true) => {
    const container = containerRef.current;
    if (!container) return;

    cardsRef.current.forEach((card, i) => {
      if (!card) return;
      const dist = i - activeIndex;
      
      // Hardware accelerated 3D transform calculations
      const xPos = dist * 280;
      const scale = dist === 0 ? 1 : 0.78;
      const rotateY = dist === 0 ? 0 : dist > 0 ? -35 : 35;
      const opacity = dist === 0 ? 1 : Math.max(0.25, 0.65 - Math.abs(dist) * 0.2);
      const zIndex = 100 - Math.abs(dist);

      gsap.to(card, {
        duration: animate ? 0.6 : 0,
        ease: 'power3.out',
        x: xPos,
        scale,
        rotateY,
        opacity,
        zIndex,
        overwrite: 'auto',
      });
    });
  }, [activeIndex]);

  useEffect(() => {
    updateCarousel(false);
  }, [updateCarousel]);

  useEffect(() => {
    timerRef.current = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % destinations.length);
    }, 4500);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  useEffect(() => {
    updateCarousel();
  }, [activeIndex, updateCarousel]);

  const handleCardClick = (index: number) => {
    if (index === activeIndex) {
      navigate(`/packages/${destinations[index].id}`);
    } else {
      setActiveIndex(index);
    }
  };

  const handlePrev = () => {
    setActiveIndex((prev) => (prev === 0 ? destinations.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % destinations.length);
  };

  return (
    <section id="destinations" className="relative w-full py-20 md:py-28 overflow-hidden" style={{ backgroundColor: '#001233' }}>
      <div className="text-center mb-10 px-6">
        <h2 className="font-display font-bold text-[#F7FFF7] mb-3" style={{ fontSize: 'clamp(2rem, 4vw, 3.5rem)' }}>
          Curated Destinations
        </h2>
        <p className="font-body text-[#CED0CE] text-base md:text-lg max-w-2xl mx-auto">
          Handpicked luxury experiences across India&apos;s most breathtaking locations
        </p>
      </div>

      <div
        ref={containerRef}
        className="relative w-full flex justify-center items-center"
        style={{ height: '500px', perspective: '1000px', overflow: 'hidden' }}
      >
        {/* Navigation Arrows */}
        <button
          onClick={handlePrev}
          aria-label="Previous destination"
          className="absolute left-4 md:left-12 z-40 bg-[#001233]/70 hover:bg-[#FFD60A] text-[#F7FFF7] hover:text-[#001233] p-3 rounded-full border border-[#F7FFF7]/20 transition-all duration-300 backdrop-blur-md shadow-lg"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>

        <button
          onClick={handleNext}
          aria-label="Next destination"
          className="absolute right-4 md:right-12 z-40 bg-[#001233]/70 hover:bg-[#FFD60A] text-[#F7FFF7] hover:text-[#001233] p-3 rounded-full border border-[#F7FFF7]/20 transition-all duration-300 backdrop-blur-md shadow-lg"
        >
          <ChevronRight className="w-6 h-6" />
        </button>

        <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ transformStyle: 'preserve-3d' }}>
          {destinations.map((dest, index) => (
            <div
              key={dest.id}
              ref={(el) => {
                if (el) cardsRef.current[index] = el;
              }}
              onClick={() => handleCardClick(index)}
              className="coverflow-card absolute cursor-pointer pointer-events-auto rounded-2xl overflow-hidden shadow-2xl transition-shadow duration-300 hover:shadow-[#FFD60A]/10"
              style={{
                width: '340px',
                height: '440px',
                backgroundColor: '#2B2D42',
                transformStyle: 'preserve-3d',
                willChange: 'transform, opacity',
              }}
            >
              <img
                src={dest.image}
                alt={dest.title}
                className="w-full h-full object-cover"
                loading="eager"
              />
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background: 'linear-gradient(180deg, transparent 40%, rgba(0,18,51,0.95) 100%)',
                }}
              />
              <div className="absolute bottom-0 left-0 right-0 p-6 text-left">
                <div className="flex items-center gap-1.5 text-[#FFD60A] text-sm font-semibold mb-1">
                  <MapPin className="w-4 h-4" />
                  <span className="font-body tracking-wide">{dest.location}</span>
                </div>
                <h3 className="font-display font-bold text-[#F7FFF7] text-2xl mb-3 leading-snug">{dest.title}</h3>
                <div className="flex items-center justify-between border-t border-[#F7FFF7]/15 pt-3">
                  <div className="flex items-center gap-4 text-[#CED0CE] text-sm">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#FFD60A]" />
                      {dest.duration}
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-[#FFD60A]" />
                      From {dest.price}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Pagination Dots */}
      <div className="flex justify-center items-center gap-2 mt-6">
        {destinations.map((_, index) => (
          <button
            key={index}
            onClick={() => setActiveIndex(index)}
            className={`h-2.5 rounded-full transition-all duration-300 ${
              index === activeIndex ? 'bg-[#FFD60A] w-8' : 'bg-[#F7FFF7]/30 hover:bg-[#F7FFF7]/60 w-2.5'
            }`}
          />
        ))}
      </div>
    </section>
  );
}
