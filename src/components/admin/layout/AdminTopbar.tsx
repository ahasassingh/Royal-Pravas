import { useState } from "react";
import { Link } from "react-router";
import {
  Bell,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  LogOut,
  Menu,
  Search,
  Settings,
  User,
} from "lucide-react";

interface AdminTopbarProps {
  groupLabel: string;
  itemLabel: string;
  userName: string;
  userRoleLabel: string;
  isMasterAdmin: boolean;
  attentionCount: number;
  onOpenMobileMenu: () => void;
  onOpenCommandPalette: () => void;
  onLogout: () => void;
}

export default function AdminTopbar({
  groupLabel,
  itemLabel,
  userName,
  userRoleLabel,
  isMasterAdmin,
  attentionCount,
  onOpenMobileMenu,
  onOpenCommandPalette,
  onLogout,
}: AdminTopbarProps) {
  const [profileOpen, setProfileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 h-14 lg:h-16 bg-white border-b border-[#E2E8F0] px-3 sm:px-6 flex items-center justify-between gap-3 shrink-0">
      {/* Left: Mobile drawer trigger + Breadcrumbs */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open admin navigation"
          className="lg:hidden p-2 rounded-xl text-[#102A43] hover:bg-[#F5F7FA] min-h-[40px] min-w-[40px] flex items-center justify-center"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav
          aria-label="Admin breadcrumbs"
          className="flex items-center gap-1.5 text-sm min-w-0"
        >
          <Link
            to="/admin"
            className="text-[#64748B] hover:text-[#102A43] font-medium hidden lg:inline shrink-0"
          >
            Admin
          </Link>
          {groupLabel !== itemLabel && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8] hidden lg:inline shrink-0" />
              <span className="text-[#64748B] font-medium truncate hidden lg:inline">
                {groupLabel}
              </span>
            </>
          )}
          <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8] hidden lg:inline shrink-0" />
          <span className="font-semibold text-[#102A43] truncate">
            {itemLabel}
          </span>
        </nav>
      </div>

      {/* Centre: Command Palette Launcher (Desktop >= 1024px) */}
      <button
        type="button"
        onClick={onOpenCommandPalette}
        data-testid="admin-command-trigger"
        className="hidden lg:flex items-center justify-between gap-4 w-72 xl:w-80 px-3.5 py-2 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] hover:border-[#CBD5E1] text-xs text-[#64748B] transition-colors shrink-0"
      >
        <span className="flex items-center gap-2 whitespace-nowrap">
          <Search className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
          Search modules or actions...
        </span>
        <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#E2E8F0] text-[10px] font-semibold text-[#475569] whitespace-nowrap shrink-0">
          Ctrl K
        </kbd>
      </button>

      {/* Right: Compact search (< 1024px) + View Website + Attention + Profile Menu */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          aria-label="Open quick search"
          title="Search modules or actions (Ctrl+K)"
          className="lg:hidden p-2 rounded-xl border border-[#E2E8F0] bg-white text-[#102A43] hover:bg-[#F5F7FA]"
        >
          <Search className="w-4 h-4" />
        </button>

        <Link
          to="/"
          aria-label="View Website"
          title="View Website"
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F5F7FA] text-xs font-semibold text-[#102A43] transition-colors whitespace-nowrap"
        >
          <span className="hidden lg:inline">View Website</span>
          <ExternalLink className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
        </Link>

        {attentionCount > 0 && (
          <Link
            to="/admin"
            title={`${attentionCount} attention item(s)`}
            aria-label={`${attentionCount} operational items need attention`}
            className="relative p-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F5F7FA] text-[#102A43]"
          >
            <Bell className="w-4 h-4" />
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#FFC928] text-[#102A43] text-[10px] font-bold flex items-center justify-center">
              {attentionCount}
            </span>
          </Link>
        )}

        <div className="relative">
          <button
            type="button"
            aria-expanded={profileOpen}
            onClick={() => setProfileOpen((v) => !v)}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F5F7FA] text-left transition-colors"
          >
            <div className="w-7 h-7 rounded-lg bg-[#102A43] text-white flex items-center justify-center text-xs font-bold shrink-0">
              {userName.slice(0, 1).toUpperCase()}
            </div>
            <div className="hidden lg:block leading-tight">
              <p className="text-xs font-semibold text-[#102A43] max-w-[110px] truncate">
                {userName}
              </p>
              <p className="text-[10px] text-[#64748B]">{userRoleLabel}</p>
            </div>
            <ChevronDown className="w-3.5 h-3.5 text-[#64748B] hidden lg:block" />
          </button>

          {profileOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setProfileOpen(false)}
              />
              <div className="absolute right-0 mt-2 w-56 rounded-2xl bg-white border border-[#E2E8F0] shadow-xl p-1.5 z-40 text-xs">
                <div className="px-3 py-2 border-b border-[#E2E8F0] mb-1">
                  <p className="font-semibold text-[#102A43] truncate">
                    {userName}
                  </p>
                  <p className="text-[11px] text-[#64748B]">{userRoleLabel}</p>
                </div>

                {isMasterAdmin && (
                  <Link
                    to="/admin/administration/settings"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl text-[#334155] hover:bg-[#F5F7FA] hover:text-[#102A43] font-medium"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    System Settings
                  </Link>
                )}

                <Link
                  to="/"
                  onClick={() => setProfileOpen(false)}
                  className="sm:hidden flex items-center gap-2 px-3 py-2 rounded-xl text-[#334155] hover:bg-[#F5F7FA] hover:text-[#102A43] font-medium"
                >
                  <User className="w-3.5 h-3.5" />
                  View Website
                </Link>

                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onLogout();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-[#DC2626] hover:bg-[#FEF2F2] font-semibold"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
