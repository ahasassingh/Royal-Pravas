import nodemailer from "nodemailer";
import { env } from "./env.js";

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatInrPaise(paise: number): string {
  const rupees = Math.round(paise / 100);
  return `₹${rupees.toLocaleString("en-IN")}`;
}

export function buildLocalTourWhatsAppUrl(params: {
  enquiryId: number;
  customerName: string;
  packageTitle: string;
  travelDate: string;
  indicativePricePaise: number;
}): string {
  const rawPhone = (process.env.AGENCY_WHATSAPP_NUMBER || "917709805086").replace(
    /\D/g,
    "",
  );
  const message = [
    `Hello Royal Pravas, I have submitted Local Tour Enquiry #${params.enquiryId}.`,
    `Package: ${params.packageTitle}`,
    `Travel Date: ${params.travelDate}`,
    params.indicativePricePaise > 0
      ? `Indicative Quote: ${formatInrPaise(params.indicativePricePaise)}`
      : `Quotation: Personalized quotation requested`,
    `Name: ${params.customerName}`,
  ].join("\n");
  return `https://wa.me/${rawPhone}?text=${encodeURIComponent(message)}`;
}

const getTransporter = () => {
  if (!env.smtpUser || !env.smtpPass) {
    console.log("⚠️ SMTP credentials not set. Skipping real email notification.");
    return null;
  }
  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass,
    },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 10000,
  });
};

