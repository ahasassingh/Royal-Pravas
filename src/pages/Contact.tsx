import { useState } from 'react';
import Navigation from '@/components/Navigation';
import Footer from '@/sections/Footer';
import { Mail, Phone, MapPin, Send, Compass, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { trpc } from '@/providers/trpc';

export default function Contact() {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const leadMutation = trpc.lead.create.useMutation({
    onSuccess: () => {
      toast.success('Thank you! Your inquiry has been saved and sent to our team.');
      
      // Construct prefilled WhatsApp message link
      const waText = encodeURIComponent(
        `Hello Royal Tours! ✈️\n\nNew Inquiry from Website:\n*Name:* ${formData.name}\n*Email:* ${formData.email}\n*Phone:* ${formData.phone}\n*Message:* ${formData.message}`
      );
      const waUrl = `https://wa.me/919552074752?text=${waText}`;

      // Open WhatsApp in new tab for instant notification
      window.open(waUrl, '_blank');

      setFormData({ name: '', email: '', phone: '', message: '' });
      setSubmitting(false);
    },
    onError: (err) => {
      toast.error(`Failed to submit inquiry: ${err.message}`);
      setSubmitting(false);
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    leadMutation.mutate({
      name: formData.name,
      email: formData.email,
      phone: formData.phone,
      destination: 'General Inquiry',
      specialRequirements: formData.message,
    });
  };

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#001233' }}>
      <Navigation />

      <div className="pt-28 pb-20 px-6 md:px-12">
        <div className="max-w-5xl mx-auto">
          {/* Header */}
          <div className="text-center mb-16">
            <div className="inline-flex items-center gap-2 bg-[#FFD60A]/10 text-[#FFD60A] px-4 py-2 rounded-full text-sm font-body mb-4">
              <Compass className="w-4 h-4" />
              Get in Touch
            </div>
            <h1 className="font-display font-bold text-[#F7FFF7] mb-6" style={{ fontSize: 'clamp(2rem, 4vw, 3.5rem)' }}>
              Contact Our Travel Concierge
            </h1>
            <p className="font-body text-[#CED0CE] text-lg max-w-2xl mx-auto">
              Have questions about an AI itinerary or fixed departures? Drop us a message, and our team will get back to you within 24 hours.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
            {/* Info Column */}
            <div className="lg:col-span-5 space-y-8 text-[#CED0CE] font-body">
              <div className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 p-8 rounded-2xl space-y-6">
                <h3 className="font-display font-bold text-[#F7FFF7] text-2xl mb-4">Office Details</h3>
                <div className="flex items-start gap-4">
                  <MapPin className="w-6 h-6 text-[#FFD60A] shrink-0 mt-1" />
                  <div>
                    <h4 className="text-[#F7FFF7] font-semibold">Headquarters</h4>
                    <p className="text-sm mt-1">Near Hotel Good Luck, Chakan - Ambethan Road, Biradvadi, Maharashtra, 410501</p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <Phone className="w-6 h-6 text-[#FFD60A] shrink-0 mt-1" />
                  <div>
                    <h4 className="text-[#F7FFF7] font-semibold">Phone</h4>
                    <p className="text-sm mt-1">
                      <a href="tel:+919552074752" className="hover:text-[#FFD60A] transition-colors">+91 95520 74752</a>
                    </p>
                    <p className="text-sm mt-1">
                      <a href="tel:+917709805086" className="hover:text-[#FFD60A] transition-colors">+91 77098 05086</a>
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <Mail className="w-6 h-6 text-[#FFD60A] shrink-0 mt-1" />
                  <div>
                    <h4 className="text-[#F7FFF7] font-semibold">Email</h4>
                    <p className="text-sm mt-1">royaltourtravels37@gmail.com</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Form Column */}
            <div className="lg:col-span-7 bg-[#2B2D42]/20 border border-[#F7FFF7]/10 p-8 rounded-2xl">
              <h3 className="font-display font-bold text-[#F7FFF7] text-2xl mb-6">Send an Inquiry</h3>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="name" className="block text-sm font-medium text-[#CED0CE] mb-1">Full Name</label>
                  <input
                    type="text"
                    id="name"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-3 text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A] transition-colors"
                    placeholder="John Doe"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="email" className="block text-sm font-medium text-[#CED0CE] mb-1">Email Address</label>
                    <input
                      type="email"
                      id="email"
                      required
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-3 text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A] transition-colors"
                      placeholder="john@example.com"
                    />
                  </div>
                  <div>
                    <label htmlFor="phone" className="block text-sm font-medium text-[#CED0CE] mb-1">Phone Number</label>
                    <input
                      type="tel"
                      id="phone"
                      required
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-3 text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A] transition-colors"
                      placeholder="+91 95520 74752"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="message" className="block text-sm font-medium text-[#CED0CE] mb-1">Message</label>
                  <textarea
                    id="message"
                    required
                    rows={4}
                    value={formData.message}
                    onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-3 text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A] transition-colors resize-none"
                    placeholder="Tell us about your travel plans..."
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-[#FFD60A] text-[#001233] py-3.5 rounded-xl font-body font-semibold flex items-center justify-center gap-2 hover:bg-[#e6c109] transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Sending...' : 'Send Message'}
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>

          {/* Embedded Google Map */}
          <div className="mt-12 bg-[#2B2D42]/20 border border-[#F7FFF7]/10 p-6 md:p-8 rounded-2xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h3 className="font-display font-bold text-[#F7FFF7] text-2xl">Find Us</h3>
                <p className="font-body text-sm text-[#CED0CE] mt-1">
                  Near Hotel Good Luck, Chakan - Ambethan Road, Biradvadi, Maharashtra, 410501
                </p>
              </div>
              <a
                href="https://maps.app.goo.gl/PGomRa2d9ayHTfH29?g_st=aw"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm font-body font-medium text-[#FFD60A] hover:underline shrink-0"
              >
                Open in Google Maps
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>
            <div className="w-full h-[350px] md:h-[420px] rounded-xl overflow-hidden border border-[#F7FFF7]/10">
              <iframe
                title="Royal Tours & Travels Location"
                src="https://maps.google.com/maps?q=18.7716357,73.8456945&z=16&output=embed"
                width="100%"
                height="100%"
                style={{ border: 0 }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
}
