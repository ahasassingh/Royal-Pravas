import { useState, type FormEvent } from "react";
import type { TripCostItem } from "../../../../db/schema";
import {
  TRIP_COST_CATEGORIES,
  formatCurrencyAmount,
  sumDecimalStrings,
  type TripCostCategory,
  type TripCostSummary,
} from "../../../../contracts/trip-planning";
import { Loader2, Pencil, Plus, Trash2, X } from "lucide-react";

const CATEGORY_LABELS: Record<TripCostCategory, string> = {
  accommodation: "Accommodation",
  transportation: "Transportation",
  activities: "Activities",
  sightseeing: "Sightseeing",
  meals: "Meals",
  guide: "Guide Charges",
  permits: "Permits",
  service_fee: "Service Fees",
  miscellaneous: "Miscellaneous",
};

interface CostBreakdownTabProps {
  tripPlanId: number;
  currency: string;
  costItems: TripCostItem[];
  costSummary: TripCostSummary;
  isMutating: boolean;
  onCreateCostItem: (input: {
    tripPlanId: number;
    category: TripCostCategory;
    description: string;
    quantity: string;
    unit: string;
    unitCost: string;
    currency: string;
    notes?: string | null;
  }) => Promise<void>;
  onUpdateCostItem: (input: {
    id: number;
    category: TripCostCategory;
    description: string;
    quantity: string;
    unit: string;
    unitCost: string;
    notes?: string | null;
  }) => Promise<void>;
  onDeleteCostItem: (id: number) => Promise<void>;
}

