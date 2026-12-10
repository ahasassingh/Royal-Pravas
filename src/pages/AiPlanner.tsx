import { useState } from 'react';
import { trpc } from '@/providers/trpc';
import Navigation from '@/components/Navigation';
import Footer from '@/sections/Footer';
import {
  Sparkles,
  MapPin,
  Calendar,
  Users,
  DollarSign,
  Compass,
  Heart,
  Send,
  Loader2,
  Check,
  Hotel,
  Utensils,
  Lightbulb,
  ArrowLeft,
} from 'lucide-react';

interface TripForm {
  destination: string;
  departureCity: string;
  travelDates: string;
  adults: number;
  children: number;
  budget: string;
  travelStyle: string;
  tripPurpose: string;
  specialRequirements: string;
}

const initialForm: TripForm = {
  destination: '',
  departureCity: '',
  travelDates: '',
  adults: 2,
  children: 0,
  budget: '',
  travelStyle: 'mid-range',
  tripPurpose: 'family',
  specialRequirements: '',
};

export default function AiPlanner() {
  const [form, setForm] = useState<TripForm>(initialForm);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [showQuoteForm, setShowQuoteForm] = useState(false);
  const [quoteSubmitted, setQuoteSubmitted] = useState(false);
  const [quoteData, setQuoteData] = useState({ name: '', phone: '', email: '' });

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) return dateStr;
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const handleStartDateChange = (val: string) => {
    setStartDate(val);
    const formattedStart = formatDate(val);
    const formattedEnd = formatDate(endDate);
    if (formattedStart && formattedEnd) {
      setForm(prev => ({ ...prev, travelDates: `${formattedStart} to ${formattedEnd}` }));
    } else {
      setForm(prev => ({ ...prev, travelDates: formattedStart }));
    }
  };

  const handleEndDateChange = (val: string) => {
    setEndDate(val);
    const formattedStart = formatDate(startDate);
    const formattedEnd = formatDate(val);
    if (formattedStart && formattedEnd) {
      setForm(prev => ({ ...prev, travelDates: `${formattedStart} to ${formattedEnd}` }));
    } else {
      setForm(prev => ({ ...prev, travelDates: formattedEnd }));
    }
  };

  const generateMutation = trpc.ai.generateTrip.useMutation({
    onSuccess: (data) => {
      setResult(data as Record<string, unknown>);
    },
  });

  const leadMutation = trpc.lead.create.useMutation({
    onSuccess: () => {
      setQuoteSubmitted(true);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    generateMutation.mutate(form);
  };

  const handleQuoteRequest = (e: React.FormEvent) => {
    e.preventDefault();
    leadMutation.mutate({
      ...form,
      ...quoteData,
      generatedItinerary: result || undefined,
      estimatedBudget: (result?.estimatedBudget as string) || undefined,
    });
  };

  const dayByDayPlan = (result?.dayByDayPlan as Array<Record<string, unknown>>) || [];
  const suggestedHotels = (result?.suggestedHotels as Array<Record<string, unknown>>) || [];
  const suggestedActivities = (result?.suggestedActivities as Array<Record<string, unknown>>) || [];
  const travelTips = (result?.travelTips as string[]) || [];

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#001233' }}>
      <Navigation />

      <div className="pt-28 pb-20 px-6 md:px-12">
        <div className="max-w-6xl mx-auto">
          {!result ? (
            <>
              <div className="text-center mb-12">
                <div className="inline-flex items-center gap-2 bg-[#FFD60A]/10 text-[#FFD60A] px-4 py-2 rounded-full text-sm font-body mb-4">
                  <Sparkles className="w-4 h-4" />
                  AI-Powered Trip Planning
                </div>
                <h1 className="font-display font-bold text-[#F7FFF7] mb-4" style={{ fontSize: 'clamp(2rem, 4vw, 3.5rem)' }}>
                  Design Your Dream Journey
                </h1>
                <p className="font-body text-[#CED0CE] text-lg max-w-2xl mx-auto">
                  Tell us your preferences and our AI will craft a personalized itinerary 
                  tailored to your travel style and budget.
                </p>
              </div>

              <form
                onSubmit={handleSubmit}
                className="max-w-3xl mx-auto bg-[#2B2D42]/50 backdrop-blur-sm p-8 md:p-10 rounded-2xl border border-[#F7FFF7]/10"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="font-body text-[#F7FFF7]/80 text-sm flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-[#FFD60A]" />
                      Destination *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g., Switzerland, Bali, Japan"
                      value={form.destination}
                      onChange={(e) => setForm({ ...form, destination: e.target.value })}
                      className="w-full bg-[#001233]/50 border border-[#F7FFF7]/20 rounded-xl px-4 py-3 text-[#F7FFF7] placeholder:text-[#CED0CE]/40 focus:border-[#FFD60A] focus:outline-none transition-colors"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="font-body text-[#F7FFF7]/80 text-sm flex items-center gap-1.5">
                      <Compass className="w-4 h-4 text-[#FFD60A]" />
                      Departure City
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., Mumbai, Delhi"
                      value={form.departureCity}
                      onChange={(e) => setForm({ ...form, departureCity: e.target.value })}
                      className="w-full bg-[#001233]/50 border border-[#F7FFF7]/20 rounded-xl px-4 py-3 text-[#F7FFF7] placeholder:text-[#CED0CE]/40 focus:border-[#FFD60A] focus:outline-none transition-colors"
                    />
                  </div>

                  <div className="space-y-2 md:col-span-2">
                    <label className="font-body text-[#F7FFF7]/80 text-sm flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-[#FFD60A]" />
                      Travel Dates *
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        type="date"
                        required
                        value={startDate}
                        onChange={(e) => handleStartDateChange(e.target.value)}
                        className="flex-1 bg-[#001233]/50 border border-[#F7FFF7]/20 rounded-xl px-4 py-3 text-[#F7FFF7] focus:border-[#FFD60A] focus:outline-none transition-colors"
                      />
                      <span className="text-[#FFD60A] font-mono-display text-sm font-bold shrink-0">TO</span>
                      <input
                        type="date"
                        required
                        value={endDate}
                        min={startDate}
                        onChange={(e) => handleEndDateChange(e.target.value)}
                        className="flex-1 bg-[#001233]/50 border border-[#F7FFF7]/20 rounded-xl px-4 py-3 text-[#F7FFF7] focus:border-[#FFD60A] focus:outline-none transition-colors"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="font-body text-[#F7FFF7]/80 text-sm flex items-center gap-1.5">
                      <DollarSign className="w-4 h-4 text-[#FFD60A]" />
                      Budget (INR)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., 1,00,000 - 2,00,000"
                      value={form.budget}
                      onChange={(e) => setForm({ ...form, budget: e.target.value })}
                      className="w-full bg-[#001233]/50 border border-[#F7FFF7]/20 rounded-xl px-4 py-3 text-[#F7FFF7] placeholder:text-[#CED0CE]/40 focus:border-[#FFD60A] focus:outline-none transition-colors"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="font-body text-[#F7FFF7]/80 text-sm flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#FFD60A]" />
                      Adults *
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={form.adults}
                      onChange={(e) => setForm({ ...form, adults: parseInt(e.target.value) || 1 })}
                      className="w-full bg-[#001233]/50 border border-[#F7FFF7]/20 rounded-xl px-4 py-3 text-[#F7FFF7] focus:border-[#FFD60A] focus:outline-none transition-colors"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="font-body text-[#F7FFF7]/80 text-sm flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#FFD60A]" />
                      Children
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form.children}
                      onChange={(e) => setForm({ ...form, children: parseInt(e.target.value) || 0 })}
                      className="w-full bg-[#001233]/50 border border-[#F7FFF7]/20 rounded-xl px-4 py-3 text-[#F7FFF7] focus:border-[#FFD60A] focus:outline-none transition-colors"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="font-body text-[#F7FFF7]/80 text-sm">Travel Style</label>
                    <select
                      value={form.travelStyle}
                      onChange={(e) => setForm({ ...form, travelStyle: e.target.value })}
                      className="w-full bg-[#001233]/50 border border-[#F7FFF7]/20 rounded-xl px-4 py-3 text-[#F7FFF7] focus:border-[#FFD60A] focus:outline-none transition-colors"
                    >
                      <option value="budget">Budget</option>
                      <option value="mid-range">Mid-Range</option>
                      <option value="luxury">Luxury</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label className="font-body text-[#F7FFF7]/80 text-sm flex items-center gap-1.5">
                      <Heart className="w-4 h-4 text-[#FFD60A]" />
                      Trip Purpose
                    </label>
                    <select
                      value={form.tripPurpose}
                      onChange={(e) => setForm({ ...form, tripPurpose: e.target.value })}
                      className="w-full bg-[#001233]/50 border border-[#F7FFF7]/20 rounded-xl px-4 py-3 text-[#F7FFF7] focus:border-[#FFD60A] focus:outline-none transition-colors"
                    >
                      <option value="family">Family</option>
                      <option value="honeymoon">Honeymoon</option>
                      <option value="friends">Friends</option>
                      <option value="solo">Solo</option>
                      <option value="business">Business</option>
                    </select>
                  </div>

                  <div className="space-y-2 md:col-span-2">
                    <label className="font-body text-[#F7FFF7]/80 text-sm">Special Requirements</label>
                    <textarea
                      rows={3}
                      placeholder="e.g., Kid-friendly hotels, Vegetarian food, Near beach..."
                      value={form.specialRequirements}
                      onChange={(e) => setForm({ ...form, specialRequirements: e.target.value })}
                      className="w-full bg-[#001233]/50 border border-[#F7FFF7]/20 rounded-xl px-4 py-3 text-[#F7FFF7] placeholder:text-[#CED0CE]/40 focus:border-[#FFD60A] focus:outline-none transition-colors resize-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={generateMutation.isPending}
                  className="w-full mt-8 bg-[#FFD60A] text-[#001233] py-4 rounded-xl font-body font-bold text-lg flex items-center justify-center gap-2 hover:scale-[1.02] transition-transform duration-300 disabled:opacity-70"
                >
                  {generateMutation.isPending ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Crafting Your Journey...
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5" />
                      Generate My Trip
                    </>
                  )}
                </button>
              </form>
            </>
          ) : (
            <div className="space-y-8">
              <button
                onClick={() => { setResult(null); setShowQuoteForm(false); setQuoteSubmitted(false); }}
                className="flex items-center gap-2 text-[#FFD60A] hover:text-[#FFD60A]/80 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Plan Another Trip
              </button>

              {/* Summary */}
              <div className="bg-[#2B2D42]/50 backdrop-blur-sm p-8 rounded-2xl border border-[#F7FFF7]/10">
                <div className="flex items-center gap-2 text-[#FFD60A] mb-3">
                  <Sparkles className="w-5 h-5" />
                  <span className="font-body font-semibold">AI-Generated Itinerary</span>
                </div>
                <p className="font-body text-[#F7FFF7] text-lg mb-4">{result.summary as string}</p>
                <div className="inline-flex items-center gap-2 bg-[#FFD60A]/10 text-[#FFD60A] px-4 py-2 rounded-full">
                  <DollarSign className="w-4 h-4" />
                  Estimated Budget: {result.estimatedBudget as string}
                </div>
              </div>

              {/* Day by Day */}
              <div>
                <h3 className="font-display font-bold text-[#F7FFF7] text-2xl mb-6 flex items-center gap-2">
                  <Calendar className="w-6 h-6 text-[#FFD60A]" />
                  Day-by-Day Plan
                </h3>
                <div className="space-y-4">
                  {dayByDayPlan.map((day, index) => (
                    <div
                      key={index}
                      className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-6 hover:border-[#FFD60A]/30 transition-colors"
                    >
                      <div className="flex items-start gap-4">
                        <div className="w-12 h-12 bg-[#FFD60A]/10 rounded-full flex items-center justify-center shrink-0">
                          <span className="font-mono-display text-[#FFD60A] font-bold">{day.day as number}</span>
                        </div>
                        <div>
                          <h4 className="font-display font-bold text-[#F7FFF7] text-lg mb-2">{day.title as string}</h4>
                          <p className="font-body text-[#CED0CE] mb-3">{day.description as string}</p>
                          <div className="flex flex-wrap gap-2">
                            {(day.highlights as string[])?.map((h, i) => (
                              <span key={i} className="text-xs bg-[#FFD60A]/10 text-[#FFD60A] px-3 py-1 rounded-full">
                                {h}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Hotels */}
              <div>
                <h3 className="font-display font-bold text-[#F7FFF7] text-2xl mb-6 flex items-center gap-2">
                  <Hotel className="w-6 h-6 text-[#FFD60A]" />
                  Suggested Hotels
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {suggestedHotels.map((hotel, index) => (
                    <div key={index} className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-6">
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="font-display font-bold text-[#F7FFF7]">{hotel.name as string}</h4>
                        <span className="text-xs bg-[#FFD60A]/10 text-[#FFD60A] px-2 py-1 rounded-full">{hotel.category as string}</span>
                      </div>
                      <p className="font-body text-[#CED0CE] text-sm mb-2">{hotel.description as string}</p>
                      <p className="font-mono-display text-[#FFD60A] text-sm">{hotel.estimatedPrice as string}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Activities */}
              <div>
                <h3 className="font-display font-bold text-[#F7FFF7] text-2xl mb-6 flex items-center gap-2">
                  <Utensils className="w-6 h-6 text-[#FFD60A]" />
                  Suggested Activities
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {suggestedActivities.map((activity, index) => (
                    <div key={index} className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-5">
                      <h4 className="font-display font-bold text-[#F7FFF7] mb-1">{activity.name as string}</h4>
                      <p className="font-body text-[#CED0CE] text-sm mb-2">{activity.description as string}</p>
                      <div className="flex justify-between text-xs text-[#CED0CE]/70">
                        <span>{activity.duration as string}</span>
                        <span className="text-[#FFD60A]">{activity.price as string}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Travel Tips */}
              <div>
                <h3 className="font-display font-bold text-[#F7FFF7] text-2xl mb-6 flex items-center gap-2">
                  <Lightbulb className="w-6 h-6 text-[#FFD60A]" />
                  Travel Tips
                </h3>
                <div className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-6">
                  <ul className="space-y-3">
                    {travelTips.map((tip, index) => (
                      <li key={index} className="flex items-start gap-3">
                        <Check className="w-5 h-5 text-[#FFD60A] shrink-0 mt-0.5" />
                        <span className="font-body text-[#CED0CE]">{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* CTA */}
              {!showQuoteForm && !quoteSubmitted && (
                <div className="text-center py-8">
                  <p className="font-body text-[#CED0CE] mb-4">
                    Love this itinerary? Request an official quote from our travel experts.
                  </p>
                  <button
                    onClick={() => setShowQuoteForm(true)}
                    className="bg-[#FFD60A] text-[#001233] px-8 py-4 rounded-xl font-body font-bold text-lg inline-flex items-center gap-2 hover:scale-105 transition-transform"
                  >
                    <Send className="w-5 h-5" />
                    Request Official Quote
                  </button>
                </div>
              )}

              {/* Quote Form */}
              {showQuoteForm && !quoteSubmitted && (
                <div className="bg-[#2B2D42]/50 backdrop-blur-sm p-8 rounded-2xl border border-[#FFD60A]/30">
                  <h3 className="font-display font-bold text-[#F7FFF7] text-xl mb-4">Request a Quote</h3>
                  <form onSubmit={handleQuoteRequest} className="space-y-4 max-w-lg">
                    <input
                      type="text"
                      required
                      placeholder="Your Name"
                      value={quoteData.name}
                      onChange={(e) => setQuoteData({ ...quoteData, name: e.target.value })}
                      className="w-full bg-[#001233]/50 border border-[#F7FFF7]/20 rounded-xl px-4 py-3 text-[#F7FFF7] placeholder:text-[#CED0CE]/40 focus:border-[#FFD60A] focus:outline-none"
                    />
                    <input
                      type="tel"
                      required
                      placeholder="Phone Number"
                      value={quoteData.phone}
                      onChange={(e) => setQuoteData({ ...quoteData, phone: e.target.value })}
                      className="w-full bg-[#001233]/50 border border-[#F7FFF7]/20 rounded-xl px-4 py-3 text-[#F7FFF7] placeholder:text-[#CED0CE]/40 focus:border-[#FFD60A] focus:outline-none"
                    />
                    <input
                      type="email"
                      required
                      placeholder="Email Address"
                      value={quoteData.email}
                      onChange={(e) => setQuoteData({ ...quoteData, email: e.target.value })}
                      className="w-full bg-[#001233]/50 border border-[#F7FFF7]/20 rounded-xl px-4 py-3 text-[#F7FFF7] placeholder:text-[#CED0CE]/40 focus:border-[#FFD60A] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={leadMutation.isPending}
                      className="w-full bg-[#FFD60A] text-[#001233] py-3 rounded-xl font-body font-bold flex items-center justify-center gap-2 disabled:opacity-70"
                    >
                      {leadMutation.isPending ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Submit Request'}
                    </button>
                  </form>
                </div>
              )}

              {quoteSubmitted && (
                <div className="text-center py-8 bg-[#FFD60A]/10 rounded-2xl border border-[#FFD60A]/30">
                  <Check className="w-12 h-12 text-[#FFD60A] mx-auto mb-4" />
                  <h3 className="font-display font-bold text-[#F7FFF7] text-xl mb-2">Quote Request Submitted!</h3>
                  <p className="font-body text-[#CED0CE]">Our travel experts will contact you within 24 hours.</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <Footer />
    </div>
  );
}
