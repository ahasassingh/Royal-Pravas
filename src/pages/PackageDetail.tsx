import { useState } from 'react';
import { useParams, Link } from 'react-router';
import { trpc } from '@/providers/trpc';
import Navigation from '@/components/Navigation';
import Footer from '@/sections/Footer';
import {
  MapPin,
  Calendar,
  Clock,
  Users,
  Check,
  X,
  ArrowLeft,
  Loader2,
  CreditCard,
  Shield,
  Star,
} from 'lucide-react';

export default function PackageDetail() {
  const { id } = useParams<{ id: string }>();
  const pkgId = parseInt(id || '0');

  const { data: pkg, isLoading } = trpc.package.getById.useQuery({ id: pkgId });
  const bookingMutation = trpc.booking.create.useMutation();
  const paymentMutation = trpc.payment.createOrder.useMutation();
  const verifyMutation = trpc.booking.verifyPayment.useMutation();

  const [showBookingForm, setShowBookingForm] = useState(false);
  const [bookingData, setBookingData] = useState({ name: '', phone: '', email: '', travelers: 1 });
  const [bookingComplete, setBookingComplete] = useState(false);

  const handleBooking = (e: React.FormEvent) => {
    e.preventDefault();
    bookingMutation.mutate(
      { ...bookingData, packageId: pkgId },
      {
        onSuccess: (data: { id: number }) => {
          setShowBookingForm(false);
          // Initiate payment
          const confirmationFee = parseInt(pkg?.confirmationFee || '0');
          if (confirmationFee > 0) {
            paymentMutation.mutate(
              { amount: confirmationFee, bookingId: data.id },
              {
                onSuccess: (paymentData: { orderId: string; amount: number; currency: string; keyId: string }) => {
                  handleRazorpayPayment(data.id, paymentData);
                },
              }
            );
          } else {
            setBookingComplete(true);
          }
        },
      }
    );
  };

  const handleRazorpayPayment = (bookingId: number, paymentData: { orderId: string; amount: number; currency: string; keyId: string }) => {
    // Load Razorpay script
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => {
      const options = {
        key: paymentData.keyId,
        amount: paymentData.amount,
        currency: paymentData.currency,
        name: 'Royal Tours & Travels',
        description: `Confirmation fee for ${pkg?.title}`,
        order_id: paymentData.orderId,
        handler: function (response: Record<string, string>) {
          verifyMutation.mutate(
            {
              bookingId,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpayOrderId: response.razorpay_order_id,
              razorpaySignature: response.razorpay_signature,
              amount: (paymentData.amount / 100).toString(),
            },
            {
              onSuccess: () => {
                setBookingComplete(true);
              },
            }
          );
        },
        prefill: {
          name: bookingData.name,
          email: bookingData.email,
          contact: bookingData.phone,
        },
        theme: {
          color: '#FFD60A',
        },
      };

      // @ts-expect-error - Razorpay is loaded via script
      const rzp = new window.Razorpay(options);
      rzp.open();
    };
    document.body.appendChild(script);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#001233' }}>
        <Loader2 className="w-8 h-8 text-[#FFD60A] animate-spin" />
      </div>
    );
  }

  if (!pkg) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: '#001233' }}>
        <div className="text-center">
          <p className="text-[#F7FFF7] font-body text-lg mb-4">Package not found</p>
          <Link to="/packages" className="text-[#FFD60A] hover:underline">Back to Packages</Link>
        </div>
      </div>
    );
  }

  const itinerary = (pkg.itinerary as Array<Record<string, unknown>>) || [];
  const hotels = (pkg.hotelDetails as Array<Record<string, unknown>>) || [];
  const inclusions = (pkg.inclusions as string[]) || [];
  const exclusions = (pkg.exclusions as string[]) || [];

  return (
    <div className="min-h-screen" style={{ backgroundColor: '#001233' }}>
      <Navigation />

      {/* Hero Image */}
      <div className="relative h-[50vh] md:h-[60vh] overflow-hidden">
        <img
          src={pkg.heroImage || '/images/alps-panorama.jpg'}
          alt={pkg.title}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#001233] via-[#001233]/50 to-transparent" />
        <div className="absolute bottom-0 left-0 right-0 p-6 md:p-12">
          <Link to="/packages" className="inline-flex items-center gap-2 text-[#FFD60A] mb-4 hover:underline">
            <ArrowLeft className="w-4 h-4" />
            All Packages
          </Link>
          <h1 className="font-display font-bold text-[#F7FFF7]" style={{ fontSize: 'clamp(2rem, 5vw, 4rem)' }}>
            {pkg.title}
          </h1>
          <div className="flex items-center gap-4 mt-3 text-[#CED0CE]">
            <span className="flex items-center gap-1">
              <MapPin className="w-4 h-4 text-[#FFD60A]" />
              {pkg.destination}
            </span>
            <span className="flex items-center gap-1">
              <Clock className="w-4 h-4 text-[#FFD60A]" />
              {pkg.duration}
            </span>
          </div>
        </div>
      </div>

      <div className="px-6 md:px-12 py-12">
        <div className="max-w-6xl mx-auto">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* Main Content */}
            <div className="lg:col-span-2 space-y-8">
              {/* Description */}
              <div className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-2xl p-6">
                <h2 className="font-display font-bold text-[#F7FFF7] text-xl mb-4">About This Tour</h2>
                <p className="font-body text-[#CED0CE] leading-relaxed">{pkg.description}</p>
              </div>

              {/* Itinerary */}
              <div>
                <h2 className="font-display font-bold text-[#F7FFF7] text-xl mb-4 flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-[#FFD60A]" />
                  Itinerary
                </h2>
                <div className="space-y-3">
                  {itinerary.map((day, index) => (
                    <div key={index} className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-5">
                      <div className="flex items-start gap-3">
                        <div className="w-10 h-10 bg-[#FFD60A]/10 rounded-full flex items-center justify-center shrink-0">
                          <span className="font-mono-display text-[#FFD60A] text-sm font-bold">{(day.day as number) || index + 1}</span>
                        </div>
                        <div>
                          <h4 className="font-display font-bold text-[#F7FFF7] mb-1">{day.title as string}</h4>
                          <p className="font-body text-[#CED0CE] text-sm">{day.description as string}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Hotels */}
              {hotels.length > 0 && (
                <div>
                  <h2 className="font-display font-bold text-[#F7FFF7] text-xl mb-4 flex items-center gap-2">
                    <Star className="w-5 h-5 text-[#FFD60A]" />
                    Accommodation
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {hotels.map((hotel, index) => (
                      <div key={index} className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-4">
                        <h4 className="font-display font-bold text-[#F7FFF7]">{hotel.name as string}</h4>
                        <p className="text-[#FFD60A] text-sm">{hotel.category as string}</p>
                        <p className="text-[#CED0CE] text-sm">{hotel.location as string}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Inclusions & Exclusions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-2xl p-6">
                  <h3 className="font-display font-bold text-[#F7FFF7] text-lg mb-4 flex items-center gap-2">
                    <Check className="w-5 h-5 text-green-400" />
                    Inclusions
                  </h3>
                  <ul className="space-y-2">
                    {inclusions.map((item, index) => (
                      <li key={index} className="flex items-start gap-2 text-[#CED0CE] text-sm">
                        <Check className="w-4 h-4 text-green-400 shrink-0 mt-0.5" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-2xl p-6">
                  <h3 className="font-display font-bold text-[#F7FFF7] text-lg mb-4 flex items-center gap-2">
                    <X className="w-5 h-5 text-red-400" />
                    Exclusions
                  </h3>
                  <ul className="space-y-2">
                    {exclusions.map((item, index) => (
                      <li key={index} className="flex items-start gap-2 text-[#CED0CE] text-sm">
                        <X className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>

            {/* Sidebar */}
            <div className="lg:col-span-1">
              <div className="sticky top-28 space-y-4">
                <div className="bg-[#2B2D42]/50 border border-[#F7FFF7]/10 rounded-2xl p-6">
                  <div className="text-center mb-6">
                    <p className="font-body text-[#CED0CE] text-sm mb-1">Starting from</p>
                    <p className="font-mono-display text-[#FFD60A] text-3xl font-bold">
                      ₹{parseInt(pkg.price).toLocaleString('en-IN')}
                    </p>
                    <p className="font-body text-[#CED0CE]/60 text-xs mt-1">per person</p>
                  </div>

                  <div className="space-y-3 mb-6">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[#CED0CE] flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        Departure
                      </span>
                      <span className="text-[#F7FFF7] font-medium">
                        {new Date(pkg.departureDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[#CED0CE] flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        Return
                      </span>
                      <span className="text-[#F7FFF7] font-medium">
                        {new Date(pkg.returnDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </span>
                    </div>
                    {!pkg.enquiryOnlyMode && !pkg.isDepartureExpired && (
                      <>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-[#CED0CE] flex items-center gap-1">
                            <Users className="w-4 h-4" />
                            Available Seats
                          </span>
                          <span className="text-[#FFD60A] font-bold">{pkg.availableSeats} / {pkg.totalSeats}</span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-[#CED0CE] flex items-center gap-1">
                            <CreditCard className="w-4 h-4" />
                            Confirmation Fee
                          </span>
                          <span className="text-[#F7FFF7] font-medium">₹{parseInt(pkg.confirmationFee).toLocaleString('en-IN')}</span>
                        </div>
                      </>
                    )}
                  </div>

                  {pkg.enquiryOnlyMode || pkg.isDepartureExpired ? (
                    <div className="space-y-3">
                      {pkg.isDepartureExpired && (
                        <p className="text-xs text-[#FFD60A] bg-[#FFD60A]/10 border border-[#FFD60A]/30 rounded-xl p-3">
                          No upcoming departures are currently available. Contact us to plan your preferred dates.
                        </p>
                      )}
                      <Link
                        to={`/contact?destination=${encodeURIComponent(pkg.title)}`}
                        className="w-full bg-[#FFD60A] text-[#001233] py-4 rounded-xl font-body font-bold text-base hover:bg-[#F5B800] transition-colors flex items-center justify-center gap-2"
                      >
                        {pkg.isDepartureExpired ? "Enquire About Future Dates" : "Enquire About This Tour"}
                      </Link>
                      <p className="text-center text-xs text-[#CED0CE]/80">
                        No advance payment required.
                      </p>
                    </div>
                  ) : !bookingComplete ? (
                    <>
                      {!showBookingForm ? (
                        <button
                          onClick={() => setShowBookingForm(true)}
                          className="w-full bg-[#FFD60A] text-[#001233] py-4 rounded-xl font-body font-bold text-lg hover:scale-[1.02] transition-transform"
                        >
                          Reserve My Seat
                        </button>
                      ) : (
                        <form onSubmit={handleBooking} className="space-y-3">
                          <input
                            type="text"
                            required
                            placeholder="Full Name"
                            value={bookingData.name}
                            onChange={(e) => setBookingData({ ...bookingData, name: e.target.value })}
                            className="w-full bg-[#001233]/50 border border-[#F7FFF7]/20 rounded-xl px-4 py-3 text-[#F7FFF7] placeholder:text-[#CED0CE]/40 focus:border-[#FFD60A] focus:outline-none text-sm"
                          />
                          <input
                            type="tel"
                            required
                            placeholder="Phone Number"
                            value={bookingData.phone}
                            onChange={(e) => setBookingData({ ...bookingData, phone: e.target.value })}
                            className="w-full bg-[#001233]/50 border border-[#F7FFF7]/20 rounded-xl px-4 py-3 text-[#F7FFF7] placeholder:text-[#CED0CE]/40 focus:border-[#FFD60A] focus:outline-none text-sm"
                          />
                          <input
                            type="email"
                            required
                            placeholder="Email Address"
                            value={bookingData.email}
                            onChange={(e) => setBookingData({ ...bookingData, email: e.target.value })}
                            className="w-full bg-[#001233]/50 border border-[#F7FFF7]/20 rounded-xl px-4 py-3 text-[#F7FFF7] placeholder:text-[#CED0CE]/40 focus:border-[#FFD60A] focus:outline-none text-sm"
                          />
                          <input
                            type="number"
                            min={1}
                            max={pkg.availableSeats}
                            placeholder="Number of Travelers"
                            value={bookingData.travelers}
                            onChange={(e) => setBookingData({ ...bookingData, travelers: parseInt(e.target.value) || 1 })}
                            className="w-full bg-[#001233]/50 border border-[#F7FFF7]/20 rounded-xl px-4 py-3 text-[#F7FFF7] placeholder:text-[#CED0CE]/40 focus:border-[#FFD60A] focus:outline-none text-sm"
                          />
                          <button
                            type="submit"
                            disabled={bookingMutation.isPending || paymentMutation.isPending}
                            className="w-full bg-[#FFD60A] text-[#001233] py-3 rounded-xl font-body font-bold disabled:opacity-70 flex items-center justify-center gap-2"
                          >
                            {bookingMutation.isPending || paymentMutation.isPending ? (
                              <Loader2 className="w-5 h-5 animate-spin" />
                            ) : (
                              <>
                                <CreditCard className="w-4 h-4" />
                                Pay ₹{parseInt(pkg.confirmationFee).toLocaleString('en-IN')} & Reserve
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowBookingForm(false)}
                            className="w-full text-[#CED0CE] text-sm py-2 hover:text-[#F7FFF7] transition-colors"
                          >
                            Cancel
                          </button>
                        </form>
                      )}
                    </>
                  ) : (
                    <div className="text-center py-4 bg-green-500/10 rounded-xl border border-green-500/30">
                      <Check className="w-10 h-10 text-green-400 mx-auto mb-2" />
                      <p className="font-display font-bold text-[#F7FFF7]">Booking Confirmed!</p>
                      <p className="text-[#CED0CE] text-sm mt-1">We'll contact you shortly.</p>
                    </div>
                  )}

                  {!pkg.enquiryOnlyMode && !pkg.isDepartureExpired && (
                    <div className="flex items-center justify-center gap-2 mt-4 text-[#CED0CE]/60 text-xs">
                      <Shield className="w-3.5 h-3.5" />
                      Secure payment powered by Razorpay
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
}
