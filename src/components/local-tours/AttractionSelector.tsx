import { useMemo, useState } from "react";
import { Check, Clock, MapPin, Search, ShieldCheck, Star } from "lucide-react";
import SafeTourImage from "@/pages/local-tours/SafeTourImage";
import type { PublicPackageAttractionItem } from "../../../contracts/local-tour-customizer";

interface AttractionSelectorProps {
  attractions: PublicPackageAttractionItem[];
  selectedIds: number[];
  mustVisitIds: number[];
  onToggleSelect: (attractionId: number) => void;
  onToggleMustVisit: (attractionId: number) => void;
}

export default function AttractionSelector({
  attractions,
  selectedIds,
  mustVisitIds,
  onToggleSelect,
  onToggleMustVisit,
}: AttractionSelectorProps) {
  const [search, setSearch] = useState("");
  const [zoneFilter, setZoneFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const zones = useMemo(
    () => Array.from(new Set(attractions.map((a) => a.zone))).sort(),
    [attractions],
  );
  const categories = useMemo(
    () => Array.from(new Set(attractions.map((a) => a.category))).sort(),
    [attractions],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return attractions.filter((a) => {
      if (zoneFilter !== "all" && a.zone !== zoneFilter) return false;
      if (categoryFilter !== "all" && a.category !== categoryFilter) {
        return false;
      }
      if (
        q &&
        !a.name.toLowerCase().includes(q) &&
        !a.zone.toLowerCase().includes(q) &&
        !a.shortDescription.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [attractions, categoryFilter, search, zoneFilter]);

  if (attractions.length === 0) {
    return (
      <div className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-2xl p-6 text-center text-sm text-[#CED0CE]">
        No active attractions are configured for this customizable package yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Search & Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#CED0CE]/60 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Search attractions"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search attractions or areas..."
            className="w-full bg-[#001233] border border-[#F7FFF7]/15 rounded-xl pl-9 pr-3 py-2 text-xs text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
          />
        </div>
        <select
          aria-label="Filter by geographical area"
          value={zoneFilter}
          onChange={(e) => setZoneFilter(e.target.value)}
          className="bg-[#001233] border border-[#F7FFF7]/15 rounded-xl px-3 py-2 text-xs text-[#F7FFF7]"
        >
          <option value="all">All Areas</option>
          {zones.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="bg-[#001233] border border-[#F7FFF7]/15 rounded-xl px-3 py-2 text-xs text-[#F7FFF7]"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c.replace("_", " ")}
            </option>
          ))}
        </select>
      </div>

      {/* Attraction Cards */}
      {filtered.length === 0 ? (
        <p className="text-xs text-[#CED0CE] py-4 text-center">
          No attractions match your current search or filter.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((attr) => {
            const isSelected = selectedIds.includes(attr.attractionId);
            const isMustVisit = mustVisitIds.includes(attr.attractionId);
            const isMandatory = Boolean(
              attr.selectionRules?.mustIncludeByDefault,
            );
            const hoursLabel =
              attr.openingHoursMode === "fixed_hours" &&
              attr.openingTime &&
              attr.closingTime
                ? `${attr.openingTime}–${attr.closingTime}`
                : attr.openingHoursMode === "open_24_hours"
                  ? "Open 24 hrs"
                  : "Hours unverified";

            return (
              <div
                key={attr.attractionId}
                className={`rounded-2xl border overflow-hidden transition-colors flex flex-col ${
                  isSelected
                    ? "bg-[#FFD60A]/10 border-[#FFD60A]/60"
                    : "bg-[#2B2D42]/30 border-[#F7FFF7]/10 hover:border-[#F7FFF7]/25"
                }`}
              >
                <div className="relative h-36 bg-[#001233] overflow-hidden">
                  <SafeTourImage
                    src={attr.images[0] ?? null}
                    alt={attr.name}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#001233]/85 text-[#FFD60A] border border-[#FFD60A]/30">
                    {attr.zone}
                  </span>
                  <div
                    className="absolute top-1 right-1 z-10 flex items-center gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {isMandatory && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#FFD60A] text-[#001233]">
                        Included
                      </span>
                    )}
                    <label
                      className={`relative min-w-[44px] min-h-[44px] flex items-center justify-center ${
                        isMandatory ? "cursor-default" : "cursor-pointer"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={isMandatory}
                        aria-label={
                          isMandatory
                            ? `${attr.name} (Required stop)`
                            : `Select ${attr.name}`
                        }
                        onChange={() => onToggleSelect(attr.attractionId)}
                        className={`peer absolute inset-0 w-full h-full opacity-0 z-20 ${
                          isMandatory ? "cursor-default" : "cursor-pointer"
                        }`}
                      />
                      <span
                        className={`pointer-events-none w-7 h-7 rounded-lg border-2 flex items-center justify-center shadow-md transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-[#FFD60A] ${
                          isSelected
                            ? "bg-[#FFD60A] border-[#FFD60A] text-[#001233]"
                            : "bg-[#001233]/80 border-white/75 text-transparent hover:border-[#FFD60A]"
                        }`}
                      >
                        <Check className="w-4 h-4 stroke-[3]" />
                      </span>
                    </label>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display font-bold text-sm text-[#F7FFF7]">
                        {attr.name}
                      </h3>
                      <span className="text-[11px] text-[#FFD60A] font-semibold shrink-0 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {attr.estimatedVisitMinutes}m
                      </span>
                    </div>
                    <p className="text-xs text-[#CED0CE]/85 line-clamp-2">
                      {attr.shortDescription}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] text-[#CED0CE]/80">
                      <span className="px-2 py-0.5 rounded bg-white/5 inline-flex items-center gap-1">
                        <MapPin className="w-2.5 h-2.5 text-[#FFD60A]" />
                        {hoursLabel}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white/5 capitalize">
                        Walk: {attr.walkingIntensity}
                      </span>
                      {attr.weeklyClosureDays.length > 0 && (
                        <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-200 capitalize">
                          Closed: {attr.weeklyClosureDays.join(", ")}
                        </span>
                      )}
                      {attr.accessibilityInfo && (
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-200 inline-flex items-center gap-1">
                          <ShieldCheck className="w-2.5 h-2.5" />
                          {attr.accessibilityInfo}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => onToggleMustVisit(attr.attractionId)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                        isMustVisit
                          ? "bg-[#FFD60A] text-[#001233]"
                          : "bg-white/10 text-[#CED0CE] hover:bg-white/15"
                      }`}
                    >
                      <Star className="w-3 h-3" />
                      {isMustVisit ? "Must Visit" : "Mark Must Visit"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
