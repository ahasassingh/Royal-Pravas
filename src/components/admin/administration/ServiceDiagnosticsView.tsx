import { useState } from "react";
import { toast } from "sonner";
import { Activity, Info, Loader2, Play, RefreshCw } from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  AdminCard,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../ui/AdminUiPrimitives";
import RoutingDestinationHealthView from "./RoutingDestinationHealthView";

type DiagnosticStatus =
  | "configured"
  | "operational"
  | "disabled"
  | "not_configured"
  | "degraded"
  | "unavailable"
  | "untested";

interface ServiceCardItem {
  id: string;
  name: string;
  category: string;
  status: DiagnosticStatus;
  supportsLiveTest: boolean;
  lastCheckedAt: string | null;
  latencyMs: number | null;
  explanation: string;
  suggestedAction: string | null;
}

function getBadgeTone(status: DiagnosticStatus) {
  switch (status) {
    case "operational":
      return "success" as const;
    case "configured":
      return "info" as const;
    case "degraded":
    case "not_configured":
      return "warning" as const;
    case "unavailable":
      return "error" as const;
    default:
      return "neutral" as const;
  }
}

function formatStatusLabel(status: DiagnosticStatus): string {
  switch (status) {
    case "not_configured":
      return "Not Configured";
    case "operational":
      return "Operational";
    case "configured":
      return "Configured";
    case "disabled":
      return "Disabled";
    case "degraded":
      return "Degraded";
    case "unavailable":
      return "Unavailable";
    case "untested":
      return "Untested";
  }
}

export default function ServiceDiagnosticsView() {
  const [liveResults, setLiveResults] = useState<Record<string, ServiceCardItem>>(
    {},
  );
  const [testingId, setTestingId] = useState<string | null>(null);
  const [runningAll, setRunningAll] = useState(false);

  const snapshotQuery = trpc.admin.getServiceDiagnosticsSnapshot.useQuery(
    undefined,
    { staleTime: 60_000 },
  );

  const testMutation = trpc.admin.testServiceDiagnostic.useMutation();

  const baseItems = (snapshotQuery.data ?? []) as ServiceCardItem[];
  const items = baseItems.map((item) => liveResults[item.id] ?? item);

  const handleTestSingle = async (serviceId: string) => {
    if (testingId || runningAll) return;
    setTestingId(serviceId);
    try {
      const updated = (await testMutation.mutateAsync({
        serviceId: serviceId as Parameters<
          typeof testMutation.mutateAsync
        >[0]["serviceId"],
      })) as ServiceCardItem;
      setLiveResults((prev) => ({ ...prev, [serviceId]: updated }));
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Diagnostic check failed.",
      );
    } finally {
      setTestingId(null);
    }
  };

  const handleRunDiagnostics = async () => {
    if (runningAll || testingId) return;
    setRunningAll(true);
    try {
      const testable = baseItems.filter((i) => i.supportsLiveTest);
      for (const item of testable) {
        setTestingId(item.id);
        try {
          const updated = (await testMutation.mutateAsync({
            serviceId: item.id as Parameters<
              typeof testMutation.mutateAsync
            >[0]["serviceId"],
          })) as ServiceCardItem;
          setLiveResults((prev) => ({ ...prev, [item.id]: updated }));
        } catch (err) {
          toast.error(
            `${item.name}: ${
              err instanceof Error ? err.message : "Check failed"
            }`,
          );
          break;
        }
      }
      toast.success("Service diagnostics run completed.");
    } finally {
      setTestingId(null);
      setRunningAll(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="rp-admin-heading font-bold text-xl sm:text-2xl text-[#102A43]">
            Service Diagnostics
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Verify database, authentication, quota-backed routing, AI, and notification
            health without exposing secrets.
          </p>
        </div>
        <button
          type="button"
          disabled={runningAll || Boolean(testingId) || snapshotQuery.isLoading}
          onClick={handleRunDiagnostics}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] disabled:opacity-60 self-start sm:self-auto"
        >
          {runningAll ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Play className="w-3.5 h-3.5" />
          )}
          {runningAll ? "Running Diagnostics..." : "Run Diagnostics"}
        </button>
      </div>

      <div className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2.5 text-xs text-[#0369A1] flex items-start gap-2">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          Live provider checks never run automatically on page load and never send real
          emails or payment requests. Routing checks use public landmark coordinates
          through the quota-backed pipeline.
        </span>
      </div>

      {snapshotQuery.isLoading ? (
        <AdminCard className="p-5">
          <AdminLoadingSkeleton rows={6} />
        </AdminCard>
      ) : snapshotQuery.isError ? (
        <AdminErrorState
          title="Unable to load service diagnostics"
          message={snapshotQuery.error.message || "Please try again."}
          onRetry={() => snapshotQuery.refetch()}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {items.map((item) => {
            const isTesting = testingId === item.id;
            return (
              <AdminCard key={item.id} className="p-4 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Activity className="w-4 h-4 text-[#102A43] shrink-0" />
                      <h2 className="text-xs font-bold text-[#102A43] truncate">
                        {item.name}
                      </h2>
                    </div>
                    <AdminStatusBadge
                      label={formatStatusLabel(item.status)}
                      tone={getBadgeTone(item.status)}
                    />
                  </div>
                  <p className="text-xs text-[#334155] leading-relaxed">
                    {item.explanation}
                  </p>
                  {item.suggestedAction && (
                    <p className="text-[11px] font-medium text-[#B45309]">
                      Action: {item.suggestedAction}
                    </p>
                  )}
                </div>

                <div className="pt-2.5 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                  <div className="text-[11px] text-[#64748B] tabular-nums">
                    {item.lastCheckedAt
                      ? `${item.latencyMs ?? 0}ms • Checked`
                      : item.category}
                  </div>
                  {item.supportsLiveTest && (
                    <button
                      type="button"
                      disabled={isTesting || runningAll}
                      onClick={() => handleTestSingle(item.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#CBD5E1] bg-white text-[11px] font-semibold text-[#102A43] hover:bg-[#F8FAFC] disabled:opacity-50"
                    >
                      {isTesting ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3" />
                      )}
                      Test Service
                    </button>
                  )}
                </div>
              </AdminCard>
            );
          })}
        </div>
      )}

      <div className="pt-2 border-t border-[#E2E8F0]">
        <RoutingDestinationHealthView />
      </div>
    </div>
  );
}
