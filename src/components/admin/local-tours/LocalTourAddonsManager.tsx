import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Sparkles, Plus, Edit3, Power, Loader2, X } from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  formatInrFromPaise,
  paiseToRupeesInput,
  rupeesToPaise,
} from "./utils";

interface LocalTourAddonsManagerProps {
  selectedPackageId: number | null;
  onSelectPackageId: (id: number | null) => void;
}

export default function LocalTourAddonsManager({
  selectedPackageId,
  onSelectPackageId,
}: LocalTourAddonsManagerProps) {
  const utils = trpc.useUtils();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [priceRupees, setPriceRupees] = useState("");
  const [pricingType, setPricingType] = useState<"fixed" | "per_person">(
    "fixed",
  );
  const [isOptional, setIsOptional] = useState(true);
  const [isActive, setIsActive] = useState(true);

  const { data: packages } = trpc.localTour.admin.listPackages.useQuery();

  useEffect(() => {
    if (!selectedPackageId && packages && packages.length > 0) {
      onSelectPackageId(packages[0].id);
    }
  }, [packages, selectedPackageId, onSelectPackageId]);

  const { data: addons, isLoading } =
    trpc.localTour.admin.listAddons.useQuery(
      { packageId: selectedPackageId ?? 0 },
      { enabled: Boolean(selectedPackageId) },
    );

  const invalidateAddons = async () => {
    if (selectedPackageId) {
      await utils.localTour.admin.listAddons.invalidate({
        packageId: selectedPackageId,
      });
    }
  };

  const createMut = trpc.localTour.admin.createAddon.useMutation({
    onSuccess: async () => {
      toast.success("Add-on created.");
      await invalidateAddons();
      setModalOpen(false);
    },
    onError: (err) => toast.error(err.message),
  });

  const updateMut = trpc.localTour.admin.updateAddon.useMutation({
    onSuccess: async () => {
      toast.success("Add-on updated.");
      await invalidateAddons();
      setModalOpen(false);
    },
    onError: (err) => toast.error(err.message),
  });

  const setActiveMut = trpc.localTour.admin.setAddonActive.useMutation({
    onSuccess: async (row) => {
      toast.success(row?.isActive ? "Add-on activated." : "Add-on deactivated.");
      await invalidateAddons();
    },
    onError: (err) => toast.error(err.message),
  });

  const openCreate = () => {
    setEditingId(null);
    setName("");
    setDescription("");
    setPriceRupees("");
    setPricingType("fixed");
    setIsOptional(true);
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (addon: NonNullable<typeof addons>[number]) => {
    setEditingId(addon.id);
    setName(addon.name);
    setDescription(addon.description ?? "");
    setPriceRupees(paiseToRupeesInput(addon.pricePaise));
    setPricingType(addon.pricingType);
    setIsOptional(addon.isOptional);
    setIsActive(addon.isActive);
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPackageId) return;
    try {
      const pricePaise = rupeesToPaise(priceRupees);
      if (editingId !== null) {
        updateMut.mutate({
          id: editingId,
          packageId: selectedPackageId,
          name: name.trim(),
          description: description.trim() || null,
          pricePaise,
          pricingType,
          isOptional,
          isActive,
        });
      } else {
        createMut.mutate({
          packageId: selectedPackageId,
          name: name.trim(),
          description: description.trim() || null,
          pricePaise,
          pricingType,
          isOptional,
          isActive,
        });
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid price.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-[#F7FFF7] text-2xl">
          Package Add-ons
        </h1>
        <p className="text-sm text-[#CED0CE]/70 mt-0.5">
          Manage optional or required activities and services in INR.
        </p>
      </div>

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
            className="w-full sm:max-w-md bg-[#001233]/60 border border-[#F7FFF7]/10 rounded-xl px-3 py-2 text-sm text-[#F7FFF7]"
          >
            {packages && packages.length > 0 ? (
              packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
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
          onClick={openCreate}
          className="bg-[#FFD60A] text-[#001233] px-4 py-2 rounded-xl font-semibold text-sm hover:bg-[#e6c109] disabled:opacity-40 flex items-center gap-2 self-start sm:self-end"
        >
          <Plus className="w-4 h-4" />
          Add Add-on
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="w-8 h-8 text-[#FFD60A] animate-spin" />
        </div>
      ) : addons && addons.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addons.map((addon) => (
            <div
              key={addon.id}
              className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-5 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display font-bold text-[#F7FFF7]">
                      {addon.name}
                    </h3>
                    <div className="flex gap-2 mt-1">
                      <span className="text-[11px] px-2 py-0.5 rounded bg-[#001233]/60 text-[#FFD60A] font-mono-display">
                        {addon.pricingType === "per_person"
                          ? "Per Person"
                          : "Fixed"}
                      </span>
                      <span className="text-[11px] px-2 py-0.5 rounded bg-[#001233]/60 text-[#CED0CE]">
                        {addon.isOptional ? "Optional" : "Required"}
                      </span>
                    </div>
                  </div>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${
                      addon.isActive
                        ? "bg-green-500/20 text-green-400"
                        : "bg-red-500/20 text-red-400"
                    }`}
                  >
                    {addon.isActive ? "Active" : "Inactive"}
                  </span>
                </div>

                {addon.description && (
                  <p className="text-xs text-[#CED0CE]/80 mt-2">
                    {addon.description}
                  </p>
                )}

                <p className="text-lg font-mono-display font-bold text-[#FFD60A] mt-3">
                  {formatInrFromPaise(addon.pricePaise)}
                </p>
              </div>

              <div className="flex justify-between items-center pt-3 border-t border-[#F7FFF7]/10">
                <button
                  type="button"
                  onClick={() => openEdit(addon)}
                  className="text-xs font-semibold text-[#FFD60A] hover:underline flex items-center gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  disabled={setActiveMut.isPending}
                  onClick={() => {
                    if (
                      addon.isActive &&
                      !confirm(`Deactivate add-on "${addon.name}"?`)
                    )
                      return;
                    if (selectedPackageId) {
                      setActiveMut.mutate({
                        id: addon.id,
                        packageId: selectedPackageId,
                        isActive: !addon.isActive,
                      });
                    }
                  }}
                  className={`text-xs px-2.5 py-1 rounded-lg border flex items-center gap-1 ${
                    addon.isActive
                      ? "border-red-400/30 text-red-300"
                      : "border-green-400/30 text-green-400"
                  }`}
                >
                  <Power className="w-3 h-3" />
                  {addon.isActive ? "Deactivate" : "Activate"}
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12 bg-[#2B2D42]/20 rounded-xl border border-[#F7FFF7]/10">
          <Sparkles className="w-10 h-10 text-[#CED0CE]/30 mx-auto mb-3" />
          <p className="text-[#CED0CE]/70 text-sm">
            No add-ons configured for this package yet.
          </p>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#001233]/80 backdrop-blur-sm">
          <div className="bg-[#2B2D42] border border-[#F7FFF7]/10 rounded-2xl w-full max-w-md p-6 text-[#F7FFF7] shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-bold text-xl text-[#FFD60A]">
                {editingId !== null ? "Edit Add-on" : "Add Package Add-on"}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5 text-[#CED0CE]" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm text-[#CED0CE] mb-1">
                  Add-on Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Certified Local Guide"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Price (₹) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    required
                    placeholder="500"
                    value={priceRupees}
                    onChange={(e) => setPriceRupees(e.target.value)}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Pricing Type
                  </label>
                  <select
                    value={pricingType}
                    onChange={(e) =>
                      setPricingType(e.target.value as "fixed" | "per_person")
                    }
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-3 py-2 text-sm text-[#F7FFF7]"
                  >
                    <option value="fixed">Fixed</option>
                    <option value="per_person">Per Person</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm text-[#CED0CE] mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                />
              </div>

              <div className="flex gap-6 text-sm text-[#CED0CE]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isOptional}
                    onChange={(e) => setIsOptional(e.target.checked)}
                  />
                  Optional add-on
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                  />
                  Active
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm text-[#CED0CE]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMut.isPending || updateMut.isPending}
                  className="bg-[#FFD60A] text-[#001233] px-5 py-2 rounded-xl font-semibold text-sm hover:bg-[#e6c109]"
                >
                  Save Add-on
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
