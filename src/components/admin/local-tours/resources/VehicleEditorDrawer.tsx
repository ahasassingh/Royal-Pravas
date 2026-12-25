import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AlertTriangle, Car, ExternalLink, Loader2, X } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { AdminStatusBadge } from "../../ui/AdminUiPrimitives";
import ImageUrlField from "../ImageUrlField";
import { formatPaiseInr, formatPricingModelLabel } from "./pricing-format";

export interface VehicleRecord {
  id: number;
  name: string;
  category: string;
  description: string | null;
  image: string | null;
  passengerCapacity: number;
  luggageCapacity: number;
  vehicleFeatures: string[];
  isActive: boolean;
}

export interface VehicleAssignmentSummary {
  pricingId: number;
  packageId: number;
  packageTitle: string;
  pricingModel: string;
  basePricePaise: number;
  isActive: boolean;
}

interface VehicleEditorDrawerProps {
  open: boolean;
  vehicle: VehicleRecord | null;
  assignments: VehicleAssignmentSummary[];
  onClose: () => void;
  onOpenPackagePricing?: (packageId: number, vehicleId: number) => void;
}

export default function VehicleEditorDrawer({
  open,
  vehicle,
  assignments,
  onClose,
  onOpenPackagePricing,
}: VehicleEditorDrawerProps) {
  const utils = trpc.useUtils();

  const [name, setName] = useState("");
  const [category, setCategory] = useState("Sedan");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState("");
  const [passengerCapacity, setPassengerCapacity] = useState("4");
  const [luggageCapacity, setLuggageCapacity] = useState("2");
  const [ac, setAc] = useState(true);
  const [featuresText, setFeaturesText] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [isDirty, setIsDirty] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [syncedKey, setSyncedKey] = useState("");

  const targetKey = open ? `${vehicle?.id ?? "new"}` : "";
  if (open && targetKey !== syncedKey) {
    if (vehicle) {
      setName(vehicle.name);
      setCategory(vehicle.category);
      setDescription(vehicle.description ?? "");
      setImage(vehicle.image ?? "");
      setPassengerCapacity(String(vehicle.passengerCapacity));
      setLuggageCapacity(String(vehicle.luggageCapacity));
      const rawFeatures = vehicle.vehicleFeatures ?? [];
      const hasAc = rawFeatures.some((f) => f.toUpperCase() === "AC");
      setAc(hasAc);
      setFeaturesText(
        rawFeatures.filter((f) => f.toUpperCase() !== "AC").join(", "),
      );
      setIsActive(vehicle.isActive);
    } else {
      setName("");
      setCategory("Sedan");
      setDescription("");
      setImage("");
      setPassengerCapacity("4");
      setLuggageCapacity("2");
      setAc(true);
      setFeaturesText("Music System, GPS, First Aid Kit");
      setIsActive(true);
    }
    setIsDirty(false);
    setConfirmDeactivate(false);
    setFormError(null);
    setSyncedKey(targetKey);
  }
  if (!open && syncedKey !== "") {
    setSyncedKey("");
  }

  const requestClose = () => {
    if (isDirty) {
      const ok = window.confirm(
        "You have unsaved changes to this vehicle. Discard changes and close?",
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

  const createMutation = trpc.localTour.admin.createVehicle.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.localTour.admin.listVehicles.invalidate(),
        utils.localTour.admin.listAllVehiclePricing.invalidate(),
      ]);
      toast.success("Vehicle added to fleet.");
      setIsDirty(false);
      onClose();
    },
    onError: (err) =>
      setFormError(err.message || "Failed to add vehicle."),
  });

  const updateMutation = trpc.localTour.admin.updateVehicle.useMutation({
    onSuccess: async () => {
      await Promise.all([
        utils.localTour.admin.listVehicles.invalidate(),
        utils.localTour.admin.listAllVehiclePricing.invalidate(),
      ]);
      toast.success("Vehicle updated.");
      setIsDirty(false);
      onClose();
    },
    onError: (err) =>
      setFormError(err.message || "Failed to update vehicle."),
  });

  if (!open) return null;

  const isPending = createMutation.isPending || updateMutation.isPending;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedName = name.trim();
    const trimmedCat = category.trim();
    const pax = Number.parseInt(passengerCapacity, 10);
    const lug = Number.parseInt(luggageCapacity, 10);

    if (!trimmedName) {
      setFormError("Vehicle name is required.");
      return;
    }
    if (!trimmedCat) {
      setFormError("Vehicle category is required.");
      return;
    }
    if (!Number.isInteger(pax) || pax < 1 || pax > 60) {
      setFormError("Passenger capacity must be between 1 and 60.");
      return;
    }
    if (!Number.isInteger(lug) || lug < 0 || lug > 60) {
      setFormError("Luggage capacity must be between 0 and 60.");
      return;
    }
    if (vehicle && vehicle.isActive && !isActive && !confirmDeactivate) {
      setConfirmDeactivate(true);
      return;
    }

    const rawFeatures = featuresText
      .split(",")
      .map((s) => s.trim())
      .filter((s) => Boolean(s) && s.toUpperCase() !== "AC");
    const vehicleFeatures = ac ? ["AC", ...rawFeatures] : rawFeatures;

    const payload = {
      name: trimmedName,
      category: trimmedCat,
      description: description.trim() || null,
      image: image.trim() || null,
      passengerCapacity: pax,
      luggageCapacity: lug,
      vehicleFeatures,
      isActive,
    };

    if (vehicle) {
      updateMutation.mutate({ id: vehicle.id, ...payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#071D33]/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={vehicle ? `Edit ${vehicle.name}` : "Add vehicle"}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="w-full max-w-xl bg-white h-full shadow-2xl border-l border-[#E2E8F0] flex flex-col">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F3F8FC] border border-[#E2E8F0] flex items-center justify-center text-[#102A43] shrink-0">
              <Car className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="rp-admin-heading font-bold text-base text-[#102A43] truncate">
                {vehicle ? `Edit Vehicle: ${vehicle.name}` : "Add New Vehicle"}
              </h2>
              <p className="text-xs text-[#64748B]">
                Changes never alter historical enquiry or booking snapshots.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close drawer"
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#102A43] hover:bg-[#F1F5F9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {formError && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#DC2626] font-medium">
              {formError}
            </div>
          )}

          {/* Basic Information */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
              Basic Information
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Vehicle Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="e.g., Toyota Innova Crysta"
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43] focus:outline-none focus:border-[#102A43]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Category *
                </label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="Sedan, SUV, Tempo Traveller"
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43] focus:outline-none focus:border-[#102A43]"
                  required
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="Comfort notes, ideal group size, luggage fit..."
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs text-[#102A43] focus:outline-none focus:border-[#102A43]"
              />
            </div>
            <ImageUrlField
              label="Vehicle Image"
              value={image}
              onChange={(val: string) => {
                setImage(val);
                setIsDirty(true);
              }}
              placeholder="/images/vehicles/innova.jpg or upload"
            />
          </section>

          {/* Capacity */}
          <section className="space-y-3 pt-2 border-t border-[#E2E8F0]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
              Capacity
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Passenger Capacity *
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={passengerCapacity}
                  onChange={(e) => {
                    setPassengerCapacity(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43] tabular-nums"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Luggage Capacity (bags) *
                </label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={luggageCapacity}
                  onChange={(e) => {
                    setLuggageCapacity(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43] tabular-nums"
                  required
                />
              </div>
            </div>
          </section>

          {/* Features */}
          <section className="space-y-3 pt-2 border-t border-[#E2E8F0]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
              Features & Amenities
            </h3>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#102A43] cursor-pointer">
              <input
                type="checkbox"
                checked={ac}
                onChange={(e) => {
                  setAc(e.target.checked);
                  setIsDirty(true);
                }}
                className="rounded border-[#CBD5E1]"
              />
              Air Conditioned (AC)
            </label>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Amenities (comma-separated)
              </label>
              <input
                type="text"
                value={featuresText}
                onChange={(e) => {
                  setFeaturesText(e.target.value);
                  setIsDirty(true);
                }}
                placeholder="Pushback Seats, USB Charging, Carrier"
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
              />
            </div>
          </section>

          {/* Availability */}
          <section className="space-y-2.5 pt-2 border-t border-[#E2E8F0]">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
              Fleet Availability
            </h3>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#102A43] cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => {
                  setIsActive(e.target.checked);
                  setIsDirty(true);
                  setConfirmDeactivate(false);
                }}
                className="rounded border-[#CBD5E1]"
              />
              Active in Fleet
            </label>

            {confirmDeactivate && (
              <div className="rounded-xl border border-[#FCD34D] bg-[#FFFBEB] p-3 text-xs text-[#92400E] space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Confirm Vehicle Deactivation
                </div>
                <p>
                  Deactivating this vehicle hides it from new customer selections across{" "}
                  {assignments.length} configured package assignment(s). Existing enquiry and
                  booking snapshots remain unchanged. Click Save Changes again to confirm.
                </p>
              </div>
            )}
          </section>

          {/* Package Assignments */}
          {vehicle && (
            <section className="space-y-2.5 pt-2 border-t border-[#E2E8F0]">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                  Package Assignments ({assignments.length})
                </h3>
              </div>
              {assignments.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  No package-specific rates configured yet. This vehicle appears as an active
                  fleet fallback (&ldquo;Quotation required&rdquo;) where supported.
                </p>
              ) : (
                <div className="space-y-2">
                  {assignments.map((a) => (
                    <div
                      key={a.pricingId}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#102A43] truncate">
                          {a.packageTitle}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {formatPricingModelLabel(a.pricingModel)} •{" "}
                          {formatPaiseInr(a.basePricePaise)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <AdminStatusBadge
                          label={a.isActive ? "Active" : "Inactive"}
                          tone={a.isActive ? "success" : "neutral"}
                        />
                        {onOpenPackagePricing && (
                          <button
                            type="button"
                            onClick={() => onOpenPackagePricing(a.packageId, vehicle.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#102A43] hover:underline"
                          >
                            Pricing <ExternalLink className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </form>

        <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={requestClose}
            className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] hover:bg-[#F1F5F9]"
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
            {confirmDeactivate ? "Confirm & Save Changes" : "Save Changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
