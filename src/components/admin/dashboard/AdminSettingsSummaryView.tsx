import { Info, ShieldCheck } from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  AdminCard,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../ui/AdminUiPrimitives";

export default function AdminSettingsSummaryView() {
  const { data, isLoading, isError, error, refetch } =
    trpc.admin.getSettingsSummary.useQuery();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="rp-admin-heading font-bold text-2xl text-[#102A43]">
          System Settings &amp; Configuration Status
        </h1>
        <p className="text-sm text-[#475569] mt-1">
          Read-only runtime status. Environment-controlled settings are managed
          through deployment settings.
        </p>
      </div>

      {isError && (
        <AdminErrorState
          message={error?.message || "Could not load configuration summary."}
          onRetry={() => refetch()}
        />
      )}

      {isLoading ? (
        <AdminCard className="p-6">
          <AdminLoadingSkeleton rows={5} />
        </AdminCard>
      ) : (
        data && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <AdminCard className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="rp-admin-heading font-bold text-base text-[#102A43]">
                  Core Platform &amp; Payments
                </h2>
                <AdminStatusBadge label={data.managedNote} tone="neutral" />
              </div>

              <div className="divide-y divide-[#E2E8F0] text-sm">
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#475569]">Booking Mode</span>
                  <AdminStatusBadge
                    label={
                      data.enquiryOnlyMode
                        ? "Enquiry-Only Mode"
                        : "Online Payments Enabled"
                    }
                    tone={data.enquiryOnlyMode ? "gold" : "success"}
                  />
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#475569]">Supabase Auth</span>
                  <AdminStatusBadge
                    label={data.supabaseAuth}
                    tone={
                      data.supabaseAuth === "Configured" ? "success" : "warning"
                    }
                  />
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#475569]">PostgreSQL Database</span>
                  <AdminStatusBadge
                    label={data.database}
                    tone={data.database === "Configured" ? "success" : "error"}
                  />
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#475569]">SMTP Email Notifications</span>
                  <AdminStatusBadge
                    label={data.smtpNotifications}
                    tone={
                      data.smtpNotifications === "Configured"
                        ? "success"
                        : "warning"
                    }
                  />
                </div>
              </div>
            </AdminCard>

            <AdminCard className="p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="rp-admin-heading font-bold text-base text-[#102A43]">
                  AI &amp; Local Tours Routing
                </h2>
                <ShieldCheck className="w-4 h-4 text-[#047857]" />
              </div>

              <div className="divide-y divide-[#E2E8F0] text-sm">
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#475569]">Gemini AI Integration</span>
                  <AdminStatusBadge
                    label={data.aiPlanner.status}
                    tone={
                      data.aiPlanner.status === "Configured"
                        ? "success"
                        : "warning"
                    }
                  />
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#475569]">Configured Gemini Model</span>
                  <span className="font-mono text-xs font-semibold text-[#102A43]">
                    {data.aiPlanner.model}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#475569]">Routing Provider</span>
                  <span className="font-semibold text-[#102A43]">
                    {data.localToursRouting.provider}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#475569]">Dynamic Road Routing</span>
                  <AdminStatusBadge
                    label={
                      data.localToursRouting.dynamicRoutingEnabled
                        ? "Enabled"
                        : "Disabled"
                    }
                    tone={
                      data.localToursRouting.dynamicRoutingEnabled
                        ? "success"
                        : "neutral"
                    }
                  />
                </div>
                <div className="py-2.5 flex items-center justify-between">
                  <span className="text-[#475569]">
                    Customer Indicative Pricing
                  </span>
                  <AdminStatusBadge
                    label={
                      data.localToursRouting.customerPricingEnabled
                        ? "Visible"
                        : "Hidden (Quotation Only)"
                    }
                    tone={
                      data.localToursRouting.customerPricingEnabled
                        ? "info"
                        : "gold"
                    }
                  />
                </div>
              </div>

              <div className="rounded-xl bg-[#EFF6FF] border border-blue-200 p-3 flex items-start gap-2.5 text-xs text-[#1E40AF]">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  All API keys, credentials, and feature flags are controlled
                  through Vercel / server environment variables and are never
                  exposed in the browser.
                </span>
              </div>
            </AdminCard>
          </div>
        )
      )}
    </div>
  );
}
