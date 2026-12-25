import { useState } from "react";
import { trpc } from "@/providers/trpc";
import AttractionCatalogue from "./AttractionCatalogue";
import AttractionAssignmentManager from "./AttractionAssignmentManager";
import PlanningRulesEditor from "../planning/PlanningRulesEditor";
import TravelTimeManager from "../planning/TravelTimeManager";
import TestTourPlanner from "../planning/TestTourPlanner";

export default function AttractionsAndPlanningHub() {
  const [tab, setTab] = useState<
    "catalogue" | "assignments" | "rules" | "travel" | "test_tour"
  >("catalogue");
  const packagesQuery = trpc.localTour.admin.listPackages.useQuery();
  const [selectedPkgId, setSelectedPkgId] = useState<number | null>(null);
  const activePkg =
    (packagesQuery.data ?? []).find((p) => p.id === selectedPkgId) ??
    packagesQuery.data?.[0] ??
    null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[
          { id: "catalogue", label: "Attraction Catalogue" },
          { id: "assignments", label: "Package Assignments" },
          { id: "rules", label: "Planning Rules" },
          { id: "travel", label: "Travel Times" },
          { id: "test_tour", label: "Test Tour Planner" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              tab === t.id
                ? "bg-[#102A43] text-white border-[#102A43]"
                : "bg-white text-[#334155] border-[#E2E8F0] hover:bg-[#F8FAFC]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "catalogue" && <AttractionCatalogue />}

      {(tab === "assignments" || tab === "rules") && activePkg && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4 flex flex-wrap items-center gap-3">
            <label
              htmlFor="hub-pkg-select"
              className="text-xs font-semibold text-[#102A43]"
            >
              Selected Package:
            </label>
            <select
              id="hub-pkg-select"
              value={activePkg.id}
              onChange={(e) => setSelectedPkgId(Number(e.target.value))}
              className="h-9 rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#102A43]"
            >
              {(packagesQuery.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.isCustomizable ? "Custom" : "Fixed"})
                </option>
              ))}
            </select>
          </div>

          {tab === "assignments" ? (
            <AttractionAssignmentManager
              packageId={activePkg.id}
              packageTitle={activePkg.title}
              destinationKey={activePkg.destinationKey ?? ""}
            />
          ) : (
            <PlanningRulesEditor
              packageId={activePkg.id}
              packageTitle={activePkg.title}
              destinationLabel={activePkg.destination}
            />
          )}
        </div>
      )}

      {tab === "travel" && <TravelTimeManager />}

      {tab === "test_tour" && (
        <TestTourPlanner
          selectedPackageId={activePkg?.id ?? null}
          onSelectPackageId={setSelectedPkgId}
        />
      )}
    </div>
  );
}