export function CostBreakdownTab({
  tripPlanId,
  currency,
  costItems,
  costSummary,
  isMutating,
  onCreateCostItem,
  onUpdateCostItem,
  onDeleteCostItem,
}: CostBreakdownTabProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [category, setCategory] = useState<TripCostCategory>("accommodation");
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState("unit");
  const [unitCost, setUnitCost] = useState("");
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const byCategoryMap = new Map(
    costSummary.byCategory.map((c) => [c.category, c.totalCost]),
  );
  const accommodationSubtotal = byCategoryMap.get("accommodation") ?? "0.00";
  const transportationSubtotal = byCategoryMap.get("transportation") ?? "0.00";
  const activitiesSightseeingSubtotal = sumDecimalStrings([
    byCategoryMap.get("activities") ?? "0.00",
    byCategoryMap.get("sightseeing") ?? "0.00",
  ]);
  const mealsMiscSubtotal = sumDecimalStrings([
    byCategoryMap.get("meals") ?? "0.00",
    byCategoryMap.get("guide") ?? "0.00",
    byCategoryMap.get("permits") ?? "0.00",
    byCategoryMap.get("miscellaneous") ?? "0.00",
  ]);
  const serviceFeeSubtotal = byCategoryMap.get("service_fee") ?? "0.00";

  function resetForm() {
    setEditingId(null);
    setCategory("accommodation");
    setDescription("");
    setQuantity("1");
    setUnit("unit");
    setUnitCost("");
    setNotes("");
    setFormError(null);
  }

  function startEdit(item: TripCostItem) {
    setEditingId(item.id);
    setCategory((item.category as TripCostCategory) || "miscellaneous");
    setDescription(item.description);
    setQuantity(item.quantity);
    setUnit(item.unit);
    setUnitCost(item.unitCost);
    setNotes(item.notes ?? "");
    setFormError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!description.trim()) {
      setFormError("Please enter a cost item description.");
      return;
    }
    if (!unitCost.trim()) {
      setFormError("Please enter a unit cost.");
      return;
    }

    try {
      if (editingId !== null) {
        await onUpdateCostItem({
          id: editingId,
          category,
          description: description.trim(),
          quantity: quantity.trim() || "1",
          unit: unit.trim() || "unit",
          unitCost: unitCost.trim(),
          notes: notes.trim() || null,
        });
      } else {
        await onCreateCostItem({
          tripPlanId,
          category,
          description: description.trim(),
          quantity: quantity.trim() || "1",
          unit: unit.trim() || "unit",
          unitCost: unitCost.trim(),
          currency,
          notes: notes.trim() || null,
        });
      }
      resetForm();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save cost item.",
      );
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">
          Itemised Cost Breakdown
        </h2>
        <p className="text-xs text-gray-400">
          All line totals and category subtotals are calculated authoritatively
          by the backend using exact decimal arithmetic.
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {[
          { label: "Accommodation Subtotal", value: accommodationSubtotal },
          { label: "Transportation Subtotal", value: transportationSubtotal },
          {
            label: "Activities & Sightseeing",
            value: activitiesSightseeingSubtotal,
          },
          {
            label: "Meals, Guide, Permits & Misc",
            value: mealsMiscSubtotal,
          },
          { label: "Service Fees", value: serviceFeeSubtotal },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-[#001233]/80 border border-white/10 rounded-2xl p-4"
          >
            <p className="text-xs text-gray-400">{card.label}</p>
            <p className="text-lg font-bold text-white mt-1">
              {formatCurrencyAmount(card.value, costSummary.currency)}
            </p>
          </div>
        ))}
        <div className="bg-[#FFD60A]/15 border border-[#FFD60A]/40 rounded-2xl p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#FFD60A]">
            Grand Total ({costSummary.itemCount} items)
          </p>
          <p className="text-2xl font-bold text-[#FFD60A] mt-1">
            {formatCurrencyAmount(costSummary.totalCost, costSummary.currency)}
          </p>
        </div>
      </div>

      {/* Add / Edit Cost Item Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-[#001233]/80 border border-white/10 rounded-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#FFD60A]">
            {editingId !== null ? "Edit Cost Item" : "Add Cost Item"}
          </h3>
          {editingId !== null && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-gray-400 hover:text-white inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" /> Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-1">
            <label className="block text-xs text-gray-300 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as TripCostCategory)}
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            >
              {TRIP_COST_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className="block text-xs text-gray-300 mb-1">
              Description *
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Taj Resort 4-Star (2 Deluxe Rooms)"
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#FFD60A]"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-300 mb-1">Quantity</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-300 mb-1">Unit</label>
            <input
              type="text"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="nights / days / pax"
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#FFD60A]"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Unit Cost ({currency}) *
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={unitCost}
              onChange={(e) => setUnitCost(e.target.value)}
              placeholder="0.00"
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes (vendor rate, tax inclusive, etc.)..."
            className="flex-1 bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#FFD60A]"
          />
          <button
            type="submit"
            disabled={isMutating}
            className="inline-flex items-center justify-center gap-1.5 bg-[#FFD60A] text-[#001233] font-bold text-xs px-5 py-2.5 rounded-xl hover:bg-[#e5c009] transition-colors disabled:opacity-50"
          >
            {isMutating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            {editingId !== null ? "Update Cost Item" : "Add Cost Item"}
          </button>
        </div>

        {formError && <p className="text-xs text-red-400">{formError}</p>}
      </form>

      {/* Itemised List */}
      {costItems.length === 0 ? (
        <div className="bg-[#001233]/50 border border-white/10 rounded-2xl p-8 text-center text-sm text-gray-400">
          No cost items added yet. Add accommodation, transportation, activity,
          or service fee items above to calculate the trip quotation.
        </div>
      ) : (
        <div className="bg-[#001233]/80 border border-white/10 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#041537] text-gray-300 border-b border-white/10">
                <tr>
                  <th className="py-3 px-4 font-semibold">Category</th>
                  <th className="py-3 px-4 font-semibold">Description</th>
                  <th className="py-3 px-4 font-semibold text-right">Qty</th>
                  <th className="py-3 px-4 font-semibold">Unit</th>
                  <th className="py-3 px-4 font-semibold text-right">
                    Unit Cost
                  </th>
                  <th className="py-3 px-4 font-semibold text-right">Total</th>
                  <th className="py-3 px-4 font-semibold text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {costItems.map((item) => (
                  <tr key={item.id} className="hover:bg-white/5">
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full bg-white/10 text-gray-200">
                        {CATEGORY_LABELS[
                          item.category as TripCostCategory
                        ] || item.category}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-white">
                      <p className="font-medium">{item.description}</p>
                      {item.notes && (
                        <p className="text-[11px] text-gray-400 mt-0.5">
                          {item.notes}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right text-gray-200">
                      {item.quantity}
                    </td>
                    <td className="py-3 px-4 text-gray-300">{item.unit}</td>
                    <td className="py-3 px-4 text-right text-gray-200">
                      {formatCurrencyAmount(item.unitCost, item.currency)}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-[#FFD60A]">
                      {formatCurrencyAmount(item.totalCost, item.currency)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={`Edit ${item.description}`}
                          onClick={() => startEdit(item)}
                          className="p-1.5 rounded-lg bg-white/5 text-gray-300 hover:text-[#FFD60A]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${item.description}`}
                          disabled={isMutating}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Delete cost item "${item.description}"?`,
                              )
                            ) {
                              void onDeleteCostItem(item.id);
                            }
                          }}
                          className="p-1.5 rounded-lg bg-red-500/10 text-red-300 hover:bg-red-500/20"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
