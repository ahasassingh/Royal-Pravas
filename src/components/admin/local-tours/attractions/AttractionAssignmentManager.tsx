import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import { AdminCard, AdminEmptyState, AdminStatusBadge } from "../../ui/AdminUiPrimitives";

interface AttractionAssignmentManagerProps {
  packageId: number;
  packageTitle: string;
  destinationKey: string;
}

export default function AttractionAssignmentManager({
  packageId,
  packageTitle,
  destinationKey,
}: AttractionAssignmentManagerProps) {
  const utils = trpc.useUtils();
  const [search, setSearch] = useState("");
  const [editingOverrideId, setEditingOverrideId] = useState<number | null>(
    null,
  );
  const [overrideInput, setOverrideInput] = useState("");

  const configQuery = trpc.localTour.admin.getPackagePlanningConfig.useQuery(
    { packageId },
    { enabled: packageId > 0 },
  );

  const catalogueQuery = trpc.localTour.admin.listAttractions.useQuery(
    undefined,
    { staleTime: 20_000 },
  );

  const invalidateAll = async () => {
    await Promise.all([
      utils.localTour.admin.getPackagePlanningConfig.invalidate({ packageId }),
      utils.localTour.admin.listDestinationSummaries.invalidate(),
    ]);
  };

  const assignMutation =
    trpc.localTour.admin.assignAttractionToPackage.useMutation({
      onSuccess: async () => {
        await invalidateAll();
        toast.success("Attraction assigned to package.");
      },
      onError: (err) => toast.error(err.message || "Failed to assign."),
    });

  const removeMutation =
    trpc.localTour.admin.removeAttractionFromPackage.useMutation({
      onSuccess: async () => {
        await invalidateAll();
        toast.success("Attraction removed from this package (shared record preserved).");
      },
      onError: (err) => toast.error(err.message || "Failed to remove."),
    });

  const updateMappingMutation =
    trpc.localTour.admin.updatePackageAttraction.useMutation({
      onSuccess: async () => {
        await invalidateAll();
        setEditingOverrideId(null);
        toast.success("Package assignment updated.");
      },
      onError: (err) => toast.error(err.message || "Failed to update."),
    });

  const reorderMutation =
    trpc.localTour.admin.reorderPackageAttractions.useMutation({
      onSuccess: async () => {
        await invalidateAll();
      },
      onError: (err) => toast.error(err.message || "Failed to reorder."),
    });

  const assigned = useMemo(
    () => configQuery.data?.attractions ?? [],
    [configQuery.data],
  );
  const assignedIds = useMemo(
    () => new Set(assigned.map((a) => a.attractionId)),
    [assigned],
  );

  const availableSameDestination = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (catalogueQuery.data ?? []).filter((a) => {
      if (a.destinationKey !== destinationKey) return false;
      if (assignedIds.has(a.id)) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) || a.zone.toLowerCase().includes(q)
      );
    });
  }, [catalogueQuery.data, destinationKey, assignedIds, search]);

  const filteredAssigned = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return assigned;
    return assigned.filter(
      (a) =>
        a.attraction.name.toLowerCase().includes(q) ||
        a.attraction.zone.toLowerCase().includes(q),
    );
  }, [assigned, search]);

  const isFiltered = search.trim().length > 0;

  const moveItem = (index: number, direction: -1 | 1) => {
    if (isFiltered) return;
    const target = index + direction;
    if (target < 0 || target >= assigned.length) return;
    const nextOrder = assigned.map((a) => a.id);
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(target, 0, moved);
    reorderMutation.mutate({ packageId, mappingIds: nextOrder });
  };

  return (
    <div className="space-y-4">
      <AdminCard className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="rp-admin-heading font-bold text-sm text-[#102A43]">
            Package Attraction Assignments — {packageTitle}
          </h3>
          <p className="text-xs text-[#64748B]">
            Only attractions matching this destination can be assigned.
            Removing an assignment does not delete the shared attraction.
          </p>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter assigned or available..."
            className="w-full h-9 pl-8 pr-3 rounded-xl border border-[#E2E8F0] text-xs text-[#102A43]"
          />
        </div>
      </AdminCard>

      {isFiltered && (
        <p className="text-xs text-[#B45309] bg-[#FFFBEB] border border-amber-200 rounded-xl px-3.5 py-2">
          Clear the search filter to reorder attractions safely across the full
          package list.
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Assigned */}
        <AdminCard className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="rp-admin-heading font-bold text-xs uppercase tracking-wider text-[#102A43]">
              Assigned to Package ({assigned.length})
            </h4>
          </div>

          {filteredAssigned.length === 0 ? (
            <AdminEmptyState
              icon={<Clock className="w-4 h-4" />}
              title="No assigned attractions"
              description="Assign attractions from the same-destination catalogue on the right."
            />
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {filteredAssigned.map((item, idx) => {
                const effectiveMin =
                  item.visitDurationOverrideMinutes ??
                  item.attraction.estimatedVisitMinutes;
                return (
                  <div
                    key={item.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[#102A43] truncate">
                          {idx + 1}. {item.attraction.name}
                        </span>
                        {!item.attraction.isActive && (
                          <AdminStatusBadge label="Inactive" tone="neutral" />
                        )}
                      </div>
                      <p className="text-[11px] text-[#64748B]">
                        {item.attraction.zone} • {effectiveMin} min
                        {item.visitDurationOverrideMinutes
                          ? " (override)"
                          : ""}
                      </p>

                      {editingOverrideId === item.id && (
                        <div className="flex items-center gap-1.5 mt-1.5">
                          <input
                            type="number"
                            min={10}
                            max={720}
                            value={overrideInput}
                            onChange={(e) => setOverrideInput(e.target.value)}
                            placeholder="Default"
                            className="w-20 h-7 rounded-lg border border-[#CBD5E1] px-2 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateMappingMutation.mutate({
                                id: item.id,
                                visitDurationOverrideMinutes: overrideInput.trim()
                                  ? Number.parseInt(overrideInput, 10)
                                  : null,
                              })
                            }
                            className="px-2 py-1 rounded-lg bg-[#102A43] text-white text-[11px] font-semibold"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingOverrideId(null)}
                            className="px-2 py-1 rounded-lg border border-[#E2E8F0] text-[11px]"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isFiltered || idx === 0}
                        aria-label={`Move ${item.attraction.name} up`}
                        onClick={() => moveItem(idx, -1)}
                        className="p-1.5 rounded-lg border border-[#E2E8F0] disabled:opacity-30 hover:bg-[#F8FAFC]"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isFiltered || idx === filteredAssigned.length - 1}
                        aria-label={`Move ${item.attraction.name} down`}
                        onClick={() => moveItem(idx, 1)}
                        className="p-1.5 rounded-lg border border-[#E2E8F0] disabled:opacity-30 hover:bg-[#F8FAFC]"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingOverrideId(item.id);
                          setOverrideInput(
                            item.visitDurationOverrideMinutes
                              ? String(item.visitDurationOverrideMinutes)
                              : "",
                          );
                        }}
                        className="px-2 py-1 rounded-lg border border-[#E2E8F0] text-[11px] font-semibold text-[#102A43] hover:bg-[#F8FAFC]"
                      >
                        Duration
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${item.attraction.name} from package`}
                        onClick={() =>
                          removeMutation.mutate({
                            id: item.id,
                          })
                        }
                        className="p-1.5 rounded-lg border border-rose-200 text-[#DC2626] hover:bg-rose-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </AdminCard>

        {/* Available Unassigned */}
        <AdminCard className="p-4 space-y-3">
          <h4 className="rp-admin-heading font-bold text-xs uppercase tracking-wider text-[#102A43]">
            Available in Destination ({availableSameDestination.length})
          </h4>
          {availableSameDestination.length === 0 ? (
            <p className="text-xs text-[#64748B] py-6 text-center">
              All destination attractions are assigned or none match your
              search.
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8F0] max-h-[420px] overflow-y-auto">
              {availableSameDestination.map((a) => (
                <div
                  key={a.id}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-[#102A43] truncate">
                      {a.name}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      {a.zone} • {a.estimatedVisitMinutes} min
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={assignMutation.isPending}
                    onClick={() =>
                      assignMutation.mutate({
                        packageId,
                        attractionId: a.id,
                        displayOrder: assigned.length,
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] inline-flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Assign
                  </button>
                </div>
              ))}
            </div>
          )}
        </AdminCard>
      </div>
    </div>
  );
}
