import { useEffect, useRef, useState, type FormEvent } from "react";
import { CheckCircle2, Loader2, PhoneCall, X } from "lucide-react";
import { trpc } from "@/providers/trpc";

interface QuickEnquiryModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultDestination?: string;
}

export default function QuickEnquiryModal({
  isOpen,
  onClose,
  defaultDestination = "",
}: QuickEnquiryModalProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [destination, setDestination] = useState(defaultDestination);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `qe_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
  );

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setDestination(defaultDestination);
  }, [defaultDestination]);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const timer = window.setTimeout(() => nameInputRef.current?.focus(), 40);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  const mutation = trpc.lead.submitQuickEnquiry.useMutation({
    onSuccess: () => {
      setSubmitted(true);
      setErrorMsg(null);
    },
    onError: (err) => {
      setErrorMsg(
        err.message || "Could not submit your request. Please try again.",
      );
    },
  });

  if (!isOpen) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanName = name.trim();
    const digits = phone.replace(/[^\d]/g, "");
    if (cleanName.length < 2) {
      setErrorMsg("Please enter your full name.");
      return;
    }
    if (digits.length < 7 || digits.length > 15) {
      setErrorMsg("Please enter a valid 10-digit phone or WhatsApp number.");
      return;
    }
    mutation.mutate({
      name: cleanName,
      countryCode: "+91",
      phone: digits,
      destination: destination.trim() || undefined,
      idempotencyKey,
    });
  };

  const handleResetAndClose = () => {
    setSubmitted(false);
    setName("");
    setPhone("");
    setErrorMsg(null);
    setIdempotencyKey(
      `qe_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
    );
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-enquiry-title"
      data-testid="quick-enquiry-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#071D33]/60 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleResetAndClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between px-6 pt-5 pb-3 border-b border-[#E2E8F0]">
          <div>
            <h2
              id="quick-enquiry-title"
              className="rp-heading text-xl font-bold text-[#102A43]"
            >
              Let&apos;s Plan Your Trip
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Our travel experts will help you plan your next journey.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close enquiry modal"
            onClick={handleResetAndClose}
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-[#64748B] hover:text-[#102A43] hover:bg-[#F3F8FC]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6">
          {submitted ? (
            <div
              data-testid="quick-enquiry-success"
              className="text-center py-4 space-y-4"
            >
              <CheckCircle2 className="w-12 h-12 text-[#047857] mx-auto" />
              <div className="space-y-1.5">
                <p className="rp-heading text-lg font-bold text-[#102A43]">
                  Thank you! Your enquiry has been received.
                </p>
                <p className="text-sm text-[#475569]">
                  Our travel team will contact you shortly.
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetAndClose}
                className="w-full min-h-[48px] rounded-xl bg-[#102A43] text-white font-semibold text-sm hover:bg-[#071D33] transition-colors"
              >
                Done
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="qe-name"
                  className="block text-sm font-medium text-[#102A43] mb-1.5"
                >
                  Full Name <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  ref={nameInputRef}
                  id="qe-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base text-[#102A43] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#102A43]"
                />
              </div>

              <div>
                <label
                  htmlFor="qe-phone"
                  className="block text-sm font-medium text-[#102A43] mb-1.5"
                >
                  Phone / WhatsApp Number <span className="text-[#B91C1C]">*</span>
                </label>
                <div className="flex">
                  <span className="inline-flex items-center px-3 rounded-l-xl border border-r-0 border-[#CBD5E1] bg-[#F3F8FC] text-sm font-semibold text-[#102A43]">
                    +91
                  </span>
                  <input
                    id="qe-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full min-h-[44px] rounded-r-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base text-[#102A43] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#102A43]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="qe-destination"
                  className="block text-sm font-medium text-[#102A43] mb-1.5"
                >
                  Destination (optional)
                </label>
                <input
                  id="qe-destination"
                  type="text"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="e.g. Mahabaleshwar, Mumbai, Kashmir"
                  className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-base text-[#102A43] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#102A43]"
                />
              </div>

              {errorMsg && (
                <p
                  role="alert"
                  className="text-sm font-medium text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl px-3.5 py-2.5"
                >
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={mutation.isPending}
                data-testid="quick-enquiry-submit"
                className="w-full min-h-[48px] rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-semibold text-base inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
              >
                {mutation.isPending ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <PhoneCall className="w-4 h-4" />
                )}
                Request a Callback
              </button>

              <p className="text-center text-xs text-[#64748B]">
                No advance payment required.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
