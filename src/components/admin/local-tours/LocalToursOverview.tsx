import { useQueries } from "@tanstack/react-query";
import {
  Map,
  CheckCircle2,
  FileEdit,
  Car,
  Percent,
  Plus,
  ArrowRight,
  Loader2,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import type { LocalToursTabId } from "./utils";

interface LocalToursOverviewProps {
  onNavigate: (tab: LocalToursTabId, options?: { openCreatePackage?: boolean }) => void;
}

export default function LocalToursOverview({
  onNavigate,
}: LocalToursOverviewProps) {
  const utils = trpc.useUtils();
  const { data: packages, isLoading: packagesLoading } =
    trpc.localTour.admin.listPackages.useQuery();
  const { data: vehicles, isLoading: vehiclesLoading } =
    trpc.localTour.admin.listVehicles.useQuery();

  const pricingRuleQueries = useQueries({
    queries: (packages ?? []).map((pkg) => ({
      queryKey: ["localTourAdmin", "pricingRulesCount", pkg.id],
      queryFn: () =>
        utils.localTour.admin.listPricingRules.fetch({ packageId: pkg.id }),
      staleTime: 30_000,
    })),
  });

  const isLoading =
    packagesLoading ||
    vehiclesLoading ||
    pricingRuleQueries.some((q) => q.isLoading);

  const totalPackages = packages?.length ?? 0;
  const publishedPackages = packages?.filter((p) => p.isActive).length ?? 0;
  const draftPackages = totalPackages - publishedPackages;
  const totalVehicles = vehicles?.length ?? 0;
  const activeVehicles = vehicles?.filter((v) => v.isActive).length ?? 0;
  const activePricingRules = pricingRuleQueries.reduce(
    (sum, q) => sum + (q.data?.filter((r) => r.isActive).length ?? 0),
    0,
  );

  const metrics = [
    {
      label: "Total Tour Packages",
      value: totalPackages,
      sub: "All departure cities",
      icon: Map,
      color: "text-[#FFD60A]",
    },
    {
      label: "Published Packages",
      value: publishedPackages,
      sub: "Visible to customers",
      icon: CheckCircle2,
      color: "text-green-400",
    },
    {
      label: "Draft Packages",
      value: draftPackages,
      sub: "Unpublished / archived",
      icon: FileEdit,
      color: "text-amber-400",
    },
    {
      label: "Total Vehicles",
      value: totalVehicles,
      sub: `${activeVehicles} active in catalogue`,
      icon: Car,
      color: "text-sky-400",
    },
    {
      label: "Active Seasonal Rules",
      value: activePricingRules,
      sub: "Overrides, surcharges & discounts",
      icon: Percent,
      color: "text-purple-400",
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="font-mono-display text-[#FFD60A] text-xs uppercase tracking-widest mb-1">
            Local Tours Module
          </p>
          <h1 className="font-display font-bold text-[#F7FFF7] text-2xl">
            Local Tours Overview
          </h1>
        </div>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() =>
              onNavigate("lt_packages", { openCreatePackage: true })
            }
            className="bg-[#FFD60A] text-[#001233] px-4 py-2.5 rounded-xl font-body font-semibold text-sm hover:bg-[#e6c109] transition flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Create Package
          </button>
          <button
            type="button"
            onClick={() => onNavigate("lt_vehicles")}
            className="border border-[#F7FFF7]/20 text-[#F7FFF7] px-4 py-2.5 rounded-xl font-body font-medium text-sm hover:bg-[#F7FFF7]/5 transition flex items-center gap-2"
          >
            <Car className="w-4 h-4 text-[#FFD60A]" />
            Manage Vehicles
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-6 h-6 text-[#FFD60A] animate-spin" />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {metrics.map((stat) => (
            <div
              key={stat.label}
              className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-6"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-[#CED0CE] text-sm font-body">
                  {stat.label}
                </span>
                <stat.icon className={`w-5 h-5 ${stat.color}`} />
              </div>
              <p className="font-display font-bold text-[#F7FFF7] text-3xl">
                {stat.value}
              </p>
              <p className="text-xs text-[#CED0CE]/60 mt-1">{stat.sub}</p>
            </div>
          ))}
        </div>
      )}

      <div className="bg-[#2B2D42]/20 border border-[#F7FFF7]/10 rounded-xl p-6">
        <h2 className="font-display font-bold text-[#F7FFF7] text-lg mb-2">
          Quick Management Shortcuts
        </h2>
        <p className="text-sm text-[#CED0CE]/75 mb-5">
          Configure vehicle-based tour packages, reusable vehicles, day-wise itineraries, manual hotel associations, add-ons, and seasonal pricing rules.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {[
            {
              tab: "lt_packages" as LocalToursTabId,
              title: "Tour Packages",
              desc: "Create, edit, publish/draft, and duplicate packages.",
            },
            {
              tab: "lt_vehicles" as LocalToursTabId,
              title: "Vehicles & Pricing",
              desc: "Manage vehicle catalogue and INR package rates.",
            },
            {
              tab: "lt_itineraries" as LocalToursTabId,
              title: "Itinerary Builder",
              desc: "Manage day-wise schedules and ordered stops.",
            },
            {
              tab: "lt_hotels" as LocalToursTabId,
              title: "Hotels & Assignments",
              desc: "Manage hotel catalogue and day-level stays.",
            },
            {
              tab: "lt_addons" as LocalToursTabId,
              title: "Package Add-ons",
              desc: "Configure fixed or per-person optional extras.",
            },
            {
              tab: "lt_pricing" as LocalToursTabId,
              title: "Seasonal Pricing",
              desc: "Set date-range overrides, surcharges & discounts.",
            },
          ].map((item) => (
            <button
              key={item.tab}
              type="button"
              onClick={() => onNavigate(item.tab)}
              className="text-left p-4 rounded-xl bg-[#001233]/40 border border-[#F7FFF7]/10 hover:border-[#FFD60A]/40 transition group"
            >
              <div className="flex items-center justify-between text-[#F7FFF7] font-semibold text-sm mb-1">
                <span>{item.title}</span>
                <ArrowRight className="w-4 h-4 text-[#FFD60A] group-hover:translate-x-0.5 transition-transform" />
              </div>
              <p className="text-xs text-[#CED0CE]/70">{item.desc}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
