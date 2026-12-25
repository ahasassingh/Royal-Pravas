import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Loader2, Plus, Search, Sparkles, X } from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../../ui/AdminUiPrimitives";
import {
  formatPaiseInr,
  paiseToInrInput,
  parseInrToPaise,
} from "./pricing-format";

interface AddonRow {
  addon: {
    id: number;
    packageId: number;
    name: string;
    description: string | null;
    pricePaise: number;
    pricingType: "fixed" | "per_person";
    isOptional: boolean;
    isActive: boolean;
  };
  packageTitle: string;
  packageDestination: string;
}

interface AddonsManagerProps {
  selectedPackageId?: number;
  scopedDestinationKey?: string;
}

export default function AddonsManager({
  selectedPackageId,
  scopedDestinationKey,
}: AddonsManagerProps) {
  const utils = trpc.useUtils();
  const [search, setSearch] = useState("");
  const [packageFilter, setPackageFilter] = useState<string>(
    selectedPackageId ? String(selectedPackageId) : "all",
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<AddonRow | null>(null);

  const [formPkgId, setFormPkgId] = useState<number>(selectedPackageId ?? 0);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [priceInr, setPriceInr] = useState("");
  const [pricingType, setPricingType] = useState<"fixed" | "per_person">("fixed");
  const [isOptional, setIsOptional] = useState(true);
  const [isActive, setIsActive] = useState(true);
  const [isDirty, setIsDirty] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const packagesQuery = trpc.localTour.admin.listPackages.useQuery(undefined, {
    staleTime: 20_000,
  });
  const addonsQuery = trpc.localTour.admin.listAllAddons.useQuery(undefined, {
    staleTime: 20_000,
  });

  const packages = useMemo(() => {
    const all = packagesQuery.data ?? [];
    if (!scopedDestinationKey) return all;
    return all.filter(
      (p) =>
        p.destination.trim().toLowerCase() ===
        scopedDestinationKey.trim().toLowerCase(),
    );
  }, [packagesQuery.data, scopedDestinationKey]);

  const rows = useMemo(() => {
    const all = (addonsQuery.data ?? []) as AddonRow[];
    return all.filter((r) => {
      if (
        scopedDestinationKey &&
        r.packageDestination.trim().toLowerCase() !==
          scopedDestinationKey.trim().toLowerCase()
      ) {
        return false;
      }
      if (
        packageFilter !== "all" &&
        String(r.addon.packageId) !== packageFilter
      ) {
        return false;
      }
      if (
        search.trim() &&
        !r.addon.name.toLowerCase().includes(search.trim().toLowerCase()) &&
        !r.packageTitle.toLowerCase().includes(search.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [addonsQuery.data, scopedDestinationKey, packageFilter, search]);

  const openEditor = (row: AddonRow | null) => {
    setEditing(row);
    if (row) {
      setFormPkgId(row.addon.packageId);
      setName(row.addon.name);
      setDescription(row.addon.description ?? "");
      setPriceInr(paiseToInrInput(row.addon.pricePaise));
      setPricingType(row.addon.pricingType);
      setIsOptional(row.addon.isOptional);
      setIsActive(row.addon.isActive);
    } else {
      setFormPkgId(selectedPackageId ?? packages[0]?.id ?? 0);
      setName("");
      setDescription("");
      setPriceInr("");
      setPricingType("fixed");
      setIsOptional(true);
      setIsActive(true);
    }
    setIsDirty(false);
    setFormError(null);
    setDrawerOpen(true);
  };

  const requestClose = () => {
    if (isDirty) {
      if (!window.confirm("Discard unsaved add-on changes?")) return;
    }
    setDrawerOpen(false);
  };

  useEffect(() => {
    if (!drawerOpen) return;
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
    await utils.localTour.admin.listAllAddons.invalidate();
  };

  const createMutation = trpc.localTour.admin.createAddon.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Add-on service created.");
      setIsDirty(false);
      setDrawerOpen(false);
    },
    onError: (err) => setFormError(err.message || "Failed to create add-on."),
  });

  const updateMutation = trpc.localTour.admin.updateAddon.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Add-on service updated.");
      setIsDirty(false);
      setDrawerOpen(false);
    },
    onError: (err) => setFormError(err.message || "Failed to update add-on."),
  });

  const setActiveMutation = trpc.localTour.admin.setAddonActive.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Add-on status updated.");
    },
    onError: (err) => toast.error(err.message || "Failed to update add-on."),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError("Service name is required.");
      return;
    }
    const parsedPrice = parseInrToPaise(priceInr);
    if (!parsedPrice.ok || parsedPrice.paise === null) {
      setFormError(parsedPrice.ok ? "Price is required." : parsedPrice.error);
      return;
    }
    if (editing) {
      updateMutation.mutate({
        id: editing.addon.id,
        packageId: editing.addon.packageId,
        name: name.trim(),
        description: description.trim() || null,
        pricePaise: parsedPrice.paise,
        pricingType,
        isOptional,
        isActive,
      });
    } else {
      if (!formPkgId) {
        setFormError("Select a package for this add-on.");
        return;
      }
      createMutation.mutate({
        packageId: formPkgId,
        name: name.trim(),
        description: description.trim() || null,
        pricePaise: parsedPrice.paise,
        pricingType,
        isOptional,
        isActive,
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="rp-admin-heading font-bold text-xl sm:text-2xl text-[#102A43]">
            Add-on Services
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Configure optional and required extras with fixed per-group or per-person pricing.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openEditor(null)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Service
        </button>
      </div>

      <AdminCard className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search add-on or package..."
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#CBD5E1] text-xs"
            />
          </div>
          <select
            aria-label="Filter add-ons by package"
            value={packageFilter}
            onChange={(e) => setPackageFilter(e.target.value)}
            className="h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs bg-white"
          >
            <option value="all">All Packages</option>
            {packages.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
      </AdminCard>

      {addonsQuery.isLoading ? (
        <AdminCard className="p-5">
          <AdminLoadingSkeleton rows={4} />
        </AdminCard>
      ) : addonsQuery.isError ? (
        <AdminErrorState
          title="Unable to load add-ons"
          message="Please try again."
          onRetry={() => addonsQuery.refetch()}
        />
      ) : rows.length === 0 ? (
        <AdminEmptyState
          icon={<Sparkles className="w-5 h-5" />}
          title="No add-on services found"
          description="Add guides, ferry tickets, or optional extras for your packages."
        />
      ) : (
        <AdminCard className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-4">Add-on Service</th>
                  <th className="py-3 px-3">Applicable Package</th>
                  <th className="py-3 px-3">Pricing</th>
                  <th className="py-3 px-3">Requirement</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-xs">
                {rows.map((r) => (
                  <tr key={r.addon.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#102A43]">{r.addon.name}</p>
                      {r.addon.description && (
                        <p className="text-[11px] text-[#64748B] truncate max-w-xs">
                          {r.addon.description}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-3 text-[#334155]">{r.packageTitle}</td>
                    <td className="py-3 px-3 font-semibold text-[#102A43] tabular-nums">
                      {formatPaiseInr(r.addon.pricePaise)}{" "}
                      <span className="font-normal text-[#64748B]">
                        {r.addon.pricingType === "per_person"
                          ? "per person"
                          : "per group"}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <AdminStatusBadge
                        label={r.addon.isOptional ? "Optional" : "Required"}
                        tone={r.addon.isOptional ? "info" : "warning"}
                      />
                    </td>
                    <td className="py-3 px-3">
                      <AdminStatusBadge
                        label={r.addon.isActive ? "Active" : "Inactive"}
                        tone={r.addon.isActive ? "success" : "neutral"}
                      />
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditor(r)}
                          className="px-3 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-semibold"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveMutation.mutate({
                              id: r.addon.id,
                              packageId: r.addon.packageId,
                              isActive: !r.addon.isActive,
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]"
                        >
                          {r.addon.isActive ? "Deactivate" : "Activate"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </AdminCard>
      )}

      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#071D33]/40 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label={editing ? `Edit ${editing.addon.name}` : "Add service"}
          onClick={(e) => {
            if (e.target === e.currentTarget) requestClose();
          }}
        >
          <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-[#E2E8F0] flex flex-col">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <h2 className="rp-admin-heading font-bold text-base text-[#102A43]">
                {editing ? `Edit Add-on: ${editing.addon.name}` : "Add Service"}
              </h2>
              <button
                type="button"
                onClick={requestClose}
                aria-label="Close add-on drawer"
                className="p-1.5 rounded-lg text-[#64748B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
              {formError && (
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#DC2626]">
                  {formError}
                </div>
              )}
              {!editing && (
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Package *
                  </label>
                  <select
                    value={formPkgId}
                    onChange={(e) => {
                      setFormPkgId(Number(e.target.value));
                      setIsDirty(true);
                    }}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs bg-white"
                  >
                    {packages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Service Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="e.g., Certified Local Guide"
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Pricing Type
                  </label>
                  <select
                    value={pricingType}
                    onChange={(e) => {
                      setPricingType(e.target.value as "fixed" | "per_person");
                      setIsDirty(true);
                    }}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs bg-white"
                  >
                    <option value="fixed">Per Group (Fixed)</option>
                    <option value="per_person">Per Person</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Price (₹) *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={priceInr}
                    onChange={(e) => {
                      setPriceInr(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="500"
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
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
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
                />
              </div>
              <div className="flex flex-col gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#102A43]">
                  <input
                    type="checkbox"
                    checked={isOptional}
                    onChange={(e) => {
                      setIsOptional(e.target.checked);
                      setIsDirty(true);
                    }}
                  />
                  Optional add-on (uncheck if mandatory)
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[#102A43]">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => {
                      setIsActive(e.target.checked);
                      setIsDirty(true);
                    }}
                  />
                  Active
                </label>
              </div>
            </form>
            <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex justify-end gap-2">
              <button
                type="button"
                onClick={requestClose}
                className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={createMutation.isPending || updateMutation.isPending}
                onClick={handleSubmit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43]"
              >
                {(createMutation.isPending || updateMutation.isPending) && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                Save Service
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
