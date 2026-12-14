import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Car,
  Plus,
  Edit3,
  Users,
  Briefcase,
  Power,
  Loader2,
  X,
  IndianRupee,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import ImageUrlField from "./ImageUrlField";
import {
  formatInrFromPaise,
  isValidImageUrl,
  paiseToRupeesInput,
  rupeesToPaise,
} from "./utils";

const COMMON_FEATURES = [
  "AC",
  "Music System",
  "Pushback Seats",
  "Luggage Carrier",
  "USB Charging",
  "First Aid Kit",
];

interface LocalTourVehiclesManagerProps {
  selectedPackageId: number | null;
  onSelectPackageId: (id: number | null) => void;
}

export default function LocalTourVehiclesManager({
  selectedPackageId,
  onSelectPackageId,
}: LocalTourVehiclesManagerProps) {
  const utils = trpc.useUtils();
  const [subTab, setSubTab] = useState<"catalogue" | "pricing">(
    selectedPackageId ? "pricing" : "catalogue",
  );

  // Vehicle modal state
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [editingVehicleId, setEditingVehicleId] = useState<number | null>(null);
  const [vehicleDirty, setVehicleDirty] = useState(false);
  const [vName, setVName] = useState("");
  const [vCategory, setVCategory] = useState("");
  const [vDesc, setVDesc] = useState("");
  const [vImage, setVImage] = useState("");
  const [vPassengers, setVPassengers] = useState("4");
  const [vLuggage, setVLuggage] = useState("2");
  const [vFeatures, setVFeatures] = useState<string[]>(["AC"]);
  const [vCustomFeature, setVCustomFeature] = useState("");
  const [vActive, setVActive] = useState(true);

  // Pricing modal state
  const [pricingModalOpen, setPricingModalOpen] = useState(false);
  const [editingPricingId, setEditingPricingId] = useState<number | null>(null);
  const [pricingDirty, setPricingDirty] = useState(false);
  const [pVehicleId, setPVehicleId] = useState<string>("");
  const [pBaseRupees, setPBaseRupees] = useState("");
  const [pIncludedKm, setPIncludedKm] = useState("0");
  const [pExtraKmRupees, setPExtraKmRupees] = useState("0");
  const [pDriverRupees, setPDriverRupees] = useState("0");
  const [pAdditionalRupees, setPAdditionalRupees] = useState("0");
  const [pNotes, setPNotes] = useState("");
  const [pActive, setPActive] = useState(true);
  const [pModel, setPModel] = useState<
    "fixed_package" | "per_day" | "fixed_duration" | "distance_based"
  >("fixed_package");
  const [pOvernightVehicleRupees, setPOvernightVehicleRupees] = useState("0");
  const [pDriverOvernightRupees, setPDriverOvernightRupees] = useState("0");
  const [pMinimumRupees, setPMinimumRupees] = useState("0");
  const [pParkingRupees, setPParkingRupees] = useState("0");
  const [pTollRupees, setPTollRupees] = useState("0");
  const [pSeasonalApplicable, setPSeasonalApplicable] = useState(true);

  const { data: vehicles, isLoading: vehiclesLoading } =
    trpc.localTour.admin.listVehicles.useQuery();
  const { data: packages } = trpc.localTour.admin.listPackages.useQuery();

  useEffect(() => {
    if (!selectedPackageId && packages && packages.length > 0) {
      onSelectPackageId(packages[0].id);
    }
  }, [packages, selectedPackageId, onSelectPackageId]);

  const { data: pricingList, isLoading: pricingLoading } =
    trpc.localTour.admin.listVehiclePricing.useQuery(
      { packageId: selectedPackageId ?? 0 },
      { enabled: Boolean(selectedPackageId) },
    );

  const createVehicleMut = trpc.localTour.admin.createVehicle.useMutation({
    onSuccess: async () => {
      toast.success("Vehicle added to catalogue.");
      await utils.localTour.admin.listVehicles.invalidate();
      setVehicleDirty(false);
      setVehicleModalOpen(false);
    },
    onError: (err) => toast.error(err.message),
  });

  const updateVehicleMut = trpc.localTour.admin.updateVehicle.useMutation({
    onSuccess: async () => {
      toast.success("Vehicle updated.");
      await utils.localTour.admin.listVehicles.invalidate();
      if (selectedPackageId) {
        await utils.localTour.admin.listVehiclePricing.invalidate({
          packageId: selectedPackageId,
        });
      }
      setVehicleDirty(false);
      setVehicleModalOpen(false);
    },
    onError: (err) => toast.error(err.message),
  });

  const setVehicleActiveMut = trpc.localTour.admin.setVehicleActive.useMutation({
    onSuccess: async (v) => {
      toast.success(v?.isActive ? "Vehicle activated." : "Vehicle deactivated.");
      await utils.localTour.admin.listVehicles.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });

  const createPricingMut =
    trpc.localTour.admin.createVehiclePricing.useMutation({
      onSuccess: async () => {
        toast.success("Package vehicle pricing saved.");
        if (selectedPackageId) {
          await utils.localTour.admin.listVehiclePricing.invalidate({
            packageId: selectedPackageId,
          });
        }
        setPricingDirty(false);
        setPricingModalOpen(false);
      },
      onError: (err) => toast.error(err.message),
    });

  const updatePricingMut =
    trpc.localTour.admin.updateVehiclePricing.useMutation({
      onSuccess: async () => {
        toast.success("Vehicle pricing updated.");
        if (selectedPackageId) {
          await utils.localTour.admin.listVehiclePricing.invalidate({
            packageId: selectedPackageId,
          });
        }
        setPricingDirty(false);
        setPricingModalOpen(false);
      },
      onError: (err) => toast.error(err.message),
    });

  const setPricingActiveMut =
    trpc.localTour.admin.setVehiclePricingActive.useMutation({
      onSuccess: async (row) => {
        toast.success(
          row?.isActive ? "Pricing row activated." : "Pricing row deactivated.",
        );
        if (selectedPackageId) {
          await utils.localTour.admin.listVehiclePricing.invalidate({
            packageId: selectedPackageId,
          });
        }
      },
      onError: (err) => toast.error(err.message),
    });

  const openCreateVehicle = () => {
    setEditingVehicleId(null);
    setVName("");
    setVCategory("");
    setVDesc("");
    setVImage("");
    setVPassengers("4");
    setVLuggage("2");
    setVFeatures(["AC"]);
    setVCustomFeature("");
    setVActive(true);
    setVehicleDirty(false);
    setVehicleModalOpen(true);
  };

  const openEditVehicle = (v: NonNullable<typeof vehicles>[number]) => {
    setEditingVehicleId(v.id);
    setVName(v.name);
    setVCategory(v.category);
    setVDesc(v.description ?? "");
    setVImage(v.image ?? "");
    setVPassengers(String(v.passengerCapacity));
    setVLuggage(String(v.luggageCapacity));
    setVFeatures(v.vehicleFeatures ?? []);
    setVCustomFeature("");
    setVActive(v.isActive);
    setVehicleDirty(false);
    setVehicleModalOpen(true);
  };

  const handleVehicleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cap = Number.parseInt(vPassengers, 10);
    const lug = Number.parseInt(vLuggage || "0", 10);
    if (!Number.isInteger(cap) || cap <= 0) {
      toast.error("Passenger capacity must be greater than 0.");
      return;
    }
    if (!Number.isInteger(lug) || lug < 0) {
      toast.error("Luggage capacity cannot be negative.");
      return;
    }
    if (!isValidImageUrl(vImage)) {
      toast.error("Vehicle image must be a valid URL or /images/... path.");
      return;
    }

    const payload = {
      name: vName.trim(),
      category: vCategory.trim(),
      description: vDesc.trim() || null,
      image: vImage.trim() || null,
      passengerCapacity: cap,
      luggageCapacity: lug,
      vehicleFeatures: vFeatures.map((f) => f.trim()).filter(Boolean),
      isActive: vActive,
    };

    if (editingVehicleId !== null) {
      updateVehicleMut.mutate({ id: editingVehicleId, ...payload });
    } else {
      createVehicleMut.mutate(payload);
    }
  };

  const configuredVehicleIds = new Set(
    (pricingList ?? []).map((p) => p.vehicleId),
  );
  const availableVehiclesForPricing = (vehicles ?? []).filter(
    (v) => !configuredVehicleIds.has(v.id),
  );

  const openCreatePricing = () => {
    if (!selectedPackageId) return;
    setEditingPricingId(null);
    setPVehicleId(
      availableVehiclesForPricing[0]
        ? String(availableVehiclesForPricing[0].id)
        : "",
    );
    setPBaseRupees("");
    setPIncludedKm("0");
    setPExtraKmRupees("0");
    setPDriverRupees("0");
    setPAdditionalRupees("0");
    setPNotes("");
    setPActive(true);
    setPModel("fixed_package");
    setPOvernightVehicleRupees("0");
    setPDriverOvernightRupees("0");
    setPMinimumRupees("0");
    setPParkingRupees("0");
    setPTollRupees("0");
    setPSeasonalApplicable(true);
    setPricingDirty(false);
    setPricingModalOpen(true);
  };

  const openEditPricing = (row: NonNullable<typeof pricingList>[number]) => {
    setEditingPricingId(row.id);
    setPVehicleId(String(row.vehicleId));
    setPBaseRupees(paiseToRupeesInput(row.basePricePaise));
    setPIncludedKm(String(row.includedKm));
    setPExtraKmRupees(paiseToRupeesInput(row.extraKmRatePaise));
    setPDriverRupees(paiseToRupeesInput(row.driverAllowancePaise));
    setPAdditionalRupees(paiseToRupeesInput(row.additionalChargesPaise));
    setPNotes(row.pricingNotes ?? "");
    setPActive(row.isActive);
    setPModel(
      (row.pricingModel as
        | "fixed_package"
        | "per_day"
        | "fixed_duration"
        | "distance_based") ?? "fixed_package",
    );
    setPOvernightVehicleRupees(
      paiseToRupeesInput(row.overnightVehicleChargePaise ?? 0),
    );
    setPDriverOvernightRupees(
      paiseToRupeesInput(row.driverOvernightAllowancePaise ?? 0),
    );
    setPMinimumRupees(paiseToRupeesInput(row.minimumChargePaise ?? 0));
    setPParkingRupees(paiseToRupeesInput(row.parkingChargesPaise ?? 0));
    setPTollRupees(paiseToRupeesInput(row.tollChargesPaise ?? 0));
    setPSeasonalApplicable(row.seasonalPricingApplicable ?? true);
    setPricingDirty(false);
    setPricingModalOpen(true);
  };

  const handlePricingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPackageId) return;

    try {
      const basePricePaise = rupeesToPaise(pBaseRupees);
      const extraKmRatePaise = rupeesToPaise(pExtraKmRupees || "0");
      const driverAllowancePaise = rupeesToPaise(pDriverRupees || "0");
      const additionalChargesPaise = rupeesToPaise(pAdditionalRupees || "0");
      const overnightVehicleChargePaise = rupeesToPaise(
        pOvernightVehicleRupees || "0",
      );
      const driverOvernightAllowancePaise = rupeesToPaise(
        pDriverOvernightRupees || "0",
      );
      const minimumChargePaise = rupeesToPaise(pMinimumRupees || "0");
      const parkingChargesPaise = rupeesToPaise(pParkingRupees || "0");
      const tollChargesPaise = rupeesToPaise(pTollRupees || "0");
      const includedKm = Number.parseInt(pIncludedKm || "0", 10);

      if (!Number.isInteger(includedKm) || includedKm < 0) {
        toast.error("Included kilometres must be a non-negative integer.");
        return;
      }

      if (editingPricingId !== null) {
        updatePricingMut.mutate({
          id: editingPricingId,
          packageId: selectedPackageId,
          basePricePaise,
          includedKm,
          extraKmRatePaise,
          driverAllowancePaise,
          additionalChargesPaise,
          pricingModel: pModel,
          overnightVehicleChargePaise,
          driverOvernightAllowancePaise,
          minimumChargePaise,
          parkingChargesPaise,
          tollChargesPaise,
          seasonalPricingApplicable: pSeasonalApplicable,
          pricingNotes: pNotes.trim() || null,
          isActive: pActive,
        });
      } else {
        const vehicleId = Number.parseInt(pVehicleId, 10);
        if (!Number.isInteger(vehicleId) || vehicleId <= 0) {
          toast.error("Please select a vehicle.");
          return;
        }
        createPricingMut.mutate({
          packageId: selectedPackageId,
          vehicleId,
          basePricePaise,
          includedKm,
          extraKmRatePaise,
          driverAllowancePaise,
          additionalChargesPaise,
          pricingModel: pModel,
          overnightVehicleChargePaise,
          driverOvernightAllowancePaise,
          minimumChargePaise,
          parkingChargesPaise,
          tollChargesPaise,
          seasonalPricingApplicable: pSeasonalApplicable,
          pricingNotes: pNotes.trim() || null,
          isActive: pActive,
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid price input.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-[#F7FFF7] text-2xl">
            Vehicles & Package Pricing
          </h1>
          <p className="text-sm text-[#CED0CE]/70 mt-0.5">
            Maintain reusable vehicles and configure package-specific INR vehicle pricing.
          </p>
        </div>
        <div className="flex gap-2 bg-[#2B2D42]/40 p-1 rounded-xl border border-[#F7FFF7]/10 self-start">
          <button
            type="button"
            onClick={() => setSubTab("catalogue")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              subTab === "catalogue"
                ? "bg-[#FFD60A] text-[#001233]"
                : "text-[#CED0CE] hover:text-white"
            }`}
          >
            Vehicle Catalogue
          </button>
          <button
            type="button"
            onClick={() => setSubTab("pricing")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              subTab === "pricing"
                ? "bg-[#FFD60A] text-[#001233]"
                : "text-[#CED0CE] hover:text-white"
            }`}
          >
            Package Vehicle Pricing
          </button>
        </div>
      </div>

      {subTab === "catalogue" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openCreateVehicle}
              className="bg-[#FFD60A] text-[#001233] px-4 py-2 rounded-xl font-semibold text-sm hover:bg-[#e6c109] flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Add Vehicle
            </button>
          </div>

          {vehiclesLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 text-[#FFD60A] animate-spin" />
            </div>
          ) : vehicles && vehicles.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {vehicles.map((v) => (
                <div
                  key={v.id}
                  className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {v.image ? (
                          <img
                            src={v.image}
                            alt={v.name}
                            className="w-14 h-12 rounded-lg object-cover border border-[#F7FFF7]/10 shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-12 rounded-lg bg-[#001233]/60 border border-[#F7FFF7]/10 flex items-center justify-center shrink-0">
                            <Car className="w-5 h-5 text-[#FFD60A]/70" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-[#F7FFF7] truncate">
                            {v.name}
                          </h3>
                          <p className="text-xs text-[#FFD60A]">{v.category}</p>
                        </div>
                      </div>
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full shrink-0 ${
                          v.isActive
                            ? "bg-green-500/20 text-green-400"
                            : "bg-red-500/20 text-red-400"
                        }`}
                      >
                        {v.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>

                    {v.description && (
                      <p className="text-xs text-[#CED0CE]/80 mb-3 line-clamp-2">
                        {v.description}
                      </p>
                    )}

                    <div className="flex gap-4 text-xs text-[#CED0CE] mb-3">
                      <span className="flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-[#FFD60A]" />
                        {v.passengerCapacity} Seats
                      </span>
                      <span className="flex items-center gap-1">
                        <Briefcase className="w-3.5 h-3.5 text-[#FFD60A]" />
                        {v.luggageCapacity} Bags
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {(v.vehicleFeatures ?? []).map((feat) => (
                        <span
                          key={feat}
                          className="text-[11px] bg-[#001233]/60 border border-[#F7FFF7]/10 text-[#CED0CE] px-2 py-0.5 rounded-md"
                        >
                          {feat}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[#F7FFF7]/10">
                    <button
                      type="button"
                      onClick={() => openEditVehicle(v)}
                      className="text-xs font-semibold text-[#FFD60A] hover:underline flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={setVehicleActiveMut.isPending}
                      onClick={() => {
                        if (
                          v.isActive &&
                          !confirm(
                            `Deactivate vehicle "${v.name}"? It will no longer appear publicly.`,
                          )
                        ) {
                          return;
                        }
                        setVehicleActiveMut.mutate({
                          id: v.id,
                          isActive: !v.isActive,
                        });
                      }}
                      className={`text-xs px-2.5 py-1 rounded-lg border flex items-center gap-1 ${
                        v.isActive
                          ? "border-red-400/30 text-red-300 hover:bg-red-500/10"
                          : "border-green-400/30 text-green-400 hover:bg-green-500/10"
                      }`}
                    >
                      <Power className="w-3 h-3" />
                      {v.isActive ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 bg-[#2B2D42]/20 rounded-xl border border-[#F7FFF7]/10">
              <Car className="w-10 h-10 text-[#CED0CE]/30 mx-auto mb-3" />
              <p className="text-[#CED0CE]/70 text-sm">
                No vehicles added yet. Create reusable vehicles like WagonR, Ertiga, or Innova.
              </p>
            </div>
          )}
        </div>
      )}

      {subTab === "pricing" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#2B2D42]/20 border border-[#F7FFF7]/10 rounded-xl p-4">
            <div className="flex-1">
              <label className="block text-xs text-[#CED0CE]/70 mb-1">
                Select Local Tour Package
              </label>
              <select
                value={selectedPackageId ?? ""}
                onChange={(e) =>
                  onSelectPackageId(
                    e.target.value ? Number.parseInt(e.target.value, 10) : null,
                  )
                }
                className="w-full sm:max-w-md bg-[#001233]/60 border border-[#F7FFF7]/10 rounded-xl px-3 py-2 text-sm text-[#F7FFF7] focus:outline-none focus:border-[#FFD60A]"
              >
                {packages && packages.length > 0 ? (
                  packages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.departureCity} → {p.destination})
                    </option>
                  ))
                ) : (
                  <option value="">No packages available</option>
                )}
              </select>
            </div>

            <button
              type="button"
              disabled={!selectedPackageId || availableVehiclesForPricing.length === 0}
              onClick={openCreatePricing}
              className="bg-[#FFD60A] text-[#001233] px-4 py-2 rounded-xl font-semibold text-sm hover:bg-[#e6c109] disabled:opacity-40 flex items-center gap-2 self-start sm:self-end"
            >
              <Plus className="w-4 h-4" />
              Add Vehicle Rate
            </button>
          </div>

          {!selectedPackageId ? (
            <div className="text-center py-12 bg-[#2B2D42]/20 rounded-xl border border-[#F7FFF7]/10 text-sm text-[#CED0CE]/70">
              Create a Local Tour package first to configure vehicle pricing.
            </div>
          ) : pricingLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 text-[#FFD60A] animate-spin" />
            </div>
          ) : pricingList && pricingList.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pricingList.map((row) => (
                <div
                  key={row.id}
                  className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display font-bold text-[#F7FFF7] text-lg">
                        {row.vehicle.name}
                      </h3>
                      <p className="text-xs text-[#CED0CE]/70">
                        {row.vehicle.category} • {row.vehicle.passengerCapacity} Seats
                      </p>
                    </div>
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full ${
                        row.isActive
                          ? "bg-green-500/20 text-green-400"
                          : "bg-red-500/20 text-red-400"
                      }`}
                    >
                      {row.isActive ? "Active" : "Inactive"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs bg-[#001233]/40 rounded-xl p-3 border border-[#F7FFF7]/5">
                    <div>
                      <span className="text-[#CED0CE]/60 block">Base Price</span>
                      <span className="text-[#FFD60A] font-mono-display font-bold text-base">
                        {formatInrFromPaise(row.basePricePaise)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#CED0CE]/60 block">Included Km</span>
                      <span className="text-[#F7FFF7] font-semibold text-sm">
                        {row.includedKm} km
                      </span>
                    </div>
                    <div>
                      <span className="text-[#CED0CE]/60 block">Extra Km Rate</span>
                      <span className="text-[#F7FFF7]">
                        {formatInrFromPaise(row.extraKmRatePaise)}/km
                      </span>
                    </div>
                    <div>
                      <span className="text-[#CED0CE]/60 block">Driver Allowance</span>
                      <span className="text-[#F7FFF7]">
                        {formatInrFromPaise(row.driverAllowancePaise)}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[#CED0CE]/60 block">Additional Charges</span>
                      <span className="text-[#F7FFF7]">
                        {formatInrFromPaise(row.additionalChargesPaise)}
                      </span>
                    </div>
                  </div>

                  {row.pricingNotes && (
                    <p className="text-xs text-[#CED0CE]/80">
                      Notes: {row.pricingNotes}
                    </p>
                  )}

                  <div className="flex justify-between items-center pt-2 border-t border-[#F7FFF7]/10">
                    <button
                      type="button"
                      onClick={() => openEditPricing(row)}
                      className="text-xs font-semibold text-[#FFD60A] hover:underline flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit Pricing
                    </button>
                    <button
                      type="button"
                      disabled={setPricingActiveMut.isPending}
                      onClick={() =>
                        setPricingActiveMut.mutate({
                          id: row.id,
                          packageId: selectedPackageId,
                          isActive: !row.isActive,
                        })
                      }
                      className={`text-xs px-2.5 py-1 rounded-lg border ${
                        row.isActive
                          ? "border-red-400/30 text-red-300 hover:bg-red-500/10"
                          : "border-green-400/30 text-green-400 hover:bg-green-500/10"
                      }`}
                    >
                      {row.isActive ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 bg-[#2B2D42]/20 rounded-xl border border-[#F7FFF7]/10">
              <IndianRupee className="w-10 h-10 text-[#CED0CE]/30 mx-auto mb-3" />
              <p className="text-[#CED0CE]/70 text-sm">
                No vehicle pricing configured for this package yet.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Vehicle Modal */}
      {vehicleModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#001233]/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-[#2B2D42] border border-[#F7FFF7]/10 rounded-2xl w-full max-w-xl p-6 text-[#F7FFF7] my-8 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-bold text-xl text-[#FFD60A]">
                {editingVehicleId !== null ? "Edit Vehicle" : "Add Vehicle"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  if (
                    vehicleDirty &&
                    !confirm("Discard unsaved vehicle changes?")
                  )
                    return;
                  setVehicleModalOpen(false);
                }}
              >
                <X className="w-5 h-5 text-[#CED0CE]" />
              </button>
            </div>

            <form onSubmit={handleVehicleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Vehicle Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Innova Crysta"
                    value={vName}
                    onChange={(e) => {
                      setVehicleDirty(true);
                      setVName(e.target.value);
                    }}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Category *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SUV, MPV, Sedan"
                    value={vCategory}
                    onChange={(e) => {
                      setVehicleDirty(true);
                      setVCategory(e.target.value);
                    }}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Passenger Capacity *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={vPassengers}
                    onChange={(e) => {
                      setVehicleDirty(true);
                      setVPassengers(e.target.value);
                    }}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Luggage Capacity
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={vLuggage}
                    onChange={(e) => {
                      setVehicleDirty(true);
                      setVLuggage(e.target.value);
                    }}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
              </div>

              <ImageUrlField
                label="Vehicle Image URL or Path"
                value={vImage}
                onChange={(val) => {
                  setVehicleDirty(true);
                  setVImage(val);
                }}
                placeholder="https://... or /images/vehicle.jpg"
              />

              <div>
                <label className="block text-sm text-[#CED0CE] mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={vDesc}
                  onChange={(e) => {
                    setVehicleDirty(true);
                    setVDesc(e.target.value);
                  }}
                  className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                />
              </div>

              <div>
                <label className="block text-sm text-[#CED0CE] mb-2">
                  Vehicle Features
                </label>
                <div className="flex flex-wrap gap-2 mb-2">
                  {COMMON_FEATURES.map((feat) => {
                    const active = vFeatures.includes(feat);
                    return (
                      <button
                        key={feat}
                        type="button"
                        onClick={() => {
                          setVehicleDirty(true);
                          setVFeatures(
                            active
                              ? vFeatures.filter((f) => f !== feat)
                              : [...vFeatures, feat],
                          );
                        }}
                        className={`text-xs px-2.5 py-1 rounded-lg border transition ${
                          active
                            ? "border-[#FFD60A] bg-[#FFD60A]/15 text-[#FFD60A]"
                            : "border-[#F7FFF7]/15 text-[#CED0CE]/75"
                        }`}
                      >
                        {feat}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Add custom feature (e.g. WiFi)"
                    value={vCustomFeature}
                    onChange={(e) => setVCustomFeature(e.target.value)}
                    className="flex-1 bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-lg px-3 py-1.5 text-xs text-[#F7FFF7]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const trimmed = vCustomFeature.trim();
                      if (trimmed && !vFeatures.includes(trimmed)) {
                        setVehicleDirty(true);
                        setVFeatures([...vFeatures, trimmed]);
                      }
                      setVCustomFeature("");
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#F7FFF7]/10 text-xs"
                  >
                    Add
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-[#CED0CE] cursor-pointer">
                <input
                  type="checkbox"
                  checked={vActive}
                  onChange={(e) => {
                    setVehicleDirty(true);
                    setVActive(e.target.checked);
                  }}
                />
                Vehicle is active
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (
                      vehicleDirty &&
                      !confirm("Discard unsaved vehicle changes?")
                    )
                      return;
                    setVehicleModalOpen(false);
                  }}
                  className="px-4 py-2 rounded-xl text-sm text-[#CED0CE]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    createVehicleMut.isPending || updateVehicleMut.isPending
                  }
                  className="bg-[#FFD60A] text-[#001233] px-5 py-2 rounded-xl font-semibold text-sm hover:bg-[#e6c109]"
                >
                  {createVehicleMut.isPending || updateVehicleMut.isPending
                    ? "Saving..."
                    : "Save Vehicle"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Package Vehicle Pricing Modal */}
      {pricingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#001233]/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-[#2B2D42] border border-[#F7FFF7]/10 rounded-2xl w-full max-w-lg p-6 text-[#F7FFF7] my-8 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-bold text-xl text-[#FFD60A]">
                {editingPricingId !== null
                  ? "Edit Vehicle Pricing (INR)"
                  : "Add Vehicle Pricing (INR)"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  if (
                    pricingDirty &&
                    !confirm("Discard unsaved pricing changes?")
                  )
                    return;
                  setPricingModalOpen(false);
                }}
              >
                <X className="w-5 h-5 text-[#CED0CE]" />
              </button>
            </div>

            <form onSubmit={handlePricingSubmit} className="space-y-4">
              {editingPricingId === null && (
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Select Vehicle *
                  </label>
                  <select
                    required
                    value={pVehicleId}
                    onChange={(e) => {
                      setPricingDirty(true);
                      setPVehicleId(e.target.value);
                    }}
                    className="w-full bg-[#001233]/60 border border-[#F7FFF7]/10 rounded-xl px-3 py-2.5 text-sm text-[#F7FFF7]"
                  >
                    {availableVehiclesForPricing.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} ({v.category}, {v.passengerCapacity} seats)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Base Price (₹) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="e.g. 5500"
                    value={pBaseRupees}
                    onChange={(e) => {
                      setPricingDirty(true);
                      setPBaseRupees(e.target.value);
                    }}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Included Km *
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={pIncludedKm}
                    onChange={(e) => {
                      setPricingDirty(true);
                      setPIncludedKm(e.target.value);
                    }}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Extra Km Rate (₹/km)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={pExtraKmRupees}
                    onChange={(e) => {
                      setPricingDirty(true);
                      setPExtraKmRupees(e.target.value);
                    }}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Driver Allowance (₹)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={pDriverRupees}
                    onChange={(e) => {
                      setPricingDirty(true);
                      setPDriverRupees(e.target.value);
                    }}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Pricing Model
                  </label>
                  <select
                    value={pModel}
                    onChange={(e) => {
                      setPricingDirty(true);
                      setPModel(
                        e.target.value as
                          | "fixed_package"
                          | "per_day"
                          | "fixed_duration"
                          | "distance_based",
                      );
                    }}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  >
                    <option value="fixed_package">Fixed Package</option>
                    <option value="per_day">Per-Day Rate (Multi-Day)</option>
                    <option value="fixed_duration">Fixed-Duration Tariff</option>
                    <option value="distance_based">Distance-Based</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Overnight Vehicle Charge (₹)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={pOvernightVehicleRupees}
                    onChange={(e) => {
                      setPricingDirty(true);
                      setPOvernightVehicleRupees(e.target.value);
                    }}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Driver Overnight Allowance (₹)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={pDriverOvernightRupees}
                    onChange={(e) => {
                      setPricingDirty(true);
                      setPDriverOvernightRupees(e.target.value);
                    }}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Parking Estimate (₹)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={pParkingRupees}
                    onChange={(e) => {
                      setPricingDirty(true);
                      setPParkingRupees(e.target.value);
                    }}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Toll Estimate (₹)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={pTollRupees}
                    onChange={(e) => {
                      setPricingDirty(true);
                      setPTollRupees(e.target.value);
                    }}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Additional Charges (₹)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={pAdditionalRupees}
                    onChange={(e) => {
                      setPricingDirty(true);
                      setPAdditionalRupees(e.target.value);
                    }}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
              </div>

              {pModel === "per_day" && pBaseRupees && (
                <div className="bg-[#2B2D42]/40 border border-[#FFD60A]/25 rounded-xl p-3 text-xs text-[#CED0CE] space-y-1">
                  <p className="font-semibold text-[#FFD60A]">
                    Per-Day Multi-Day Preview (Base + Allowances + Tolls/Parking):
                  </p>
                  <p>
                    1 Day: ₹
                    {(
                      Number(pBaseRupees || 0) +
                      Number(pDriverRupees || 0) +
                      Number(pParkingRupees || 0) +
                      Number(pTollRupees || 0) +
                      Number(pAdditionalRupees || 0)
                    ).toFixed(0)}{" "}
                    • 2 Days (1N): ₹
                    {(
                      Number(pBaseRupees || 0) * 2 +
                      Number(pDriverRupees || 0) * 2 +
                      Number(pOvernightVehicleRupees || 0) +
                      Number(pDriverOvernightRupees || 0) +
                      Number(pParkingRupees || 0) +
                      Number(pTollRupees || 0) +
                      Number(pAdditionalRupees || 0)
                    ).toFixed(0)}{" "}
                    • 3 Days (2N): ₹
                    {(
                      Number(pBaseRupees || 0) * 3 +
                      Number(pDriverRupees || 0) * 3 +
                      Number(pOvernightVehicleRupees || 0) * 2 +
                      Number(pDriverOvernightRupees || 0) * 2 +
                      Number(pParkingRupees || 0) +
                      Number(pTollRupees || 0) +
                      Number(pAdditionalRupees || 0)
                    ).toFixed(0)}
                  </p>
                </div>
              )}

              <label className="flex items-center gap-2 text-sm text-[#CED0CE] cursor-pointer">
                <input
                  type="checkbox"
                  checked={pSeasonalApplicable}
                  onChange={(e) => {
                    setPricingDirty(true);
                    setPSeasonalApplicable(e.target.checked);
                  }}
                />
                Apply seasonal pricing rules
              </label>

              <div>
                <label className="block text-sm text-[#CED0CE] mb-1">
                  Pricing Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="Toll, state permit, or night-halt notes..."
                  value={pNotes}
                  onChange={(e) => {
                    setPricingDirty(true);
                    setPNotes(e.target.value);
                  }}
                  className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-[#CED0CE] cursor-pointer">
                <input
                  type="checkbox"
                  checked={pActive}
                  onChange={(e) => {
                    setPricingDirty(true);
                    setPActive(e.target.checked);
                  }}
                />
                Active for customer selection
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (
                      pricingDirty &&
                      !confirm("Discard unsaved pricing changes?")
                    )
                      return;
                    setPricingModalOpen(false);
                  }}
                  className="px-4 py-2 rounded-xl text-sm text-[#CED0CE]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    createPricingMut.isPending || updatePricingMut.isPending
                  }
                  className="bg-[#FFD60A] text-[#001233] px-5 py-2 rounded-xl font-semibold text-sm hover:bg-[#e6c109]"
                >
                  {createPricingMut.isPending || updatePricingMut.isPending
                    ? "Saving..."
                    : "Save Rate"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
