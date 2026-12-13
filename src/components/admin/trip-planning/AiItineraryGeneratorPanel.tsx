import { useRef, useState } from "react";
import type {
  AiItineraryDraftDay,
  AiItineraryDraftPayload,
  Lead,
  TripPlanAiDraft,
} from "../../../../db/schema";
import {
  formatCurrencyAmount,
  resolveExpectedTripDays,
} from "../../../../contracts/trip-planning";
import {
  AlertTriangle,
  Check,
  Clock,
  Loader2,
  MapPin,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

const QUICK_INSTRUCTION_CHIPS = [
  "Prefer less crowded places",
  "Avoid excessively tiring schedules",
  "Include local food experiences",
  "Keep travel between destinations practical",
  "Focus on premium experiences",
  "Keep the trip within the customer's budget",
] as const;

interface AiItineraryGeneratorPanelProps {
  tripPlanId: number;
  currency: string;
  lead: Lead;
  existingDaysCount: number;
  aiDraft: TripPlanAiDraft | null;
  isGenerating: boolean;
  isRegeneratingDay: boolean;
  isApplying: boolean;
  isUpdatingDraft: boolean;
  onGenerateFull: (input: {
    tripPlanId: number;
    targetDays?: number;
    additionalInstructions?: string;
  }) => Promise<unknown>;
  onRegenerateDay: (input: {
    tripPlanId: number;
    dayNumber: number;
    additionalInstructions?: string;
  }) => Promise<{ model: string; proposedDay: AiItineraryDraftDay }>;
  onUpdateDraft: (payload: AiItineraryDraftPayload) => Promise<unknown>;
  onDiscardDraft: () => Promise<unknown>;
  onApplyDraft: (input: {
    replaceExisting: boolean;
    updateTitle: boolean;
  }) => Promise<unknown>;
  onClose: () => void;
}

export function AiItineraryGeneratorPanel({
  tripPlanId,
  currency,
  lead,
  existingDaysCount,
  aiDraft,
  isGenerating,
  isRegeneratingDay,
  isApplying,
  isUpdatingDraft,
  onGenerateFull,
  onRegenerateDay,
  onUpdateDraft,
  onDiscardDraft,
  onApplyDraft,
  onClose,
}: AiItineraryGeneratorPanelProps) {
  const defaultDays = resolveExpectedTripDays({
    departureDate: lead.departureDate,
    returnDate: lead.returnDate,
    tripDuration: lead.tripDuration,
  });

  const [targetDays, setTargetDays] = useState<number>(defaultDays);
  const [additionalInstructions, setAdditionalInstructions] = useState(
    aiDraft?.additionalInstructions ?? "",
  );
  const [dayInstructions, setDayInstructions] = useState("");
  const [regeneratingDayNum, setRegeneratingDayNum] = useState<number | null>(
    null,
  );
  const [proposedDay, setProposedDay] = useState<AiItineraryDraftDay | null>(
    null,
  );
  const [updateTitleOnApply, setUpdateTitleOnApply] = useState(false);
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inFlightGenerateRef = useRef(false);

  const payload = aiDraft?.draftPayload ?? null;

  function appendQuickInstruction(chip: string) {
    setAdditionalInstructions((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return chip;
      if (trimmed.toLowerCase().includes(chip.toLowerCase())) return prev;
      return `${trimmed}. ${chip}`;
    });
  }

  async function handleGenerateClick() {
    if (inFlightGenerateRef.current || isGenerating) {
      return;
    }
    if (
      payload &&
      !window.confirm(
        "Regenerate the entire AI itinerary draft? Your current unapplied draft edits will be replaced.",
      )
    ) {
      return;
    }
    inFlightGenerateRef.current = true;
    setErrorMsg(null);
    setProposedDay(null);
    try {
      await onGenerateFull({
        tripPlanId,
        targetDays,
        additionalInstructions: additionalInstructions.trim() || undefined,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to generate AI draft.",
      );
    } finally {
      inFlightGenerateRef.current = false;
    }
  }

  async function handleRegenerateSingleDay(dayNumber: number) {
    setErrorMsg(null);
    setRegeneratingDayNum(dayNumber);
    try {
      const res = await onRegenerateDay({
        tripPlanId,
        dayNumber,
        additionalInstructions:
          dayInstructions.trim() || additionalInstructions.trim() || undefined,
      });
      setProposedDay(res.proposedDay);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : `Failed to regenerate Day ${dayNumber}.`,
      );
    } finally {
      setRegeneratingDayNum(null);
    }
  }

  async function handleAcceptProposedDay() {
    if (!payload || !proposedDay) return;
    const nextPayload: AiItineraryDraftPayload = {
      ...payload,
      days: payload.days.map((d) =>
        d.dayNumber === proposedDay.dayNumber ? proposedDay : d,
      ),
    };
    await onUpdateDraft(nextPayload);
    setProposedDay(null);
  }

  async function handleRemoveDraftActivity(dayNumber: number, actIdx: number) {
    if (!payload) return;
    const targetDay = payload.days.find((d) => d.dayNumber === dayNumber);
    if (!targetDay || targetDay.activities.length <= 1) {
      setErrorMsg(
        "Each day must retain at least 1 activity. Regenerate the day if you want a different plan.",
      );
      return;
    }
    const nextPayload: AiItineraryDraftPayload = {
      ...payload,
      days: payload.days.map((d) =>
        d.dayNumber === dayNumber
          ? {
              ...d,
              activities: d.activities.filter((_, i) => i !== actIdx),
            }
          : d,
      ),
    };
    await onUpdateDraft(nextPayload);
  }

  async function handleUpdateDayTitle(dayNumber: number, nextTitle: string) {
    if (!payload || !nextTitle.trim()) return;
    const nextPayload: AiItineraryDraftPayload = {
      ...payload,
      days: payload.days.map((d) =>
        d.dayNumber === dayNumber ? { ...d, title: nextTitle.trim() } : d,
      ),
    };
    await onUpdateDraft(nextPayload);
  }

  async function handleApplyToItinerary(replaceExisting: boolean) {
    setErrorMsg(null);
    try {
      await onApplyDraft({
        replaceExisting,
        updateTitle: updateTitleOnApply,
      });
      setConfirmReplaceOpen(false);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to apply AI draft.",
      );
    }
  }

  return (
    <div className="bg-[#041537] border border-[#FFD60A]/40 rounded-2xl p-5 sm:p-6 space-y-6 shadow-2xl">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#FFD60A]" />
            <h3 className="text-lg font-bold text-white">
              AI Itinerary Assistant (Internal Agency Draft)
            </h3>
          </div>
          <p className="text-xs text-gray-300">
            Generates a structured day-wise draft from the customer&apos;s
            enquiry. Review, edit, or regenerate days before applying.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close AI generator"
          className="p-1.5 rounded-lg bg-white/5 text-gray-300 hover:text-white"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Enquiry & Duration Context */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs bg-[#001233]/80 border border-white/10 rounded-xl p-4">
        <div>
          <span className="text-gray-400 block">Route &amp; Destinations</span>
          <span className="text-white font-semibold">
            {lead.departureCity ? `${lead.departureCity} → ` : ""}
            {lead.destination}
          </span>
        </div>
        <div>
          <span className="text-gray-400 block">Duration &amp; Travellers</span>
          <span className="text-white font-semibold">
            {lead.tripDuration || `${defaultDays} Days`} • {lead.adults} Adults
            {lead.children > 0 ? `, ${lead.children} Children` : ""}
            {lead.seniorCitizens > 0 ? `, ${lead.seniorCitizens} Seniors` : ""}
          </span>
        </div>
        <div>
          <span className="text-gray-400 block">Budget &amp; Style</span>
          <span className="text-[#FFD60A] font-semibold">
            {lead.budget || "Flexible"}
            {lead.budgetType ? ` (${lead.budgetType})` : ""} •{" "}
            {lead.tripType || "Custom"}
          </span>
        </div>
      </div>

      {/* Agency Review Notice */}
      <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-xs text-amber-200">
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <span>
          Generated content requires agency review before quoting. AI does not
          verify live hotel/transport availability or automatically add
          estimates to your Cost Breakdown.
        </span>
      </div>

      {/* Generation Controls */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-semibold text-gray-200">
            Additional Planning Instructions (Optional)
          </label>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-gray-400">Days:</span>
            <input
              type="number"
              min={1}
              max={21}
              value={targetDays}
              onChange={(e) =>
                setTargetDays(
                  Math.max(1, Math.min(21, Number(e.target.value) || 1)),
                )
              }
              className="w-16 bg-[#001233] border border-white/15 rounded-lg px-2 py-1 text-white text-center"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_INSTRUCTION_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => appendQuickInstruction(chip)}
              className="text-[11px] px-2.5 py-1 rounded-full bg-[#001233] border border-white/15 text-gray-300 hover:border-[#FFD60A]/60 hover:text-[#FFD60A] transition-colors"
            >
              + {chip}
            </button>
          ))}
        </div>

        <textarea
          rows={2}
          value={additionalInstructions}
          onChange={(e) => setAdditionalInstructions(e.target.value)}
          placeholder="Add custom planner instructions (e.g. senior-friendly pace, avoid late night drives, focus on heritage & beaches)..."
          className="w-full bg-[#001233] border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#FFD60A]"
        />

        {isGenerating && (
          <div className="flex items-center gap-3 p-3.5 rounded-xl bg-[#FFD60A]/10 border border-[#FFD60A]/30 text-xs text-[#FFD60A]">
            <Loader2 className="w-4 h-4 animate-spin shrink-0" />
            <span>
              Generating your structured itinerary draft with AI — this usually
              takes 30–60 seconds. Your existing itinerary and notes remain
              safely preserved.
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          {errorMsg ? (
            <div className="text-xs text-red-300 bg-red-500/10 border border-red-400/30 rounded-lg px-3 py-2 flex-1">
              <strong>Generation failed:</strong> {errorMsg} — You can adjust
              your instructions and click retry; your existing itinerary is
              untouched.
            </div>
          ) : (
            <span />
          )}
          <button
            type="button"
            disabled={isGenerating || isApplying}
            onClick={() => void handleGenerateClick()}
            className="inline-flex items-center gap-2 bg-[#FFD60A] text-[#001233] font-bold text-xs px-5 py-2.5 rounded-xl hover:bg-[#e5c009] transition-colors disabled:opacity-50"
          >
            {isGenerating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : payload ? (
              <RefreshCw className="w-4 h-4" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {isGenerating
              ? "Generating Itinerary Draft..."
              : payload
                ? "Regenerate Entire Draft"
                : "Generate Draft with AI"}
          </button>
        </div>
      </div>

      {/* Proposed Single-Day Regeneration Review */}
      {proposedDay && (
        <div className="bg-emerald-500/10 border border-emerald-400/40 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-emerald-300">
              Proposed Regeneration for Day {proposedDay.dayNumber}:{" "}
              {proposedDay.title}
            </h4>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isUpdatingDraft}
                onClick={() => void handleAcceptProposedDay()}
                className="inline-flex items-center gap-1 bg-emerald-500 text-[#001233] font-bold text-xs px-3 py-1.5 rounded-lg hover:bg-emerald-400"
              >
                <Check className="w-3.5 h-3.5" /> Accept Regenerated Day
              </button>
              <button
                type="button"
                onClick={() => setProposedDay(null)}
                className="text-xs bg-white/10 text-gray-200 px-3 py-1.5 rounded-lg hover:bg-white/20"
              >
                Keep Previous Day
              </button>
            </div>
          </div>
          <p className="text-xs text-gray-200">{proposedDay.summary}</p>
          <ul className="space-y-1 text-xs text-gray-300">
            {proposedDay.activities.map((a, i) => (
              <li key={i}>
                • <strong>{a.title}</strong> ({a.category})
                {a.location ? ` — ${a.location}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Pending Draft Preview */}
      {payload && (
        <div className="space-y-4 pt-2 border-t border-white/10">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <span className="text-[11px] uppercase tracking-wider text-[#FFD60A] font-semibold">
                Pending AI Draft ({payload.totalDays} Days) • Model:{" "}
                {aiDraft?.model}
              </span>
              <h4 className="text-base font-bold text-white mt-0.5">
                {payload.suggestedTitle}
              </h4>
              <p className="text-xs text-gray-300 mt-1">
                {payload.tripOverview}
              </p>
              <p className="text-[11px] text-gray-400 mt-1">
                Route Sequence: {payload.destinationSequence.join(" → ")}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isApplying || isGenerating}
                onClick={() => {
                  if (
                    window.confirm(
                      "Discard this AI draft? Your manual itinerary will remain untouched.",
                    )
                  ) {
                    void onDiscardDraft();
                  }
                }}
                className="text-xs bg-red-500/10 text-red-300 border border-red-400/30 px-3 py-2 rounded-xl hover:bg-red-500/20"
              >
                Discard Draft
              </button>
              <button
                type="button"
                disabled={isApplying || isGenerating}
                onClick={() => {
                  if (existingDaysCount > 0) {
                    setConfirmReplaceOpen(true);
                  } else {
                    void handleApplyToItinerary(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 bg-emerald-400 text-[#001233] font-bold text-xs px-4 py-2 rounded-xl hover:bg-emerald-300"
              >
                {isApplying ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                Apply to Itinerary
              </button>
            </div>
          </div>

          {/* Optional Apply Settings & Manual Itinerary Replacement Warning */}
          <label className="inline-flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
            <input
              type="checkbox"
              checked={updateTitleOnApply}
              onChange={(e) => setUpdateTitleOnApply(e.target.checked)}
              className="accent-[#FFD60A]"
            />
            Also update the trip plan title to &ldquo;{payload.suggestedTitle}
            &rdquo;
          </label>

          {confirmReplaceOpen && (
            <div className="bg-red-500/15 border border-red-400/40 rounded-xl p-4 space-y-3">
              <p className="text-xs text-red-200 font-medium">
                Warning: Your current itinerary already has {existingDaysCount}{" "}
                day(s). Applying this AI draft will replace existing itinerary
                days and activities (your Cost Breakdown and original enquiry
                remain untouched).
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={() => void handleApplyToItinerary(true)}
                  className="bg-red-500 text-white font-bold text-xs px-4 py-2 rounded-lg hover:bg-red-400"
                >
                  Confirm &amp; Replace Existing Itinerary
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReplaceOpen(false)}
                  className="bg-white/10 text-white text-xs px-4 py-2 rounded-lg hover:bg-white/20"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Day-level Regeneration Instruction Input */}
          <div className="flex flex-col sm:flex-row gap-2 items-center bg-[#001233]/70 border border-white/10 rounded-xl p-3">
            <input
              type="text"
              value={dayInstructions}
              onChange={(e) => setDayInstructions(e.target.value)}
              placeholder="Optional instruction before clicking Regenerate on a specific day..."
              className="flex-1 w-full bg-[#041537] border border-white/15 rounded-lg px-3 py-1.5 text-xs text-white placeholder-gray-500"
            />
          </div>

          {/* Draft Days List */}
          <div className="space-y-3">
            {payload.days.map((day) => (
              <div
                key={day.dayNumber}
                className="bg-[#001233]/80 border border-white/10 rounded-xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                  <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                    <span className="px-2 py-0.5 rounded-full bg-[#FFD60A]/15 text-[#FFD60A] text-xs font-bold">
                      Day {day.dayNumber}
                    </span>
                    <input
                      type="text"
                      defaultValue={day.title}
                      onBlur={(e) => {
                        if (e.target.value.trim() !== day.title) {
                          void handleUpdateDayTitle(
                            day.dayNumber,
                            e.target.value,
                          );
                        }
                      }}
                      className="bg-transparent border-b border-transparent hover:border-white/20 focus:border-[#FFD60A] text-sm font-bold text-white focus:outline-none flex-1 min-w-[180px]"
                    />
                    {day.suggestedDate && (
                      <span className="text-[11px] text-gray-400">
                        {day.suggestedDate}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={isRegeneratingDay || isApplying}
                    onClick={() =>
                      void handleRegenerateSingleDay(day.dayNumber)
                    }
                    className="inline-flex items-center gap-1 text-xs bg-white/10 text-[#FFD60A] px-2.5 py-1 rounded-lg hover:bg-white/15 disabled:opacity-50"
                  >
                    {regeneratingDayNum === day.dayNumber ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3 h-3" />
                    )}
                    Regenerate Day
                  </button>
                </div>

                <p className="text-xs text-gray-300">{day.summary}</p>
                {(day.estimatedTravelDuration || day.practicalNotes) && (
                  <p className="text-[11px] text-amber-300/80">
                    {day.estimatedTravelDuration
                      ? `Est. Travel: ${day.estimatedTravelDuration}`
                      : ""}
                    {day.estimatedTravelDuration && day.practicalNotes
                      ? " • "
                      : ""}
                    {day.practicalNotes || ""}
                  </p>
                )}

                <div className="space-y-1.5">
                  {day.activities.map((act, idx) => (
                    <div
                      key={idx}
                      className="flex items-start justify-between gap-2 bg-[#041537] border border-white/10 rounded-lg p-2.5 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-white/10 text-[#FFD60A] text-[10px] uppercase">
                            {act.category}
                          </span>
                          <span className="font-semibold text-white">
                            {act.title}
                          </span>
                          {(act.startTime || act.duration) && (
                            <span className="inline-flex items-center gap-1 text-gray-400 text-[11px]">
                              <Clock className="w-3 h-3" />
                              {act.startTime || act.duration}
                            </span>
                          )}
                          {act.location && (
                            <span className="inline-flex items-center gap-1 text-gray-400 text-[11px]">
                              <MapPin className="w-3 h-3 text-[#FFD60A]" />
                              {act.location}
                            </span>
                          )}
                          {act.estimatedCost && (
                            <span className="text-emerald-300 font-medium text-[11px]">
                              Est.{" "}
                              {formatCurrencyAmount(
                                act.estimatedCost,
                                currency,
                              )}
                            </span>
                          )}
                        </div>
                        <p className="text-gray-300 text-[11px]">
                          {act.description}
                        </p>
                        {act.notes && (
                          <p className="text-gray-400 text-[10px]">
                            Note: {act.notes}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${act.title}`}
                        disabled={isUpdatingDraft}
                        onClick={() =>
                          void handleRemoveDraftActivity(day.dayNumber, idx)
                        }
                        className="p-1 rounded text-red-300 hover:bg-red-500/20 shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {payload.generalRecommendations.length > 0 && (
            <div className="bg-[#001233]/70 border border-white/10 rounded-xl p-4 space-y-1.5">
              <p className="text-xs font-semibold text-[#FFD60A]">
                General Agency Recommendations
              </p>
              <ul className="text-xs text-gray-300 space-y-1">
                {payload.generalRecommendations.map((tip, i) => (
                  <li key={i}>• {tip}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
