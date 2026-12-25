import { useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import {
  ArrowLeft,
  Car,
  Compass,
  Edit3,
  ExternalLink,
  Hotel,
  LayoutDashboard,
  Map as MapIcon,
  Package,
  Play,
  Plus,
  Route,
  Sliders,
  Sparkles,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  groupAdminLocalToursByDestination,
  parseDestinationIdentifier,
  type AdminPackageSummaryItem,
} from "../../../../../contracts/admin-destinations";
import {
  AdminCard,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../../ui/AdminUiPrimitives";
import DestinationOverview, {
  type DestinationWorkspaceSection,
} from "./DestinationOverview";
import LocalPackageEditorDrawer from "./LocalPackageEditorDrawer";
import AttractionCatalogue from "../attractions/AttractionCatalogue";
import AttractionAssignmentManager from "../attractions/AttractionAssignmentManager";
import PlanningRulesEditor from "../planning/PlanningRulesEditor";
import TravelTimeManager from "../planning/TravelTimeManager";
import TestTourPlanner from "../planning/TestTourPlanner";
import LocalTourItineraryBuilder from "../LocalTourItineraryBuilder";
import LocalTourVehiclesManager from "../LocalTourVehiclesManager";
import LocalTourHotelsManager from "../LocalTourHotelsManager";
import LocalTourAddonsManager from "../LocalTourAddonsManager";

const VALID_SECTIONS: DestinationWorkspaceSection[] = [
  "overview",
  "packages",
  "attractions",
  "itinerary",
  "vehicles",
  "accommodation",
  "addons",
  "planning_rules",
  "travel_times",
  "test_tour",
];

const NAV_GROUPS: Array<{
  title: string;
  items: Array<{
    id: DestinationWorkspaceSection;
    label: string;
    icon: typeof LayoutDashboard;
  }>;
}> = [
  {
    title: "MANAGEMENT",
    items: [
      { id: "overview", label: "Overview", icon: LayoutDashboard },
      { id: "packages", label: "Packages", icon: Package },
      { id: "attractions", label: "Attractions", icon: Compass },
      { id: "itinerary", label: "Itinerary", icon: MapIcon },
    ],
  },
  {
    title: "RESOURCES",
    items: [
      { id: "vehicles", label: "Vehicles & Rates", icon: Car },
      { id: "accommodation", label: "Accommodation", icon: Hotel },
      { id: "addons", label: "Add-ons", icon: Sparkles },
    ],
  },
  {
    title: "PLANNING",
    items: [
      { id: "planning_rules", label: "Planning Rules", icon: Sliders },
      { id: "travel_times", label: "Travel Times", icon: Route },
      { id: "test_tour", label: "Test Tour", icon: Play },
    ],
  },
];

export default function DestinationWorkspace() {
  const { pathname } = useLocation();
  const destinationMatch = pathname.match(
    /^\/admin\/local-tours\/destinations\/([^/]+)/,
  );
  const destinationIdentifier = destinationMatch
    ? decodeURIComponent(destinationMatch[1])
    : "";
  const [searchParams, setSearchParams] = useSearchParams();

  const rawSection = searchParams.get("section") ?? "overview";
  const activeSection: DestinationWorkspaceSection = VALID_SECTIONS.includes(
    rawSection as DestinationWorkspaceSection,
  )
    ? (rawSection as DestinationWorkspaceSection)
    : "overview";

  const requestedPkgParam = searchParams.get("pkg");
  const requestedPkgId = requestedPkgParam ? Number(requestedPkgParam) : null;

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingPkgId, setEditingPkgId] = useState<number | null>(null);
  const [attrSubTab, setAttrSubTab] = useState<"catalogue" | "assignments">(
    "assignments",
  );

  const summariesQuery = trpc.localTour.admin.listDestinationSummaries.useQuery(
    undefined,
    { staleTime: 20_000 },
  );

  const parsedTarget = useMemo(
    () => parseDestinationIdentifier(destinationIdentifier),
    [destinationIdentifier],
  );

  const group = useMemo(() => {
    const all = (summariesQuery.data ?? []) as AdminPackageSummaryItem[];
    const groups = groupAdminLocalToursByDestination(all);
    return (
      groups.find((g) => g.identifier === destinationIdentifier.toLowerCase()) ??
      groups.find(
        (g) =>
          g.destinationKey === parsedTarget.destinationKey &&
          (!parsedTarget.departureCitySlug ||
            g.identifier.startsWith(`${parsedTarget.departureCitySlug}--`)),
      ) ??
      null
    );
  }, [summariesQuery.data, destinationIdentifier, parsedTarget]);

  const setSection = (sec: DestinationWorkspaceSection) => {
    const next = new URLSearchParams(searchParams);
    next.set("section", sec);
    setSearchParams(next, { replace: false });
  };

  const setSelectedPkg = (pkgId: number | null) => {
    const next = new URLSearchParams(searchParams);
    if (pkgId) {
      next.set("pkg", String(pkgId));
    } else {
      next.delete("pkg");
    }
    setSearchParams(next, { replace: false });
  };

  if (summariesQuery.isLoading) {
    return (
      <AdminCard className="p-6">
        <AdminLoadingSkeleton rows={6} />
      </AdminCard>
    );
  }

  if (summariesQuery.isError) {
    return (
      <AdminErrorState
        title="Unable to load destination workspace"
        message="Please try again."
        onRetry={() => summariesQuery.refetch()}
      />
    );
  }

  if (!group) {
    return (
      <AdminCard className="p-8 text-center space-y-4 max-w-lg mx-auto">
        <h1 className="rp-admin-heading font-bold text-xl text-[#102A43]">
          Destination Not Found
        </h1>
        <p className="text-sm text-[#475569]">
          No local tour packages matched this destination workspace.
        </p>
        <Link
          to="/admin/local-tours/destinations"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] text-xs font-bold text-[#102A43]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Destinations
        </Link>
      </AdminCard>
    );
  }

  const defaultPkg = group.customizablePackages[0] ?? group.packages[0] ?? null;
  const selectedPackage =
    requestedPkgId !== null
      ? group.packages.find((p) => p.id === requestedPkgId) ?? null
      : defaultPkg;

  if (requestedPkgId !== null && !selectedPackage) {
    return (
      <AdminCard className="p-8 text-center space-y-4 max-w-lg mx-auto">
        <h1 className="rp-admin-heading font-bold text-xl text-[#102A43]">
          Package Variant Not Available in {group.displayTitle}
        </h1>
        <p className="text-sm text-[#475569]">
          Package #{requestedPkgId} does not belong to {group.departureCity} →{" "}
          {group.displayTitle} or is no longer available.
        </p>
        <button
          type="button"
          onClick={() => setSelectedPkg(defaultPkg?.id ?? null)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] text-xs font-bold text-[#102A43]"
        >
          Open Default Variant
        </button>
      </AdminCard>
    );
  }

  return (
    <div className="space-y-5">
      {/* Workspace Header */}
      <AdminCard className="p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
              <Link
                to="/admin/local-tours/destinations"
                className="inline-flex items-center gap-1 font-semibold text-[#102A43] hover:underline"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Destinations
              </Link>
              <span>•</span>
              <span>From {group.departureCity}</span>
              <span>•</span>
              <span>{group.activeAttractionCount} active attractions</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="rp-admin-heading font-bold text-xl sm:text-2xl text-[#102A43]">
                {group.displayTitle}
              </h1>
              {group.publishedCount > 0 && (
                <AdminStatusBadge
                  label={`${group.publishedCount} Published`}
                  tone="success"
                />
              )}
              {group.draftCount > 0 && (
                <AdminStatusBadge
                  label={`${group.draftCount} Draft`}
                  tone="neutral"
                />
              )}
            </div>
          </div>

          {/* Variant Selector + Actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5">
              <label
                htmlFor="variant-selector"
                className="text-xs font-semibold text-[#64748B]"
              >
                Variant:
              </label>
              <select
                id="variant-selector"
                value={selectedPackage?.id ?? ""}
                onChange={(e) => setSelectedPkg(Number(e.target.value))}
                className="h-9 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-xs font-semibold text-[#102A43]"
              >
                {group.packages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} ({p.isCustomizable ? "Custom" : "Fixed"} •{" "}
                    {p.isActive ? "Published" : "Draft"})
                  </option>
                ))}
              </select>
            </div>

            {selectedPackage && (
              <button
                type="button"
                onClick={() => {
                  setEditingPkgId(selectedPackage.id);
                  setEditorOpen(true);
                }}
                className="h-9 px-3.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F8FAFC] text-xs font-semibold text-[#102A43] inline-flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5" />
                Edit Package
              </button>
            )}

            {selectedPackage?.isActive && (
              <a
                href={`/local-tours/${selectedPackage.slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="h-9 px-3.5 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] inline-flex items-center gap-1.5"
              >
                Preview Website
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </div>

        {/* Tablet/Mobile Section Dropdown */}
        <div className="lg:hidden">
          <label htmlFor="dest-mobile-section" className="sr-only">
            Workspace section
          </label>
          <select
            id="dest-mobile-section"
            value={activeSection}
            onChange={(e) =>
              setSection(e.target.value as DestinationWorkspaceSection)
            }
            className="w-full h-10 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm font-semibold text-[#102A43]"
          >
            {NAV_GROUPS.flatMap((g) =>
              g.items.map((it) => (
                <option key={it.id} value={it.id}>
                  {g.title}: {it.label}
                </option>
              )),
            )}
          </select>
        </div>
      </AdminCard>

      {/* Main Split: Desktop Secondary Nav + Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <aside className="hidden lg:block lg:col-span-3 xl:col-span-2">
          <AdminCard className="p-3 space-y-4 sticky top-20">
            {NAV_GROUPS.map((grp) => (
              <div key={grp.title} className="space-y-1">
                <p className="px-2.5 text-[10px] font-bold tracking-wider text-[#64748B] uppercase">
                  {grp.title}
                </p>
                {grp.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSection(item.id)}
                      className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs font-semibold text-left transition-colors ${
                        active
                          ? "bg-[#102A43] text-white"
                          : "text-[#334155] hover:bg-[#F8FAFC] hover:text-[#102A43]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </AdminCard>
        </aside>

        <div className="lg:col-span-9 xl:col-span-10 min-w-0 space-y-4">
          {activeSection === "overview" && selectedPackage && (
            <DestinationOverview
              group={group}
              selectedPackage={selectedPackage}
              onNavigateSection={setSection}
              onEditPackage={(id) => {
                setEditingPkgId(id);
                setEditorOpen(true);
              }}
            />
          )}

          {activeSection === "packages" && (
            <AdminCard className="p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="rp-admin-heading font-bold text-base text-[#102A43]">
                    Package Variants in {group.displayTitle}
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Manage fixed and customizable variants departing from{" "}
                    {group.departureCity}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingPkgId(null);
                    setEditorOpen(true);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#FFC928] text-xs font-bold text-[#102A43] inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Variant
                </button>
              </div>
              <div className="divide-y divide-[#E2E8F0]">
                {group.packages.map((p) => (
                  <div
                    key={p.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-sm text-[#102A43]">
                          {p.title}
                        </span>
                        <AdminStatusBadge
                          label={p.isCustomizable ? "Customizable" : "Fixed"}
                          tone={p.isCustomizable ? "gold" : "info"}
                        />
                        <AdminStatusBadge
                          label={p.isActive ? "Published" : "Draft"}
                          tone={p.isActive ? "success" : "neutral"}
                        />
                      </div>
                      <p className="text-xs text-[#64748B]">
                        Slug: <span className="font-mono">{p.slug}</span> •{" "}
                        {p.durationDays}D/{p.nights}N • {p.activeAttractionCount}{" "}
                        attractions
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedPkg(p.id)}
                        className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#102A43]"
                      >
                        Select
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPkgId(p.id);
                          setEditorOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-semibold"
                      >
                        Edit
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </AdminCard>
          )}

          {activeSection === "attractions" && selectedPackage && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAttrSubTab("assignments")}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
                    attrSubTab === "assignments"
                      ? "bg-[#102A43] text-white border-[#102A43]"
                      : "bg-white text-[#334155] border-[#E2E8F0]"
                  }`}
                >
                  Package Assignments
                </button>
                <button
                  type="button"
                  onClick={() => setAttrSubTab("catalogue")}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
                    attrSubTab === "catalogue"
                      ? "bg-[#102A43] text-white border-[#102A43]"
                      : "bg-white text-[#334155] border-[#E2E8F0]"
                  }`}
                >
                  Destination Attraction Catalogue
                </button>
              </div>
              {attrSubTab === "assignments" ? (
                <AttractionAssignmentManager
                  packageId={selectedPackage.id}
                  packageTitle={selectedPackage.title}
                  destinationKey={group.destinationKey}
                />
              ) : (
                <AttractionCatalogue
                  scopedDestinationKey={group.destinationKey}
                  scopedDestinationLabel={group.displayTitle}
                  scopedPackageId={selectedPackage.id}
                />
              )}
            </div>
          )}

          {activeSection === "itinerary" && selectedPackage && (
            <div className="rp-admin-legacy-surface">
              <LocalTourItineraryBuilder
                selectedPackageId={selectedPackage.id}
                onSelectPackageId={setSelectedPkg}
              />
            </div>
          )}

          {activeSection === "vehicles" && selectedPackage && (
            <div className="rp-admin-legacy-surface">
              <LocalTourVehiclesManager
                selectedPackageId={selectedPackage.id}
                onSelectPackageId={setSelectedPkg}
              />
            </div>
          )}

          {activeSection === "accommodation" && selectedPackage && (
            <div className="rp-admin-legacy-surface">
              <LocalTourHotelsManager
                selectedPackageId={selectedPackage.id}
                onSelectPackageId={setSelectedPkg}
              />
            </div>
          )}

          {activeSection === "addons" && selectedPackage && (
            <div className="rp-admin-legacy-surface">
              <LocalTourAddonsManager
                selectedPackageId={selectedPackage.id}
                onSelectPackageId={setSelectedPkg}
              />
            </div>
          )}

          {activeSection === "planning_rules" && selectedPackage && (
            <PlanningRulesEditor
              packageId={selectedPackage.id}
              packageTitle={selectedPackage.title}
              destinationLabel={group.displayTitle}
            />
          )}

          {activeSection === "travel_times" && (
            <TravelTimeManager
              scopedDestination={group.displayTitle}
              scopedDestinationKey={group.destinationKey}
              defaultDepartureCity={group.departureCity}
            />
          )}

          {activeSection === "test_tour" && selectedPackage && (
            <TestTourPlanner
              selectedPackageId={selectedPackage.id}
              onSelectPackageId={setSelectedPkg}
              lockPackageSelector
            />
          )}
        </div>
      </div>

      <LocalPackageEditorDrawer
        open={editorOpen}
        packageId={editingPkgId}
        defaultDepartureCity={group.departureCity}
        defaultDestination={group.displayTitle}
        onClose={() => setEditorOpen(false)}
      />
    </div>
  );
}
