import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  Info,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../ui/AdminUiPrimitives";

const ACTIVITY_TYPES = [
  "sightseeing",
  "travel",
  "meal",
  "check_in",
  "check_out",
  "leisure",
  "other",
] as const;

type ActivityType = (typeof ACTIVITY_TYPES)[number];

interface LocalTourItineraryBuilderLightProps {
  selectedPackageId: number | null;
  onSelectPackageId?: (id: number) => void;
}

export default function LocalTourItineraryBuilderLight({
  selectedPackageId,
  onSelectPackageId,
}: LocalTourItineraryBuilderLightProps) {
  const utils = trpc.useUtils();
  const [expandedDayIds, setExpandedDayIds] = useState<number[]>([]);

  // Day Drawer
  const [dayDrawerOpen, setDayDrawerOpen] = useState(false);
  const [editingDayId, setEditingDayId] = useState<number | null>(null);
  const [dayNumber, setDayNumber] = useState("1");
  const [dayTitle, setDayTitle] = useState("");
  const [dayDesc, setDayDesc] = useState("");
  const [dayDirty, setDayDirty] = useState(false);

  // Item Drawer
  const [itemDrawerOpen, setItemDrawerOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [targetDayId, setTargetDayId] = useState<number | null>(null);
  const [itemTitle, setItemTitle] = useState("");
  const [itemDesc, setItemDesc] = useState("");
  const [itemLocation, setItemLocation] = useState("");
  const [itemArrival, setItemArrival] = useState("");
  const [itemDeparture, setItemDeparture] = useState("");
  const [itemType, setItemType] = useState<ActivityType>("sightseeing");
  const [itemDirty, setItemDirty] = useState(false);

  const packagesQuery = trpc.localTour.admin.listPackages.useQuery(undefined, {
    staleTime: 20_000,
  });

  const effectivePkgId =
    selectedPackageId && (packagesQuery.data ?? []).some((p) => p.id === selectedPackageId)
      ? selectedPackageId
      : packagesQuery.data?.[0]?.id ?? 0;

  const pkgQuery = trpc.localTour.admin.getPackage.useQuery(
    { id: effectivePkgId },
    { enabled: effectivePkgId > 0 },
  );

  const invalidatePackage = async () => {
    if (effectivePkgId > 0) {
      await utils.localTour.admin.getPackage.invalidate({ id: effectivePkgId });
    }
  };

  const createDayMut = trpc.localTour.admin.createItineraryDay.useMutation({
    onSuccess: async () => {
      await invalidatePackage();
      toast.success("Itinerary day added.");
      setDayDirty(false);
      setDayDrawerOpen(false);
    },
    onError: (err) => toast.error(err.message || "Failed to add day."),
  });

  const updateDayMut = trpc.localTour.admin.updateItineraryDay.useMutation({
    onSuccess: async () => {
      await invalidatePackage();
      toast.success("Itinerary day updated.");
      setDayDirty(false);
      setDayDrawerOpen(false);
    },
    onError: (err) => toast.error(err.message || "Failed to update day."),
  });

  const deleteDayMut = trpc.localTour.admin.deleteItineraryDay.useMutation({
    onSuccess: async () => {
      await invalidatePackage();
      toast.success("Itinerary day removed.");
    },
    onError: (err) => toast.error(err.message || "Failed to remove day."),
  });

  const createItemMut = trpc.localTour.admin.createItineraryItem.useMutation({
    onSuccess: async () => {
      await invalidatePackage();
      toast.success("Stop added to itinerary.");
      setItemDirty(false);
      setItemDrawerOpen(false);
    },
    onError: (err) => toast.error(err.message || "Failed to add stop."),
  });

  const updateItemMut = trpc.localTour.admin.updateItineraryItem.useMutation({
    onSuccess: async () => {
      await invalidatePackage();
      toast.success("Stop updated.");
      setItemDirty(false);
      setItemDrawerOpen(false);
    },
    onError: (err) => toast.error(err.message || "Failed to update stop."),
  });

  const deleteItemMut = trpc.localTour.admin.deleteItineraryItem.useMutation({
    onSuccess: async () => {
      await invalidatePackage();
      toast.success("Stop removed.");
    },
    onError: (err) => toast.error(err.message || "Failed to remove stop."),
  });

  const reorderMut = trpc.localTour.admin.reorderItineraryItems.useMutation({
    onSuccess: async () => {
      await invalidatePackage();
    },
    onError: (err) => toast.error(err.message || "Failed to reorder stops."),
  });

  const requestCloseDayDrawer = () => {
    if (dayDirty && !window.confirm("Discard unsaved day changes?")) return;
    setDayDrawerOpen(false);
  };

  const requestCloseItemDrawer = () => {
    if (itemDirty && !window.confirm("Discard unsaved stop changes?")) return;
    setItemDrawerOpen(false);
  };

  useEffect(() => {
    if (!dayDrawerOpen && !itemDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (itemDrawerOpen) requestCloseItemDrawer();
        else if (dayDrawerOpen) requestCloseDayDrawer();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const pkgDetail = pkgQuery.data;
  const days = pkgDetail?.itineraryDays ?? [];

  const handleSaveDay = (e: FormEvent) => {
    e.preventDefault();
    const num = Number.parseInt(dayNumber, 10);
    if (!Number.isInteger(num) || num < 1) {
      toast.error("Day number must be at least 1.");
      return;
    }
    if (!dayTitle.trim()) {
      toast.error("Day title is required.");
      return;
    }
    if (editingDayId) {
      updateDayMut.mutate({
        id: editingDayId,
        packageId: effectivePkgId,
        dayNumber: num,
        title: dayTitle.trim(),
        description: dayDesc.trim() || null,
      });
    } else {
      createDayMut.mutate({
        packageId: effectivePkgId,
        dayNumber: num,
        title: dayTitle.trim(),
        description: dayDesc.trim() || null,
      });
    }
  };

  const handleSaveItem = (e: FormEvent) => {
    e.preventDefault();
    if (!itemTitle.trim() || !targetDayId) {
      toast.error("Stop title is required.");
      return;
    }
    if (editingItemId) {
      updateItemMut.mutate({
        id: editingItemId,
        packageId: effectivePkgId,
        itineraryDayId: targetDayId,
        title: itemTitle.trim(),
        description: itemDesc.trim() || null,
        location: itemLocation.trim() || null,
        arrivalTime: itemArrival.trim() || null,
        departureTime: itemDeparture.trim() || null,
        activityType: itemType,
      });
    } else {
      createItemMut.mutate({
        packageId: effectivePkgId,
        itineraryDayId: targetDayId,
        title: itemTitle.trim(),
        description: itemDesc.trim() || null,
        location: itemLocation.trim() || null,
        arrivalTime: itemArrival.trim() || null,
        departureTime: itemDeparture.trim() || null,
        activityType: itemType,
      });
    }
  };

  const moveItem = (
    dayId: number,
    items: Array<{ id: number }>,
    idx: number,
    direction: -1 | 1,
  ) => {
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    const ids = items.map((i) => i.id);
    const [moved] = ids.splice(idx, 1);
    ids.splice(nextIdx, 0, moved!);
    reorderMut.mutate({
      itineraryDayId: dayId,
      packageId: effectivePkgId,
      itemIds: ids,
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="rp-admin-heading font-bold text-xl sm:text-2xl text-[#102A43]">
            Fixed Tour Itineraries
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Organize day-wise schedules and stops for fixed-itinerary Local Tour packages.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSelectPackageId && (
            <select
              aria-label="Select package itinerary"
              value={effectivePkgId}
              onChange={(e) => onSelectPackageId(Number(e.target.value))}
              className="h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs font-semibold text-[#102A43] bg-white max-w-xs"
            >
              {(packagesQuery.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.isCustomizable ? "Customizable" : "Fixed"})
                </option>
              ))}
            </select>
          )}
          {effectivePkgId > 0 && (
            <button
              type="button"
              onClick={() => {
                setEditingDayId(null);
                setDayNumber(String(days.length + 1));
                setDayTitle(`Day ${days.length + 1}`);
                setDayDesc("");
                setDayDirty(false);
                setDayDrawerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43]"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Day
            </button>
          )}
        </div>
      </div>

      {pkgDetail?.isCustomizable && (
        <div className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2.5 text-xs text-[#0369A1] flex items-start gap-2">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            <strong>Customizable Tour Notice:</strong> Customer itineraries for{" "}
            <strong>{pkgDetail.title}</strong> are generated dynamically from the
            Destination Attraction Catalogue and Planning Rules. You do not need to
            maintain a manual fixed schedule here.
          </span>
        </div>
      )}

      {pkgQuery.isLoading ? (
        <AdminCard className="p-5">
          <AdminLoadingSkeleton rows={4} />
        </AdminCard>
      ) : pkgQuery.isError ? (
        <AdminErrorState
          title="Unable to load itinerary"
          message="Please try again."
          onRetry={() => pkgQuery.refetch()}
        />
      ) : days.length === 0 ? (
        <AdminEmptyState
          icon={<Calendar className="w-5 h-5" />}
          title="No itinerary days configured"
          description={
            pkgDetail?.isCustomizable
              ? "Customizable tours generate schedules dynamically from attractions."
              : "Add Day 1 to begin building this fixed tour schedule."
          }
        />
      ) : (
        <div className="space-y-3">
          {days.map((day) => {
            const expanded = expandedDayIds.includes(day.id) || days.length <= 2;
            const items = day.items ?? [];
            return (
              <AdminCard key={day.id} className="overflow-hidden">
                <div
                  onClick={() =>
                    setExpandedDayIds((prev) =>
                      prev.includes(day.id)
                        ? prev.filter((id) => id !== day.id)
                        : [...prev, day.id],
                    )
                  }
                  className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <AdminStatusBadge label={`Day ${day.dayNumber}`} tone="info" />
                    <span className="font-bold text-sm text-[#102A43] truncate">
                      {day.title}
                    </span>
                    <span className="text-xs text-[#64748B]">
                      ({items.length} stop{items.length === 1 ? "" : "s"})
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingItemId(null);
                        setTargetDayId(day.id);
                        setItemTitle("");
                        setItemDesc("");
                        setItemLocation("");
                        setItemArrival("");
                        setItemDeparture("");
                        setItemType("sightseeing");
                        setItemDirty(false);
                        setItemDrawerOpen(true);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#102A43] text-white text-[11px] font-semibold"
                    >
                      + Add Stop
                    </button>
                    <button
                      type="button"
                      aria-label={`Edit Day ${day.dayNumber}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingDayId(day.id);
                        setDayNumber(String(day.dayNumber));
                        setDayTitle(day.title);
                        setDayDesc(day.description ?? "");
                        setDayDirty(false);
                        setDayDrawerOpen(true);
                      }}
                      className="p-1.5 rounded-lg border border-[#CBD5E1] bg-white text-[#334155]"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete Day ${day.dayNumber}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (
                          window.confirm(
                            `Delete Day ${day.dayNumber} ("${day.title}") and all its stops?`,
                          )
                        ) {
                          deleteDayMut.mutate({ id: day.id, packageId: effectivePkgId });
                        }
                      }}
                      className="p-1.5 rounded-lg border border-[#FECACA] bg-white text-[#DC2626]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    {expanded ? (
                      <ChevronUp className="w-4 h-4 text-[#64748B]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#64748B]" />
                    )}
                  </div>
                </div>

                {expanded && (
                  <div className="p-4 space-y-2.5">
                    {day.description && (
                      <p className="text-xs text-[#475569]">{day.description}</p>
                    )}
                    {items.length === 0 ? (
                      <p className="text-xs text-[#64748B] italic">
                        No stops added to this day yet.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {items.map((item, idx) => (
                          <div
                            key={item.id}
                            className="rounded-xl border border-[#E2E8F0] bg-white p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-xs text-[#102A43]">
                                  {item.title}
                                </span>
                                <AdminStatusBadge
                                  label={item.activityType}
                                  tone="neutral"
                                />
                                {(item.arrivalTime || item.departureTime) && (
                                  <span className="inline-flex items-center gap-1 text-[11px] text-[#64748B] tabular-nums">
                                    <Clock className="w-3 h-3" />
                                    {item.arrivalTime ?? "--:--"} →{" "}
                                    {item.departureTime ?? "--:--"}
                                  </span>
                                )}
                              </div>
                              {item.location && (
                                <p className="text-[11px] text-[#64748B] inline-flex items-center gap-1">
                                  <MapPin className="w-3 h-3" />
                                  {item.location}
                                </p>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                aria-label={`Move ${item.title} up`}
                                onClick={() => moveItem(day.id, items, idx, -1)}
                                className="p-1.5 rounded-lg border border-[#E2E8F0] text-[#334155] disabled:opacity-30"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === items.length - 1}
                                aria-label={`Move ${item.title} down`}
                                onClick={() => moveItem(day.id, items, idx, 1)}
                                className="p-1.5 rounded-lg border border-[#E2E8F0] text-[#334155] disabled:opacity-30"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Edit ${item.title}`}
                                onClick={() => {
                                  setEditingItemId(item.id);
                                  setTargetDayId(day.id);
                                  setItemTitle(item.title);
                                  setItemDesc(item.description ?? "");
                                  setItemLocation(item.location ?? "");
                                  setItemArrival(item.arrivalTime ?? "");
                                  setItemDeparture(item.departureTime ?? "");
                                  setItemType(
                                    (item.activityType as ActivityType) ??
                                      "sightseeing",
                                  );
                                  setItemDirty(false);
                                  setItemDrawerOpen(true);
                                }}
                                className="p-1.5 rounded-lg border border-[#E2E8F0] text-[#102A43]"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${item.title}`}
                                onClick={() => {
                                  if (
                                    window.confirm(`Remove stop "${item.title}"?`)
                                  ) {
                                    deleteItemMut.mutate({
                                      id: item.id,
                                      packageId: effectivePkgId,
                                    });
                                  }
                                }}
                                className="p-1.5 rounded-lg border border-[#FECACA] text-[#DC2626]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </AdminCard>
            );
          })}
        </div>
      )}

      {/* Day Drawer */}
      {dayDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#071D33]/40 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label={editingDayId ? "Edit itinerary day" : "Add itinerary day"}
          onClick={(e) => {
            if (e.target === e.currentTarget) requestCloseDayDrawer();
          }}
        >
          <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-[#E2E8F0] flex flex-col">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="rp-admin-heading font-bold text-base text-[#102A43]">
                {editingDayId ? "Edit Itinerary Day" : "Add Itinerary Day"}
              </h2>
              <button
                type="button"
                onClick={requestCloseDayDrawer}
                aria-label="Close day drawer"
                className="p-1.5 text-[#64748B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveDay} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Day Number *
                </label>
                <input
                  type="number"
                  min={1}
                  value={dayNumber}
                  onChange={(e) => {
                    setDayNumber(e.target.value);
                    setDayDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Day Title *
                </label>
                <input
                  type="text"
                  value={dayTitle}
                  onChange={(e) => {
                    setDayTitle(e.target.value);
                    setDayDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Overview Notes
                </label>
                <textarea
                  rows={3}
                  value={dayDesc}
                  onChange={(e) => {
                    setDayDesc(e.target.value);
                    setDayDirty(true);
                  }}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
                />
              </div>
            </form>
            <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex justify-end gap-2">
              <button
                type="button"
                onClick={requestCloseDayDrawer}
                className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={createDayMut.isPending || updateDayMut.isPending}
                onClick={handleSaveDay}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43]"
              >
                {(createDayMut.isPending || updateDayMut.isPending) && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                Save Day
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stop Drawer */}
      {itemDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#071D33]/40 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label={editingItemId ? "Edit stop" : "Add stop"}
          onClick={(e) => {
            if (e.target === e.currentTarget) requestCloseItemDrawer();
          }}
        >
          <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-[#E2E8F0] flex flex-col">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="rp-admin-heading font-bold text-base text-[#102A43]">
                {editingItemId ? "Edit Stop" : "Add Stop"}
              </h2>
              <button
                type="button"
                onClick={requestCloseItemDrawer}
                aria-label="Close stop drawer"
                className="p-1.5 text-[#64748B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveItem} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Stop Title *
                </label>
                <input
                  type="text"
                  value={itemTitle}
                  onChange={(e) => {
                    setItemTitle(e.target.value);
                    setItemDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Activity Type
                  </label>
                  <select
                    value={itemType}
                    onChange={(e) => {
                      setItemType(e.target.value as ActivityType);
                      setItemDirty(true);
                    }}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
                  >
                    {ACTIVITY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Location Name
                  </label>
                  <input
                    type="text"
                    value={itemLocation}
                    onChange={(e) => {
                      setItemLocation(e.target.value);
                      setItemDirty(true);
                    }}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Arrival Time
                  </label>
                  <input
                    type="text"
                    value={itemArrival}
                    onChange={(e) => {
                      setItemArrival(e.target.value);
                      setItemDirty(true);
                    }}
                    placeholder="10:30"
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Departure Time
                  </label>
                  <input
                    type="text"
                    value={itemDeparture}
                    onChange={(e) => {
                      setItemDeparture(e.target.value);
                      setItemDirty(true);
                    }}
                    placeholder="11:30"
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={itemDesc}
                  onChange={(e) => {
                    setItemDesc(e.target.value);
                    setItemDirty(true);
                  }}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
                />
              </div>
            </form>
            <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex justify-end gap-2">
              <button
                type="button"
                onClick={requestCloseItemDrawer}
                className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={createItemMut.isPending || updateItemMut.isPending}
                onClick={handleSaveItem}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43]"
              >
                {(createItemMut.isPending || updateItemMut.isPending) && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                Save Stop
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
