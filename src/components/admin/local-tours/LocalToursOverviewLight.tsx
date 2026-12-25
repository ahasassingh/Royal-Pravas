import { useMemo } from "react";
import { Link } from "react-router";
import {
  ArrowRight,
  Car,
  Compass,
  IndianRupee,
  MapPinned,
  Package,
  Sliders,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  groupAdminLocalToursByDestination,
  type AdminPackageSummaryItem,
} from "../../../../contracts/admin-destinations";
import {
  AdminCard,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminMetricCard,
  AdminStatusBadge,
} from "../ui/AdminUiPrimitives";

export default function LocalToursOverviewLight() {
  const summariesQuery = trpc.localTour.admin.listDestinationSummaries.useQuery(
    undefined,
    { staleTime: 20_000 },
  );
  const vehiclesQuery = trpc.localTour.admin.listVehicles.useQuery(undefined, {
    staleTime: 20_000,
  });

  const packages = useMemo(
    () => (summariesQuery.data ?? []) as AdminPackageSummaryItem[],
    [summariesQuery.data],
  );
  const groups = useMemo(
    () => groupAdminLocalToursByDestination(packages),
    [packages],
  );

  const publishedCount = packages.filter((p) => p.isActive).length;
  const customizableCount = packages.filter((p) => p.isCustomizable).length;
  const activeVehicles = (vehiclesQuery.data ?? []).filter((v) => v.isActive).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="rp-admin-heading font-bold text-xl sm:text-2xl text-[#102A43]">
            Local Tours Overview
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Manage Pune-originating local sightseeing corridors, attractions, and
            customizable tour configurations.
          </p>
        </div>
        <Link
          to="/admin/local-tours/destinations"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] self-start sm:self-auto"
        >
          Manage Destinations <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {summariesQuery.isLoading ? (
        <AdminCard className="p-5">
          <AdminLoadingSkeleton rows={4} />
        </AdminCard>
      ) : summariesQuery.isError ? (
        <AdminErrorState
          title="Unable to load Local Tours overview"
          message="Please try again."
          onRetry={() => summariesQuery.refetch()}
        />
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            <AdminMetricCard
              label="Destinations"
              value={groups.length}
              sublabel={`${packages.length} total package variants`}
              icon={<MapPinned className="w-5 h-5" />}
            />
            <AdminMetricCard
              label="Published Packages"
              value={publishedCount}
              sublabel={`${packages.length - publishedCount} draft(s)`}
              icon={<Package className="w-5 h-5" />}
            />
            <AdminMetricCard
              label="Customizable Packages"
              value={customizableCount}
              sublabel={`${packages.length - customizableCount} fixed itinerary`}
              icon={<Sliders className="w-5 h-5" />}
            />
            <AdminMetricCard
              label="Total Vehicles"
              value={(vehiclesQuery.data ?? []).length}
              sublabel={`${activeVehicles} active in fleet`}
              icon={<Car className="w-5 h-5" />}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <AdminCard className="lg:col-span-2 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="rp-admin-heading font-bold text-sm text-[#102A43]">
                  Configured Destinations
                </h2>
                <Link
                  to="/admin/local-tours/destinations"
                  className="text-xs font-semibold text-[#102A43] hover:underline"
                >
                  View all →
                </Link>
              </div>
              <div className="divide-y divide-[#E2E8F0]">
                {groups.map((g) => (
                  <div
                    key={g.identifier}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#102A43] truncate">
                        {g.displayTitle} ({g.departureCity})
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {g.fixedPackages.length} fixed •{" "}
                        {g.customizablePackages.length} customizable •{" "}
                        {g.verifiedAttractionCount}/{g.attractionCount} verified spots
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <AdminStatusBadge
                        label={`${g.publishedCount} Published`}
                        tone={g.publishedCount > 0 ? "success" : "neutral"}
                      />
                      <Link
                        to={`/admin/local-tours/destinations/${encodeURIComponent(
                          g.identifier,
                        )}`}
                        className="px-2.5 py-1 rounded-lg bg-[#102A43] text-white text-[11px] font-semibold"
                      >
                        Open
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </AdminCard>

            <AdminCard className="p-4 space-y-2.5">
              <h2 className="rp-admin-heading font-bold text-sm text-[#102A43]">
                Quick Actions
              </h2>
              <div className="space-y-2">
                <Link
                  to="/admin/local-tours/attractions"
                  className="flex items-center justify-between rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-xs font-semibold text-[#102A43] hover:bg-[#F8FAFC]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Compass className="w-4 h-4 text-[#475569]" />
                    Attractions &amp; Test Tour Planner
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  to="/admin/pricing/vehicles"
                  className="flex items-center justify-between rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-xs font-semibold text-[#102A43] hover:bg-[#F8FAFC]"
                >
                  <span className="inline-flex items-center gap-2">
                    <IndianRupee className="w-4 h-4 text-[#475569]" />
                    Vehicle Pricing &amp; Matrix
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  to="/admin/local-tours/itineraries"
                  className="flex items-center justify-between rounded-xl border border-[#E2E8F0] px-3 py-2.5 text-xs font-semibold text-[#102A43] hover:bg-[#F8FAFC]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Package className="w-4 h-4 text-[#475569]" />
                    Fixed Tour Itineraries
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </AdminCard>
          </div>
        </>
      )}
    </div>
  );
}
