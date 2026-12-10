import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export default function Manifesto() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const linesRef = useRef<HTMLDivElement[]>([]);
  const marqueeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      // Scale animation for each line
      linesRef.current.forEach((line, index) => {
        if (!line) return;
        const scaleUp = index % 2 === 1; // alternate scale direction

        gsap.fromTo(
          line,
          { scale: scaleUp ? 0.5 : 1.5, opacity: 0 },
          {
            scale: 1,
            opacity: 1,
            ease: 'power2.out',
            scrollTrigger: {
              trigger: line,
              start: 'top 80%',
              end: 'top 30%',
              scrub: true,
            },
          }
        );
      });

      // Marquee speed based on scroll
      if (marqueeRef.current) {
        let currentSpeed = 1;
        ScrollTrigger.create({
          trigger: sectionRef.current,
          start: 'top bottom',
          end: 'bottom top',
          onUpdate: (self) => {
            const velocity = Math.abs(self.getVelocity());
            const speedFactor = Math.max(1, Math.min(10, 1 + velocity / 100));
            if (marqueeRef.current && speedFactor !== currentSpeed) {
              currentSpeed = speedFactor;
              marqueeRef.current.style.animationDuration = `${20 / speedFactor}s`;
            }
          },
        });
      }
    }, sectionRef);

    return () => ctx.revert();
  }, []);

  const lines = [
    "Luxury is not a price point,",
    "it's a feeling.",
    "We design journeys",
    "that move you.",
  ];

  const destinations = "Paris \u00B7 Bali \u00B7 Maldives \u00B7 Tokyo \u00B7 Dubai \u00B7 Switzerland \u00B7 Kyoto \u00B7 Santorini \u00B7 Paris \u00B7 Bali \u00B7 Maldives \u00B7 Tokyo \u00B7 Dubai \u00B7 Switzerland \u00B7 Kyoto \u00B7 Santorini";

  return (
    <section
      ref={sectionRef}
      className="relative w-full py-24 md:py-32 overflow-hidden"
      style={{ backgroundColor: '#FFD60A' }}
    >
      {/* Marquee */}
      <div className="overflow-hidden w-full mb-16">
        <div
          ref={marqueeRef}
          className="flex whitespace-nowrap"
          style={{
            animation: 'marquee-scroll 20s linear infinite',
            willChange: 'transform',
          }}
        >
          <span className="font-mono-display text-[#001233]/30 text-lg md:text-xl uppercase px-4 tracking-wider">
            {destinations}
          </span>
          <span className="font-mono-display text-[#001233]/30 text-lg md:text-xl uppercase px-4 tracking-wider">
            {destinations}
          </span>
        </div>
      </div>

      {/* Manifesto Lines */}
      <div className="max-w-5xl mx-auto px-6 text-center space-y-4">
        {lines.map((line, index) => (
          <div
            key={index}
            ref={(el) => {
              if (el) linesRef.current[index] = el;
            }}
            className="overflow-hidden"
          >
            <p
              className={`font-display font-bold leading-tight ${
                index % 2 === 1 ? 'text-[#001233]' : 'text-[#001233]/70'
              }`}
              style={{ fontSize: 'clamp(2rem, 6vw, 5rem)' }}
            >
              {line}
            </p>
          </div>
        ))}
      </div>

      {/* Bottom Marquee */}
      <div className="overflow-hidden w-full mt-16">
        <div
          className="flex whitespace-nowrap"
          style={{
            animation: 'marquee-scroll 25s linear infinite reverse',
            willChange: 'transform',
          }}
        >
          <span className="font-mono-display text-[#001233]/30 text-lg md:text-xl uppercase px-4 tracking-wider">
            {destinations}
          </span>
          <span className="font-mono-display text-[#001233]/30 text-lg md:text-xl uppercase px-4 tracking-wider">
            {destinations}
          </span>
        </div>
      </div>
    </section>
  );
}
