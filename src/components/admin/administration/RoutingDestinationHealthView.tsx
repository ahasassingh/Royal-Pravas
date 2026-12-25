import { Link } from "react-router";
import { AlertTriangle, CheckCircle2, Compass, ExternalLink } from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  AdminCard,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../ui/AdminUiPrimitives";

export default function RoutingDestinationHealthView() {
  const healthQuery = trpc.admin.getLocalTourHealthSummary.useQuery(undefined, {
    staleTime: 30_000,
  });

  if (healthQuery.isLoading) {
    return (
      <AdminCard className="p-5">
        <AdminLoadingSkeleton rows={4} />
      </AdminCard>
    );
  }

  if (healthQuery.isError) {
    return (
      <AdminErrorState
        title="Unable to load Local Tours health"
        message={healthQuery.error.message || "Please try again."}
        onRetry={() => healthQuery.refetch()}
      />
    );
  }

  const h = healthQuery.data;
  if (!h) return null;

  const effectiveAvailable =
    h.globalDynamicRoutingEnabled && h.routingProviderConfigured;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="rp-admin-heading font-bold text-lg text-[#102A43]">
            Routing &amp; Destination Health
          </h2>
          <p className="text-xs text-[#475569]">
            Live database configuration metrics across all Local Tour destinations and
            packages.
          </p>
        </div>
        <Link
          to="/admin/local-tours/destinations"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#102A43] self-start sm:self-auto"
        >
          Manage Destinations <ExternalLink className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Dynamic Routing Breakdown */}
      <AdminCard className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-bold text-[#102A43]">
            Dynamic Routing Pipeline ({h.routingProviderName})
          </p>
          <p className="text-[11px] text-[#475569]">
            {effectiveAvailable
              ? `Active across ${h.packagesDynamicEnabled} package(s). ${h.packagesDynamicUnavailable} package(s) use static estimates or have dynamic routing disabled.`
              : !h.globalDynamicRoutingEnabled
              ? "Global dynamic routing flag is disabled. Itineraries fall back to configured estimates."
              : "Routing provider key is not configured. Dynamic routing is unavailable."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <AdminStatusBadge
            label={`Global Flag: ${h.globalDynamicRoutingEnabled ? "On" : "Off"}`}
            tone={h.globalDynamicRoutingEnabled ? "success" : "warning"}
          />
          <AdminStatusBadge
            label={`Provider: ${h.routingProviderConfigured ? "Configured" : "Missing"}`}
            tone={h.routingProviderConfigured ? "success" : "error"}
          />
          <AdminStatusBadge
            label={`Effective: ${effectiveAvailable ? "Available" : "Unavailable"}`}
            tone={effectiveAvailable ? "success" : "warning"}
          />
        </div>
      </AdminCard>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <AdminCard className="p-3.5">
          <span className="text-[11px] font-semibold text-[#64748B]">
            Destinations
          </span>
          <p className="text-xl font-bold text-[#102A43] tabular-nums mt-1">
            {h.totalDestinations}
          </p>
        </AdminCard>
        <AdminCard className="p-3.5">
          <span className="text-[11px] font-semibold text-[#64748B]">
            Verified Attractions
          </span>
          <p className="text-xl font-bold text-[#047857] tabular-nums mt-1">
            {h.verifiedAttractions} / {h.totalAttractions}
          </p>
        </AdminCard>
        <AdminCard className="p-3.5">
          <span className="text-[11px] font-semibold text-[#64748B]">
            Missing Coords / Road Review
          </span>
          <p className="text-xl font-bold text-[#102A43] tabular-nums mt-1">
            {h.missingCoordinates} / {h.roadAccessReviews}
          </p>
        </AdminCard>
        <AdminCard className="p-3.5">
          <span className="text-[11px] font-semibold text-[#64748B]">
            Missing Rates / Hotels
          </span>
          <p className="text-xl font-bold text-[#102A43] tabular-nums mt-1">
            {h.missingVehicleRatesCount} / {h.missingHotelAssignmentsCount}
          </p>
        </AdminCard>
      </div>

      {/* Per-Destination Breakdown */}
      <AdminCard className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                <th className="py-2.5 px-4">Destination</th>
                <th className="py-2.5 px-3">Packages</th>
                <th className="py-2.5 px-3">Attractions</th>
                <th className="py-2.5 px-3">Missing Coords</th>
                <th className="py-2.5 px-3">Missing Photos</th>
                <th className="py-2.5 px-3">Missing Rates</th>
                <th className="py-2.5 px-4 text-right">Resolve</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-xs">
              {h.destinationBreakdown.map((d) => {
                const hasIssue =
                  d.missingCoords > 0 || d.missingImgs > 0 || d.missingRates > 0;
                return (
                  <tr key={d.identifier} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-4 font-semibold text-[#102A43]">
                      <span className="inline-flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5 text-[#64748B]" />
                        {d.title} ({d.departureCity})
                      </span>
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">{d.packageCount}</td>
                    <td className="py-2.5 px-3 tabular-nums">{d.attractionCount}</td>
                    <td className="py-2.5 px-3 tabular-nums">{d.missingCoords}</td>
                    <td className="py-2.5 px-3 tabular-nums">{d.missingImgs}</td>
                    <td className="py-2.5 px-3">
                      {hasIssue ? (
                        <span className="inline-flex items-center gap-1 text-[#B45309] font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {d.missingRates} rate(s)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#047857] font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Ready
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <Link
                        to={`/admin/local-tours/destinations/${encodeURIComponent(
                          d.identifier,
                        )}`}
                        className="px-2.5 py-1 rounded-lg bg-[#102A43] text-white text-[11px] font-semibold"
                      >
                        Open Workspace
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </AdminCard>
    </div>
  );
}
