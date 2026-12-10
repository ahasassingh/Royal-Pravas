import Navigation from '@/components/Navigation';
import Hero from '@/sections/Hero';
import Manifesto from '@/sections/Manifesto';
import DestinationsCarousel from '@/sections/DestinationsCarousel';
import CrownDivider from '@/sections/CrownDivider';
import Footer from '@/sections/Footer';

export default function Home() {
  return (
    <div className="relative w-full overflow-x-hidden" style={{ backgroundColor: '#001233' }}>
      <Navigation />
      <Hero />
      <Manifesto />
      <DestinationsCarousel />
      <CrownDivider />
      <Footer />
    </div>
  );
}
