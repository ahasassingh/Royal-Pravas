import Navigation from '@/components/Navigation';
import Footer from '@/sections/Footer';
import { Shield } from 'lucide-react';

export default function PrivacyPolicy() {
  return (
    <div className="min-h-screen" style={{ backgroundColor: '#001233' }}>
      <Navigation />

      <div className="pt-28 pb-20 px-6 md:px-12">
        <div className="max-w-3xl mx-auto text-[#CED0CE] font-body">
          <div className="text-center mb-12">
            <div className="inline-flex items-center gap-2 bg-[#FFD60A]/10 text-[#FFD60A] px-4 py-2 rounded-full text-sm font-body mb-4">
              <Shield className="w-4 h-4" />
              Privacy Policy
            </div>
            <h1 className="font-display font-bold text-[#F7FFF7] mb-4 text-3xl md:text-4xl">
              Privacy Policy
            </h1>
            <p className="text-sm text-[#CED0CE]/60">Last Updated: June 17, 2026</p>
          </div>

          <div className="space-y-6 leading-relaxed">
            <p>
              At Royal Tours & Travels, we respect your privacy and are committed to protecting the personal data we hold about you. This Privacy Policy explains how we collect, use, and safeguard your information when you visit our website, utilize our AI Trip Planner, or book group departures.
            </p>

            <h2 className="font-display font-bold text-[#F7FFF7] text-xl mt-8">1. Information We Collect</h2>
            <p>
              We collect information that you voluntarily provide to us, including:
            </p>
            <ul className="list-disc pl-6 space-y-2 text-sm">
              <li><strong>Contact Details:</strong> Name, email address, phone number, and mailing address.</li>
              <li><strong>Travel Preferences:</strong> Destination choices, budget ranges, departure cities, adult/child counts, travel styles, and trip purposes collected via the AI Trip Planner.</li>
              <li><strong>Payment Information:</strong> Razorpay checkout details (we do not store full card numbers on our servers; transaction tokens are processed directly by our payment provider).</li>
            </ul>

            <h2 className="font-display font-bold text-[#F7FFF7] text-xl mt-8">2. How We Use Your Information</h2>
            <p>
              We utilize your personal information to process bookings, generate customized itineraries using AI models (such as Gemini), follow up on official quote inquiries, provide customer support, and comply with statutory financial regulations.
            </p>

            <h2 className="font-display font-bold text-[#F7FFF7] text-xl mt-8">3. Data Sharing and Third Parties</h2>
            <p>
              We do not sell your personal data to third parties. We share details only with verified service partners (e.g., hotels, transport providers, local tour partners) as necessary to finalize your bookings, and with our payment gateway partner (Razorpay) to process payments securely.
            </p>

            <h2 className="font-display font-bold text-[#F7FFF7] text-xl mt-8">4. Security of Data</h2>
            <p>
              We implement industry-standard administrative, technical, and physical security measures designed to protect your personal information against unauthorized access, loss, alteration, or misuse.
            </p>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
}
