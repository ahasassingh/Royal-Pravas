import { useState, type FormEvent } from "react";
import type {
  AiItineraryDraftDay,
  AiItineraryDraftPayload,
  ItineraryDay,
  ItineraryItem,
  Lead,
  TripPlanAiDraft,
} from "../../../../db/schema";
import {
  ITINERARY_ITEM_CATEGORIES,
  formatCurrencyAmount,
  type ItineraryItemCategory,
} from "../../../../contracts/trip-planning";
import { AiItineraryGeneratorPanel } from "./AiItineraryGeneratorPanel";
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  Clock,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

export type ItineraryDayWithItems = ItineraryDay & { items: ItineraryItem[] };

const CATEGORY_LABELS: Record<ItineraryItemCategory, string> = {
  sightseeing: "Sightseeing",
  activity: "Activity",
  transportation: "Transportation",
  accommodation: "Accommodation",
  meal: "Meal",
  free_time: "Free Time",
  other: "Other",
};

interface ItineraryBuilderTabProps {
  tripPlanId: number;
  currency: string;
  lead: Lead;
  days: ItineraryDayWithItems[];
  aiDraft: TripPlanAiDraft | null;
  isMutating: boolean;
  isGeneratingAi: boolean;
  isRegeneratingAiDay: boolean;
  isApplyingAiDraft: boolean;
  isUpdatingAiDraft: boolean;
  onGenerateAiDraft: (input: {
    tripPlanId: number;
    targetDays?: number;
    additionalInstructions?: string;
  }) => Promise<unknown>;
  onRegenerateAiDay: (input: {
    tripPlanId: number;
    dayNumber: number;
    additionalInstructions?: string;
  }) => Promise<{ model: string; proposedDay: AiItineraryDraftDay }>;
  onUpdateAiDraft: (payload: AiItineraryDraftPayload) => Promise<unknown>;
  onDiscardAiDraft: () => Promise<unknown>;
  onApplyAiDraft: (input: {
    replaceExisting: boolean;
    updateTitle: boolean;
  }) => Promise<unknown>;
  onAddEstimateToCostBreakdown: (item: ItineraryItem) => Promise<unknown>;
  onCreateDay: (input: {
    tripPlanId: number;
    title: string;
    date?: string | null;
    summary?: string | null;
    notes?: string | null;
  }) => Promise<unknown>;
  onUpdateDay: (input: {
    id: number;
    title: string;
    date?: string | null;
    summary?: string | null;
    notes?: string | null;
  }) => Promise<unknown>;
  onDeleteDay: (id: number) => Promise<unknown>;
  onReorderDays: (dayIds: number[]) => Promise<unknown>;
  onCreateItem: (input: {
    itineraryDayId: number;
    category: ItineraryItemCategory;
    title: string;
    description?: string | null;
    location?: string | null;
    startTime?: string | null;
    endTime?: string | null;
    estimatedCost?: string | null;
    currency: string;
    notes?: string | null;
  }) => Promise<unknown>;
  onUpdateItem: (input: {
    id: number;
    category?: ItineraryItemCategory;
    title?: string;
    description?: string | null;
    location?: string | null;
    startTime?: string | null;
    endTime?: string | null;
    estimatedCost?: string | null;
    notes?: string | null;
  }) => Promise<unknown>;
  onDeleteItem: (id: number) => Promise<unknown>;
  onReorderItems: (itineraryDayId: number, itemIds: number[]) => Promise<unknown>;
}

