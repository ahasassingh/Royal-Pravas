import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  ChevronDown,
  ChevronRight,
  Loader2,
  RotateCcw,
  Save,
  ShieldCheck,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  TRAVEL_PACES,
  type LocalTourPlanningPolicy,
  type TravelPace,
} from "../../../../../contracts/local-tour-customizer";
import {
  AdminCard,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../../ui/AdminUiPrimitives";
import {
  formatMinutesHuman,
  hoursAndMinutesToMinutes,
  minutesToHoursAndMinutes,
} from "./duration-format";

interface PlanningRulesEditorProps {
  packageId: number;
  packageTitle: string;
  destinationLabel: string;
}

function DurationHmInput({
  label,
  helper,
  totalMinutes,
  onChangeMinutes,
}: {
  label: string;
  helper?: string;
  totalMinutes: number;
  onChangeMinutes: (next: number) => void;
}) {
  const { hours, minutes } = minutesToHoursAndMinutes(totalMinutes);
  return (
    <div className="space-y-1">
      <label className="block text-xs font-semibold text-[#102A43]">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-1">
          <input
            type="number"
            min={0}
            max={24}
            aria-label={`${label} hours`}
            value={hours}
            onChange={(e) =>
              onChangeMinutes(
                hoursAndMinutesToMinutes(
                  Number.parseInt(e.target.value, 10) || 0,
                  minutes,
                ),
              )
            }
            className="w-16 h-9 rounded-xl border border-[#CBD5E1] px-2 text-xs text-[#102A43] tabular-nums"
          />
          <span className="text-[11px] text-[#64748B]">hr</span>
        </div>
        <div className="flex items-center gap-1">
          <input
            type="number"
            min={0}
            max={59}
            aria-label={`${label} minutes`}
            value={minutes}
            onChange={(e) =>
              onChangeMinutes(
                hoursAndMinutesToMinutes(
                  hours,
                  Number.parseInt(e.target.value, 10) || 0,
                ),
              )
            }
            className="w-16 h-9 rounded-xl border border-[#CBD5E1] px-2 text-xs text-[#102A43] tabular-nums"
          />
          <span className="text-[11px] text-[#64748B]">min</span>
        </div>
        <span className="text-[11px] text-[#64748B] ml-1">
          ({formatMinutesHuman(totalMinutes)})
        </span>
      </div>
      {helper && <p className="text-[11px] text-[#64748B]">{helper}</p>}
    </div>
  );
}

export default function PlanningRulesEditor({
  packageId,
  packageTitle,
  destinationLabel,
}: PlanningRulesEditorProps) {
  const utils = trpc.useUtils();
  const configQuery = trpc.localTour.admin.getPackagePlanningConfig.useQuery(
    { packageId },
    { enabled: packageId > 0 },
  );
  const diagQuery = trpc.localTour.admin.getLocationDiagnostics.useQuery(
    undefined,
    { staleTime: 30_000 },
  );

  const [policy, setPolicy] = useState<LocalTourPlanningPolicy | null>(null);
  const [isCustomizable, setIsCustomizable] = useState(false);
  const [oneDaySupported, setOneDaySupported] = useState(true);
  const [maxDurationDays, setMaxDurationDays] = useState(5);
  const [dynamicRoutingEnabled, setDynamicRoutingEnabled] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [syncedKey, setSyncedKey] = useState("");

  const cfg = configQuery.data;
  const currentKey = cfg ? `${cfg.packageId}-${cfg.maxDurationDays}-${cfg.isCustomizable}` : "";

  if (cfg && currentKey !== syncedKey) {
    setPolicy(cfg.planningPolicy);
    setIsCustomizable(cfg.isCustomizable);
    setOneDaySupported(cfg.planningPolicy.oneDaySupported);
    setMaxDurationDays(cfg.maxDurationDays);
    setDynamicRoutingEnabled(cfg.planningPolicy.dynamicRoutingEnabled);
    setIsDirty(false);
    setSyncedKey(currentKey);
  }

  const updateMutation =
    trpc.localTour.admin.updatePackagePlanningConfig.useMutation({
      onSuccess: async () => {
        await Promise.all([
          utils.localTour.admin.getPackagePlanningConfig.invalidate({
            packageId,
          }),
          utils.localTour.admin.listDestinationSummaries.invalidate(),
        ]);
        toast.success("Tour planning rules saved.");
        setIsDirty(false);
      },
      onError: (err) =>
        toast.error(err.message || "Failed to save planning rules."),
    });

  if (configQuery.isLoading || !policy) {
    return (
      <AdminCard className="p-5">
        <AdminLoadingSkeleton rows={5} />
      </AdminCard>
    );
  }

  if (configQuery.isError) {
    return (
      <AdminErrorState
        title="Unable to load planning rules"
        message="Please try again."
        onRetry={() => configQuery.refetch()}
      />
    );
  }

  const updatePolicyField = <K extends keyof LocalTourPlanningPolicy>(
    key: K,
    val: LocalTourPlanningPolicy[K],
  ) => {
    setPolicy((prev) => (prev ? { ...prev, [key]: val } : prev));
    setIsDirty(true);
  };

  const updateDriverField = <
    K extends keyof LocalTourPlanningPolicy["driverConstraints"],
  >(
    key: K,
    val: LocalTourPlanningPolicy["driverConstraints"][K],
  ) => {
    setPolicy((prev) =>
      prev
        ? {
            ...prev,
            driverConstraints: {
              ...prev.driverConstraints,
              [key]: val,
            },
          }
        : prev,
    );
    setIsDirty(true);
  };

  const handleReset = () => {
    if (!cfg) return;
    setPolicy(cfg.planningPolicy);
    setIsCustomizable(cfg.isCustomizable);
    setOneDaySupported(cfg.planningPolicy.oneDaySupported);
    setMaxDurationDays(cfg.maxDurationDays);
    setDynamicRoutingEnabled(cfg.planningPolicy.dynamicRoutingEnabled);
    setIsDirty(false);
  };

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    if (policy.comfortableDailyMinutes > policy.maxDailyMinutes) {
      toast.error(
        "Comfortable daily duration cannot exceed maximum daily duration.",
      );
      return;
    }
    updateMutation.mutate({
      packageId,
      isCustomizable,
      maxDurationDays,
      planningPolicy: {
        ...policy,
        oneDaySupported,
        dynamicRoutingEnabled,
      },
    });
  };

  const globalRoutingEnabled = Boolean(diagQuery.data?.dynamicRoutingEnabled);
  const providerConfigured = Boolean(diagQuery.data?.orsApiKeyConfigured);
  const effectiveRoutingActive =
    dynamicRoutingEnabled && globalRoutingEnabled && providerConfigured;

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <AdminCard className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="rp-admin-heading font-bold text-lg text-[#102A43]">
              Tour Planning Rules
            </h2>
            {isDirty && (
              <AdminStatusBadge label="Unsaved changes" tone="warning" />
            )}
          </div>
          <p className="text-xs text-[#64748B] mt-0.5">
            {packageTitle} • {destinationLabel}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!isDirty || updateMutation.isPending}
            onClick={handleReset}
            className="h-9 px-3.5 rounded-xl border border-[#E2E8F0] bg-white disabled:opacity-40 text-xs font-semibold text-[#334155] inline-flex items-center gap-1"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Cancel Changes
          </button>
          <button
            type="submit"
            disabled={!isDirty || updateMutation.isPending}
            className="h-9 px-4 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] disabled:opacity-50 text-xs font-bold text-[#102A43] inline-flex items-center gap-1.5"
          >
            {updateMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            Save Changes
          </button>
        </div>
      </AdminCard>

      {/* General Settings */}
      <AdminCard className="p-4 sm:p-5 space-y-4">
        <h3 className="rp-admin-heading font-bold text-xs uppercase tracking-wider text-[#102A43]">
          General Settings
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2.5">
            <label className="flex items-center gap-2 font-semibold text-[#102A43]">
              <input
                type="checkbox"
                checked={isCustomizable}
                onChange={(e) => {
                  setIsCustomizable(e.target.checked);
                  setIsDirty(true);
                }}
              />
              Enable Customizable Tour
            </label>
            <label className="flex items-center gap-2 font-semibold text-[#102A43]">
              <input
                type="checkbox"
                checked={oneDaySupported}
                onChange={(e) => {
                  setOneDaySupported(e.target.checked);
                  setIsDirty(true);
                }}
              />
              One-Day Tour Supported
            </label>
            <label className="flex items-center gap-2 font-semibold text-[#102A43]">
              <input
                type="checkbox"
                checked={dynamicRoutingEnabled}
                onChange={(e) => {
                  setDynamicRoutingEnabled(e.target.checked);
                  setIsDirty(true);
                }}
              />
              Enable Dynamic Road Routing (Package)
            </label>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Max Tour Duration (Days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={maxDurationDays}
                  onChange={(e) => {
                    setMaxDurationDays(
                      Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                    );
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Default Travel Pace
                </label>
                <select
                  value={policy.defaultTravelPace}
                  onChange={(e) =>
                    updatePolicyField(
                      "defaultTravelPace",
                      e.target.value as TravelPace,
                    )
                  }
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs text-[#102A43]"
                >
                  {TRAVEL_PACES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1">
              <p className="font-semibold text-[#102A43]">
                Effective Routing Availability
              </p>
              <div className="flex flex-wrap gap-1.5">
                <AdminStatusBadge
                  label={`Package: ${dynamicRoutingEnabled ? "On" : "Off"}`}
                  tone={dynamicRoutingEnabled ? "success" : "neutral"}
                />
                <AdminStatusBadge
                  label={`Global: ${globalRoutingEnabled ? "On" : "Off"}`}
                  tone={globalRoutingEnabled ? "success" : "warning"}
                />
                <AdminStatusBadge
                  label={`Provider: ${providerConfigured ? "Configured" : "Not Configured"}`}
                  tone={providerConfigured ? "success" : "error"}
                />
                <AdminStatusBadge
                  label={`Effective: ${effectiveRoutingActive ? "Live Road Routing" : "Fallback Estimates"}`}
                  tone={effectiveRoutingActive ? "success" : "warning"}
                />
              </div>
            </div>
          </div>
        </div>
      </AdminCard>

      {/* Customer Comfort */}
      <AdminCard className="p-4 sm:p-5 space-y-4">
        <h3 className="rp-admin-heading font-bold text-xs uppercase tracking-wider text-[#102A43]">
          Customer Comfort
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <DurationHmInput
            label="Comfortable Daily Duration"
            helper="Target daily itinerary span before recommending an overnight break."
            totalMinutes={policy.comfortableDailyMinutes}
            onChangeMinutes={(v) =>
              updatePolicyField("comfortableDailyMinutes", v)
            }
          />
          <DurationHmInput
            label="Maximum Daily Duration"
            helper="Hard upper bound for a single day's schedule."
            totalMinutes={policy.maxDailyMinutes}
            onChangeMinutes={(v) => updatePolicyField("maxDailyMinutes", v)}
          />
          <DurationHmInput
            label="Lunch Break"
            totalMinutes={policy.lunchBreakMinutes}
            onChangeMinutes={(v) => updatePolicyField("lunchBreakMinutes", v)}
          />
          <DurationHmInput
            label="Additional Rest / Comfort Break"
            totalMinutes={policy.otherRestMinutes}
            onChangeMinutes={(v) => updatePolicyField("otherRestMinutes", v)}
          />
          <div>
            <label className="block text-xs font-semibold text-[#102A43] mb-1">
              Traffic Allowance (%)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={policy.trafficBufferPercent}
              onChange={(e) =>
                updatePolicyField(
                  "trafficBufferPercent",
                  Math.max(0, Number.parseInt(e.target.value, 10) || 0),
                )
              }
              className="w-28 h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
            />
          </div>
        </div>
      </AdminCard>

      {/* Driver Safety */}
      <AdminCard className="p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#047857]" />
          <h3 className="rp-admin-heading font-bold text-xs uppercase tracking-wider text-[#102A43]">
            Driver Safety (Agency Operational Policies)
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <DurationHmInput
            label="Maximum Duty Duration"
            helper="Total driver duty from pickup to final drop-off."
            totalMinutes={policy.driverConstraints.maxDriverDutyMinutes}
            onChangeMinutes={(v) =>
              updateDriverField("maxDriverDutyMinutes", v)
            }
          />
          <DurationHmInput
            label="Maximum Driving Duration"
            helper="Maximum cumulative driving time in one day."
            totalMinutes={policy.driverConstraints.maxDrivingMinutes}
            onChangeMinutes={(v) => updateDriverField("maxDrivingMinutes", v)}
          />
          <DurationHmInput
            label="Continuous Driving Limit"
            helper="Maximum driving before requiring a qualifying rest break."
            totalMinutes={
              policy.driverConstraints.continuousDrivingLimitMinutes
            }
            onChangeMinutes={(v) =>
              updateDriverField("continuousDrivingLimitMinutes", v)
            }
          />
          <DurationHmInput
            label="Required Rest Break"
            helper="Minimum break duration to reset continuous driving."
            totalMinutes={policy.driverConstraints.requiredDriverRestMinutes}
            onChangeMinutes={(v) =>
              updateDriverField("requiredDriverRestMinutes", v)
            }
          />
          <DurationHmInput
            label="Minimum Overnight Rest"
            helper="Minimum rest between consecutive multi-day tour days."
            totalMinutes={policy.driverConstraints.minOvernightRestMinutes}
            onChangeMinutes={(v) =>
              updateDriverField("minOvernightRestMinutes", v)
            }
          />
        </div>
      </AdminCard>

      {/* Advanced Planning Rules (Collapsed by default) */}
      <AdminCard className="overflow-hidden">
        <button
          type="button"
          onClick={() => setAdvancedOpen((v) => !v)}
          aria-expanded={advancedOpen}
          className="w-full px-5 py-3.5 flex items-center justify-between bg-[#F8FAFC] hover:bg-[#F1F5F9] text-left"
        >
          <span className="rp-admin-heading font-bold text-xs uppercase tracking-wider text-[#102A43]">
            Advanced Planning Rules
          </span>
          {advancedOpen ? (
            <ChevronDown className="w-4 h-4 text-[#64748B]" />
          ) : (
            <ChevronRight className="w-4 h-4 text-[#64748B]" />
          )}
        </button>

        {advancedOpen && (
          <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-[#102A43] mb-1">
                Recommended Attractions Per Day
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={policy.recommendedAttractionsPerDay}
                onChange={(e) =>
                  updatePolicyField(
                    "recommendedAttractionsPerDay",
                    Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                  )
                }
                className="w-28 h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
              />
              <p className="text-[11px] text-[#64748B] mt-1">
                Used as guidance for balanced pacing; One-Day feasibility uses
                actual time and driver constraints.
              </p>
            </div>
            <div>
              <label className="block font-semibold text-[#102A43] mb-1">
                Maximum Attractions Per Day
              </label>
              <input
                type="number"
                min={1}
                max={25}
                value={policy.maxAttractionsPerDay}
                onChange={(e) =>
                  updatePolicyField(
                    "maxAttractionsPerDay",
                    Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                  )
                }
                className="w-28 h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
              />
              <p className="text-[11px] text-[#64748B] mt-1">
                Upper cap applied during multi-day day-splitting.
              </p>
            </div>
          </div>
        )}
      </AdminCard>
    </form>
  );
}
