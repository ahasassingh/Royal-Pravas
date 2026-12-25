import { useState } from "react";
import { Link } from "react-router";
import { ArrowRight, Route } from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../ui/AdminUiPrimitives";

export default function TripPlansListView() {
  const [page, setPage] = useState(1);
  const { data, isLoading, isError, error, refetch } =
    trpc.tripPlan.list.useQuery({
      page,
      pageSize: 20,
    });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="rp-admin-heading font-bold text-2xl text-[#102A43]">
          Trip Planning Workspaces
        </h1>
        <p className="text-sm text-[#475569] mt-1">
          Open an existing customer trip plan or start a new workspace from
          Trip &amp; AI Enquiries.
        </p>
      </div>

      {isError && (
        <AdminErrorState
          message={error?.message || "Failed to load trip plans."}
          onRetry={() => refetch()}
        />
      )}

      <AdminCard className="p-5 sm:p-6">
        {isLoading ? (
          <AdminLoadingSkeleton rows={5} />
        ) : !data || data.items.length === 0 ? (
          <AdminEmptyState
            icon={<Route className="w-5 h-5" />}
            title="No trip plans created yet"
            description="Open Trip & AI Enquiries and click Start Planning on any lead to create a workspace."
            action={
              <Link
                to="/admin/enquiries/leads"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] text-[#102A43] text-xs font-bold"
              >
                Go to Trip &amp; AI Enquiries
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            }
          />
        ) : (
          <div className="space-y-4">
            <div className="divide-y divide-[#E2E8F0]">
              {data.items.map((row) => (
                <div
                  key={row.tripPlan.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-sm text-[#102A43] truncate">
                        {row.tripPlan.title}
                      </p>
                      <AdminStatusBadge
                        label={row.tripPlan.status.replace(/_/g, " ")}
                        tone="info"
                      />
                    </div>
                    <p className="text-xs text-[#64748B]">
                      {row.lead.destination} • Customer: {row.lead.name} •
                      Updated{" "}
                      {new Date(row.tripPlan.updatedAt).toLocaleDateString(
                        "en-IN",
                        { day: "numeric", month: "short", year: "numeric" },
                      )}
                    </p>
                  </div>

                  <Link
                    to={`/admin/trip-planning/${row.tripPlan.id}`}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] text-xs font-bold shrink-0"
                  >
                    Open Workspace
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              ))}
            </div>

            {(() => {
              const totalPages = Math.max(
                1,
                Math.ceil(data.total / Math.max(1, data.pageSize)),
              );
              return (
                totalPages > 1 && (
                  <div className="flex items-center justify-between pt-3 border-t border-[#E2E8F0] text-xs">
                    <span className="text-[#64748B]">
                      Page {data.page} of {totalPages} ({data.total} total)
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={page <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-[#102A43] font-semibold disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={page >= totalPages}
                        onClick={() => setPage((p) => p + 1)}
                        className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-[#102A43] font-semibold disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )
              );
            })()}
          </div>
        )}
      </AdminCard>
    </div>
  );
}
