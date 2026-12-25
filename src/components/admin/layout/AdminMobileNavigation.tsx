import { useEffect } from "react";
import { Link, useLocation } from "react-router";
import { Compass, X } from "lucide-react";
import type { AdminNavGroup } from "./AdminNavigationConfig";

interface AdminMobileNavigationProps {
  open: boolean;
  onClose: () => void;
  groups: AdminNavGroup[];
}

export default function AdminMobileNavigation({
  open,
  onClose,
  groups,
}: AdminMobileNavigationProps) {
  const location = useLocation();
  const normalizedPath = location.pathname.replace(/\/+$/, "") || "/admin";

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mobile admin navigation"
      className="fixed inset-0 z-50 lg:hidden flex"
    >
      <div
        className="fixed inset-0 bg-[#071D33]/60 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="relative z-10 w-72 max-w-[85vw] bg-[#071D33] text-white h-full flex flex-col shadow-2xl">
        <div className="h-14 px-4 flex items-center justify-between border-b border-[#102D49]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#102D49] flex items-center justify-center">
              <Compass className="w-4 h-4 text-[#FFC928]" />
            </div>
            <div>
              <span className="rp-admin-heading font-bold text-sm text-white block">
                Royal Pravas
              </span>
              <span className="text-[10px] font-semibold text-[#FFC928] block">
                Admin
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="p-2 rounded-lg text-[#B8C8DB] hover:text-white hover:bg-[#102D49]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-3">
          {groups.map((group) => {
            const GroupIcon = group.icon;
            if (group.route && !group.children) {
              const active = normalizedPath === group.route;
              return (
                <Link
                  key={group.id}
                  to={group.route}
                  onClick={onClose}
                  className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold ${
                    active
                      ? "bg-[#173B59] text-white border-l-4 border-[#FFC928]"
                      : "text-[#B8C8DB] hover:bg-[#102D49] hover:text-white"
                  }`}
                >
                  <GroupIcon className="w-4 h-4 shrink-0" />
                  <span>{group.label}</span>
                </Link>
              );
            }

            return (
              <div key={group.id} className="space-y-1">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[#B8C8DB]/70">
                  {group.label}
                </p>
                <div className="space-y-0.5">
                  {group.children?.map((child) => {
                    const ChildIcon = child.icon;
                    const active = normalizedPath === child.route;
                    return (
                      <Link
                        key={child.id}
                        to={child.route}
                        onClick={onClose}
                        className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium ${
                          active
                            ? "bg-[#173B59] text-white border-l-4 border-[#FFC928]"
                            : "text-[#B8C8DB] hover:bg-[#102D49] hover:text-white"
                        }`}
                      >
                        <ChildIcon className="w-4 h-4 shrink-0" />
                        <span>{child.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
