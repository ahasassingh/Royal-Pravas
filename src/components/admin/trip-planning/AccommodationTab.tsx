import { useState, type FormEvent } from "react";
import type { ItineraryItem, ItineraryItemDetails } from "../../../../db/schema";
import type { ItineraryDayWithItems } from "./ItineraryBuilderTab";
import {
  computeLineTotalDecimal,
  formatCurrencyAmount,
} from "../../../../contracts/trip-planning";
import { Hotel, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";

const ACCOMMODATION_TYPES = [
  "Budget Hotel",
  "3-Star Hotel",
  "4-Star Hotel",
  "5-Star / Luxury Resort",
  "Homestay",
  "Villa / Private Property",
  "Houseboat / Camp",
  "Other",
];

interface AccommodationTabProps {
  tripPlanId: number;
  currency: string;
  days: ItineraryDayWithItems[];
  isMutating: boolean;
  onEnsureDayOne: () => Promise<number>;
  onCreateAccommodation: (input: {
    itineraryDayId: number;
    title: string;
    location: string;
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
  onUpdateAccommodation: (input: {
    id: number;
    itineraryDayId: number;
    title: string;
    location: string;
    estimatedCost?: string | null;
    notes?: string | null;
    details: ItineraryItemDetails;
  }) => Promise<void>;
  onDeleteItem: (id: number) => Promise<void>;
}

export function AccommodationTab({
  currency,
  days,
  isMutating,
  onEnsureDayOne,
  onCreateAccommodation,
  onUpdateAccommodation,
  onDeleteItem,
}: AccommodationTabProps) {
  const stays: Array<{ dayNumber: number; item: ItineraryItem }> = [];
  for (const d of days) {
    for (const item of d.items) {
      if (item.category === "accommodation") {
        stays.push({ dayNumber: d.dayNumber, item });
      }
    }
  }

  const [editingId, setEditingId] = useState<number | null>(null);
  const [selectedDayId, setSelectedDayId] = useState<string>(
    days[0] ? String(days[0].id) : "",
  );
  const [hotelName, setHotelName] = useState("");
  const [location, setLocation] = useState("");
  const [accommodationType, setAccommodationType] = useState("4-Star Hotel");
  const [checkInDate, setCheckInDate] = useState("");
  const [checkOutDate, setCheckOutDate] = useState("");
  const [roomType, setRoomType] = useState("");
  const [rooms, setRooms] = useState("1");
  const [guests, setGuests] = useState("2");
  const [nights, setNights] = useState("1");
  const [costPerRoomNight, setCostPerRoomNight] = useState("");
  const [totalEstimatedCost, setTotalEstimatedCost] = useState("");
  const [notes, setNotes] = useState("");
  const [syncToCost, setSyncToCost] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function recomputeEstimate(rStr: string, nStr: string, rateStr: string) {
    const r = Number(rStr);
    const n = Number(nStr);
    if (
      Number.isInteger(r) &&
      r > 0 &&
      Number.isInteger(n) &&
      n > 0 &&
      rateStr.trim() !== ""
    ) {
      try {
        const roomNights = String(r * n);
        setTotalEstimatedCost(computeLineTotalDecimal(roomNights, rateStr));
      } catch {
        // Wait for valid rate
      }
    }
  }

  function resetForm() {
    setEditingId(null);
    setSelectedDayId(days[0] ? String(days[0].id) : "");
    setHotelName("");
    setLocation("");
    setAccommodationType("4-Star Hotel");
    setCheckInDate("");
    setCheckOutDate("");
    setRoomType("");
    setRooms("1");
    setGuests("2");
    setNights("1");
    setCostPerRoomNight("");
    setTotalEstimatedCost("");
    setNotes("");
    setSyncToCost(true);
    setError(null);
  }

  function startEdit(item: ItineraryItem) {
    const d =
      item.details?.kind === "accommodation" ? item.details : undefined;
    setEditingId(item.id);
    setSelectedDayId(String(item.itineraryDayId));
    setHotelName(item.title);
    setLocation(item.location ?? "");
    setAccommodationType(d?.accommodationType ?? "4-Star Hotel");
    setCheckInDate(d?.checkInDate ?? "");
    setCheckOutDate(d?.checkOutDate ?? "");
    setRoomType(d?.roomType ?? "");
    setRooms(d?.rooms != null ? String(d.rooms) : "1");
    setGuests(d?.guests != null ? String(d.guests) : "2");
    setNights(d?.nights != null ? String(d.nights) : "1");
    setCostPerRoomNight(d?.costPerRoomNight ?? "");
    setTotalEstimatedCost(item.estimatedCost ?? "");
    setNotes(item.notes ?? "");
    setSyncToCost(false);
    setError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!hotelName.trim()) {
      setError("Hotel / property name is required.");
      return;
    }
    if (!location.trim()) {
      setError("Location is required.");
      return;
    }
    if (checkInDate && checkOutDate && checkOutDate < checkInDate) {
      setError("Check-out date cannot be before check-in date.");
      return;
    }

    const parsedRooms = Math.max(1, Number(rooms) || 1);
    const parsedGuests = Math.max(1, Number(guests) || 1);
    const parsedNights = Math.max(1, Number(nights) || 1);

    const details: ItineraryItemDetails = {
      kind: "accommodation",
      accommodationType,
      checkInDate: checkInDate || undefined,
      checkOutDate: checkOutDate || undefined,
      roomType: roomType.trim() || undefined,
      rooms: parsedRooms,
      guests: parsedGuests,
      nights: parsedNights,
      costPerRoomNight: costPerRoomNight.trim() || undefined,
    };

    try {
      const targetDayId = selectedDayId
        ? Number(selectedDayId)
        : await onEnsureDayOne();

      if (editingId !== null) {
        await onUpdateAccommodation({
          id: editingId,
          itineraryDayId: targetDayId,
          title: hotelName.trim(),
          location: location.trim(),
          estimatedCost: totalEstimatedCost.trim() || null,
          notes: notes.trim() || null,
          details,
        });
      } else {
        const canSyncCost =
          syncToCost &&
          (costPerRoomNight.trim() !== "" || totalEstimatedCost.trim() !== "");
        await onCreateAccommodation({
          itineraryDayId: targetDayId,
          title: hotelName.trim(),
          location: location.trim(),
          estimatedCost: totalEstimatedCost.trim() || null,
          currency,
          notes: notes.trim() || null,
          details,
          alsoAddCostItem: canSyncCost
            ? costPerRoomNight.trim() !== ""
              ? {
                  description: `${hotelName.trim()} (${roomType.trim() || accommodationType})`,
                  quantity: String(parsedRooms * parsedNights),
                  unit: "room-nights",
                  unitCost: costPerRoomNight.trim(),
                }
              : {
                  description: `${hotelName.trim()} (${roomType.trim() || accommodationType})`,
                  quantity: "1",
                  unit: "stay",
                  unitCost: totalEstimatedCost.trim(),
                }
            : undefined,
        });
      }
      resetForm();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save accommodation.",
      );
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">
          Accommodation Arrangements
        </h2>
        <p className="text-xs text-gray-400">
          Manage hotel stays directly within itinerary days and optionally add
          room-night totals to the Cost Breakdown.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-[#001233]/80 border border-white/10 rounded-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#FFD60A]">
            {editingId !== null ? "Edit Accommodation" : "Add Accommodation"}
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
              Hotel / Property Name *
            </label>
            <input
              type="text"
              value={hotelName}
              onChange={(e) => setHotelName(e.target.value)}
              placeholder="e.g. Taj Fort Aguada Resort"
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Location *
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. North Goa"
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Accommodation Type
            </label>
            <select
              value={accommodationType}
              onChange={(e) => setAccommodationType(e.target.value)}
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            >
              {ACCOMMODATION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Check-in Date
            </label>
            <input
              type="date"
              value={checkInDate}
              onChange={(e) => setCheckInDate(e.target.value)}
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Check-out Date
            </label>
            <input
              type="date"
              min={checkInDate || undefined}
              value={checkOutDate}
              onChange={(e) => setCheckOutDate(e.target.value)}
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Room Type
            </label>
            <input
              type="text"
              value={roomType}
              onChange={(e) => setRoomType(e.target.value)}
              placeholder="e.g. Deluxe Sea View"
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          {days.length > 0 && (
            <div>
              <label className="block text-xs text-gray-300 mb-1">
                Scheduled Check-in Day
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
            <label className="block text-xs text-gray-300 mb-1">Rooms</label>
            <input
              type="number"
              min={1}
              value={rooms}
              onChange={(e) => {
                setRooms(e.target.value);
                recomputeEstimate(e.target.value, nights, costPerRoomNight);
              }}
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">Guests</label>
            <input
              type="number"
              min={1}
              value={guests}
              onChange={(e) => setGuests(e.target.value)}
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">Nights</label>
            <input
              type="number"
              min={1}
              value={nights}
              onChange={(e) => {
                setNights(e.target.value);
                recomputeEstimate(rooms, e.target.value, costPerRoomNight);
              }}
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Cost / Room / Night ({currency})
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={costPerRoomNight}
              onChange={(e) => {
                setCostPerRoomNight(e.target.value);
                recomputeEstimate(rooms, nights, e.target.value);
              }}
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div>
            <label className="block text-xs text-gray-300 mb-1">
              Total Estimated Cost ({currency})
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={totalEstimatedCost}
              onChange={(e) => setTotalEstimatedCost(e.target.value)}
              className="w-full bg-[#041537] border border-white/15 rounded-xl px-3 py-2 text-xs text-[#FFD60A] font-semibold focus:outline-none focus:border-[#FFD60A]"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs text-gray-300 mb-1">Notes</label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Meal plan (CP/MAP), extra bed, check-in remarks..."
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
            {editingId !== null ? "Update Stay" : "Add Stay"}
          </button>
        </div>

        {error && <p className="text-xs text-red-400">{error}</p>}
      </form>

      {stays.length === 0 ? (
        <div className="bg-[#001233]/50 border border-white/10 rounded-2xl p-8 text-center text-sm text-gray-400">
          <Hotel className="w-8 h-8 mx-auto mb-2 text-gray-500" />
          No accommodations added yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {stays.map(({ dayNumber, item }) => {
            const d =
              item.details?.kind === "accommodation" ? item.details : undefined;
            return (
              <div
                key={item.id}
                className="bg-[#001233]/80 border border-white/10 rounded-2xl p-5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#FFD60A]/15 text-[#FFD60A] font-semibold">
                      Day {dayNumber} • {d?.accommodationType || "Hotel"}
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
                  {(d?.checkInDate || d?.checkOutDate) && (
                    <p>
                      Check-in: {d?.checkInDate || "TBD"} • Check-out:{" "}
                      {d?.checkOutDate || "TBD"}
                    </p>
                  )}
                  <p>
                    {d?.roomType ? `${d.roomType} • ` : ""}
                    {d?.rooms ?? 1} Room(s) • {d?.nights ?? 1} Night(s) •{" "}
                    {d?.guests ?? 2} Guest(s)
                  </p>
                  {item.estimatedCost && (
                    <p className="text-[#FFD60A] font-semibold">
                      Est. Total:{" "}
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