export function ItineraryBuilderTab({
  tripPlanId,
  currency,
  lead,
  days,
  aiDraft,
  isMutating,
  isGeneratingAi,
  isRegeneratingAiDay,
  isApplyingAiDraft,
  isUpdatingAiDraft,
  onGenerateAiDraft,
  onRegenerateAiDay,
  onUpdateAiDraft,
  onDiscardAiDraft,
  onApplyAiDraft,
  onAddEstimateToCostBreakdown,
  onCreateDay,
  onUpdateDay,
  onDeleteDay,
  onReorderDays,
  onCreateItem,
  onUpdateItem,
  onDeleteItem,
  onReorderItems,
}: ItineraryBuilderTabProps) {
  // Day form state
  const [showAiPanel, setShowAiPanel] = useState(Boolean(aiDraft));
  const [editingDayId, setEditingDayId] = useState<number | null>(null);
  const [dayTitle, setDayTitle] = useState("");
  const [dayDate, setDayDate] = useState("");
  const [daySummary, setDaySummary] = useState("");
  const [dayNotes, setDayNotes] = useState("");
  const [dayError, setDayError] = useState<string | null>(null);

  // Item form state (keyed to active day)
  const [activeDayForItem, setActiveDayForItem] = useState<number | null>(null);
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [itemCategory, setItemCategory] =
    useState<ItineraryItemCategory>("sightseeing");
  const [itemTitle, setItemTitle] = useState("");
  const [itemLocation, setItemLocation] = useState("");
  const [itemStartTime, setItemStartTime] = useState("");
  const [itemEndTime, setItemEndTime] = useState("");
  const [itemEstimatedCost, setItemEstimatedCost] = useState("");
  const [itemDescription, setItemDescription] = useState("");
  const [itemNotes, setItemNotes] = useState("");
  const [itemError, setItemError] = useState<string | null>(null);

  function resetDayForm() {
    setEditingDayId(null);
    setDayTitle("");
    setDayDate("");
    setDaySummary("");
    setDayNotes("");
    setDayError(null);
  }

  function startEditDay(day: ItineraryDay) {
    setEditingDayId(day.id);
    setDayTitle(day.title);
    setDayDate(day.date ?? "");
    setDaySummary(day.summary ?? "");
    setDayNotes(day.notes ?? "");
    setDayError(null);
  }

  async function handleDaySubmit(e: FormEvent) {
    e.preventDefault();
    setDayError(null);
    if (!dayTitle.trim()) {
      setDayError("Day title is required.");
      return;
    }
    try {
      if (editingDayId !== null) {
        await onUpdateDay({
          id: editingDayId,
          title: dayTitle.trim(),
          date: dayDate || null,
          summary: daySummary.trim() || null,
          notes: dayNotes.trim() || null,
        });
      } else {
        await onCreateDay({
          tripPlanId,
          title: dayTitle.trim(),
          date: dayDate || null,
          summary: daySummary.trim() || null,
          notes: dayNotes.trim() || null,
        });
      }
      resetDayForm();
    } catch (err) {
      setDayError(err instanceof Error ? err.message : "Failed to save day.");
    }
  }

  function resetItemForm() {
    setActiveDayForItem(null);
    setEditingItemId(null);
    setItemCategory("sightseeing");
    setItemTitle("");
    setItemLocation("");
    setItemStartTime("");
    setItemEndTime("");
    setItemEstimatedCost("");
    setItemDescription("");
    setItemNotes("");
    setItemError(null);
  }

  function openNewItem(dayId: number) {
    resetItemForm();
    setActiveDayForItem(dayId);
  }

  function openEditItem(item: ItineraryItem) {
    setActiveDayForItem(item.itineraryDayId);
    setEditingItemId(item.id);
    setItemCategory((item.category as ItineraryItemCategory) || "sightseeing");
    setItemTitle(item.title);
    setItemLocation(item.location ?? "");
    setItemStartTime(item.startTime ?? "");
    setItemEndTime(item.endTime ?? "");
    setItemEstimatedCost(item.estimatedCost ?? "");
    setItemDescription(item.description ?? "");
    setItemNotes(item.notes ?? "");
    setItemError(null);
  }

  async function handleItemSubmit(e: FormEvent) {
    e.preventDefault();
    setItemError(null);
    if (!itemTitle.trim() || activeDayForItem === null) {
      setItemError("Activity title is required.");
      return;
    }
    try {
      if (editingItemId !== null) {
        await onUpdateItem({
          id: editingItemId,
          category: itemCategory,
          title: itemTitle.trim(),
          location: itemLocation.trim() || null,
          startTime: itemStartTime.trim() || null,
          endTime: itemEndTime.trim() || null,
          estimatedCost: itemEstimatedCost.trim() || null,
          description: itemDescription.trim() || null,
          notes: itemNotes.trim() || null,
        });
      } else {
        await onCreateItem({
          itineraryDayId: activeDayForItem,
          category: itemCategory,
          title: itemTitle.trim(),
          location: itemLocation.trim() || null,
          startTime: itemStartTime.trim() || null,
          endTime: itemEndTime.trim() || null,
          estimatedCost: itemEstimatedCost.trim() || null,
          currency,
          description: itemDescription.trim() || null,
          notes: itemNotes.trim() || null,
        });
      }
      resetItemForm();
    } catch (err) {
      setItemError(err instanceof Error ? err.message : "Failed to save item.");
    }
  }

  async function moveDay(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= days.length) return;
    const ids = days.map((d) => d.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved!);
    await onReorderDays(ids);
  }

  async function moveItem(
    day: ItineraryDayWithItems,
    index: number,
    direction: -1 | 1,
  ) {
    const target = index + direction;
    if (target < 0 || target >= day.items.length) return;
    const ids = day.items.map((i) => i.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved!);
    await onReorderItems(day.id, ids);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">
            Day-Wise Itinerary Builder
          </h2>
          <p className="text-xs text-gray-400">
            Build, reorder, and refine each day of the trip itinerary. All edits
            save directly to PostgreSQL.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAiPanel((prev) => !prev)}
          className="inline-flex items-center gap-2 bg-[#FFD60A] text-[#001233] font-bold text-xs px-4 py-2.5 rounded-xl hover:bg-[#e5c009] transition-colors shrink-0"
        >
          <Sparkles className="w-4 h-4" />
          {aiDraft ? "Review AI Draft" : "Generate with AI"}
        </button>
      </div>

      {showAiPanel && (
        <AiItineraryGeneratorPanel
          tripPlanId={tripPlanId}
          currency={currency}
          lead={lead}
          existingDaysCount={days.length}
          aiDraft={aiDraft}
          isGenerating={isGeneratingAi}
          isRegeneratingDay={isRegeneratingAiDay}
          isApplying={isApplyingAiDraft}
          isUpdatingDraft={isUpdatingAiDraft}
          onGenerateFull={onGenerateAiDraft}
          onRegenerateDay={onRegenerateAiDay}
          onUpdateDraft={onUpdateAiDraft}
          onDiscardDraft={onDiscardAiDraft}
          onApplyDraft={onApplyAiDraft}
          onClose={() => setShowAiPanel(false)}
        />
      )}

      {/* Add / Edit Day Form */}
      <form
        onSubmit={handleDaySubmit}
        className="bg-[#001233]/80 border border-white/10 rounded-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#FFD60A]">
            {editingDayId !== null
              ? "Edit Itinerary Day"
              : `Add Day ${days.length + 1}`}
          </h3>
          {editingDayId !== null && (
            <button
              type="button"
              onClick={resetDayForm}
              className="text-xs text-gray-400 hover:text-white inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs text-gray-300 mb-1">
              Day Title *
            </label>
            <input
              type="text"
              value={dayTitle}
              onChange={(e) => setDayTitle(e.target.value)}
              placeholder="e.g. Arrival in Manali & Local Sightseeing"
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Date (Optional)
            </label>
            <input
              type="date"
              value={dayDate}
              onChange={(e) => setDayDate(e.target.value)}
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={daySummary}
            onChange={(e) => setDaySummary(e.target.value)}
            placeholder="Day summary (optional)..."
            className="w-full bg-[#041537] border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#FFD60A]"
          />
          <input
            type="text"
            value={dayNotes}
            onChange={(e) => setDayNotes(e.target.value)}
            placeholder="Internal day notes (optional)..."
            className="w-full bg-[#041537] border border-white/15 rounded-xl px-3.5 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#FFD60A]"
          />
        </div>

        <div className="flex items-center justify-between">
          {dayError ? (
            <p className="text-xs text-red-400">{dayError}</p>
          ) : (
            <span />
          )}
          <button
            type="submit"
            disabled={isMutating}
            className="inline-flex items-center gap-1.5 bg-[#FFD60A] text-[#001233] font-bold text-xs px-4 py-2 rounded-xl hover:bg-[#e5c009] transition-colors disabled:opacity-50"
          >
            {isMutating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            {editingDayId !== null ? "Update Day" : "Add Day"}
          </button>
        </div>
      </form>

      {/* Day Cards */}
      {days.length === 0 ? (
        <div className="bg-[#001233]/50 border border-white/10 rounded-2xl p-8 text-center text-sm text-gray-400">
          No itinerary days added yet. Add Day 1 above to begin structuring the
          trip.
        </div>
      ) : (
        <div className="space-y-4">
          {days.map((day, dayIdx) => (
            <div
              key={day.id}
              className="bg-[#001233]/80 border border-white/10 rounded-2xl p-5 space-y-4"
            >
              {/* Day Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FFD60A]/15 text-[#FFD60A] text-xs font-bold">
                      Day {day.dayNumber}
                    </span>
                    <h3 className="text-base font-bold text-white">
                      {day.title}
                    </h3>
                    {day.date && (
                      <span className="inline-flex items-center gap-1 text-xs text-gray-400">
                        <Calendar className="w-3 h-3" /> {day.date}
                      </span>
                    )}
                  </div>
                  {day.summary && (
                    <p className="text-xs text-gray-300 mt-1">{day.summary}</p>
                  )}
                  {day.notes && (
                    <p className="text-[11px] text-amber-300/80 mt-0.5">
                      Note: {day.notes}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label={`Move Day ${day.dayNumber} up`}
                    disabled={isMutating || dayIdx === 0}
                    onClick={() => void moveDay(dayIdx, -1)}
                    className="p-1.5 rounded-lg bg-white/5 text-gray-300 hover:text-white disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move Day ${day.dayNumber} down`}
                    disabled={isMutating || dayIdx === days.length - 1}
                    onClick={() => void moveDay(dayIdx, 1)}
                    className="p-1.5 rounded-lg bg-white/5 text-gray-300 hover:text-white disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => startEditDay(day)}
                    className="p-1.5 rounded-lg bg-white/5 text-gray-300 hover:text-[#FFD60A]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isMutating}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Delete Day ${day.dayNumber} ("${day.title}") and all its activities?`,
                        )
                      ) {
                        void onDeleteDay(day.id);
                      }
                    }}
                    className="p-1.5 rounded-lg bg-red-500/10 text-red-300 hover:bg-red-500/20"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openNewItem(day.id)}
                    className="inline-flex items-center gap-1 text-xs bg-[#FFD60A]/15 text-[#FFD60A] border border-[#FFD60A]/30 px-2.5 py-1 rounded-lg hover:bg-[#FFD60A]/25"
                  >
                    <Plus className="w-3 h-3" /> Add Activity
                  </button>
                </div>
              </div>

              {/* Items List */}
              {day.items.length === 0 ? (
                <p className="text-xs text-gray-400 italic">
                  No activities scheduled for Day {day.dayNumber} yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {day.items.map((item, itemIdx) => (
                    <div
                      key={item.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#041537] border border-white/10 rounded-xl p-3.5"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-white/10 text-[#FFD60A] font-medium">
                            {CATEGORY_LABELS[
                              item.category as ItineraryItemCategory
                            ] || item.category}
                          </span>
                          <span className="text-sm font-semibold text-white">
                            {item.title}
                          </span>
                          {(item.startTime || item.endTime) && (
                            <span className="inline-flex items-center gap-1 text-xs text-gray-400">
                              <Clock className="w-3 h-3" />
                              {item.startTime || "TBD"}
                              {item.endTime ? ` – ${item.endTime}` : ""}
                            </span>
                          )}
                          {item.location && (
                            <span className="inline-flex items-center gap-1 text-xs text-gray-400">
                              <MapPin className="w-3 h-3 text-[#FFD60A]" />
                              {item.location}
                            </span>
                          )}
                          {item.estimatedCost && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                              {formatCurrencyAmount(
                                item.estimatedCost,
                                item.currency,
                              )}
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() =>
                                  void onAddEstimateToCostBreakdown(item)
                                }
                                title="Explicitly copy this estimated cost into Cost Breakdown"
                                className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 hover:bg-emerald-500/25"
                              >
                                + Cost Breakdown
                              </button>
                            </span>
                          )}
                        </div>
                        {item.description && (
                          <p className="text-xs text-gray-300">
                            {item.description}
                          </p>
                        )}
                        {item.notes && (
                          <p className="text-[11px] text-gray-400">
                            Notes: {item.notes}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={isMutating || itemIdx === 0}
                          onClick={() => void moveItem(day, itemIdx, -1)}
                          className="p-1.5 rounded-lg bg-white/5 text-gray-300 hover:text-white disabled:opacity-30"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={
                            isMutating || itemIdx === day.items.length - 1
                          }
                          onClick={() => void moveItem(day, itemIdx, 1)}
                          className="p-1.5 rounded-lg bg-white/5 text-gray-300 hover:text-white disabled:opacity-30"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditItem(item)}
                          className="p-1.5 rounded-lg bg-white/5 text-gray-300 hover:text-[#FFD60A]"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => {
                            if (
                              window.confirm(`Delete item "${item.title}"?`)
                            ) {
                              void onDeleteItem(item.id);
                            }
                          }}
                          className="p-1.5 rounded-lg bg-red-500/10 text-red-300 hover:bg-red-500/20"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Inline Add/Edit Item Form for this day */}
              {activeDayForItem === day.id && (
                <form
                  onSubmit={handleItemSubmit}
                  className="bg-[#041537] border border-[#FFD60A]/30 rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-[#FFD60A]">
                      {editingItemId !== null
                        ? "Edit Itinerary Activity"
                        : `Add Activity to Day ${day.dayNumber}`}
                    </h4>
                    <button
                      type="button"
                      onClick={resetItemForm}
                      className="text-xs text-gray-400 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] text-gray-300 mb-1">
                        Category
                      </label>
                      <select
                        value={itemCategory}
                        onChange={(e) =>
                          setItemCategory(
                            e.target.value as ItineraryItemCategory,
                          )
                        }
                        className="w-full bg-[#001233] border border-white/15 rounded-lg px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
                      >
                        {ITINERARY_ITEM_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {CATEGORY_LABELS[c]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] text-gray-300 mb-1">
                        Title *
                      </label>
                      <input
                        type="text"
                        value={itemTitle}
                        onChange={(e) => setItemTitle(e.target.value)}
                        placeholder="e.g. Hadimba Temple & Mall Road Walk"
                        className="w-full bg-[#001233] border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <input
                      type="text"
                      value={itemLocation}
                      onChange={(e) => setItemLocation(e.target.value)}
                      placeholder="Location"
                      className="bg-[#001233] border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
                    />
                    <input
                      type="text"
                      value={itemStartTime}
                      onChange={(e) => setItemStartTime(e.target.value)}
                      placeholder="Start time (e.g. 09:30 AM)"
                      className="bg-[#001233] border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
                    />
                    <input
                      type="text"
                      value={itemEndTime}
                      onChange={(e) => setItemEndTime(e.target.value)}
                      placeholder="End time (e.g. 12:30 PM)"
                      className="bg-[#001233] border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
                    />
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={itemEstimatedCost}
                      onChange={(e) => setItemEstimatedCost(e.target.value)}
                      placeholder={`Est. cost (${currency})`}
                      className="bg-[#001233] border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={itemDescription}
                      onChange={(e) => setItemDescription(e.target.value)}
                      placeholder="Description..."
                      className="bg-[#001233] border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
                    />
                    <input
                      type="text"
                      value={itemNotes}
                      onChange={(e) => setItemNotes(e.target.value)}
                      placeholder="Internal notes..."
                      className="bg-[#001233] border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
                    />
                  </div>

                  <div className="flex items-center justify-between">
                    {itemError ? (
                      <p className="text-xs text-red-400">{itemError}</p>
                    ) : (
                      <span />
                    )}
                    <button
                      type="submit"
                      disabled={isMutating}
                      className="bg-[#FFD60A] text-[#001233] font-bold text-xs px-4 py-2 rounded-lg hover:bg-[#e5c009] disabled:opacity-50"
                    >
                      {editingItemId !== null ? "Update Activity" : "Save Activity"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
