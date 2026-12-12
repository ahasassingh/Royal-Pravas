import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  Plus,
  Edit3,
  Trash2,
  ArrowUp,
  ArrowDown,
  MapPin,
  Clock,
  Loader2,
  X,
} from "lucide-react";
import { trpc } from "@/providers/trpc";

const ACTIVITY_TYPES = [
  "sightseeing",
  "travel",
  "meal",
  "check_in",
  "check_out",
  "leisure",
  "other",
] as const;

interface LocalTourItineraryBuilderProps {
  selectedPackageId: number | null;
  onSelectPackageId: (id: number | null) => void;
}

export default function LocalTourItineraryBuilder({
  selectedPackageId,
  onSelectPackageId,
}: LocalTourItineraryBuilderProps) {
  const utils = trpc.useUtils();
  const [expandedDayIds, setExpandedDayIds] = useState<number[]>([]);

  // Day modal
  const [dayModalOpen, setDayModalOpen] = useState(false);
  const [editingDayId, setEditingDayId] = useState<number | null>(null);
  const [dayNumber, setDayNumber] = useState("1");
  const [dayTitle, setDayTitle] = useState("");
  const [dayDesc, setDayDesc] = useState("");

  // Item modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [targetDayId, setTargetDayId] = useState<number | null>(null);
  const [itemTitle, setItemTitle] = useState("");
  const [itemDesc, setItemDesc] = useState("");
  const [itemLocation, setItemLocation] = useState("");
  const [itemArrival, setItemArrival] = useState("");
  const [itemDeparture, setItemDeparture] = useState("");
  const [itemType, setItemType] = useState("sightseeing");

  const { data: packages } = trpc.localTour.admin.listPackages.useQuery();

  useEffect(() => {
    if (!selectedPackageId && packages && packages.length > 0) {
      onSelectPackageId(packages[0].id);
    }
  }, [packages, selectedPackageId, onSelectPackageId]);

  const { data: pkgDetail, isLoading } =
    trpc.localTour.admin.getPackage.useQuery(
      { id: selectedPackageId ?? 0 },
      { enabled: Boolean(selectedPackageId) },
    );

  const invalidatePackage = async () => {
    if (selectedPackageId) {
      await utils.localTour.admin.getPackage.invalidate({
        id: selectedPackageId,
      });
    }
  };

  const createDayMut = trpc.localTour.admin.createItineraryDay.useMutation({
    onSuccess: async (day) => {
      toast.success(`Day ${day.dayNumber} added.`);
      await invalidatePackage();
      setExpandedDayIds((prev) => [...prev, day.id]);
      setDayModalOpen(false);
    },
    onError: (err) => toast.error(err.message),
  });

  const updateDayMut = trpc.localTour.admin.updateItineraryDay.useMutation({
    onSuccess: async () => {
      toast.success("Itinerary day updated.");
      await invalidatePackage();
      setDayModalOpen(false);
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteDayMut = trpc.localTour.admin.deleteItineraryDay.useMutation({
    onSuccess: async () => {
      toast.success("Itinerary day deleted.");
      await invalidatePackage();
    },
    onError: (err) => toast.error(err.message),
  });

  const createItemMut = trpc.localTour.admin.createItineraryItem.useMutation({
    onSuccess: async () => {
      toast.success("Activity added.");
      await invalidatePackage();
      setItemModalOpen(false);
    },
    onError: (err) => toast.error(err.message),
  });

  const updateItemMut = trpc.localTour.admin.updateItineraryItem.useMutation({
    onSuccess: async () => {
      toast.success("Activity updated.");
      await invalidatePackage();
      setItemModalOpen(false);
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteItemMut = trpc.localTour.admin.deleteItineraryItem.useMutation({
    onSuccess: async () => {
      toast.success("Activity removed.");
      await invalidatePackage();
    },
    onError: (err) => toast.error(err.message),
  });

  const reorderMut = trpc.localTour.admin.reorderItineraryItems.useMutation({
    onSuccess: async () => {
      toast.success("Activity order saved.");
      await invalidatePackage();
    },
    onError: (err) => toast.error(err.message),
  });

  const days = pkgDetail?.itineraryDays ?? [];

  const toggleDay = (id: number) => {
    setExpandedDayIds((prev) =>
      prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id],
    );
  };

  const openAddDay = () => {
    const nextNum =
      days.length > 0 ? Math.max(...days.map((d) => d.dayNumber)) + 1 : 1;
    setEditingDayId(null);
    setDayNumber(String(nextNum));
    setDayTitle("");
    setDayDesc("");
    setDayModalOpen(true);
  };

  const openEditDay = (day: (typeof days)[number]) => {
    setEditingDayId(day.id);
    setDayNumber(String(day.dayNumber));
    setDayTitle(day.title);
    setDayDesc(day.description ?? "");
    setDayModalOpen(true);
  };

  const openAddItem = (dayId: number) => {
    setEditingItemId(null);
    setTargetDayId(dayId);
    setItemTitle("");
    setItemDesc("");
    setItemLocation("");
    setItemArrival("");
    setItemDeparture("");
    setItemType("sightseeing");
    setItemModalOpen(true);
  };

  const openEditItem = (
    dayId: number,
    item: (typeof days)[number]["items"][number],
  ) => {
    setEditingItemId(item.id);
    setTargetDayId(dayId);
    setItemTitle(item.title);
    setItemDesc(item.description ?? "");
    setItemLocation(item.location ?? "");
    setItemArrival(item.arrivalTime ?? "");
    setItemDeparture(item.departureTime ?? "");
    setItemType(item.activityType || "sightseeing");
    setItemModalOpen(true);
  };

  const handleMoveItem = (
    day: (typeof days)[number],
    index: number,
    direction: -1 | 1,
  ) => {
    if (!selectedPackageId) return;
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= day.items.length) return;
    const ids = day.items.map((item) => item.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(nextIndex, 0, moved);
    reorderMut.mutate({
      itineraryDayId: day.id,
      packageId: selectedPackageId,
      itemIds: ids,
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-[#F7FFF7] text-2xl">
          Itinerary Builder
        </h1>
        <p className="text-sm text-[#CED0CE]/70 mt-0.5">
          Organize day-wise travel schedules, stops, timings, and activity order.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#2B2D42]/20 border border-[#F7FFF7]/10 rounded-xl p-4">
        <div className="flex-1">
          <label className="block text-xs text-[#CED0CE]/70 mb-1">
            Select Local Tour Package
          </label>
          <select
            value={selectedPackageId ?? ""}
            onChange={(e) => {
              setExpandedDayIds([]);
              onSelectPackageId(
                e.target.value ? Number.parseInt(e.target.value, 10) : null,
              );
            }}
            className="w-full sm:max-w-md bg-[#001233]/60 border border-[#F7FFF7]/10 rounded-xl px-3 py-2 text-sm text-[#F7FFF7]"
          >
            {packages && packages.length > 0 ? (
              packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.durationDays}D/{p.durationNights}N)
                </option>
              ))
            ) : (
              <option value="">No packages available</option>
            )}
          </select>
        </div>

        <button
          type="button"
          disabled={!selectedPackageId}
          onClick={openAddDay}
          className="bg-[#FFD60A] text-[#001233] px-4 py-2 rounded-xl font-semibold text-sm hover:bg-[#e6c109] disabled:opacity-40 flex items-center gap-2 self-start sm:self-end"
        >
          <Plus className="w-4 h-4" />
          Add Day
        </button>
      </div>

      {!selectedPackageId ? (
        <div className="text-center py-12 bg-[#2B2D42]/20 rounded-xl border border-[#F7FFF7]/10 text-sm text-[#CED0CE]/70">
          Create a package first to build its itinerary.
        </div>
      ) : isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-8 h-8 text-[#FFD60A] animate-spin" />
        </div>
      ) : days.length > 0 ? (
        <div className="space-y-3">
          {days.map((day) => {
            const isOpen = expandedDayIds.includes(day.id);
            return (
              <div
                key={day.id}
                className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl overflow-hidden"
              >
                <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleDay(day.id)}
                    className="flex items-center gap-3 text-left flex-1 min-w-0"
                  >
                    <span className="px-2.5 py-1 rounded-lg bg-[#FFD60A]/15 text-[#FFD60A] font-mono-display text-xs font-bold shrink-0">
                      DAY {day.dayNumber}
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-display font-bold text-[#F7FFF7] truncate">
                        {day.title}
                      </h3>
                      <p className="text-xs text-[#CED0CE]/60">
                        {day.items.length}{" "}
                        {day.items.length === 1 ? "activity" : "activities"}
                      </p>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[#CED0CE] ml-auto shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#CED0CE] ml-auto shrink-0" />
                    )}
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openAddItem(day.id)}
                      className="text-xs px-2.5 py-1.5 rounded-lg bg-[#FFD60A]/10 text-[#FFD60A] hover:bg-[#FFD60A]/20 flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Activity
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditDay(day)}
                      className="text-xs p-1.5 rounded-lg border border-[#F7FFF7]/10 text-[#CED0CE] hover:text-[#FFD60A]"
                      title="Edit Day"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={deleteDayMut.isPending}
                      onClick={() => {
                        if (
                          confirm(
                            `Delete Day ${day.dayNumber}: "${day.title}" and all its activities?`,
                          )
                        ) {
                          deleteDayMut.mutate({
                            id: day.id,
                            packageId: selectedPackageId,
                          });
                        }
                      }}
                      className="text-xs p-1.5 rounded-lg border border-red-400/20 text-red-400 hover:bg-red-500/10"
                      title="Delete Day"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="px-4 pb-4 pt-2 border-t border-[#F7FFF7]/10 space-y-3">
                    {day.description && (
                      <p className="text-xs text-[#CED0CE]/80">
                        {day.description}
                      </p>
                    )}

                    {day.items.length > 0 ? (
                      <div className="space-y-2 pl-2 border-l-2 border-[#FFD60A]/30">
                        {day.items.map((item, idx) => (
                          <div
                            key={item.id}
                            className="bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[11px] uppercase tracking-wider px-2 py-0.5 rounded bg-[#2B2D42] text-[#FFD60A] font-mono-display">
                                  {item.activityType}
                                </span>
                                <span className="font-semibold text-sm text-[#F7FFF7]">
                                  {item.title}
                                </span>
                              </div>

                              <div className="flex flex-wrap gap-3 text-xs text-[#CED0CE]/70">
                                {item.location && (
                                  <span className="flex items-center gap-1">
                                    <MapPin className="w-3 h-3 text-[#FFD60A]" />
                                    {item.location}
                                  </span>
                                )}
                                {(item.arrivalTime || item.departureTime) && (
                                  <span className="flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-[#FFD60A]" />
                                    {[item.arrivalTime, item.departureTime]
                                      .filter(Boolean)
                                      .join(" – ")}
                                  </span>
                                )}
                              </div>

                              {item.description && (
                                <p className="text-xs text-[#CED0CE]/75">
                                  {item.description}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0 || reorderMut.isPending}
                                onClick={() => handleMoveItem(day, idx, -1)}
                                className="p-1.5 rounded-lg border border-[#F7FFF7]/10 text-[#CED0CE] disabled:opacity-30 hover:text-[#FFD60A]"
                                title="Move Up"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={
                                  idx === day.items.length - 1 ||
                                  reorderMut.isPending
                                }
                                onClick={() => handleMoveItem(day, idx, 1)}
                                className="p-1.5 rounded-lg border border-[#F7FFF7]/10 text-[#CED0CE] disabled:opacity-30 hover:text-[#FFD60A]"
                                title="Move Down"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditItem(day.id, item)}
                                className="p-1.5 rounded-lg border border-[#F7FFF7]/10 text-[#CED0CE] hover:text-[#FFD60A]"
                                title="Edit Activity"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={deleteItemMut.isPending}
                                onClick={() => {
                                  if (
                                    confirm(`Delete activity "${item.title}"?`)
                                  ) {
                                    deleteItemMut.mutate({
                                      id: item.id,
                                      packageId: selectedPackageId,
                                    });
                                  }
                                }}
                                className="p-1.5 rounded-lg border border-red-400/20 text-red-400 hover:bg-red-500/10"
                                title="Delete Activity"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[#CED0CE]/60 py-2">
                        No activities added for Day {day.dayNumber} yet.
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="text-center py-12 bg-[#2B2D42]/20 rounded-xl border border-[#F7FFF7]/10">
          <Calendar className="w-10 h-10 text-[#CED0CE]/30 mx-auto mb-3" />
          <p className="text-[#CED0CE]/70 text-sm">
            No itinerary days yet. Click "Add Day" to start building the tour timeline.
          </p>
        </div>
      )}

      {/* Day Modal */}
      {dayModalOpen && selectedPackageId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#001233]/80 backdrop-blur-sm">
          <div className="bg-[#2B2D42] border border-[#F7FFF7]/10 rounded-2xl w-full max-w-md p-6 text-[#F7FFF7] shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-bold text-xl text-[#FFD60A]">
                {editingDayId !== null ? "Edit Itinerary Day" : "Add Itinerary Day"}
              </h2>
              <button type="button" onClick={() => setDayModalOpen(false)}>
                <X className="w-5 h-5 text-[#CED0CE]" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const num = Number.parseInt(dayNumber, 10);
                if (!Number.isInteger(num) || num <= 0) {
                  toast.error("Day number must be greater than 0.");
                  return;
                }
                if (editingDayId !== null) {
                  updateDayMut.mutate({
                    id: editingDayId,
                    packageId: selectedPackageId,
                    dayNumber: num,
                    title: dayTitle.trim(),
                    description: dayDesc.trim() || null,
                  });
                } else {
                  createDayMut.mutate({
                    packageId: selectedPackageId,
                    dayNumber: num,
                    title: dayTitle.trim(),
                    description: dayDesc.trim() || null,
                  });
                }
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-sm text-[#CED0CE] mb-1">
                  Day Number *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={dayNumber}
                  onChange={(e) => setDayNumber(e.target.value)}
                  className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                />
              </div>
              <div>
                <label className="block text-sm text-[#CED0CE] mb-1">
                  Day Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Pune to Mahabaleshwar & Sightseeing"
                  value={dayTitle}
                  onChange={(e) => setDayTitle(e.target.value)}
                  className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                />
              </div>
              <div>
                <label className="block text-sm text-[#CED0CE] mb-1">
                  Day Summary
                </label>
                <textarea
                  rows={3}
                  value={dayDesc}
                  onChange={(e) => setDayDesc(e.target.value)}
                  className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setDayModalOpen(false)}
                  className="px-4 py-2 text-sm text-[#CED0CE]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createDayMut.isPending || updateDayMut.isPending}
                  className="bg-[#FFD60A] text-[#001233] px-5 py-2 rounded-xl font-semibold text-sm hover:bg-[#e6c109]"
                >
                  Save Day
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Activity Item Modal */}
      {itemModalOpen && selectedPackageId && targetDayId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#001233]/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-[#2B2D42] border border-[#F7FFF7]/10 rounded-2xl w-full max-w-lg p-6 text-[#F7FFF7] my-8 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-bold text-xl text-[#FFD60A]">
                {editingItemId !== null ? "Edit Activity" : "Add Activity"}
              </h2>
              <button type="button" onClick={() => setItemModalOpen(false)}>
                <X className="w-5 h-5 text-[#CED0CE]" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (editingItemId !== null) {
                  updateItemMut.mutate({
                    id: editingItemId,
                    packageId: selectedPackageId,
                    title: itemTitle.trim(),
                    description: itemDesc.trim() || null,
                    location: itemLocation.trim() || null,
                    arrivalTime: itemArrival.trim() || null,
                    departureTime: itemDeparture.trim() || null,
                    activityType: itemType,
                  });
                } else {
                  createItemMut.mutate({
                    itineraryDayId: targetDayId,
                    packageId: selectedPackageId,
                    title: itemTitle.trim(),
                    description: itemDesc.trim() || null,
                    location: itemLocation.trim() || null,
                    arrivalTime: itemArrival.trim() || null,
                    departureTime: itemDeparture.trim() || null,
                    activityType: itemType,
                  });
                }
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Activity Title *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Pratapgad Fort"
                    value={itemTitle}
                    onChange={(e) => setItemTitle(e.target.value)}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Activity Type
                  </label>
                  <select
                    value={itemType}
                    onChange={(e) => setItemType(e.target.value)}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-3 py-2 text-sm text-[#F7FFF7]"
                  >
                    {ACTIVITY_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type.replace("_", " ")}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Location
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Mahabaleshwar"
                    value={itemLocation}
                    onChange={(e) => setItemLocation(e.target.value)}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-3 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Arrival Time
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 10:30 AM"
                    value={itemArrival}
                    onChange={(e) => setItemArrival(e.target.value)}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-3 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Departure Time
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 12:30 PM"
                    value={itemDeparture}
                    onChange={(e) => setItemDeparture(e.target.value)}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-3 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm text-[#CED0CE] mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={itemDesc}
                  onChange={(e) => setItemDesc(e.target.value)}
                  className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                />
              </div>

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setItemModalOpen(false)}
                  className="px-4 py-2 text-sm text-[#CED0CE]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createItemMut.isPending || updateItemMut.isPending}
                  className="bg-[#FFD60A] text-[#001233] px-5 py-2 rounded-xl font-semibold text-sm hover:bg-[#e6c109]"
                >
                  Save Activity
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
