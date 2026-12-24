import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Clock,
  Compass,
  Info,
  MapPin,
  Search,
  X,
} from "lucide-react";
import SafeTourImage from "@/pages/local-tours/SafeTourImage";
import type { PublicPackageAttractionItem } from "../../../contracts/local-tour-customizer";

interface AttractionSelectorProps {
  attractions: PublicPackageAttractionItem[];
  selectedIds: number[];
  onToggleSelect: (attractionId: number) => void;
  onClearAll?: () => void;
}

export default function AttractionSelector({
  attractions,
  selectedIds,
  onToggleSelect,
  onClearAll,
}: AttractionSelectorProps) {
  const [search, setSearch] = useState("");
  const [zoneFilter, setZoneFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selectedOnly, setSelectedOnly] = useState(false);
  const [detailAttr, setDetailAttr] =
    useState<PublicPackageAttractionItem | null>(null);

  useEffect(() => {
    if (!detailAttr) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDetailAttr(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [detailAttr]);

  const zones = useMemo(
    () => Array.from(new Set(attractions.map((a) => a.zone))).sort(),
    [attractions],
  );
  const categories = useMemo(
    () => Array.from(new Set(attractions.map((a) => a.category))).sort(),
    [attractions],
  );

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return attractions.filter((a) => {
      if (selectedOnly && !selectedSet.has(a.attractionId)) return false;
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
  }, [
    attractions,
    categoryFilter,
    search,
    selectedOnly,
    selectedSet,
    zoneFilter,
  ]);

  if (attractions.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E2E8F0] bg-[#F3F8FC] p-6 text-center text-sm text-[#475569]">
        No active attractions are configured for this customizable package yet.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Search & Compact Filters */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            aria-label="Search attractions"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search places or areas..."
            className="w-full min-h-[44px] bg-white border border-[#CBD5E1] rounded-xl pl-10 pr-3 py-2 text-sm text-[#102A43] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#102A43]"
          />
        </div>
        <select
          aria-label="Filter by area"
          value={zoneFilter}
          onChange={(e) => setZoneFilter(e.target.value)}
          className="min-h-[44px] bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-sm text-[#102A43]"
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
          className="min-h-[44px] bg-white border border-[#CBD5E1] rounded-xl px-3 py-2 text-sm text-[#102A43]"
        >
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c.replace("_", " ")}
            </option>
          ))}
        </select>
      </div>

      {/* Selected Filter & Clear */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedOnly((p) => !p)}
            className={`min-h-[36px] px-3 py-1 rounded-full font-semibold border transition-colors ${
              selectedOnly
                ? "bg-[#FFC928] text-[#102A43] border-[#FFC928]"
                : "bg-[#F3F8FC] text-[#334155] border-[#E2E8F0]"
            }`}
          >
            Selected only ({selectedIds.length})
          </button>
          {selectedIds.length > 0 && onClearAll && (
            <button
              type="button"
              onClick={onClearAll}
              className="min-h-[36px] px-2.5 py-1 text-xs font-semibold text-[#B91C1C] hover:underline"
            >
              Clear selection
            </button>
          )}
        </div>
        <span className="text-[#64748B]">
          Showing {filtered.length} of {attractions.length} places
        </span>
      </div>

      {/* Photography-First Attraction Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((attr) => {
          const isSelected = selectedSet.has(attr.attractionId);
          const firstImage = attr.images[0] || null;
          return (
            <div
              key={attr.attractionId}
              data-testid={`attraction-card-${attr.attractionId}`}
              className={`group rounded-2xl border-2 overflow-hidden bg-white transition-all duration-200 flex flex-col justify-between ${
                isSelected
                  ? "border-[#FFC928] bg-[#FFF8DD]/25 shadow-md"
                  : "border-[#E2E8F0] hover:border-[#CBD5E1] shadow-sm"
              }`}
            >
              {/* Top Image + Top-Right Checkbox */}
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#F3F8FC]">
                {firstImage ? (
                  <SafeTourImage
                    src={firstImage}
                    alt={attr.name}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-[#64748B] bg-[#F3F8FC]">
                    <Compass className="w-8 h-8 text-[#102A43]/40 mb-1" />
                    <span className="text-xs font-medium">{attr.zone}</span>
                  </div>
                )}

                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isSelected}
                  aria-label={`${isSelected ? "Deselect" : "Select"} ${attr.name}`}
                  data-testid={`attraction-toggle-${attr.attractionId}`}
                  onClick={() => onToggleSelect(attr.attractionId)}
                  className={`absolute top-3 right-3 min-w-[44px] min-h-[44px] rounded-xl border-2 flex items-center justify-center shadow-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#102A43] ${
                    isSelected
                      ? "bg-[#FFC928] border-[#102A43] text-[#102A43]"
                      : "bg-white/95 border-[#CBD5E1] text-transparent hover:border-[#102A43]"
                  }`}
                >
                  <Check className="w-5 h-5 stroke-[3]" />
                </button>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="rp-heading font-bold text-base text-[#102A43]">
                      {attr.name}
                    </h3>
                    {attr.isDefaultSelected && (
                      <span className="shrink-0 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#FFF8DD] text-[#102A43] border border-[#FFC928]/40">
                        Recommended
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-medium text-[#475569] mt-1 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#102A43]" />
                    {attr.zone} •{" "}
                    <Clock className="w-3.5 h-3.5 text-[#102A43]" />
                    {attr.estimatedVisitMinutes} min visit
                  </p>
                  {attr.shortDescription && (
                    <p className="text-xs text-[#64748B] line-clamp-2 mt-2 leading-relaxed">
                      {attr.shortDescription}
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailAttr(attr)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#102A43] hover:underline min-h-[36px]"
                  >
                    <Info className="w-3.5 h-3.5" />
                    View Details
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleSelect(attr.attractionId)}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      isSelected
                        ? "bg-[#102A43] text-white"
                        : "bg-[#F3F8FC] text-[#102A43] hover:bg-[#FFF8DD]"
                    }`}
                  >
                    {isSelected ? "Selected" : "Add Place"}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Attraction Details Modal */}
      {detailAttr && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="attr-detail-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#071D33]/65 backdrop-blur-sm p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetailAttr(null);
          }}
        >
          <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl bg-white border border-[#E2E8F0] shadow-2xl overflow-hidden max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <div>
                <p className="text-xs font-semibold text-[#64748B]">
                  {detailAttr.zone}
                </p>
                <h3
                  id="attr-detail-title"
                  className="rp-heading text-lg font-bold text-[#102A43]"
                >
                  {detailAttr.name}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close details"
                onClick={() => setDetailAttr(null)}
                className="min-w-[44px] min-h-[44px] rounded-xl inline-flex items-center justify-center text-[#64748B] hover:bg-[#F3F8FC]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4 text-sm text-[#334155]">
              <p className="leading-relaxed">
                {detailAttr.shortDescription ||
                  "Popular sightseeing stop included in this destination."}
              </p>
              <div className="grid grid-cols-2 gap-3 text-xs bg-[#F3F8FC] rounded-2xl p-4">
                <div>
                  <p className="text-[#64748B]">Estimated Visit</p>
                  <p className="font-semibold text-[#102A43]">
                    {detailAttr.estimatedVisitMinutes} mins
                  </p>
                </div>
                <div>
                  <p className="text-[#64748B]">Walking Intensity</p>
                  <p className="font-semibold text-[#102A43] capitalize">
                    {detailAttr.walkingIntensity}
                  </p>
                </div>
                {detailAttr.openingTime && detailAttr.closingTime && (
                  <div>
                    <p className="text-[#64748B]">Opening Hours</p>
                    <p className="font-semibold text-[#102A43]">
                      {detailAttr.openingTime} – {detailAttr.closingTime}
                    </p>
                  </div>
                )}
                {detailAttr.weeklyClosureDays.length > 0 && (
                  <div>
                    <p className="text-[#64748B]">Weekly Closure</p>
                    <p className="font-semibold text-[#92400E] capitalize">
                      {detailAttr.weeklyClosureDays.join(", ")}
                    </p>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  onToggleSelect(detailAttr.attractionId);
                  setDetailAttr(null);
                }}
                className="w-full min-h-[48px] rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-semibold text-sm"
              >
                {selectedSet.has(detailAttr.attractionId)
                  ? "Remove from Trip"
                  : "Add to My Trip"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
