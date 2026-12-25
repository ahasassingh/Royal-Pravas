import { useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import {
  Check,
  Info,
  Loader2,
  Plus,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import {
  AdminCard,
  AdminEmptyState,
  AdminErrorState,
  AdminLoadingSkeleton,
  AdminStatusBadge,
} from "../ui/AdminUiPrimitives";

interface SubAdminPermissionsState {
  manageLeads: boolean;
  manageBookings: boolean;
  managePackages: boolean;
  manageLocalTours: boolean;
}

interface SubAdminRow {
  id: number;
  email: string;
  permissions: SubAdminPermissionsState;
  createdAt: Date | string;
}

const PERMISSION_CARDS: Array<{
  key: keyof SubAdminPermissionsState;
  title: string;
  description: string;
  modules: string[];
}> = [
  {
    key: "manageLeads",
    title: "Enquiries & Leads",
    description:
      "View and respond to customer trip planning enquiries, AI planner leads, and quick enquiries.",
    modules: ["Dashboard (Lead metrics)", "Enquiries -> All & Trip/AI Enquiries"],
  },
  {
    key: "manageBookings",
    title: "Holiday Bookings",
    description:
      "Manage fixed-departure holiday package bookings and update operational booking status.",
    modules: ["Dashboard (Holiday booking metrics)", "Bookings -> Holiday Bookings"],
  },
  {
    key: "managePackages",
    title: "Holiday Packages",
    description:
      "Create, edit, publish, and schedule multi-day fixed-departure holiday packages.",
    modules: ["Dashboard (Package count)", "Holiday Packages"],
  },
  {
    key: "manageLocalTours",
    title: "Local Tours & Trip Planning",
    description:
      "Full operational access to Local Tours destinations, attractions, vehicles, hotels, pricing, quotes, and Trip Planning workspaces.",
    modules: [
      "Enquiries -> Local Tour Enquiries",
      "Trip Planning Workspaces",
      "Local Tours, Resources, Pricing & Local Tour Bookings",
    ],
  },
];

interface TeamPermissionsManagerProps {
  masterAdminEmail?: string | null;
  masterAdminName?: string | null;
}

export default function TeamPermissionsManager({
  masterAdminEmail,
  masterAdminName,
}: TeamPermissionsManagerProps) {
  const utils = trpc.useUtils();
  const [search, setSearch] = useState("");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<SubAdminRow | null>(null);

  const [email, setEmail] = useState("");
  const [perms, setPerms] = useState<SubAdminPermissionsState>({
    manageLeads: true,
    manageBookings: false,
    managePackages: false,
    manageLocalTours: false,
  });
  const [isDirty, setIsDirty] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const listQuery = trpc.admin.listSubAdmins.useQuery(undefined, {
    staleTime: 20_000,
  });

  const invalidateAll = async () => {
    await Promise.all([
      utils.admin.listSubAdmins.invalidate(),
      utils.auth.me.invalidate(),
    ]);
  };

  const addMutation = trpc.admin.addSubAdmin.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Team member access granted.");
      setIsDirty(false);
      setDrawerOpen(false);
    },
    onError: (err) =>
      setFormError(err.message || "Failed to add team member."),
  });

  const updateMutation = trpc.admin.updateSubAdminPermissions.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Permissions updated.");
      setIsDirty(false);
      setDrawerOpen(false);
    },
    onError: (err) =>
      setFormError(err.message || "Failed to update permissions."),
  });

  const removeMutation = trpc.admin.removeSubAdmin.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Team member access removed.");
    },
    onError: (err) => toast.error(err.message || "Failed to remove member."),
  });

  const members = useMemo(
    () => (listQuery.data ?? []) as SubAdminRow[],
    [listQuery.data],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return members;
    return members.filter((m) => m.email.toLowerCase().includes(q));
  }, [members, search]);

  const openAddDrawer = () => {
    setEditingMember(null);
    setEmail("");
    setPerms({
      manageLeads: true,
      manageBookings: false,
      managePackages: false,
      manageLocalTours: false,
    });
    setIsDirty(false);
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (member: SubAdminRow) => {
    setEditingMember(member);
    setEmail(member.email);
    setPerms({ ...member.permissions });
    setIsDirty(false);
    setFormError(null);
    setDrawerOpen(true);
  };

  const requestClose = () => {
    if (isDirty) {
      if (!window.confirm("Discard unsaved permission changes?")) return;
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

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const normalized = email.trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setFormError("Enter a valid email address.");
      return;
    }
    if (
      masterAdminEmail &&
      normalized === masterAdminEmail.trim().toLowerCase()
    ) {
      setFormError(
        "The Master Admin account already has full access and cannot be added as a sub-admin.",
      );
      return;
    }
    if (
      !editingMember &&
      members.some((m) => m.email.toLowerCase() === normalized)
    ) {
      setFormError("This email address is already in the team list. Use Edit Permissions instead.");
      return;
    }
    if (editingMember) {
      updateMutation.mutate({
        email: editingMember.email,
        permissions: perms,
      });
    } else {
      addMutation.mutate({
        email: normalized,
        permissions: perms,
      });
    }
  };

  const handleRemove = (member: SubAdminRow) => {
    if (
      !window.confirm(
        `Remove admin access for "${member.email}"? They will no longer be able to access any administrative modules.`,
      )
    ) {
      return;
    }
    removeMutation.mutate({ email: member.email });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="rp-admin-heading font-bold text-xl sm:text-2xl text-[#102A43]">
            Team &amp; Permissions
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Authorize team email addresses and scope module access. Master Admin only.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddDrawer}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Team Member
        </button>
      </div>

      {/* Master Admin Protected Card */}
      <AdminCard className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#F8FAFC]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#071D33] text-[#FFC928] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-bold text-[#102A43]">
                {masterAdminName || "Agency Owner"}
              </p>
              <AdminStatusBadge label="Master Admin" tone="gold" />
              <AdminStatusBadge label="Protected" tone="info" />
            </div>
            <p className="text-xs text-[#475569]">
              {masterAdminEmail || "Primary owner account"} • Full access to all modules,
              team administration, settings, and diagnostics.
            </p>
          </div>
        </div>
      </AdminCard>

      <div className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2.5 text-xs text-[#0369A1] flex items-start gap-2">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          Sub-admin access is granted immediately when the user signs in with their authorized
          email address via Supabase Authentication. No invitation email is sent automatically.
        </span>
      </div>

      {/* Search */}
      <AdminCard className="p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search team member email..."
            aria-label="Search team members"
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-[#CBD5E1] text-xs"
          />
        </div>
      </AdminCard>

      {listQuery.isLoading ? (
        <AdminCard className="p-5">
          <AdminLoadingSkeleton rows={4} />
        </AdminCard>
      ) : listQuery.isError ? (
        <AdminErrorState
          title="Unable to load team members"
          message={listQuery.error.message || "Please try again."}
          onRetry={() => listQuery.refetch()}
        />
      ) : filtered.length === 0 ? (
        <AdminEmptyState
          icon={<Shield className="w-5 h-5" />}
          title="No sub-admins configured"
          description="Add a team member email to delegate specific enquiries, packages, bookings, or local tours access."
        />
      ) : (
        <>
          <AdminCard className="hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 px-4">Team Member Email</th>
                    <th className="py-3 px-3">Role</th>
                    <th className="py-3 px-3">Assigned Permissions</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-xs">
                  {filtered.map((m) => (
                    <tr key={m.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-4 font-semibold text-[#102A43]">
                        {m.email}
                      </td>
                      <td className="py-3 px-3">
                        <AdminStatusBadge label="Sub-Admin" tone="info" />
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap gap-1.5">
                          {PERMISSION_CARDS.filter((c) => m.permissions[c.key]).map(
                            (c) => (
                              <AdminStatusBadge
                                key={c.key}
                                label={c.title}
                                tone="success"
                              />
                            ),
                          )}
                          {!Object.values(m.permissions).some(Boolean) && (
                            <AdminStatusBadge label="No Modules" tone="warning" />
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditDrawer(m)}
                            className="px-3 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-semibold"
                          >
                            Edit Permissions
                          </button>
                          <button
                            type="button"
                            aria-label={`Remove ${m.email}`}
                            onClick={() => handleRemove(m)}
                            className="p-1.5 rounded-lg border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </AdminCard>

          <div className="md:hidden space-y-2.5">
            {filtered.map((m) => (
              <AdminCard key={m.id} className="p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-[#102A43] break-all">
                      {m.email}
                    </p>
                    <AdminStatusBadge label="Sub-Admin" tone="info" />
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${m.email}`}
                    onClick={() => handleRemove(m)}
                    className="p-1.5 rounded-lg border border-[#FECACA] text-[#DC2626]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {PERMISSION_CARDS.filter((c) => m.permissions[c.key]).map((c) => (
                    <AdminStatusBadge key={c.key} label={c.title} tone="success" />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => openEditDrawer(m)}
                  className="w-full py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-semibold"
                >
                  Edit Permissions
                </button>
              </AdminCard>
            ))}
          </div>
        </>
      )}

      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#071D33]/40 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label={editingMember ? "Edit team permissions" : "Add team member"}
          onClick={(e) => {
            if (e.target === e.currentTarget) requestClose();
          }}
        >
          <div className="w-full max-w-lg bg-white h-full shadow-2xl border-l border-[#E2E8F0] flex flex-col">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
              <div>
                <h2 className="rp-admin-heading font-bold text-base text-[#102A43]">
                  {editingMember ? "Edit Team Permissions" : "Add Team Member"}
                </h2>
                <p className="text-xs text-[#64748B]">
                  Enforced on every backend tRPC procedure.
                </p>
              </div>
              <button
                type="button"
                onClick={requestClose}
                aria-label="Close permissions drawer"
                className="p-1.5 rounded-lg text-[#64748B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
              {formError && (
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#DC2626] font-medium">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Authorized Email Address *
                </label>
                <input
                  type="email"
                  disabled={Boolean(editingMember)}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="staff@royalpravas.in"
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs disabled:bg-[#F8FAFC]"
                  required
                />
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                  Module Permissions
                </p>
                {PERMISSION_CARDS.map((card) => {
                  const checked = perms[card.key];
                  return (
                    <label
                      key={card.key}
                      className={`block rounded-xl border p-3.5 cursor-pointer transition-colors ${
                        checked
                          ? "border-[#102A43] bg-[#F3F8FC]"
                          : "border-[#E2E8F0] bg-white hover:bg-[#F8FAFC]"
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            setPerms((prev) => ({
                              ...prev,
                              [card.key]: e.target.checked,
                            }));
                            setIsDirty(true);
                          }}
                          className="mt-0.5"
                        />
                        <div className="space-y-1">
                          <span className="text-xs font-bold text-[#102A43] block">
                            {card.title}
                          </span>
                          <p className="text-[11px] text-[#475569]">
                            {card.description}
                          </p>
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {card.modules.map((mod) => (
                              <span
                                key={mod}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-[#E2E8F0] text-[10px] text-[#334155]"
                              >
                                <Check className="w-2.5 h-2.5 text-[#047857]" />
                                {mod}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </label>
                  );
                })}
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
                disabled={addMutation.isPending || updateMutation.isPending}
                onClick={handleSubmit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] disabled:opacity-60"
              >
                {(addMutation.isPending || updateMutation.isPending) && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                Save Permissions
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
