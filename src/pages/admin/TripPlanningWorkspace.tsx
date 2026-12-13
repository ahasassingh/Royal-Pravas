import { useState } from "react";
import { Link, useParams } from "react-router";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/providers/trpc";
import { canAccessLocalTours } from "@/components/admin/local-tours/utils";
import {
  TRIP_PLAN_STATUSES,
  type TripPlanStatus,
} from "../../../contracts/trip-planning";
import { TripOverviewTab } from "@/components/admin/trip-planning/TripOverviewTab";
import { ItineraryBuilderTab } from "@/components/admin/trip-planning/ItineraryBuilderTab";
import { AccommodationTab } from "@/components/admin/trip-planning/AccommodationTab";
import { TransportationTab } from "@/components/admin/trip-planning/TransportationTab";
import { ActivitiesTab } from "@/components/admin/trip-planning/ActivitiesTab";
import { CostBreakdownTab } from "@/components/admin/trip-planning/CostBreakdownTab";
import {
  AlertCircle,
  ArrowLeft,
  Calculator,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  Compass,
  FileText,
  Hotel,
  Loader2,
  MapPin,
  Pencil,
  User,
  X,
} from "lucide-react";

type WorkspaceTab =
  | "overview"
  | "itinerary"
  | "accommodation"
  | "transportation"
  | "activities"
  | "costs";

const WORKSPACE_TABS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: typeof FileText;
}> = [
  { id: "overview", label: "Trip Overview", icon: FileText },
  { id: "itinerary", label: "Itinerary Builder", icon: Calendar },
  { id: "accommodation", label: "Accommodation", icon: Hotel },
  { id: "transportation", label: "Transportation", icon: Car },
  { id: "activities", label: "Activities & Sightseeing", icon: Compass },
  { id: "costs", label: "Cost Breakdown", icon: Calculator },
];

const STATUS_LABELS: Record<TripPlanStatus, string> = {
  draft: "Draft",
  planning: "Planning",
  itinerary_ready: "Itinerary Ready",
  quotation_ready: "Quotation Ready",
  quotation_sent: "Quotation Sent",
  archived: "Archived",
};

