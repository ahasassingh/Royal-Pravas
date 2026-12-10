import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export default function CrownDivider() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const starsRef = useRef<HTMLDivElement[]>([]);

  useEffect(() => {
    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: wrapperRef.current,
        start: 'top 80%',
        onEnter: () => {
          const paths = wrapperRef.current?.querySelectorAll('.crown-path');
          paths?.forEach((path, index) => {
            const svgPath = path as SVGPathElement;
            const length = svgPath.getTotalLength();
            svgPath.style.strokeDasharray = `${length}`;
            svgPath.style.strokeDashoffset = `${length}`;
            svgPath.getBoundingClientRect();
            gsap.to(svgPath, {
              strokeDashoffset: 0,
              duration: 2,
              ease: 'power2.out',
              delay: index * 0.2,
            });
          });

          // Animate stars
          starsRef.current.forEach((star, index) => {
            if (!star) return;
            const angle = (index / starsRef.current.length) * Math.PI * 2;
            const radius = 60;
            const x = Math.cos(angle) * radius;
            const y = Math.sin(angle) * radius;

            gsap.to(star, {
              x,
              y,
              opacity: 1,
              scale: 1.5,
              rotation: 360,
              duration: 1,
              ease: 'back.out(1.7)',
              delay: 1.5 + index * 0.1,
            });
          });
        },
        once: true,
      });
    }, wrapperRef);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={wrapperRef}
      className="relative w-full py-24 md:py-32 flex flex-col items-center justify-center"
      style={{ backgroundColor: '#001233' }}
    >
      <svg
        className="w-64 h-48 md:w-80 md:h-60"
        viewBox="0 0 400 300"
        fill="none"
      >
        <path
          className="crown-path"
          d="M50,250 Q50,150 100,200 T200,100 T300,200 T350,250 Z"
        />
        <path
          className="crown-path"
          d="M100,250 L100,200 M200,250 L200,100 M300,250 L300,200"
        />
      </svg>

      <div className="crown-particles">
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            ref={(el) => {
              if (el) starsRef.current[i] = el;
            }}
            className="star"
          />
        ))}
      </div>

      <h3
        className="font-heading text-[#F7FFF7] mt-8 text-center"
        style={{ fontSize: 'clamp(1.5rem, 3vw, 2.5rem)' }}
      >
        Experience the Royal Treatment
      </h3>
    </section>
  );
}
