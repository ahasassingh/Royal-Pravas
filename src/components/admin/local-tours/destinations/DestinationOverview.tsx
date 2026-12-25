import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Compass,
  ExternalLink,
  Info,
  Play,
  Route,
  Sliders,
} from "lucide-react";
import type {
  AdminDestinationGroup,
  AdminPackageSummaryItem,
} from "../../../../../contracts/admin-destinations";
import { AdminCard, AdminStatusBadge } from "../../ui/AdminUiPrimitives";

export type DestinationWorkspaceSection =
  | "overview"
  | "packages"
  | "attractions"
  | "itinerary"
  | "vehicles"
  | "accommodation"
  | "addons"
  | "planning_rules"
  | "travel_times"
  | "test_tour";

interface DestinationOverviewProps {
  group: AdminDestinationGroup;
  selectedPackage: AdminPackageSummaryItem;
  onNavigateSection: (section: DestinationWorkspaceSection) => void;
  onEditPackage: (packageId: number) => void;
}

export default function DestinationOverview({
  group,
  selectedPackage,
  onNavigateSection,
  onEditPackage,
}: DestinationOverviewProps) {
  const checklist: Array<{
    id: string;
    label: string;
    category: "Required" | "Recommended" | "Optional";
    status: "ok" | "warning" | "info";
    detail: string;
    actionLabel: string;
    onAction: () => void;
  }> = [
    {
      id: "package-pub",
      label: "Package Publication Status",
      category: "Required",
      status: selectedPackage.isActive ? "ok" : "warning",
      detail: selectedPackage.isActive
        ? `"${selectedPackage.title}" is live on the customer website.`
        : `"${selectedPackage.title}" is currently a draft (unpublished).`,
      actionLabel: "Edit Package",
      onAction: () => onEditPackage(selectedPackage.id),
    },
    {
      id: "attractions",
      label: "Assigned & Active Attractions",
      category: selectedPackage.isCustomizable ? "Required" : "Optional",
      status:
        selectedPackage.activeAttractionCount > 0
          ? "ok"
          : selectedPackage.isCustomizable
            ? "warning"
            : "info",
      detail: `${selectedPackage.activeAttractionCount} active / ${selectedPackage.attractionCount} assigned to this package`,
      actionLabel: "Manage Attractions",
      onAction: () => onNavigateSection("attractions"),
    },
    {
      id: "coordinates",
      label: "Coordinate Verification",
      category: "Recommended",
      status:
        selectedPackage.missingCoordsCount > 0
          ? "warning"
          : selectedPackage.needsReviewCount > 0
            ? "info"
            : "ok",
      detail: `${selectedPackage.verifiedAttractionCount} verified • ${selectedPackage.needsReviewCount} needs review • ${selectedPackage.missingCoordsCount} missing`,
      actionLabel: "Review Locations",
      onAction: () => onNavigateSection("attractions"),
    },
    {
      id: "road-access",
      label: "Road-Access & Arrival Points",
      category: "Recommended",
      status: selectedPackage.roadAccessReviewCount > 0 ? "warning" : "ok",
      detail:
        selectedPackage.roadAccessReviewCount > 0
          ? `${selectedPackage.roadAccessReviewCount} non-road-accessible attraction(s) missing arrival coordinates`
          : "All assigned attractions have valid arrival coordinates",
      actionLabel: "Review Locations",
      onAction: () => onNavigateSection("attractions"),
    },
    {
      id: "photos",
      label: "Attraction Photographs",
      category: "Recommended",
      status: selectedPackage.missingPhotosCount > 0 ? "info" : "ok",
      detail:
        selectedPackage.missingPhotosCount > 0
          ? `${selectedPackage.missingPhotosCount} assigned attraction(s) have no photos`
          : "All assigned attractions have photos",
      actionLabel: "Manage Attractions",
      onAction: () => onNavigateSection("attractions"),
    },
    {
      id: "routing",
      label: "Travel-Time & Routing Configuration",
      category: "Recommended",
      status:
        group.zoneTravelCount > 0 || group.intercityTravelCount > 0
          ? "ok"
          : "info",
      detail: `${group.zoneTravelCount} local estimates • ${group.intercityTravelCount} intercity corridors • Dynamic routing ${
        selectedPackage.dynamicRoutingEnabled ? "enabled" : "disabled"
      }`,
      actionLabel: "Travel Times",
      onAction: () => onNavigateSection("travel_times"),
    },
    {
      id: "vehicles",
      label: "Vehicle Rates",
      category: "Optional",
      status: selectedPackage.vehicleRatesCount > 0 ? "ok" : "info",
      detail:
        selectedPackage.vehicleRatesCount > 0
          ? `${selectedPackage.vehicleRatesCount} vehicle rate(s) configured`
          : "No upfront vehicle rates (quotation-only enquiries remain supported)",
      actionLabel: "Configure Pricing",
      onAction: () => onNavigateSection("vehicles"),
    },
    {
      id: "hotels",
      label: "Hotel Assignments",
      category: "Optional",
      status: selectedPackage.hotelAssignmentsCount > 0 ? "ok" : "info",
      detail:
        selectedPackage.hotelAssignmentsCount > 0
          ? `${selectedPackage.hotelAssignmentsCount} hotel(s) linked`
          : "No default hotels linked yet",
      actionLabel: "Accommodation",
      onAction: () => onNavigateSection("accommodation"),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Variant Status Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <AdminCard className="p-4 space-y-1">
          <p className="text-xs font-medium text-[#64748B]">Fixed Variants</p>
          <p className="rp-admin-heading text-xl font-bold text-[#102A43]">
            {group.fixedPackages.length}
          </p>
          <p className="text-[11px] text-[#64748B]">
            {group.fixedPackages.filter((p) => p.isActive).length} published
          </p>
        </AdminCard>
        <AdminCard className="p-4 space-y-1">
          <p className="text-xs font-medium text-[#64748B]">
            Customizable Variants
          </p>
          <p className="rp-admin-heading text-xl font-bold text-[#102A43]">
            {group.customizablePackages.length}
          </p>
          <p className="text-[11px] text-[#64748B]">
            {group.customizablePackages.filter((p) => p.isActive).length}{" "}
            published
          </p>
        </AdminCard>
        <AdminCard className="p-4 space-y-1">
          <p className="text-xs font-medium text-[#64748B]">
            Verified Locations
          </p>
          <p className="rp-admin-heading text-xl font-bold text-[#102A43]">
            {selectedPackage.verifiedAttractionCount} /{" "}
            {selectedPackage.attractionCount}
          </p>
          <p className="text-[11px] text-[#64748B]">
            {selectedPackage.missingCoordsCount} missing coordinates
          </p>
        </AdminCard>
        <AdminCard className="p-4 space-y-1">
          <p className="text-xs font-medium text-[#64748B]">
            Planning Duration Limit
          </p>
          <p className="rp-admin-heading text-xl font-bold text-[#102A43]">
            Up to {selectedPackage.maxDurationDays} Days
          </p>
          <p className="text-[11px] text-[#64748B]">
            {selectedPackage.oneDaySupported
              ? "One-Day Tour supported"
              : "Multi-Day Tour"}
          </p>
        </AdminCard>
      </div>

      {/* Contextual Quick Actions */}
      <AdminCard className="p-4 sm:p-5 space-y-3">
        <h2 className="rp-admin-heading font-bold text-sm text-[#102A43]">
          Quick Actions for {selectedPackage.title}
        </h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigateSection("attractions")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#FFC928] hover:bg-[#FFF8DD] text-xs font-semibold text-[#102A43]"
          >
            <Compass className="w-3.5 h-3.5" />
            Manage Attractions
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection("vehicles")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#FFC928] hover:bg-[#FFF8DD] text-xs font-semibold text-[#102A43]"
          >
            <Car className="w-3.5 h-3.5" />
            Configure Pricing
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection("planning_rules")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#FFC928] hover:bg-[#FFF8DD] text-xs font-semibold text-[#102A43]"
          >
            <Sliders className="w-3.5 h-3.5" />
            Edit Planning Rules
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection("travel_times")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] hover:border-[#FFC928] hover:bg-[#FFF8DD] text-xs font-semibold text-[#102A43]"
          >
            <Route className="w-3.5 h-3.5" />
            Travel Times
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection("test_tour")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43]"
          >
            <Play className="w-3.5 h-3.5" />
            Test Tour
          </button>
          {selectedPackage.isActive && (
            <a
              href={`/local-tours/${selectedPackage.slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0] hover:bg-[#F8FAFC] text-xs font-semibold text-[#102A43]"
            >
              Preview Website
              <ExternalLink className="w-3.5 h-3.5 text-[#64748B]" />
            </a>
          )}
        </div>
      </AdminCard>

      {/* Configuration Checklist */}
      <AdminCard className="p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="rp-admin-heading font-bold text-base text-[#102A43]">
            Configuration Checklist
          </h2>
          <p className="text-xs text-[#64748B]">
            Required and recommended setup for the selected package variant.
          </p>
        </div>

        <div className="divide-y divide-[#E2E8F0]">
          {checklist.map((item) => (
            <div
              key={item.id}
              className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                {item.status === "ok" ? (
                  <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                ) : item.status === "warning" ? (
                  <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-xs text-[#102A43]">
                      {item.label}
                    </span>
                    <AdminStatusBadge
                      label={item.category}
                      tone={
                        item.category === "Required"
                          ? "warning"
                          : item.category === "Recommended"
                            ? "info"
                            : "neutral"
                      }
                    />
                  </div>
                  <p className="text-xs text-[#475569] mt-0.5">{item.detail}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={item.onAction}
                className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#102A43] shrink-0 self-start sm:self-center"
              >
                {item.actionLabel}
              </button>
            </div>
          ))}
        </div>
      </AdminCard>
    </div>
  );
}