export default function TripPlanningWorkspace() {
  const { tripPlanId } = useParams<{ tripPlanId: string }>();
  const parsedId = Number(tripPlanId);
  const isValidPlanId = Number.isInteger(parsedId) && parsedId > 0;

  const { user, isLoading: authLoading } = useAuth();
  const hasAccess = !!user && user.role === "admin" && canAccessLocalTours(user);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>("overview");
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");

  const utils = trpc.useUtils();

  const workspaceQuery = trpc.tripPlan.getById.useQuery(
    { id: parsedId },
    { enabled: isValidPlanId && hasAccess },
  );

  async function invalidateWorkspace() {
    await Promise.all([
      utils.tripPlan.getById.invalidate({ id: parsedId }),
      utils.tripPlan.list.invalidate(),
    ]);
  }

  const updatePlanMutation = trpc.tripPlan.update.useMutation({
    onSuccess: async () => {
      await invalidateWorkspace();
      toast.success("Trip plan saved.");
    },
    onError: (err) => {
      toast.error(err.message || "Failed to update trip plan.");
    },
  });

  const createDayMutation = trpc.tripPlan.createDay.useMutation({
    onSuccess: async () => {
      await invalidateWorkspace();
      toast.success("Itinerary day added.");
    },
    onError: (err) => toast.error(err.message || "Failed to add day."),
  });

  const updateDayMutation = trpc.tripPlan.updateDay.useMutation({
    onSuccess: async () => {
      await invalidateWorkspace();
      toast.success("Itinerary day updated.");
    },
    onError: (err) => toast.error(err.message || "Failed to update day."),
  });

  const deleteDayMutation = trpc.tripPlan.deleteDay.useMutation({
    onSuccess: async () => {
      await invalidateWorkspace();
      toast.success("Itinerary day deleted.");
    },
    onError: (err) => toast.error(err.message || "Failed to delete day."),
  });

  const reorderDaysMutation = trpc.tripPlan.reorderDays.useMutation({
    onSuccess: async () => {
      await invalidateWorkspace();
      toast.success("Itinerary days reordered.");
    },
    onError: (err) => toast.error(err.message || "Failed to reorder days."),
  });

  const createItemMutation = trpc.tripPlan.createItem.useMutation({
    onSuccess: async () => {
      await invalidateWorkspace();
      toast.success("Item saved to itinerary.");
    },
    onError: (err) => toast.error(err.message || "Failed to add item."),
  });

  const updateItemMutation = trpc.tripPlan.updateItem.useMutation({
    onSuccess: async () => {
      await invalidateWorkspace();
      toast.success("Itinerary item updated.");
    },
    onError: (err) => toast.error(err.message || "Failed to update item."),
  });

  const deleteItemMutation = trpc.tripPlan.deleteItem.useMutation({
    onSuccess: async () => {
      await invalidateWorkspace();
      toast.success("Itinerary item deleted.");
    },
    onError: (err) => toast.error(err.message || "Failed to delete item."),
  });

  const reorderItemsMutation = trpc.tripPlan.reorderItems.useMutation({
    onSuccess: async () => {
      await invalidateWorkspace();
      toast.success("Activities reordered.");
    },
    onError: (err) =>
      toast.error(err.message || "Failed to reorder activities."),
  });

  const createCostItemMutation = trpc.tripPlan.createCostItem.useMutation({
    onSuccess: async () => {
      await invalidateWorkspace();
      toast.success("Cost item added.");
    },
    onError: (err) => toast.error(err.message || "Failed to add cost item."),
  });

  const updateCostItemMutation = trpc.tripPlan.updateCostItem.useMutation({
    onSuccess: async () => {
      await invalidateWorkspace();
      toast.success("Cost item updated.");
    },
    onError: (err) =>
      toast.error(err.message || "Failed to update cost item."),
  });

  const deleteCostItemMutation = trpc.tripPlan.deleteCostItem.useMutation({
    onSuccess: async () => {
      await invalidateWorkspace();
      toast.success("Cost item removed.");
    },
    onError: (err) =>
      toast.error(err.message || "Failed to delete cost item."),
  });

  const generateAiDraftMutation = trpc.tripPlan.generateAiDraft.useMutation({
    onSuccess: async () => {
      await invalidateWorkspace();
      toast.success(
        "AI itinerary draft generated. Please review before applying.",
      );
    },
    onError: (err) =>
      toast.error(err.message || "Failed to generate AI itinerary draft."),
  });

  const regenerateAiDayMutation = trpc.tripPlan.regenerateAiDay.useMutation({
    onError: (err) =>
      toast.error(err.message || "Failed to regenerate itinerary day."),
  });

  const updateAiDraftMutation = trpc.tripPlan.updateAiDraft.useMutation({
    onSuccess: async () => {
      await invalidateWorkspace();
      toast.success("AI draft changes saved.");
    },
    onError: (err) =>
      toast.error(err.message || "Failed to update AI draft."),
  });

  const discardAiDraftMutation = trpc.tripPlan.discardAiDraft.useMutation({
    onSuccess: async () => {
      await invalidateWorkspace();
      toast.success("AI draft discarded. Existing itinerary preserved.");
    },
    onError: (err) =>
      toast.error(err.message || "Failed to discard AI draft."),
  });

  const applyAiDraftMutation = trpc.tripPlan.applyAiDraft.useMutation({
    onSuccess: async () => {
      await invalidateWorkspace();
      toast.success("AI draft applied to itinerary.");
    },
    onError: (err) =>
      toast.error(err.message || "Failed to apply AI draft."),
  });

  const isAnyMutating =
    updatePlanMutation.isPending ||
    createDayMutation.isPending ||
    updateDayMutation.isPending ||
    deleteDayMutation.isPending ||
    reorderDaysMutation.isPending ||
    createItemMutation.isPending ||
    updateItemMutation.isPending ||
    deleteItemMutation.isPending ||
    reorderItemsMutation.isPending ||
    createCostItemMutation.isPending ||
    updateCostItemMutation.isPending ||
    deleteCostItemMutation.isPending ||
    generateAiDraftMutation.isPending ||
    regenerateAiDayMutation.isPending ||
    updateAiDraftMutation.isPending ||
    discardAiDraftMutation.isPending ||
    applyAiDraftMutation.isPending;

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#001233] flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-[#FFD60A] animate-spin" />
      </div>
    );
  }

  if (!hasAccess) {
    return (
      <div className="min-h-screen bg-[#001233] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#041537] border border-white/10 rounded-3xl p-8 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-red-400 mx-auto" />
          <h1 className="text-xl font-bold text-white">Access Denied</h1>
          <p className="text-sm text-gray-300">
            You do not have permission to access the Trip Planning Workspace.
          </p>
          <Link
            to="/admin"
            className="inline-flex items-center gap-2 bg-[#FFD60A] text-[#001233] font-bold text-sm px-5 py-2.5 rounded-xl"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Admin
          </Link>
        </div>
      </div>
    );
  }

  if (!isValidPlanId) {
    return (
      <div className="min-h-screen bg-[#001233] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#041537] border border-white/10 rounded-3xl p-8 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-[#FFD60A] mx-auto" />
          <h1 className="text-xl font-bold text-white">Invalid Trip Plan ID</h1>
          <Link
            to="/admin"
            className="inline-flex items-center gap-2 bg-[#FFD60A] text-[#001233] font-bold text-sm px-5 py-2.5 rounded-xl"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Enquiries
          </Link>
        </div>
      </div>
    );
  }

  if (workspaceQuery.isLoading) {
    return (
      <div className="min-h-screen bg-[#001233] flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-[#FFD60A] animate-spin" />
      </div>
    );
  }

  if (workspaceQuery.isError || !workspaceQuery.data) {
    return (
      <div className="min-h-screen bg-[#001233] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#041537] border border-white/10 rounded-3xl p-8 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-red-400 mx-auto" />
          <h1 className="text-xl font-bold text-white">
            Trip Plan Not Found
          </h1>
          <p className="text-sm text-gray-300">
            {workspaceQuery.error?.message ||
              "We could not load this trip planning workspace."}
          </p>
          <Link
            to="/admin"
            className="inline-flex items-center gap-2 bg-[#FFD60A] text-[#001233] font-bold text-sm px-5 py-2.5 rounded-xl"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Enquiries
          </Link>
        </div>
      </div>
    );
  }

  const { tripPlan, lead, days, costItems, costSummary, aiDraft } =
    workspaceQuery.data;

  async function ensureDayOneExists(): Promise<number> {
    if (days[0]) return days[0].id;
    const createdDay = await createDayMutation.mutateAsync({
      tripPlanId: tripPlan.id,
      title: "Day 1",
      date: lead.departureDate ?? null,
    });
    return createdDay.id;
  }

  return (
    <div className="min-h-screen bg-[#001233] text-white">
      {/* Workspace Header */}
      <header className="bg-[#041537] border-b border-white/10 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1.5 text-xs text-[#FFD60A] hover:underline font-medium"
                >
                  <ArrowLeft className="w-3.5 h-3.5" /> Back to Enquiries
                </Link>
                <span className="text-xs text-gray-500">•</span>
                <span className="inline-flex items-center gap-1 text-xs text-gray-300">
                  <User className="w-3.5 h-3.5 text-[#FFD60A]" />
                  {lead.name}
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-gray-300">
                  <MapPin className="w-3.5 h-3.5 text-[#FFD60A]" />
                  {lead.destination}
                </span>
              </div>

              {editingTitle ? (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    className="bg-[#001233] border border-[#FFD60A] rounded-xl px-3 py-1.5 text-base font-bold text-white focus:outline-none w-full sm:w-96"
                  />
                  <button
                    type="button"
                    disabled={updatePlanMutation.isPending || !titleDraft.trim()}
                    onClick={async () => {
                      await updatePlanMutation.mutateAsync({
                        id: tripPlan.id,
                        title: titleDraft.trim(),
                      });
                      setEditingTitle(false);
                    }}
                    className="p-2 rounded-lg bg-[#FFD60A] text-[#001233] hover:bg-[#e5c009]"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingTitle(false)}
                    className="p-2 rounded-lg bg-white/10 text-white hover:bg-white/20"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-bold text-white">
                    {tripPlan.title}
                  </h1>
                  <button
                    type="button"
                    aria-label="Edit trip title"
                    onClick={() => {
                      setTitleDraft(tripPlan.title);
                      setEditingTitle(true);
                    }}
                    className="p-1.5 rounded-lg bg-white/5 text-gray-300 hover:text-[#FFD60A]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Status, Save Indicator, Last Updated */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full bg-[#001233] border border-white/10">
                {isAnyMutating ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 text-[#FFD60A] animate-spin" />
                    <span className="text-[#FFD60A]">Saving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="text-emerald-300">Saved</span>
                  </>
                )}
              </div>

              <select
                aria-label="Planning status"
                value={tripPlan.status}
                disabled={updatePlanMutation.isPending}
                onChange={(e) =>
                  updatePlanMutation.mutate({
                    id: tripPlan.id,
                    status: e.target.value as TripPlanStatus,
                  })
                }
                className="bg-[#001233] border border-white/15 rounded-xl px-3 py-2 text-xs font-semibold text-[#FFD60A] focus:outline-none focus:border-[#FFD60A]"
              >
                {TRIP_PLAN_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    Status: {STATUS_LABELS[s]}
                  </option>
                ))}
              </select>

              <span className="text-[11px] text-gray-400">
                Updated{" "}
                {new Date(tripPlan.updatedAt).toLocaleString("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </span>
            </div>
          </div>

          {/* Workspace Navigation Tabs */}
          <nav
            aria-label="Workspace sections"
            className="flex gap-2 overflow-x-auto pb-1"
          >
            {WORKSPACE_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition-all border ${
                    isActive
                      ? "bg-[#FFD60A] text-[#001233] border-[#FFD60A] font-bold"
                      : "bg-[#001233]/70 text-gray-300 border-white/10 hover:border-[#FFD60A]/50 hover:text-white"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeTab === "overview" && (
          <TripOverviewTab
            lead={lead}
            tripPlan={tripPlan}
            isSavingNotes={updatePlanMutation.isPending}
            onSaveInternalNotes={(notes) =>
              updatePlanMutation.mutate({
                id: tripPlan.id,
                internalNotes: notes,
              })
            }
          />
        )}

        {activeTab === "itinerary" && (
          <ItineraryBuilderTab
            tripPlanId={tripPlan.id}
            currency={tripPlan.currency}
            lead={lead}
            days={days}
            aiDraft={aiDraft ?? null}
            isMutating={isAnyMutating}
            isGeneratingAi={generateAiDraftMutation.isPending}
            isRegeneratingAiDay={regenerateAiDayMutation.isPending}
            isApplyingAiDraft={applyAiDraftMutation.isPending}
            isUpdatingAiDraft={updateAiDraftMutation.isPending}
            onGenerateAiDraft={(input) =>
              generateAiDraftMutation.mutateAsync(input)
            }
            onRegenerateAiDay={(input) =>
              regenerateAiDayMutation.mutateAsync(input)
            }
            onUpdateAiDraft={(draftPayload) =>
              updateAiDraftMutation.mutateAsync({
                tripPlanId: tripPlan.id,
                draftPayload,
              })
            }
            onDiscardAiDraft={() =>
              discardAiDraftMutation.mutateAsync({ tripPlanId: tripPlan.id })
            }
            onApplyAiDraft={(input) =>
              applyAiDraftMutation.mutateAsync({
                tripPlanId: tripPlan.id,
                replaceExisting: input.replaceExisting,
                updateTitle: input.updateTitle,
              })
            }
            onAddEstimateToCostBreakdown={async (item) => {
              if (!item.estimatedCost) return;
              const mappedCategory =
                item.category === "accommodation"
                  ? "accommodation"
                  : item.category === "transportation"
                    ? "transportation"
                    : item.category === "sightseeing"
                      ? "sightseeing"
                      : item.category === "activity"
                        ? "activities"
                        : item.category === "meal"
                          ? "meals"
                          : "miscellaneous";
              await createCostItemMutation.mutateAsync({
                tripPlanId: tripPlan.id,
                category: mappedCategory,
                description: item.location
                  ? `${item.title} (${item.location})`
                  : item.title,
                quantity: "1",
                unit: "estimate",
                unitCost: item.estimatedCost,
                currency: item.currency || tripPlan.currency,
              });
              toast.info(
                "Added suggested activity estimate to Cost Breakdown.",
              );
            }}
            onCreateDay={(input) => createDayMutation.mutateAsync(input)}
            onUpdateDay={(input) => updateDayMutation.mutateAsync(input)}
            onDeleteDay={(id) => deleteDayMutation.mutateAsync({ id })}
            onReorderDays={(dayIds) =>
              reorderDaysMutation.mutateAsync({
                tripPlanId: tripPlan.id,
                dayIds,
              })
            }
            onCreateItem={(input) => createItemMutation.mutateAsync(input)}
            onUpdateItem={(input) => updateItemMutation.mutateAsync(input)}
            onDeleteItem={(id) => deleteItemMutation.mutateAsync({ id })}
            onReorderItems={(itineraryDayId, itemIds) =>
              reorderItemsMutation.mutateAsync({ itineraryDayId, itemIds })
            }
          />
        )}

        {activeTab === "accommodation" && (
          <AccommodationTab
            tripPlanId={tripPlan.id}
            currency={tripPlan.currency}
            days={days}
            isMutating={isAnyMutating}
            onEnsureDayOne={ensureDayOneExists}
            onCreateAccommodation={async (input) => {
              await createItemMutation.mutateAsync({
                itineraryDayId: input.itineraryDayId,
                category: "accommodation",
                title: input.title,
                location: input.location,
                estimatedCost: input.estimatedCost,
                currency: input.currency,
                notes: input.notes,
                details: input.details,
              });
              if (input.alsoAddCostItem) {
                await createCostItemMutation.mutateAsync({
                  tripPlanId: tripPlan.id,
                  category: "accommodation",
                  description: input.alsoAddCostItem.description,
                  quantity: input.alsoAddCostItem.quantity,
                  unit: input.alsoAddCostItem.unit,
                  unitCost: input.alsoAddCostItem.unitCost,
                  currency: input.currency,
                });
                toast.info(
                  "One-time estimate copied to Cost Breakdown. Future stay edits won't overwrite your Cost Breakdown prices.",
                );
              }
            }}
            onUpdateAccommodation={async (input) => {
              await updateItemMutation.mutateAsync({
                id: input.id,
                itineraryDayId: input.itineraryDayId,
                title: input.title,
                location: input.location,
                estimatedCost: input.estimatedCost,
                notes: input.notes,
                details: input.details,
              });
            }}
            onDeleteItem={async (id) => {
              await deleteItemMutation.mutateAsync({ id });
            }}
          />
        )}

        {activeTab === "transportation" && (
          <TransportationTab
            currency={tripPlan.currency}
            days={days}
            isMutating={isAnyMutating}
            onEnsureDayOne={ensureDayOneExists}
            onCreateTransport={async (input) => {
              await createItemMutation.mutateAsync({
                itineraryDayId: input.itineraryDayId,
                category: "transportation",
                title: input.title,
                location: input.location,
                startTime: input.startTime,
                estimatedCost: input.estimatedCost,
                currency: input.currency,
                notes: input.notes,
                details: input.details,
              });
              if (input.alsoAddCostItem) {
                await createCostItemMutation.mutateAsync({
                  tripPlanId: tripPlan.id,
                  category: "transportation",
                  description: input.alsoAddCostItem.description,
                  quantity: input.alsoAddCostItem.quantity,
                  unit: input.alsoAddCostItem.unit,
                  unitCost: input.alsoAddCostItem.unitCost,
                  currency: input.currency,
                });
                toast.info(
                  "One-time estimate copied to Cost Breakdown. Future transport edits won't overwrite your Cost Breakdown prices.",
                );
              }
            }}
            onUpdateTransport={async (input) => {
              await updateItemMutation.mutateAsync({
                id: input.id,
                itineraryDayId: input.itineraryDayId,
                title: input.title,
                location: input.location,
                startTime: input.startTime,
                estimatedCost: input.estimatedCost,
                notes: input.notes,
                details: input.details,
              });
            }}
            onDeleteItem={async (id) => {
              await deleteItemMutation.mutateAsync({ id });
            }}
          />
        )}

        {activeTab === "activities" && (
          <ActivitiesTab
            currency={tripPlan.currency}
            days={days}
            isMutating={isAnyMutating}
            onEnsureDayOne={ensureDayOneExists}
            onCreateActivity={async (input) => {
              await createItemMutation.mutateAsync({
                itineraryDayId: input.itineraryDayId,
                category: input.category,
                title: input.title,
                location: input.location,
                description: input.description,
                estimatedCost: input.estimatedCost,
                currency: input.currency,
                notes: input.notes,
                details: input.details,
              });
              if (input.alsoAddCostItem) {
                await createCostItemMutation.mutateAsync({
                  tripPlanId: tripPlan.id,
                  category: input.alsoAddCostItem.category,
                  description: input.alsoAddCostItem.description,
                  quantity: input.alsoAddCostItem.quantity,
                  unit: input.alsoAddCostItem.unit,
                  unitCost: input.alsoAddCostItem.unitCost,
                  currency: input.currency,
                });
                toast.info(
                  "One-time estimate copied to Cost Breakdown. Future activity edits won't overwrite your Cost Breakdown prices.",
                );
              }
            }}
            onUpdateActivity={async (input) => {
              await updateItemMutation.mutateAsync({
                id: input.id,
                itineraryDayId: input.itineraryDayId,
                category: input.category,
                title: input.title,
                location: input.location,
                description: input.description,
                estimatedCost: input.estimatedCost,
                notes: input.notes,
                details: input.details,
              });
            }}
            onDeleteItem={async (id) => {
              await deleteItemMutation.mutateAsync({ id });
            }}
          />
        )}

        {activeTab === "costs" && (
          <CostBreakdownTab
            tripPlanId={tripPlan.id}
            currency={tripPlan.currency}
            costItems={costItems}
            costSummary={costSummary}
            isMutating={isAnyMutating}
            onCreateCostItem={async (input) => {
              await createCostItemMutation.mutateAsync(input);
            }}
            onUpdateCostItem={async (input) => {
              await updateCostItemMutation.mutateAsync(input);
            }}
            onDeleteCostItem={async (id) => {
              await deleteCostItemMutation.mutateAsync({ id });
            }}
          />
        )}
      </main>
    </div>
  );
}
