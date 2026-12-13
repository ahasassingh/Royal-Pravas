import { useState, type FormEvent } from "react";
import type { ItineraryItem, ItineraryItemDetails } from "../../../../db/schema";
import type { ItineraryDayWithItems } from "./ItineraryBuilderTab";
import { formatCurrencyAmount } from "../../../../contracts/trip-planning";
import { Car, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";

const TRANSPORT_TYPES = [
  "Private Cab",
  "Tempo Traveller",
  "Bus",
  "Train",
  "Flight",
  "Self Drive",
  "Ferry / Boat",
  "Other",
];

interface TransportationTabProps {
  currency: string;
  days: ItineraryDayWithItems[];
  isMutating: boolean;
  onEnsureDayOne: () => Promise<number>;
  onCreateTransport: (input: {
    itineraryDayId: number;
    title: string;
    location: string;
    startTime?: string | null;
    estimatedCost?: string | null;
    currency: string;
    notes?: string | null;
    details: ItineraryItemDetails;
    alsoAddCostItem?: {
      description: string;
      quantity: string;
      unit: string;
      unitCost: string;
    };
  }) => Promise<void>;
  onUpdateTransport: (input: {
    id: number;
    itineraryDayId: number;
    title: string;
    location: string;
    startTime?: string | null;
    estimatedCost?: string | null;
    notes?: string | null;
    details: ItineraryItemDetails;
  }) => Promise<void>;
  onDeleteItem: (id: number) => Promise<void>;
}

export function TransportationTab({
  currency,
  days,
  isMutating,
  onEnsureDayOne,
  onCreateTransport,
  onUpdateTransport,
  onDeleteItem,
}: TransportationTabProps) {
  const arrangements: Array<{ dayNumber: number; item: ItineraryItem }> = [];
  for (const d of days) {
    for (const item of d.items) {
      if (item.category === "transportation") {
        arrangements.push({ dayNumber: d.dayNumber, item });
      }
    }
  }

  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedDayId, setSelectedDayId] = useState<string>(
    days[0] ? String(days[0].id) : "",
  );
  const [transportType, setTransportType] = useState("Private Cab");
  const [vehicleName, setVehicleName] = useState("");
  const [pickupLocation, setPickupLocation] = useState("");
  const [dropLocation, setDropLocation] = useState("");
  const [travelDate, setTravelDate] = useState("");
  const [pickupTime, setPickupTime] = useState("");
  const [vehicleCount, setVehicleCount] = useState("1");
  const [estimatedDistanceKm, setEstimatedDistanceKm] = useState("");
  const [estimatedCost, setEstimatedCost] = useState("");
  const [notes, setNotes] = useState("");
  const [syncToCost, setSyncToCost] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function resetForm() {
    setEditingId(null);
    setSelectedDayId(days[0] ? String(days[0].id) : "");
    setTransportType("Private Cab");
    setVehicleName("");
    setPickupLocation("");
    setDropLocation("");
    setTravelDate("");
    setPickupTime("");
    setVehicleCount("1");
    setEstimatedDistanceKm("");
    setEstimatedCost("");
    setNotes("");
    setSyncToCost(true);
    setError(null);
  }

  function startEdit(item: ItineraryItem) {
    const d =
      item.details?.kind === "transportation" ? item.details : undefined;
    setEditingId(item.id);
    setSelectedDayId(String(item.itineraryDayId));
    setTransportType(d?.transportType ?? "Private Cab");
    setVehicleName(d?.vehicleName ?? item.title);
    setPickupLocation(d?.pickupLocation ?? "");
    setDropLocation(d?.dropLocation ?? "");
    setTravelDate(d?.travelDate ?? "");
    setPickupTime(d?.pickupTime ?? item.startTime ?? "");
    setVehicleCount(d?.vehicleCount != null ? String(d.vehicleCount) : "1");
    setEstimatedDistanceKm(
      d?.estimatedDistanceKm != null ? String(d.estimatedDistanceKm) : "",
    );
    setEstimatedCost(item.estimatedCost ?? "");
    setNotes(item.notes ?? "");
    setSyncToCost(false);
    setError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!vehicleName.trim()) {
      setError("Vehicle name / transport label is required.");
      return;
    }
    if (!pickupLocation.trim() || !dropLocation.trim()) {
      setError("Both pickup and drop locations are required.");
      return;
    }

    const parsedCount = Math.max(1, Number(vehicleCount) || 1);
    const parsedDistance =
      estimatedDistanceKm.trim() !== ""
        ? Number(estimatedDistanceKm)
        : undefined;

    const details: ItineraryItemDetails = {
      kind: "transportation",
      transportType,
      vehicleName: vehicleName.trim(),
      pickupLocation: pickupLocation.trim(),
      dropLocation: dropLocation.trim(),
      travelDate: travelDate || undefined,
      pickupTime: pickupTime.trim() || undefined,
      vehicleCount: parsedCount,
      estimatedDistanceKm:
        parsedDistance !== undefined && Number.isFinite(parsedDistance)
          ? parsedDistance
          : undefined,
    };

    const routeLabel = `${pickupLocation.trim()} → ${dropLocation.trim()}`;

    try {
      const targetDayId = selectedDayId
        ? Number(selectedDayId)
        : await onEnsureDayOne();

      if (editingId !== null) {
        await onUpdateTransport({
          id: editingId,
          itineraryDayId: targetDayId,
          title: vehicleName.trim(),
          location: routeLabel,
          startTime: pickupTime.trim() || null,
          estimatedCost: estimatedCost.trim() || null,
          notes: notes.trim() || null,
          details,
        });
      } else {
        await onCreateTransport({
          itineraryDayId: targetDayId,
          title: vehicleName.trim(),
          location: routeLabel,
          startTime: pickupTime.trim() || null,
          estimatedCost: estimatedCost.trim() || null,
          currency,
          notes: notes.trim() || null,
          details,
          alsoAddCostItem:
            syncToCost && estimatedCost.trim() !== ""
              ? {
                  description: `${transportType}: ${vehicleName.trim()} (${routeLabel})`,
                  quantity: String(parsedCount),
                  unit: parsedCount === 1 ? "vehicle" : "vehicles",
                  unitCost: estimatedCost.trim(),
                }
              : undefined,
        });
      }
      resetForm();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save transportation.",
      );
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">
          Transportation Arrangements
        </h2>
        <p className="text-xs text-gray-400">
          Add cab transfers, tempo travellers, flights, or trains tied to
          itinerary days.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-[#001233]/80 border border-white/10 rounded-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#FFD60A]">
            {editingId !== null
              ? "Edit Transportation"
              : "Add Transportation Arrangement"}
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
          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Transportation Type
            </label>
            <select
              value={transportType}
              onChange={(e) => setTransportType(e.target.value)}
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            >
              {TRANSPORT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Vehicle Name / Type *
            </label>
            <input
              type="text"
              value={vehicleName}
              onChange={(e) => setVehicleName(e.target.value)}
              placeholder="e.g. Innova Crysta AC / IndiGo 6E"
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Pickup Location *
            </label>
            <input
              type="text"
              value={pickupLocation}
              onChange={(e) => setPickupLocation(e.target.value)}
              placeholder="e.g. Pune Airport"
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Drop Location *
            </label>
            <input
              type="text"
              value={dropLocation}
              onChange={(e) => setDropLocation(e.target.value)}
              placeholder="e.g. North Goa Resort"
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>

          <div>
            <label className="block text-xs text-gray-300 mb-1">Date</label>
            <input
              type="date"
              value={travelDate}
              onChange={(e) => setTravelDate(e.target.value)}
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Pickup Time
            </label>
            <input
              type="text"
              value={pickupTime}
              onChange={(e) => setPickupTime(e.target.value)}
              placeholder="e.g. 07:30 AM"
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Number of Vehicles
            </label>
            <input
              type="number"
              min={1}
              value={vehicleCount}
              onChange={(e) => setVehicleCount(e.target.value)}
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Est. Distance (km, optional)
            </label>
            <input
              type="number"
              min={0}
              value={estimatedDistanceKm}
              onChange={(e) => setEstimatedDistanceKm(e.target.value)}
              placeholder="e.g. 450"
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
              Estimated Cost per Vehicle ({currency})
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
              placeholder="Toll/parking included, luggage carrier, etc."
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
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
            {editingId !== null ? "Update Transport" : "Add Transport"}
          </button>
        </div>

        {error && <p className="text-xs text-red-400">{error}</p>}
      </form>

      {arrangements.length === 0 ? (
        <div className="bg-[#001233]/50 border border-white/10 rounded-2xl p-8 text-center text-sm text-gray-400">
          <Car className="w-8 h-8 mx-auto mb-2 text-gray-500" />
          No transportation arrangements added yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {arrangements.map(({ dayNumber, item }) => {
            const d =
              item.details?.kind === "transportation"
                ? item.details
                : undefined;
            return (
              <div
                key={item.id}
                className="bg-[#001233]/80 border border-white/10 rounded-2xl p-5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#FFD60A]/15 text-[#FFD60A] font-semibold">
                      Day {dayNumber} • {d?.transportType || "Transport"}
                    </span>
                    <h4 className="text-base font-bold text-white mt-1.5">
                      {item.title}
                    </h4>
                    <p className="text-xs text-gray-300">{item.location}</p>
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
                  <p>
                    {d?.travelDate ? `${d.travelDate} • ` : ""}
                    {d?.pickupTime ? `Pickup: ${d.pickupTime} • ` : ""}
                    Vehicles: {d?.vehicleCount ?? 1}
                    {d?.estimatedDistanceKm != null
                      ? ` • ~${d.estimatedDistanceKm} km`
                      : ""}
                  </p>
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
            );
          })}
        </div>
      )}
    </div>
  );
}
