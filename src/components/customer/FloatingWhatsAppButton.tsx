import { MessageCircle } from "lucide-react";

const AGENCY_WHATSAPP_NUMBER = "917709805086";

export default function FloatingWhatsAppButton({
  contextDestination,
  hidden = false,
}: {
  contextDestination?: string;
  hidden?: boolean;
}) {
  if (hidden) return null;

  const message = contextDestination
    ? `Hi Royal Pravas, I am interested in the ${contextDestination} tour from Pune. Could you please share the itinerary and quotation?`
    : "Hi Royal Pravas, I would like to plan a trip and request a quotation.";

  const href = `https://wa.me/${AGENCY_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with Royal Pravas on WhatsApp"
      data-testid="floating-whatsapp-button"
      className="fixed bottom-20 md:bottom-6 right-4 md:right-6 z-40 inline-flex items-center gap-2 rounded-full bg-[#047857] hover:bg-[#065F46] text-white px-4 py-3 shadow-lg transition-transform duration-150 hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#102A43] min-h-[48px]"
    >
      <MessageCircle className="w-5 h-5 shrink-0" />
      <span className="hidden sm:inline text-sm font-semibold">
        WhatsApp Us
      </span>
    </a>
  );
}
