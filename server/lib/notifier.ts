import nodemailer from "nodemailer";
import { env } from "./env.js";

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

  notifyAdminNewLead: async (lead: { name: string; email: string; destination: string; phone: string }) => {
    console.log(`🔔 [ADMIN NOTIFICATION] Lead log for ${lead.name}`);

    const transporter = getTransporter();
    if (transporter && env.smtpTo) {
      try {
        await transporter.sendMail({
          from: `"Royal Tours System" <${env.smtpUser}>`,
          to: env.smtpTo,
          subject: `🚨 Alert: New Travel Lead - ${lead.name}`,
          html: `
            <div style="font-family: sans-serif; max-width: 600px; padding: 20px; border: 1px dashed #FFD60A; border-radius: 8px;">
              <h2 style="color: #001233; margin-top: 0;">New Travel Lead / Inquiry! 🔔</h2>
              <p>A new inquiry has been received.</p>
              <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;" />
              <h3 style="color: #001233;">Lead Details</h3>
              <ul>
                <li><strong>Name:</strong> ${lead.name}</li>
                <li><strong>Email:</strong> ${lead.email}</li>
                <li><strong>Phone:</strong> ${lead.phone}</li>
                <li><strong>Destination/Interest:</strong> ${lead.destination}</li>
              </ul>
              <p>Please check the admin dashboard to review their full request, budget, or generated itinerary details.</p>
            </div>
          `,
        });
        console.log(`✉️ Real admin lead alert email sent to ${env.smtpTo}`);
      } catch (error) {
        console.error("❌ Failed to send lead admin email alert:", error);
      }
    }
  },
};
