import { useState } from "react";
import { Link } from "react-router";
import {
  Bell,
  Building,
  Cpu,
  CreditCard,
  ExternalLink,
  Info,
  MapPin,
  Server,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  AdminCard,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../ui/AdminUiPrimitives";

type SettingsSectionId =
  | "business"
  | "notifications"
  | "booking_payment"
  | "location_routing"
  | "ai_services"
  | "system";

const SECTIONS: Array<{
  id: SettingsSectionId;
  label: string;
  icon: typeof Building;
}> = [
  { id: "business", label: "Business Information", icon: Building },
  { id: "notifications", label: "Notifications", icon: Bell },
  { id: "booking_payment", label: "Booking & Payment Mode", icon: CreditCard },
  { id: "location_routing", label: "Location & Routing", icon: MapPin },
  { id: "ai_services", label: "AI Services", icon: Cpu },
  { id: "system", label: "System Information", icon: Server },
];

function SettingRow({
  label,
  value,
  classification,
  note,
}: {
  label: string;
  value: string;
  classification: "Environment-Controlled" | "Informational" | "Not Configured";
  note?: string;
}) {
  const tone =
    classification === "Not Configured"
      ? "warning"
      : classification === "Environment-Controlled"
      ? "info"
      : "neutral";
  return (
    <div className="py-3 border-b border-[#E2E8F0] last:border-none flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div className="space-y-0.5">
        <p className="text-xs font-semibold text-[#102A43]">{label}</p>
        {note && <p className="text-[11px] text-[#64748B]">{note}</p>}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-xs font-bold text-[#102A43]">{value}</span>
        <AdminStatusBadge label={classification} tone={tone} />
      </div>
    </div>
  );
}

export default function AdminSettingsWorkspace() {
  const [activeSection, setActiveSection] =
    useState<SettingsSectionId>("business");

  const settingsQuery = trpc.admin.getSettingsSummary.useQuery(undefined, {
    staleTime: 30_000,
  });

  if (settingsQuery.isLoading) {
    return (
      <AdminCard className="p-5">
        <AdminLoadingSkeleton rows={5} />
      </AdminCard>
    );
  }

  if (settingsQuery.isError) {
    return (
      <AdminErrorState
        title="Unable to load settings"
        message={settingsQuery.error.message || "Please try again."}
        onRetry={() => settingsQuery.refetch()}
      />
    );
  }

  const s = settingsQuery.data;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="rp-admin-heading font-bold text-xl sm:text-2xl text-[#102A43]">
            Settings
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Verified Royal Pravas configuration status. Server environment values are
            read-only for security.
          </p>
        </div>
        <Link
          to="/admin/administration/diagnostics"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#102A43] hover:bg-[#F8FAFC] self-start sm:self-auto"
        >
          Open Service Diagnostics <ExternalLink className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2.5 text-xs text-[#0369A1] flex items-start gap-2">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          Configuration values shown as <strong>Environment-Controlled</strong> are
          managed through server environment settings and cannot be altered from the browser.
        </span>
      </div>

      {/* Mobile Section Selector */}
      <div className="lg:hidden">
        <select
          aria-label="Select settings section"
          value={activeSection}
          onChange={(e) => setActiveSection(e.target.value as SettingsSectionId)}
          className="w-full h-10 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#102A43]"
        >
          {SECTIONS.map((sec) => (
            <option key={sec.id} value={sec.id}>
              {sec.label}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <AdminCard className="hidden lg:block lg:col-span-3 p-2.5 space-y-1">
          {SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const active = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  active
                    ? "bg-[#102A43] text-white"
                    : "text-[#334155] hover:bg-[#F8FAFC]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {sec.label}
              </button>
            );
          })}
        </AdminCard>

        <AdminCard className="lg:col-span-9 p-5">
          {activeSection === "business" && (
            <div>
              <h2 className="rp-admin-heading font-bold text-base text-[#102A43] mb-3">
                Business Information
              </h2>
              <SettingRow
                label="Brand Name"
                value="Royal Pravas"
                classification="Informational"
                note="Official customer-facing travel agency brand."
              />
              <SettingRow
                label="Primary Departure City"
                value="Pune, Maharashtra"
                classification="Informational"
                note="Default origin for Local Tours departure corridors."
              />
              <SettingRow
                label="Website Domain"
                value="https://www.royalpravas.in"
                classification="Informational"
              />
            </div>
          )}

          {activeSection === "notifications" && (
            <div>
              <h2 className="rp-admin-heading font-bold text-base text-[#102A43] mb-3">
                Notifications
              </h2>
              <SettingRow
                label="SMTP Mail Transport"
                value={s?.smtpNotifications ?? "Unknown"}
                classification={
                  s?.smtpNotifications === "Configured"
                    ? "Environment-Controlled"
                    : "Not Configured"
                }
                note="Managed through server environment settings (SMTP_USER / SMTP_PASS)."
              />
              <SettingRow
                label="Admin Notification Recipient"
                value={
                  s?.adminNotificationRecipientConfigured
                    ? "Configured"
                    : "Not Configured"
                }
                classification={
                  s?.adminNotificationRecipientConfigured
                    ? "Environment-Controlled"
                    : "Not Configured"
                }
                note="Receives new enquiry and local tour request alerts."
              />
            </div>
          )}

          {activeSection === "booking_payment" && (
            <div>
              <h2 className="rp-admin-heading font-bold text-base text-[#102A43] mb-3">
                Booking &amp; Payment Mode
              </h2>
              <SettingRow
                label="Enquiry-Only Mode"
                value={s?.enquiryOnlyMode ? "Enabled" : "Disabled"}
                classification="Environment-Controlled"
                note="Managed through ENQUIRY_ONLY_MODE server setting."
              />
              <SettingRow
                label="Online Payment Gateway"
                value={s?.onlinePaymentsEnabled ? "Enabled" : "Disabled"}
                classification="Environment-Controlled"
                note="Customer-facing checkout and instant payment capture are disabled."
              />
              <SettingRow
                label="Customer Pricing Visibility"
                value={
                  s?.localToursRouting?.customerPricingEnabled
                    ? "Indicative Estimates Visible"
                    : "Hidden (Quotation Only)"
                }
                classification="Environment-Controlled"
              />
            </div>
          )}

          {activeSection === "location_routing" && (
            <div>
              <h2 className="rp-admin-heading font-bold text-base text-[#102A43] mb-3">
                Location &amp; Routing
              </h2>
              <SettingRow
                label="Routing Provider"
                value={s?.localToursRouting?.provider ?? "ORS"}
                classification="Environment-Controlled"
                note="Managed through LOCAL_TOUR_ROUTING_PROVIDER."
              />
              <SettingRow
                label="Global Dynamic Road Routing"
                value={
                  s?.localToursRouting?.dynamicRoutingEnabled
                    ? "Enabled"
                    : "Disabled"
                }
                classification="Environment-Controlled"
              />
              <SettingRow
                label="Provider API Key"
                value={s?.localToursRouting?.providerKeyStatus ?? "Not Configured"}
                classification={
                  s?.localToursRouting?.providerKeyStatus === "Configured"
                    ? "Environment-Controlled"
                    : "Not Configured"
                }
                note="Key value is never exposed to browsers."
              />
            </div>
          )}

          {activeSection === "ai_services" && (
            <div>
              <h2 className="rp-admin-heading font-bold text-base text-[#102A43] mb-3">
                AI Services
              </h2>
              <SettingRow
                label="Gemini AI Integration"
                value={s?.aiPlanner?.status ?? "Not Configured"}
                classification={
                  s?.aiPlanner?.status === "Configured"
                    ? "Environment-Controlled"
                    : "Not Configured"
                }
                note="Used for Trip Planning itinerary draft generation."
              />
              <SettingRow
                label="Configured Model"
                value={s?.aiPlanner?.model ?? "gemini-3.8-flash"}
                classification="Environment-Controlled"
                note="Managed through GEMINI_MODEL."
              />
            </div>
          )}

          {activeSection === "system" && (
            <div>
              <h2 className="rp-admin-heading font-bold text-base text-[#102A43] mb-3">
                System Information
              </h2>
              <SettingRow
                label="PostgreSQL Database"
                value={s?.database ?? "Not Configured"}
                classification={
                  s?.database === "Configured"
                    ? "Environment-Controlled"
                    : "Not Configured"
                }
              />
              <SettingRow
                label="Supabase Authentication"
                value={s?.supabaseAuth ?? "Not Configured"}
                classification={
                  s?.supabaseAuth === "Configured"
                    ? "Environment-Controlled"
                    : "Not Configured"
                }
              />
              <SettingRow
                label="Configuration Policy"
                value={s?.managedNote ?? "Managed through deployment settings"}
                classification="Informational"
              />
            </div>
          )}
        </AdminCard>
      </div>
    </div>
  );
}
