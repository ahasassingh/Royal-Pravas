import { useState } from "react";
import { Link, useLocation } from "react-router";
import {
  ChevronDown,
  ChevronRight,
  Compass,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import type { AdminNavGroup } from "./AdminNavigationConfig";

interface AdminSidebarProps {
  groups: AdminNavGroup[];
  collapsed: boolean;
  onToggleCollapse: () => void;
  activeGroupId: string;
}

export default function AdminSidebar({
  groups,
  collapsed,
  onToggleCollapse,
  activeGroupId,
}: AdminSidebarProps) {
  const location = useLocation();
  const normalizedPath = location.pathname.replace(/\/+$/, "") || "/admin";

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(
    {},
  );

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [id]: !(prev[id] ?? id === activeGroupId),
    }));
  };

  return (
    <aside
      aria-label="Admin sidebar navigation"
      className={`hidden lg:flex flex-col shrink-0 bg-[#071D33] text-white border-r border-[#102D49] transition-all duration-200 select-none ${
        collapsed ? "w-[72px]" : "w-[248px]"
      }`}
    >
      {/* Brand + Collapse Toggle */}
      <div className="h-16 px-4 flex items-center justify-between border-b border-[#102D49] shrink-0">
        <Link
          to="/admin"
          className="flex items-center gap-2.5 min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FFC928] rounded-lg"
          title="Royal Pravas Admin"
        >
          <div className="w-9 h-9 rounded-xl bg-[#102D49] border border-[#173B59] flex items-center justify-center shrink-0">
            <Compass className="w-5 h-5 text-[#FFC928]" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <span className="rp-admin-heading block font-bold text-sm text-white truncate">
                Royal Pravas
              </span>
              <span className="block text-[11px] font-semibold text-[#FFC928] tracking-wide">
                Admin
              </span>
            </div>
          )}
        </Link>

        {!collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="p-1.5 rounded-lg text-[#B8C8DB] hover:text-white hover:bg-[#102D49] transition-colors"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {collapsed && (
        <div className="px-2 py-2 flex justify-center border-b border-[#102D49]">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="p-2 rounded-lg text-[#B8C8DB] hover:text-white hover:bg-[#102D49] transition-colors"
          >
            <PanelLeftOpen className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Scrollable Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1">
        {groups.map((group) => {
          const GroupIcon = group.icon;
          const isDirectActive = Boolean(
            group.route && normalizedPath === group.route,
          );
          const hasActiveChild = Boolean(
            group.children?.some((c) => c.route === normalizedPath),
          );
          const isOpen =
            expandedGroups[group.id] ??
            (group.id === activeGroupId || hasActiveChild);

          if (group.route && !group.children) {
            return (
              <Link
                key={group.id}
                to={group.route}
                title={collapsed ? group.label : undefined}
                aria-current={isDirectActive ? "page" : undefined}
                className={`relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  isDirectActive
                    ? "bg-[#173B59] text-white font-semibold"
                    : "text-[#B8C8DB] hover:bg-[#102D49] hover:text-white"
                } ${collapsed ? "justify-center px-2" : ""}`}
              >
                {isDirectActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-[#FFC928]"
                  />
                )}
                <GroupIcon
                  className={`w-4 h-4 shrink-0 ${
                    isDirectActive ? "text-[#FFC928]" : ""
                  }`}
                />
                {!collapsed && <span className="truncate">{group.label}</span>}
              </Link>
            );
          }

          const firstChildRoute = group.children?.[0]?.route ?? "/admin";

          if (collapsed) {
            return (
              <Link
                key={group.id}
                to={firstChildRoute}
                title={group.label}
                aria-label={group.label}
                className={`relative flex items-center justify-center p-2.5 rounded-xl transition-colors ${
                  hasActiveChild
                    ? "bg-[#173B59] text-[#FFC928]"
                    : "text-[#B8C8DB] hover:bg-[#102D49] hover:text-white"
                }`}
              >
                {hasActiveChild && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-[#FFC928]"
                  />
                )}
                <GroupIcon className="w-4 h-4 shrink-0" />
              </Link>
            );
          }

          return (
            <div key={group.id} className="space-y-0.5">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleGroup(group.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  hasActiveChild
                    ? "text-white font-semibold bg-[#102D49]/70"
                    : "text-[#B8C8DB] hover:bg-[#102D49] hover:text-white"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <GroupIcon
                    className={`w-4 h-4 shrink-0 ${
                      hasActiveChild ? "text-[#FFC928]" : ""
                    }`}
                  />
                  <span className="truncate">{group.label}</span>
                </span>
                {isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[#B8C8DB]" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[#B8C8DB]" />
                )}
              </button>

              {isOpen && group.children && (
                <div className="pl-4 space-y-0.5 py-0.5">
                  {group.children.map((child) => {
                    const ChildIcon = child.icon;
                    const active = normalizedPath === child.route;
                    return (
                      <Link
                        key={child.id}
                        to={child.route}
                        aria-current={active ? "page" : undefined}
                        className={`relative flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                          active
                            ? "bg-[#173B59] text-white font-semibold"
                            : "text-[#B8C8DB] hover:bg-[#102D49] hover:text-white"
                        }`}
                      >
                        {active && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-[#FFC928]"
                          />
                        )}
                        <ChildIcon
                          className={`w-3.5 h-3.5 shrink-0 ${
                            active ? "text-[#FFC928]" : ""
                          }`}
                        />
                        <span className="truncate">{child.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
