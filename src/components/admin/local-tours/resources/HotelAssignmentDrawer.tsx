import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Info, Loader2, X } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { paiseToInrInput, parseInrToPaise } from "./pricing-format";

export interface PackageHotelAssignmentRow {
  assignment: {
    id: number;
    packageId: number;
    hotelId: number;
    itineraryDayId: number | null;
    checkInTime: string | null;
    checkOutTime: string | null;
    roomInformation: string | null;
    roomCategory: string | null;
    perRoomPerNightPaise: number | null;
    maxOccupancyPerRoom: number;
    extraBedChargePaise: number | null;
    mealPlan: string | null;
    mealPlanChargePerPersonPaise: number | null;
    pricingAvailabilityStatus: "configured" | "pending_quotation";
    notes: string | null;
    displayOrder: number;
  };
  hotel: {
    id: number;
    name: string;
    location: string;
  };
  packageTitle: string;
  packageDestination: string;
}

interface HotelAssignmentDrawerProps {
  open: boolean;
  existing: PackageHotelAssignmentRow | null;
  packages: Array<{ id: number; title: string; destination: string }>;
  hotels: Array<{ id: number; name: string; location: string; isActive: boolean }>;
  defaultPackageId?: number;
  onClose: () => void;
}

export default function HotelAssignmentDrawer({
  open,
  existing,
  packages,
  hotels,
  defaultPackageId,
  onClose,
}: HotelAssignmentDrawerProps) {
  const utils = trpc.useUtils();

  const [packageId, setPackageId] = useState<number>(defaultPackageId ?? 0);
  const [hotelId, setHotelId] = useState<number>(0);
  const [roomCategory, setRoomCategory] = useState("Deluxe Room");
  const [perRoomInr, setPerRoomInr] = useState("");
  const [maxOccupancy, setMaxOccupancy] = useState("3");
  const [extraBedInr, setExtraBedInr] = useState("");
  const [mealPlan, setMealPlan] = useState<
    "room_only" | "breakfast" | "half_board" | "full_board" | ""
  >("breakfast");
  const [mealPlanInr, setMealPlanInr] = useState("");
  const [pricingAvailabilityStatus, setPricingAvailabilityStatus] = useState<
    "configured" | "pending_quotation"
  >("pending_quotation");
  const [checkInTime, setCheckInTime] = useState("13:00");
  const [checkOutTime, setCheckOutTime] = useState("10:00");
  const [roomInformation, setRoomInformation] = useState("");
  const [notes, setNotes] = useState("");
  const [isDirty, setIsDirty] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [syncedKey, setSyncedKey] = useState("");

  const targetKey = open
    ? `${existing?.assignment.id ?? "new"}-${defaultPackageId ?? 0}`
    : "";
  if (open && targetKey !== syncedKey) {
    if (existing) {
      setPackageId(existing.assignment.packageId);
      setHotelId(existing.assignment.hotelId);
      setRoomCategory(existing.assignment.roomCategory ?? "Deluxe Room");
      setPerRoomInr(paiseToInrInput(existing.assignment.perRoomPerNightPaise));
      setMaxOccupancy(String(existing.assignment.maxOccupancyPerRoom ?? 3));
      setExtraBedInr(paiseToInrInput(existing.assignment.extraBedChargePaise));
      setMealPlan(
        (existing.assignment.mealPlan as
          | "room_only"
          | "breakfast"
          | "half_board"
          | "full_board"
          | null) ?? "",
      );
      setMealPlanInr(
        paiseToInrInput(existing.assignment.mealPlanChargePerPersonPaise),
      );
      setPricingAvailabilityStatus(existing.assignment.pricingAvailabilityStatus);
      setCheckInTime(existing.assignment.checkInTime ?? "13:00");
      setCheckOutTime(existing.assignment.checkOutTime ?? "10:00");
      setRoomInformation(existing.assignment.roomInformation ?? "");
      setNotes(existing.assignment.notes ?? "");
    } else {
      setPackageId(defaultPackageId ?? packages[0]?.id ?? 0);
      setHotelId(hotels[0]?.id ?? 0);
      setRoomCategory("Deluxe Room");
      setPerRoomInr("");
      setMaxOccupancy("3");
      setExtraBedInr("");
      setMealPlan("breakfast");
      setMealPlanInr("");
      setPricingAvailabilityStatus("pending_quotation");
      setCheckInTime("13:00");
      setCheckOutTime("10:00");
      setRoomInformation("");
      setNotes("");
    }
    setIsDirty(false);
    setFormError(null);
    setSyncedKey(targetKey);
  }
  if (!open && syncedKey !== "") {
    setSyncedKey("");
  }

  const requestClose = () => {
    if (isDirty) {
      const ok = window.confirm(
        "You have unsaved hotel assignment changes. Discard and close?",
      );
      if (!ok) return;
    }
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        requestClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const invalidateAll = async () => {
    await Promise.all([
      utils.localTour.admin.listAllPackageHotels.invalidate(),
      utils.localTour.admin.listDestinationSummaries.invalidate(),
    ]);
  };

  const assignMutation = trpc.localTour.admin.assignHotelToPackage.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Hotel assigned to package.");
      setIsDirty(false);
      onClose();
    },
    onError: (err) => setFormError(err.message || "Failed to assign hotel."),
  });

  const updateMutation = trpc.localTour.admin.updatePackageHotel.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Package hotel rate updated.");
      setIsDirty(false);
      onClose();
    },
    onError: (err) =>
      setFormError(err.message || "Failed to update hotel assignment."),
  });

  if (!open) return null;

  const isPending = assignMutation.isPending || updateMutation.isPending;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const parsedRoom = parseInrToPaise(perRoomInr, { allowEmpty: true });
    const parsedExtraBed = parseInrToPaise(extraBedInr, { allowEmpty: true });
    const parsedMeal = parseInrToPaise(mealPlanInr, { allowEmpty: true });
    if (!parsedRoom.ok) {
      setFormError(`Per-room rate: ${parsedRoom.error}`);
      return;
    }
    if (!parsedExtraBed.ok) {
      setFormError(`Extra bed charge: ${parsedExtraBed.error}`);
      return;
    }
    if (!parsedMeal.ok) {
      setFormError(`Meal plan charge: ${parsedMeal.error}`);
      return;
    }
    const maxOcc = Number.parseInt(maxOccupancy, 10);
    if (!Number.isInteger(maxOcc) || maxOcc < 1 || maxOcc > 12) {
      setFormError("Max occupancy per room must be between 1 and 12.");
      return;
    }
    if (
      pricingAvailabilityStatus === "configured" &&
      parsedRoom.paise === null
    ) {
      setFormError(
        "Enter a per-room per-night rate or set status to Pending Quotation.",
      );
      return;
    }

    if (existing) {
      updateMutation.mutate({
        id: existing.assignment.id,
        packageId: existing.assignment.packageId,
        roomCategory: roomCategory.trim() || null,
        perRoomPerNightPaise: parsedRoom.paise,
        maxOccupancyPerRoom: maxOcc,
        extraBedChargePaise: parsedExtraBed.paise,
        mealPlan: mealPlan || null,
        mealPlanChargePerPersonPaise: parsedMeal.paise,
        pricingAvailabilityStatus,
        checkInTime: checkInTime.trim() || null,
        checkOutTime: checkOutTime.trim() || null,
        roomInformation: roomInformation.trim() || null,
        notes: notes.trim() || null,
      });
    } else {
      if (!packageId || !hotelId) {
        setFormError("Select both a package and a hotel.");
        return;
      }
      assignMutation.mutate({
        packageId,
        hotelId,
        roomCategory: roomCategory.trim() || null,
        perRoomPerNightPaise: parsedRoom.paise,
        maxOccupancyPerRoom: maxOcc,
        extraBedChargePaise: parsedExtraBed.paise,
        mealPlan: mealPlan || null,
        mealPlanChargePerPersonPaise: parsedMeal.paise,
        pricingAvailabilityStatus,
        checkInTime: checkInTime.trim() || null,
        checkOutTime: checkOutTime.trim() || null,
        roomInformation: roomInformation.trim() || null,
        notes: notes.trim() || null,
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#071D33]/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={existing ? "Edit hotel room rate" : "Assign hotel to package"}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="w-full max-w-xl bg-white h-full shadow-2xl border-l border-[#E2E8F0] flex flex-col">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div>
            <h2 className="rp-admin-heading font-bold text-base text-[#102A43]">
              {existing
                ? `Edit Room Rate: ${existing.hotel.name}`
                : "Assign Hotel & Room Rate"}
            </h2>
            <p className="text-xs text-[#64748B]">
              Indicative rate only; room availability is confirmed manually per enquiry.
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close assignment drawer"
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#102A43]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {formError && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#DC2626] font-medium">
              {formError}
            </div>
          )}

          <div className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-3 text-xs text-[#0369A1] flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Saving a configured room rate does <strong>not</strong> imply live room
              inventory. Staff confirm actual room availability manually on each enquiry.
            </span>
          </div>

          {!existing && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Package *
                </label>
                <select
                  value={packageId}
                  onChange={(e) => {
                    setPackageId(Number(e.target.value));
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
                >
                  {packages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Hotel *
                </label>
                <select
                  value={hotelId}
                  onChange={(e) => {
                    setHotelId(Number(e.target.value));
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
                >
                  {hotels.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.location})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Pricing Status
              </label>
              <select
                value={pricingAvailabilityStatus}
                onChange={(e) => {
                  setPricingAvailabilityStatus(
                    e.target.value as "configured" | "pending_quotation",
                  );
                  setIsDirty(true);
                }}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs bg-white"
              >
                <option value="configured">Configured (Indicative Rate)</option>
                <option value="pending_quotation">Pending Quotation</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Room Category
              </label>
              <input
                type="text"
                value={roomCategory}
                onChange={(e) => {
                  setRoomCategory(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Per Room / Night (₹)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={perRoomInr}
                onChange={(e) => {
                  setPerRoomInr(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="4500"
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Max Occupancy / Room
              </label>
              <input
                type="number"
                min={1}
                max={12}
                value={maxOccupancy}
                onChange={(e) => {
                  setMaxOccupancy(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Extra Bed Charge (₹/night)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={extraBedInr}
                onChange={(e) => {
                  setExtraBedInr(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Meal Plan
              </label>
              <select
                value={mealPlan}
                onChange={(e) => {
                  setMealPlan(
                    e.target.value as
                      | "room_only"
                      | "breakfast"
                      | "half_board"
                      | "full_board"
                      | "",
                  );
                  setIsDirty(true);
                }}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs bg-white"
              >
                <option value="">Not specified</option>
                <option value="room_only">Room Only (EP)</option>
                <option value="breakfast">Breakfast Included (CP)</option>
                <option value="half_board">Half Board (MAP)</option>
                <option value="full_board">Full Board (AP)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Meal Plan Charge (₹/person)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={mealPlanInr}
                onChange={(e) => {
                  setMealPlanInr(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Check-In
                </label>
                <input
                  type="text"
                  value={checkInTime}
                  onChange={(e) => {
                    setCheckInTime(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Check-Out
                </label>
                <input
                  type="text"
                  value={checkOutTime}
                  onChange={(e) => {
                    setCheckOutTime(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#102A43] mb-1">
              Room Information & Notes
            </label>
            <textarea
              rows={2}
              value={roomInformation}
              onChange={(e) => {
                setRoomInformation(e.target.value);
                setIsDirty(true);
              }}
              className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
            />
          </div>
        </form>

        <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={requestClose}
            className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={handleSubmit}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] disabled:opacity-60"
          >
            {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Assignment
          </button>
        </div>
      </div>
    </div>
  );
}
