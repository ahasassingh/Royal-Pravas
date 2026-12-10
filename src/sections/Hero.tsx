import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, Sparkles } from 'lucide-react';

gsap.registerPlugin(ScrollTrigger);

export default function Hero() {
  const heroRef = useRef<HTMLDivElement>(null);
  const charsRef = useRef<HTMLSpanElement[]>([]);
  const subtextRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const ctx = gsap.context(() => {
      // Gentle upward scroll translation & color transition for JOURNEYS
      const chars = charsRef.current;
      chars.forEach((char) => {
        gsap.fromTo(
          char,
          { y: 35, opacity: 0.9, color: '#F7FFF7' },
          {
            y: 0,
            opacity: 1,
            color: '#FFD60A',
            scrollTrigger: {
              trigger: heroRef.current,
              start: 'top top',
              end: '50% top',
              scrub: 1,
              onUpdate: (self) => {
                const progress = self.progress;
                const charsToReveal = Math.floor(progress * chars.length);
                chars.forEach((c, idx) => {
                  if (idx <= charsToReveal) {
                    c.style.color = '#FFD60A';
                  } else {
                    c.style.color = '#F7FFF7';
                  }
                });
              },
            },
          }
        );
      });

      // Subtext fade in
      if (subtextRef.current) {
        gsap.to(subtextRef.current, {
          opacity: 1,
          y: 0,
          duration: 1,
          delay: 0.3,
          ease: 'power2.out',
        });
      }
    }, heroRef);

    return () => ctx.revert();
  }, []);

  const wordRight = 'JOURNEYS';

  return (
    <section
      ref={heroRef}
      className="relative w-full overflow-hidden"
      style={{ height: '150vh', backgroundColor: '#001233', marginBottom: '-50vh' }}
    >
      {/* Panorama Background */}
      <div className="fixed inset-0 z-0 overflow-hidden" style={{ clipPath: 'inset(0 0 0 0)' }}>
        <div
          className="absolute top-0 h-full"
          style={{
            width: '300%',
            background: "url('/images/alps-panorama.jpg') repeat-x center center / contain",
            willChange: 'transform',
            animation: 'panorama-scroll 120s linear infinite',
          }}
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: 'linear-gradient(180deg, rgba(0,18,51,0.35) 0%, rgba(0,18,51,0.85) 100%)',
          }}
        />
      </div>

      {/* Content */}
      <div className="sticky top-0 h-screen flex flex-col justify-between items-center z-10 px-6 py-10 md:py-14 text-center max-w-7xl mx-auto">
        {/* Top Header: ROYAL */}
        <div className="w-full flex justify-start z-10">
          <h1
            className="font-display font-bold text-[#F7FFF7] leading-none tracking-[-0.02em]"
            style={{
              fontSize: 'clamp(2.5rem, 8vw, 7.5rem)',
              textShadow: '0 10px 30px rgba(0,0,0,0.5)',
            }}
          >
            ROYAL
          </h1>
        </div>

        {/* Center Section: Subtitle & CTA Buttons */}
        <div className="flex flex-col items-center gap-4 z-30 my-auto">
          <p
            ref={subtextRef}
            className="font-heading text-[#F7FFF7]/90 text-lg md:text-2xl opacity-0 translate-y-4 max-w-2xl text-shadow"
          >
            Curating Extraordinary Experiences
          </p>

          <div className="flex flex-wrap justify-center gap-4 relative z-30">
            <Link
              to="/ai-planner"
              className="bg-[#FFD60A] text-[#001233] px-8 py-3.5 rounded-full font-body font-semibold flex items-center gap-2 hover:scale-105 transition-transform duration-300 shadow-xl"
            >
              <Sparkles className="w-5 h-5" />
              Plan with AI
            </Link>
            <Link
              to="/packages"
              className="border border-[#F7FFF7]/40 text-[#F7FFF7] bg-[#001233]/50 backdrop-blur-md px-8 py-3.5 rounded-full font-body font-medium flex items-center gap-2 hover:bg-[#F7FFF7]/20 transition-all duration-300 shadow-xl"
            >
              Explore Packages
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* Bottom Header: JOURNEYS (Unclipped and fully visible) */}
        <div className="w-full flex justify-end z-10 py-1">
          <div className="flex gap-[0.3vw]">
            {wordRight.split('').map((char, index) => (
              <span
                key={index}
                ref={(el) => {
                  if (el) charsRef.current[index] = el;
                }}
                className="font-display font-bold leading-none tracking-[-0.02em] inline-block"
                style={{
                  fontSize: 'clamp(2.5rem, 8vw, 7.5rem)',
                  textShadow: '0 10px 30px rgba(0,0,0,0.5)',
                  color: '#F7FFF7',
                  willChange: 'transform, color',
                }}
              >
                {char === ' ' ? '\u00A0' : char}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
