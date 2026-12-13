import { useState, type FormEvent } from "react";
import type { ItineraryItem, ItineraryItemDetails } from "../../../../db/schema";
import type { ItineraryDayWithItems } from "./ItineraryBuilderTab";
import {
  ITINERARY_ITEM_CATEGORIES,
  formatCurrencyAmount,
  type ItineraryItemCategory,
} from "../../../../contracts/trip-planning";
import { Compass, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";

const ACTIVITY_CATEGORIES = ITINERARY_ITEM_CATEGORIES.filter(
  (c) => c !== "accommodation" && c !== "transportation",
);

interface ActivitiesTabProps {
  currency: string;
  days: ItineraryDayWithItems[];
  isMutating: boolean;
  onEnsureDayOne: () => Promise<number>;
  onCreateActivity: (input: {
    itineraryDayId: number;
    category: ItineraryItemCategory;
    title: string;
    location?: string | null;
    description?: string | null;
    estimatedCost?: string | null;
    currency: string;
    notes?: string | null;
    details: ItineraryItemDetails;
    alsoAddCostItem?: {
      category: "activities" | "sightseeing" | "meals" | "miscellaneous";
      description: string;
      quantity: string;
      unit: string;
      unitCost: string;
    };
  }) => Promise<void>;
  onUpdateActivity: (input: {
    id: number;
    itineraryDayId: number;
    category: ItineraryItemCategory;
    title: string;
    location?: string | null;
    description?: string | null;
    estimatedCost?: string | null;
    notes?: string | null;
    details: ItineraryItemDetails;
  }) => Promise<void>;
  onDeleteItem: (id: number) => Promise<void>;
}

export function ActivitiesTab({
  currency,
  days,
  isMutating,
  onEnsureDayOne,
  onCreateActivity,
  onUpdateActivity,
  onDeleteItem,
}: ActivitiesTabProps) {
  const activities: Array<{ dayNumber: number; dayTitle: string; item: ItineraryItem }> = [];
  for (const d of days) {
    for (const item of d.items) {
      if (
        item.category !== "accommodation" &&
        item.category !== "transportation"
      ) {
        activities.push({ dayNumber: d.dayNumber, dayTitle: d.title, item });
      }
    }
  }

  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedDayId, setSelectedDayId] = useState<string>(
    days[0] ? String(days[0].id) : "",
  );
  const [category, setCategory] =
    useState<ItineraryItemCategory>("sightseeing");
  const [title, setTitle] = useState("");
  const [location, setLocation] = useState("");
  const [estimatedDuration, setEstimatedDuration] = useState("");
  const [estimatedCost, setEstimatedCost] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [syncToCost, setSyncToCost] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function resetForm() {
    setEditingId(null);
    setSelectedDayId(days[0] ? String(days[0].id) : "");
    setCategory("sightseeing");
    setTitle("");
    setLocation("");
    setEstimatedDuration("");
    setEstimatedCost("");
    setDescription("");
    setNotes("");
    setSyncToCost(false);
    setError(null);
  }

  function startEdit(item: ItineraryItem) {
    setEditingId(item.id);
    setSelectedDayId(String(item.itineraryDayId));
    setCategory((item.category as ItineraryItemCategory) || "sightseeing");
    setTitle(item.title);
    setLocation(item.location ?? "");
    setEstimatedDuration(
      item.details?.kind === "activity"
        ? (item.details.estimatedDuration ?? "")
        : "",
    );
    setEstimatedCost(item.estimatedCost ?? "");
    setDescription(item.description ?? "");
    setNotes(item.notes ?? "");
    setSyncToCost(false);
    setError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError("Place / activity name is required.");
      return;
    }

    const details: ItineraryItemDetails = {
      kind: "activity",
      estimatedDuration: estimatedDuration.trim() || undefined,
    };

    try {
      const targetDayId = selectedDayId
        ? Number(selectedDayId)
        : await onEnsureDayOne();

      if (editingId !== null) {
        await onUpdateActivity({
          id: editingId,
          itineraryDayId: targetDayId,
          category,
          title: title.trim(),
          location: location.trim() || null,
          description: description.trim() || null,
          estimatedCost: estimatedCost.trim() || null,
          notes: notes.trim() || null,
          details,
        });
      } else {
        const mappedCostCat =
          category === "sightseeing"
            ? "sightseeing"
            : category === "activity"
              ? "activities"
              : category === "meal"
                ? "meals"
                : "miscellaneous";
        await onCreateActivity({
          itineraryDayId: targetDayId,
          category,
          title: title.trim(),
          location: location.trim() || null,
          description: description.trim() || null,
          estimatedCost: estimatedCost.trim() || null,
          currency,
          notes: notes.trim() || null,
          details,
          alsoAddCostItem:
            syncToCost && estimatedCost.trim() !== ""
              ? {
                  category: mappedCostCat,
                  description: `${title.trim()}${location.trim() ? ` (${location.trim()})` : ""}`,
                  quantity: "1",
                  unit: "activity",
                  unitCost: estimatedCost.trim(),
                }
              : undefined,
        });
      }
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save activity.");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">
          Activities &amp; Sightseeing
        </h2>
        <p className="text-xs text-gray-400">
          Manage sightseeing spots and experiences directly connected to their
          scheduled itinerary days.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-[#001233]/80 border border-white/10 rounded-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#FFD60A]">
            {editingId !== null
              ? "Edit Activity / Sightseeing"
              : "Add Sightseeing or Activity"}
          </h3>
          {editingId !== null && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-gray-400 hover:text-white inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs text-gray-300 mb-1">
              Place / Activity Name *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Dudhsagar Falls Jeep Safari"
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">Location</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Mollem, Goa"
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) =>
                setCategory(e.target.value as ItineraryItemCategory)
              }
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            >
              {ACTIVITY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c.replace("_", " ")}
                </option>
              ))}
            </select>
          </div>

          {days.length > 0 && (
            <div>
              <label className="block text-xs text-gray-300 mb-1">
                Scheduled Day
              </label>
              <select
                value={selectedDayId}
                onChange={(e) => setSelectedDayId(e.target.value)}
                className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
              >
                {days.map((d) => (
                  <option key={d.id} value={d.id}>
                    Day {d.dayNumber} — {d.title}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Estimated Duration
            </label>
            <input
              type="text"
              value={estimatedDuration}
              onChange={(e) => setEstimatedDuration(e.target.value)}
              placeholder="e.g. 3 hours"
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Estimated Cost ({currency})
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={estimatedCost}
              onChange={(e) => setEstimatedCost(e.target.value)}
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-[#FFD60A] font-semibold focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Entry ticket, permit note..."
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
        </div>

        <input
          type="text"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Activity description for the itinerary..."
          className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          {editingId === null ? (
            <label className="inline-flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
              <input
                type="checkbox"
                checked={syncToCost}
                onChange={(e) => setSyncToCost(e.target.checked)}
                className="accent-[#FFD60A]"
              />
              Copy initial estimate to Cost Breakdown (one-time copy; later edits won&apos;t overwrite Cost Breakdown)
            </label>
          ) : (
            <span />
          )}

          <button
            type="submit"
            disabled={isMutating}
            className="inline-flex items-center gap-1.5 bg-[#FFD60A] text-[#001233] font-bold text-xs px-5 py-2.5 rounded-xl hover:bg-[#e5c009] disabled:opacity-50"
          >
            {isMutating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            {editingId !== null ? "Update Activity" : "Add Activity"}
          </button>
        </div>

        {error && <p className="text-xs text-red-400">{error}</p>}
      </form>

      {activities.length === 0 ? (
        <div className="bg-[#001233]/50 border border-white/10 rounded-2xl p-8 text-center text-sm text-gray-400">
          <Compass className="w-8 h-8 mx-auto mb-2 text-gray-500" />
          No sightseeing or activity items added yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {activities.map(({ dayNumber, dayTitle, item }) => (
            <div
              key={item.id}
              className="bg-[#001233]/80 border border-white/10 rounded-2xl p-5 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#FFD60A]/15 text-[#FFD60A] font-semibold">
                    Day {dayNumber} ({dayTitle}) • {item.category}
                  </span>
                  <h4 className="text-base font-bold text-white mt-1.5">
                    {item.title}
                  </h4>
                  {item.location && (
                    <p className="text-xs text-gray-300">{item.location}</p>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => startEdit(item)}
                    className="p-1.5 rounded-lg bg-white/5 text-gray-300 hover:text-[#FFD60A]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => {
                      if (window.confirm(`Remove "${item.title}"?`)) {
                        void onDeleteItem(item.id);
                      }
                    }}
                    className="p-1.5 rounded-lg bg-red-500/10 text-red-300 hover:bg-red-500/20"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="text-xs text-gray-300 space-y-1 pt-1 border-t border-white/10">
                {item.description && <p>{item.description}</p>}
                {item.details?.kind === "activity" &&
                  item.details.estimatedDuration && (
                    <p>Duration: {item.details.estimatedDuration}</p>
                  )}
                {item.estimatedCost && (
                  <p className="text-[#FFD60A] font-semibold">
                    Est. Cost:{" "}
                    {formatCurrencyAmount(item.estimatedCost, item.currency)}
                  </p>
                )}
                {item.notes && (
                  <p className="text-gray-400">Notes: {item.notes}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
