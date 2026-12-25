import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  ChevronLeft,
  ChevronRight,
  Grid,
  List,
  Plus,
  Route,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  TRAVEL_ESTIMATE_SOURCES,
  TRAVEL_VERIFICATION_STATUSES,
  type TravelEstimateSource,
  type TravelVerificationStatus,
} from "../../../../../contracts/local-tour-customizer";
import {
  AdminCard,
  AdminEmptyState,
  AdminStatusBadge,
} from "../../ui/AdminUiPrimitives";
import {
  formatMinutesHuman,
  hoursAndMinutesToMinutes,
  minutesToHoursAndMinutes,
} from "./duration-format";

interface TravelTimeManagerProps {
  scopedDestination?: string;
  scopedDestinationKey?: string;
  defaultDepartureCity?: string;
}

export default function TravelTimeManager({
  scopedDestination,
  scopedDestinationKey,
  defaultDepartureCity = "Pune",
}: TravelTimeManagerProps) {
  const utils = trpc.useUtils();
  const [section, setSection] = useState<"local" | "intercity">("local");
  const [localViewMode, setLocalViewMode] = useState<"table" | "matrix">(
    "table",
  );
  const [search, setSearch] = useState("");
  const [fromFilter, setFromFilter] = useState("all");
  const [toFilter, setToFilter] = useState("all");
  const [verifFilter, setVerifFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<10 | 20 | 50>(20);

  // Local drawer state
  const [localDrawerOpen, setLocalDrawerOpen] = useState(false);
  const [localDest, setLocalDest] = useState(scopedDestination ?? "");
  const [localFrom, setLocalFrom] = useState("");
  const [localTo, setLocalTo] = useState("");
  const [localHours, setLocalHours] = useState("0");
  const [localMins, setLocalMins] = useState("20");
  const [localDistKm, setLocalDistKm] = useState("");
  const [localSource, setLocalSource] =
    useState<TravelEstimateSource>("admin_configured");
  const [localVerif, setLocalVerif] =
    useState<TravelVerificationStatus>("agency_verified");
  const [localNotes, setLocalNotes] = useState("");

  // Intercity drawer state
  const [icDrawerOpen, setIcDrawerOpen] = useState(false);
  const [icOriginCity, setIcOriginCity] = useState(defaultDepartureCity);
  const [icDest, setIcDest] = useState(scopedDestination ?? "");
  const [icEntryZone, setIcEntryZone] = useState("");
  const [icHours, setIcHours] = useState("3");
  const [icMins, setIcMins] = useState("0");
  const [icDistKm, setIcDistKm] = useState("");
  const [icSource, setIcSource] =
    useState<TravelEstimateSource>("admin_configured");
  const [icVerif, setIcVerif] =
    useState<TravelVerificationStatus>("agency_verified");
  const [icNotes, setIcNotes] = useState("");

  const zoneQuery = trpc.localTour.admin.listZoneTravelTimes.useQuery(
    scopedDestinationKey ? { destination: scopedDestinationKey } : undefined,
    { staleTime: 20_000 },
  );
  const intercityQuery =
    trpc.localTour.admin.listIntercityTravelTimes.useQuery(
      scopedDestinationKey ? { destination: scopedDestinationKey } : undefined,
      { staleTime: 20_000 },
    );

  const upsertZoneMutation =
    trpc.localTour.admin.upsertZoneTravelTime.useMutation({
      onSuccess: async () => {
        await Promise.all([
          utils.localTour.admin.listZoneTravelTimes.invalidate(),
          utils.localTour.admin.listDestinationSummaries.invalidate(),
        ]);
        toast.success("Directional local travel time saved.");
        setLocalDrawerOpen(false);
      },
      onError: (err) => toast.error(err.message || "Failed to save."),
    });

  const deleteZoneMutation =
    trpc.localTour.admin.deleteZoneTravelTime.useMutation({
      onSuccess: async () => {
        await Promise.all([
          utils.localTour.admin.listZoneTravelTimes.invalidate(),
          utils.localTour.admin.listDestinationSummaries.invalidate(),
        ]);
        toast.success("Local travel time deleted.");
      },
      onError: (err) => toast.error(err.message || "Failed to delete."),
    });

  const upsertIcMutation =
    trpc.localTour.admin.upsertIntercityTravelTime.useMutation({
      onSuccess: async () => {
        await Promise.all([
          utils.localTour.admin.listIntercityTravelTimes.invalidate(),
          utils.localTour.admin.listDestinationSummaries.invalidate(),
        ]);
        toast.success("Intercity corridor estimate saved.");
        setIcDrawerOpen(false);
      },
      onError: (err) => toast.error(err.message || "Failed to save."),
    });

  const deleteIcMutation =
    trpc.localTour.admin.deleteIntercityTravelTime.useMutation({
      onSuccess: async () => {
        await Promise.all([
          utils.localTour.admin.listIntercityTravelTimes.invalidate(),
          utils.localTour.admin.listDestinationSummaries.invalidate(),
        ]);
        toast.success("Intercity estimate deleted.");
      },
      onError: (err) => toast.error(err.message || "Failed to delete."),
    });

  const zoneRows = useMemo(() => zoneQuery.data ?? [], [zoneQuery.data]);
  const icRows = useMemo(
    () => intercityQuery.data ?? [],
    [intercityQuery.data],
  );

  const uniqueZones = useMemo(() => {
    const s = new Set<string>();
    for (const r of zoneRows) {
      s.add(r.fromZone);
      s.add(r.toZone);
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b));
  }, [zoneRows]);

  const filteredLocal = useMemo(() => {
    const q = search.trim().toLowerCase();
    return zoneRows.filter((r) => {
      if (fromFilter !== "all" && r.fromZone !== fromFilter) return false;
      if (toFilter !== "all" && r.toZone !== toFilter) return false;
      if (verifFilter !== "all" && r.verificationStatus !== verifFilter) {
        return false;
      }
      if (!q) return true;
      return (
        r.fromZone.toLowerCase().includes(q) ||
        r.toZone.toLowerCase().includes(q) ||
        r.destination.toLowerCase().includes(q)
      );
    });
  }, [zoneRows, fromFilter, toFilter, verifFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredLocal.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedLocal = filteredLocal.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize,
  );

  const matrixLookup = useMemo(() => {
    const m = new Map<string, (typeof zoneRows)[number]>();
    for (const r of zoneRows) {
      m.set(`${r.fromZone}::${r.toZone}`, r);
    }
    return m;
  }, [zoneRows]);

  const openLocalEditor = (row?: (typeof zoneRows)[number], fromZ?: string, toZ?: string) => {
    if (row) {
      const hm = minutesToHoursAndMinutes(row.estimatedMinutes);
      setLocalDest(row.destination);
      setLocalFrom(row.fromZone);
      setLocalTo(row.toZone);
      setLocalHours(String(hm.hours));
      setLocalMins(String(hm.minutes));
      setLocalDistKm(
        row.estimatedDistanceKm != null ? String(row.estimatedDistanceKm) : "",
      );
      setLocalSource(row.estimateSource as TravelEstimateSource);
      setLocalVerif(row.verificationStatus as TravelVerificationStatus);
      setLocalNotes(row.notes ?? "");
    } else {
      setLocalDest(scopedDestination ?? "");
      setLocalFrom(fromZ ?? "");
      setLocalTo(toZ ?? "");
      setLocalHours("0");
      setLocalMins("20");
      setLocalDistKm("");
      setLocalSource("admin_configured");
      setLocalVerif("agency_verified");
      setLocalNotes("");
    }
    setLocalDrawerOpen(true);
  };

  const openIcEditor = (row?: (typeof icRows)[number]) => {
    if (row) {
      const hm = minutesToHoursAndMinutes(row.estimatedMinutes);
      setIcOriginCity(row.originCity);
      setIcDest(row.destination);
      setIcEntryZone(row.destinationEntryZone ?? "");
      setIcHours(String(hm.hours));
      setIcMins(String(hm.minutes));
      setIcDistKm(
        row.estimatedDistanceKm != null ? String(row.estimatedDistanceKm) : "",
      );
      setIcSource(row.estimateSource as TravelEstimateSource);
      setIcVerif(row.verificationStatus as TravelVerificationStatus);
      setIcNotes(row.notes ?? "");
    } else {
      setIcOriginCity(defaultDepartureCity);
      setIcDest(scopedDestination ?? "");
      setIcEntryZone("");
      setIcHours("3");
      setIcMins("0");
      setIcDistKm("");
      setIcSource("admin_configured");
      setIcVerif("agency_verified");
      setIcNotes("");
    }
    setIcDrawerOpen(true);
  };

  const handleSaveLocal = (e: FormEvent) => {
    e.preventDefault();
    const totalMins = hoursAndMinutesToMinutes(
      Number.parseInt(localHours, 10) || 0,
      Number.parseInt(localMins, 10) || 0,
    );
    if (!localDest.trim() || !localFrom.trim() || !localTo.trim()) {
      toast.error("Destination, From Area, and To Area are required.");
      return;
    }
    if (totalMins < 1) {
      toast.error("Travel time must be at least 1 minute.");
      return;
    }
    upsertZoneMutation.mutate({
      destination: localDest.trim(),
      fromZone: localFrom.trim(),
      toZone: localTo.trim(),
      estimatedMinutes: totalMins,
      estimatedDistanceKm: localDistKm.trim() ? Number(localDistKm) : null,
      estimateSource: localSource,
      verificationStatus: localVerif,
      notes: localNotes.trim() || null,
    });
  };

  const handleSaveIc = (e: FormEvent) => {
    e.preventDefault();
    const totalMins = hoursAndMinutesToMinutes(
      Number.parseInt(icHours, 10) || 0,
      Number.parseInt(icMins, 10) || 0,
    );
    if (!icOriginCity.trim() || !icDest.trim()) {
      toast.error("Departure city and destination are required.");
      return;
    }
    if (totalMins < 1) {
      toast.error("Travel time must be at least 1 minute.");
      return;
    }
    upsertIcMutation.mutate({
      originCity: icOriginCity.trim(),
      destination: icDest.trim(),
      destinationEntryZone: icEntryZone.trim() || null,
      estimatedMinutes: totalMins,
      estimatedDistanceKm: icDistKm.trim() ? Number(icDistKm) : null,
      estimateSource: icSource,
      verificationStatus: icVerif,
      notes: icNotes.trim() || null,
    });
  };

  return (
    <div className="space-y-4">
      {/* Section Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSection("local")}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
              section === "local"
                ? "bg-[#102A43] text-white border-[#102A43]"
                : "bg-white text-[#334155] border-[#E2E8F0]"
            }`}
          >
            Local Travel Times ({zoneRows.length})
          </button>
          <button
            type="button"
            onClick={() => setSection("intercity")}
            className={`px-4 py-2 rounded-xl text-xs font-semibold border ${
              section === "intercity"
                ? "bg-[#102A43] text-white border-[#102A43]"
                : "bg-white text-[#334155] border-[#E2E8F0]"
            }`}
          >
            Intercity Travel Times ({icRows.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() =>
            section === "local" ? openLocalEditor() : openIcEditor()
          }
          className="px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] inline-flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" />
          {section === "local"
            ? "Add Local Estimate"
            : "Add Intercity Corridor"}
        </button>
      </div>

      {section === "local" ? (
        <>
          <AdminCard className="p-4 flex flex-col lg:flex-row gap-3 justify-between">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search area or zone..."
                  className="w-full h-9 pl-8 pr-3 rounded-xl border border-[#E2E8F0] text-xs text-[#102A43]"
                />
              </div>
              <select
                aria-label="Filter from area"
                value={fromFilter}
                onChange={(e) => {
                  setFromFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#102A43]"
              >
                <option value="all">From: All</option>
                {uniqueZones.map((z) => (
                  <option key={z} value={z}>
                    From: {z}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter to area"
                value={toFilter}
                onChange={(e) => {
                  setToFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#102A43]"
              >
                <option value="all">To: All</option>
                {uniqueZones.map((z) => (
                  <option key={z} value={z}>
                    To: {z}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter verification"
                value={verifFilter}
                onChange={(e) => {
                  setVerifFilter(e.target.value);
                  setPage(1);
                }}
                className="h-9 rounded-xl border border-[#E2E8F0] bg-white px-2.5 text-xs text-[#102A43]"
              >
                <option value="all">All Verification</option>
                {TRAVEL_VERIFICATION_STATUSES.map((v) => (
                  <option key={v} value={v}>
                    {v.replace(/_/g, " ")}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-1.5 self-start">
              <button
                type="button"
                onClick={() => setLocalViewMode("table")}
                className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 ${
                  localViewMode === "table"
                    ? "bg-[#102A43] text-white border-[#102A43]"
                    : "bg-white text-[#334155] border-[#E2E8F0]"
                }`}
              >
                <List className="w-3.5 h-3.5" /> Table View
              </button>
              <button
                type="button"
                onClick={() => setLocalViewMode("matrix")}
                className={`h-9 px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 ${
                  localViewMode === "matrix"
                    ? "bg-[#102A43] text-white border-[#102A43]"
                    : "bg-white text-[#334155] border-[#E2E8F0]"
                }`}
              >
                <Grid className="w-3.5 h-3.5" /> Matrix View
              </button>
            </div>
          </AdminCard>

          {localViewMode === "table" ? (
            <AdminCard className="overflow-hidden">
              {pagedLocal.length === 0 ? (
                <AdminEmptyState
                  icon={<Route className="w-5 h-5" />}
                  title="No local travel-time estimates"
                  description="Add directional zone-to-zone travel estimates."
                />
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] font-semibold text-[#64748B]">
                          <th className="py-3 px-4">From Area</th>
                          <th className="py-3 px-4">To Area</th>
                          <th className="py-3 px-4">Estimated Time</th>
                          <th className="py-3 px-4">Distance</th>
                          <th className="py-3 px-4">Source</th>
                          <th className="py-3 px-4">Verification</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {pagedLocal.map((r) => (
                          <tr key={r.id} className="hover:bg-[#F8FAFC]">
                            <td className="py-3 px-4 font-semibold text-[#102A43]">
                              {r.fromZone}
                            </td>
                            <td className="py-3 px-4 font-semibold text-[#102A43]">
                              {r.toZone}
                            </td>
                            <td className="py-3 px-4 text-[#334155] whitespace-nowrap">
                              {formatMinutesHuman(r.estimatedMinutes)}
                            </td>
                            <td className="py-3 px-4 text-[#475569] tabular-nums">
                              {r.estimatedDistanceKm != null
                                ? `${r.estimatedDistanceKm} km`
                                : "—"}
                            </td>
                            <td className="py-3 px-4 text-[#475569]">
                              {r.estimateSource.replace(/_/g, " ")}
                            </td>
                            <td className="py-3 px-4">
                              <AdminStatusBadge
                                label={r.verificationStatus.replace(/_/g, " ")}
                                tone={
                                  r.verificationStatus === "agency_verified"
                                    ? "success"
                                    : "warning"
                                }
                              />
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                              <button
                                type="button"
                                onClick={() => openLocalEditor(r)}
                                className="px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white font-semibold text-[#102A43]"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      `Delete ${r.fromZone} → ${r.toZone}?`,
                                    )
                                  ) {
                                    deleteZoneMutation.mutate({ id: r.id });
                                  }
                                }}
                                className="p-1.5 rounded-lg border border-rose-200 text-[#DC2626]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="px-4 py-3 bg-[#F8FAFC] border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>
                      Showing {pagedLocal.length} of {filteredLocal.length}
                    </span>
                    <div className="flex items-center gap-2">
                      <select
                        value={pageSize}
                        onChange={(e) => {
                          setPageSize(Number(e.target.value) as 10 | 20 | 50);
                          setPage(1);
                        }}
                        className="h-8 rounded-lg border border-[#E2E8F0] bg-white px-2 text-xs"
                      >
                        <option value={10}>10 / page</option>
                        <option value={20}>20 / page</option>
                        <option value={50}>50 / page</option>
                      </select>
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="h-8 px-2 rounded-lg border border-[#E2E8F0] bg-white disabled:opacity-40"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                      </button>
                      <span>
                        {safePage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() =>
                          setPage((p) => Math.min(totalPages, p + 1))
                        }
                        className="h-8 px-2 rounded-lg border border-[#E2E8F0] bg-white disabled:opacity-40"
                      >
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </AdminCard>
          ) : (
            <AdminCard className="p-4 space-y-3">
              <p className="text-xs text-[#64748B]">
                Directional Matrix: Row = Origin (From) → Column = Destination
                (To). A → B is independent of B → A; missing cells remain
                unconfigured. Click any cell to edit.
              </p>
              <div className="overflow-auto max-h-[520px] border border-[#E2E8F0] rounded-xl">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F8FAFC]">
                      <th className="sticky left-0 top-0 z-20 bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-left font-bold text-[#102A43]">
                        From \ To
                      </th>
                      {uniqueZones.map((toZ) => (
                        <th
                          key={toZ}
                          className="sticky top-0 z-10 bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 font-semibold text-[#102A43] whitespace-nowrap"
                        >
                          {toZ}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {uniqueZones.map((fromZ) => (
                      <tr key={fromZ}>
                        <th className="sticky left-0 z-10 bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-left font-semibold text-[#102A43] whitespace-nowrap">
                          {fromZ}
                        </th>
                        {uniqueZones.map((toZ) => {
                          const cell = matrixLookup.get(`${fromZ}::${toZ}`);
                          return (
                            <td
                              key={`${fromZ}::${toZ}`}
                              className="border border-[#E2E8F0] p-1 text-center"
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  openLocalEditor(cell, fromZ, toZ)
                                }
                                className={`w-full px-2 py-1.5 rounded-lg text-[11px] font-semibold transition-colors ${
                                  cell
                                    ? cell.verificationStatus ===
                                      "agency_verified"
                                      ? "bg-[#ECFDF5] text-[#047857] hover:bg-emerald-100"
                                      : "bg-[#FFFBEB] text-[#B45309] hover:bg-amber-100"
                                    : "bg-[#F8FAFC] text-[#94A3B8] hover:bg-[#F1F5F9]"
                                }`}
                              >
                                {cell ? `${cell.estimatedMinutes}m` : "Missing"}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </AdminCard>
          )}
        </>
      ) : (
        <AdminCard className="overflow-hidden">
          {icRows.length === 0 ? (
            <AdminEmptyState
              icon={<Route className="w-5 h-5" />}
              title="No intercity corridors configured"
              description="Add departure city to destination travel estimates."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] font-semibold text-[#64748B]">
                    <th className="py-3 px-4">Departure City</th>
                    <th className="py-3 px-4">Destination</th>
                    <th className="py-3 px-4">Entry Zone</th>
                    <th className="py-3 px-4">Travel Time</th>
                    <th className="py-3 px-4">Distance</th>
                    <th className="py-3 px-4">Source</th>
                    <th className="py-3 px-4">Verification</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {icRows.map((r) => (
                    <tr key={r.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-4 font-semibold text-[#102A43]">
                        {r.originCity}
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#102A43]">
                        {r.destination}
                      </td>
                      <td className="py-3 px-4">
                        {r.destinationEntryZone ? (
                          <AdminStatusBadge
                            label={r.destinationEntryZone}
                            tone="info"
                          />
                        ) : (
                          <AdminStatusBadge label="City Default" tone="gold" />
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {formatMinutesHuman(r.estimatedMinutes)}
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        {r.estimatedDistanceKm != null
                          ? `${r.estimatedDistanceKm} km`
                          : "—"}
                      </td>
                      <td className="py-3 px-4">
                        {r.estimateSource.replace(/_/g, " ")}
                      </td>
                      <td className="py-3 px-4">
                        <AdminStatusBadge
                          label={r.verificationStatus.replace(/_/g, " ")}
                          tone={
                            r.verificationStatus === "agency_verified"
                              ? "success"
                              : "warning"
                          }
                        />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openIcEditor(r)}
                          className="px-2.5 py-1 rounded-lg border border-[#E2E8F0] bg-white font-semibold text-[#102A43]"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (
                              window.confirm(
                                `Delete ${r.originCity} → ${r.destination}?`,
                              )
                            ) {
                              deleteIcMutation.mutate({ id: r.id });
                            }
                          }}
                          className="p-1.5 rounded-lg border border-rose-200 text-[#DC2626]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminCard>
      )}

      {/* Local Travel Drawer */}
      {localDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-[#071D33]/50"
            onClick={() => setLocalDrawerOpen(false)}
          />
          <aside className="relative z-10 w-full sm:w-[460px] h-full bg-white border-l border-[#E2E8F0] shadow-2xl flex flex-col">
            <div className="h-14 px-5 border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="rp-admin-heading font-bold text-sm text-[#102A43]">
                Local Directional Travel Estimate
              </h3>
              <button
                type="button"
                onClick={() => setLocalDrawerOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={handleSaveLocal}
              className="flex-1 overflow-y-auto p-5 space-y-3.5 text-xs"
            >
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Destination *
                </label>
                <input
                  type="text"
                  required
                  value={localDest}
                  onChange={(e) => setLocalDest(e.target.value)}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    From Area *
                  </label>
                  <input
                    type="text"
                    required
                    value={localFrom}
                    onChange={(e) => setLocalFrom(e.target.value)}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    To Area *
                  </label>
                  <input
                    type="text"
                    required
                    value={localTo}
                    onChange={(e) => setLocalTo(e.target.value)}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    Hours
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={localHours}
                    onChange={(e) => setLocalHours(e.target.value)}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    Minutes
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={localMins}
                    onChange={(e) => setLocalMins(e.target.value)}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    Distance (km)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={localDistKm}
                    onChange={(e) => setLocalDistKm(e.target.value)}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    Source
                  </label>
                  <select
                    value={localSource}
                    onChange={(e) =>
                      setLocalSource(e.target.value as TravelEstimateSource)
                    }
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5"
                  >
                    {TRAVEL_ESTIMATE_SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {s.replace(/_/g, " ")}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    Verification
                  </label>
                  <select
                    value={localVerif}
                    onChange={(e) =>
                      setLocalVerif(e.target.value as TravelVerificationStatus)
                    }
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5"
                  >
                    {TRAVEL_VERIFICATION_STATUSES.map((v) => (
                      <option key={v} value={v}>
                        {v.replace(/_/g, " ")}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={localNotes}
                  onChange={(e) => setLocalNotes(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] p-2.5"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLocalDrawerOpen(false)}
                  className="h-9 px-4 rounded-xl border border-[#E2E8F0]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={upsertZoneMutation.isPending}
                  className="h-9 px-4 rounded-xl bg-[#FFC928] font-bold text-[#102A43]"
                >
                  Save Estimate
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* Intercity Drawer */}
      {icDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-[#071D33]/50"
            onClick={() => setIcDrawerOpen(false)}
          />
          <aside className="relative z-10 w-full sm:w-[460px] h-full bg-white border-l border-[#E2E8F0] shadow-2xl flex flex-col">
            <div className="h-14 px-5 border-b border-[#E2E8F0] flex items-center justify-between">
              <h3 className="rp-admin-heading font-bold text-sm text-[#102A43]">
                Intercity Corridor Estimate
              </h3>
              <button
                type="button"
                onClick={() => setIcDrawerOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={handleSaveIc}
              className="flex-1 overflow-y-auto p-5 space-y-3.5 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    Departure City *
                  </label>
                  <input
                    type="text"
                    required
                    value={icOriginCity}
                    onChange={(e) => setIcOriginCity(e.target.value)}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    Destination *
                  </label>
                  <input
                    type="text"
                    required
                    value={icDest}
                    onChange={(e) => setIcDest(e.target.value)}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Destination Entry Zone (Leave blank for City Default)
                </label>
                <input
                  type="text"
                  value={icEntryZone}
                  onChange={(e) => setIcEntryZone(e.target.value)}
                  placeholder="Optional specific entry zone"
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    Hours
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={icHours}
                    onChange={(e) => setIcHours(e.target.value)}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    Minutes
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={59}
                    value={icMins}
                    onChange={(e) => setIcMins(e.target.value)}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    Distance (km)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.1"
                    value={icDistKm}
                    onChange={(e) => setIcDistKm(e.target.value)}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    Source
                  </label>
                  <select
                    value={icSource}
                    onChange={(e) =>
                      setIcSource(e.target.value as TravelEstimateSource)
                    }
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5"
                  >
                    {TRAVEL_ESTIMATE_SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {s.replace(/_/g, " ")}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#102A43] mb-1">
                    Verification
                  </label>
                  <select
                    value={icVerif}
                    onChange={(e) =>
                      setIcVerif(e.target.value as TravelVerificationStatus)
                    }
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5"
                  >
                    {TRAVEL_VERIFICATION_STATUSES.map((v) => (
                      <option key={v} value={v}>
                        {v.replace(/_/g, " ")}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-[#102A43] mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={icNotes}
                  onChange={(e) => setIcNotes(e.target.value)}
                  className="w-full rounded-xl border border-[#CBD5E1] p-2.5"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIcDrawerOpen(false)}
                  className="h-9 px-4 rounded-xl border border-[#E2E8F0]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={upsertIcMutation.isPending}
                  className="h-9 px-4 rounded-xl bg-[#FFC928] font-bold text-[#102A43]"
                >
                  Save Corridor
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
}