export const notifier = {
  sendBookingConfirmation: async (
    booking: { name: string; email: string; amountPaid: string; travelers: number },
    packageTitle: string
  ) => {
    const formattedAmount = parseInt(booking.amountPaid).toLocaleString("en-IN");
    console.log(`📧 [EMAIL SIMULATION] Booking Confirmation log for ${booking.email}`);

    const transporter = getTransporter();
    if (transporter) {
      try {
        // Send email to customer
        await transporter.sendMail({
          from: `"Royal Tours & Travels" <${env.smtpUser}>`,
          to: booking.email,
          subject: "Booking Confirmed! Royal Tours & Travels",
          html: `
            <div style="font-family: sans-serif; max-width: 600px; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
              <h2 style="color: #001233;">Booking Confirmed! ✈️</h2>
              <p>Dear <strong>${booking.name}</strong>,</p>
              <p>Your booking for <strong>"${packageTitle}"</strong> has been successfully confirmed!</p>
              <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;" />
              <h3 style="color: #001233;">Booking Details</h3>
              <ul>
                <li><strong>Travelers:</strong> ${booking.travelers}</li>
                <li><strong>Confirmation Fee Paid:</strong> ₹${formattedAmount}</li>
                <li><strong>Status:</strong> Confirmed</li>
              </ul>
              <p>Our tour representative will reach out to you within 24 hours to collect the remaining balance and coordinate document verification.</p>
              <p>Thank you for choosing Royal Tours & Travels!</p>
            </div>
          `,
        });
        console.log(`✉️ Real booking email sent to ${booking.email}`);

        // Send alert to Admin
        if (env.smtpTo) {
          await transporter.sendMail({
            from: `"Royal Tours System" <${env.smtpUser}>`,
            to: env.smtpTo,
            subject: `🚨 Alert: New Booking Confirmed - ${booking.name}`,
            html: `
              <div style="font-family: sans-serif; max-width: 600px; padding: 20px; border: 1px dashed #FFD60A; border-radius: 8px;">
                <h2 style="color: #001233; margin-top: 0;">New Package Booking! 🔔</h2>
                <p>A customer has paid the confirmation fee and booked a tour.</p>
                <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;" />
                <ul>
                  <li><strong>Customer:</strong> ${booking.name} (${booking.email})</li>
                  <li><strong>Tour:</strong> ${packageTitle}</li>
                  <li><strong>Travelers:</strong> ${booking.travelers}</li>
                  <li><strong>Amount Collected:</strong> ₹${formattedAmount}</li>
                </ul>
                <p>Check the admin dashboard for full details.</p>
              </div>
            `,
          });
          console.log(`✉️ Real admin booking alert sent to ${env.smtpTo}`);
        }
      } catch (error) {
        console.error("❌ Failed to send booking emails:", error);
      }
    }
  },

  notifyAdminNewLead: async (lead: {
    name: string;
    email: string;
    destination: string;
    phone: string;
    countryCode?: string | null;
    departureCity?: string | null;
    travelDates?: string | null;
    tripType?: string | null;
    budget?: string | null;
    travellersSummary?: string | null;
    enquirySource?: string | null;
  }) => {
    console.log(`🔔 [ADMIN NOTIFICATION] Lead log for ${lead.name}`);

    const transporter = getTransporter();
    if (transporter && env.smtpTo) {
      const phoneFormatted = lead.countryCode
        ? `${lead.countryCode} ${lead.phone}`
        : lead.phone;
      const sourceLabel =
        lead.enquirySource === "trip_planner"
          ? "Trip Planning Enquiry"
          : "AI Planner Lead";

      try {
        await transporter.sendMail({
          from: `"Royal Tours System" <${env.smtpUser}>`,
          to: env.smtpTo,
          subject: `🚨 Alert: New ${sourceLabel} - ${lead.name}`,
          html: `
            <div style="font-family: sans-serif; max-width: 600px; padding: 20px; border: 1px dashed #FFD60A; border-radius: 8px;">
              <h2 style="color: #001233; margin-top: 0;">New ${escapeHtml(sourceLabel)}! 🔔</h2>
              <p>A new enquiry has been received on Royal Pravas.</p>
              <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;" />
              <h3 style="color: #001233;">Enquiry Summary</h3>
              <ul>
                <li><strong>Name:</strong> ${escapeHtml(lead.name)}</li>
                <li><strong>Email:</strong> ${escapeHtml(lead.email)}</li>
                <li><strong>Phone / WhatsApp:</strong> ${escapeHtml(phoneFormatted)}</li>
                ${lead.departureCity ? `<li><strong>Starting City:</strong> ${escapeHtml(lead.departureCity)}</li>` : ""}
                <li><strong>Destination / Interest:</strong> ${escapeHtml(lead.destination)}</li>
                ${lead.travelDates ? `<li><strong>Travel Dates:</strong> ${escapeHtml(lead.travelDates)}</li>` : ""}
                ${lead.travellersSummary ? `<li><strong>Travellers:</strong> ${escapeHtml(lead.travellersSummary)}</li>` : ""}
                ${lead.tripType ? `<li><strong>Trip Type:</strong> ${escapeHtml(lead.tripType)}</li>` : ""}
                ${lead.budget ? `<li><strong>Budget:</strong> ${escapeHtml(lead.budget)}</li>` : ""}
              </ul>
              <p>Please open the Admin Dashboard → Enquiries to review all structured requirements and prepare a personalised itinerary &amp; quotation.</p>
            </div>
          `,
        });
        console.log(`✉️ Real admin lead alert email sent to ${env.smtpTo}`);
      } catch (error) {
        console.error("❌ Failed to send lead admin email alert:", error);
      }
    }
  },

  notifyAdminLocalTourEnquiry: async (enquiry: {
    enquiryId: number;
    customerName: string;
    phone: string;
    email?: string | null;
    packageTitle: string;
    vehicleName: string;
    travelDate: string;
    returnDate: string;
    passengerCount: number;
    pickupLocation: string;
    indicativePricePaise: number;
  }) => {
    const whatsappUrl = buildLocalTourWhatsAppUrl({
      enquiryId: enquiry.enquiryId,
      customerName: enquiry.customerName,
      packageTitle: enquiry.packageTitle,
      travelDate: enquiry.travelDate,
      indicativePricePaise: enquiry.indicativePricePaise,
    });

    console.log(
      `🔔 [LOCAL TOUR ENQUIRY] #${enquiry.enquiryId} received for ${enquiry.packageTitle}`,
    );

    const transporter = getTransporter();
    if (!transporter || !env.smtpTo) {
      return { sent: false, whatsappUrl };
    }

    try {
      await transporter.sendMail({
        from: `"Royal Tours System" <${env.smtpUser}>`,
        to: env.smtpTo,
        subject: `🚗 New Local Tour Enquiry #${enquiry.enquiryId} — ${enquiry.packageTitle}`,
        html: `
          <div style="font-family: sans-serif; max-width: 640px; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
            <h2 style="color: #001233; margin-top: 0;">New Local Tour Enquiry #${enquiry.enquiryId}</h2>
            <p>A customer has requested a local tour quotation. Please confirm vehicle and hotel availability manually before quoting.</p>
            <hr style="border: 0; border-top: 1px solid #eee; margin: 16px 0;" />
            <ul>
              <li><strong>Customer:</strong> ${escapeHtml(enquiry.customerName)}</li>
              <li><strong>Phone:</strong> ${escapeHtml(enquiry.phone)}</li>
              ${enquiry.email ? `<li><strong>Email:</strong> ${escapeHtml(enquiry.email)}</li>` : ""}
              <li><strong>Package:</strong> ${escapeHtml(enquiry.packageTitle)}</li>
              <li><strong>Vehicle:</strong> ${escapeHtml(enquiry.vehicleName)}</li>
              <li><strong>Dates:</strong> ${escapeHtml(enquiry.travelDate)} to ${escapeHtml(enquiry.returnDate)}</li>
              <li><strong>Passengers:</strong> ${enquiry.passengerCount}</li>
              <li><strong>Pickup Location:</strong> ${escapeHtml(enquiry.pickupLocation)}</li>
              <li><strong>Indicative Price:</strong> ${formatInrPaise(enquiry.indicativePricePaise)}</li>
            </ul>
            <p>Open the Admin Dashboard → Local Tours → Enquiries to review availability, set the confirmed quotation, and convert to a booking request once accepted.</p>
          </div>
        `,
      });
      return { sent: true, whatsappUrl };
    } catch (error) {
      console.error("❌ Failed to send local tour enquiry alert email:", error);
      return { sent: false, whatsappUrl };
    }
  },
};
