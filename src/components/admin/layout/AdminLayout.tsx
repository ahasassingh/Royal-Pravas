import { useEffect, useState, type ReactNode } from "react";
import AdminSidebar from "./AdminSidebar";
import AdminMobileNavigation from "./AdminMobileNavigation";
import AdminTopbar from "./AdminTopbar";
import AdminCommandPalette from "./AdminCommandPalette";
import type { AdminNavGroup } from "./AdminNavigationConfig";

const SIDEBAR_COLLAPSE_STORAGE_KEY = "rp_admin_sidebar_collapsed";

interface AdminLayoutProps {
  groups: AdminNavGroup[];
  activeGroupId: string;
  groupLabel: string;
  itemLabel: string;
  userName: string;
  userRoleLabel: string;
  isMasterAdmin: boolean;
  attentionCount: number;
  onLogout: () => void;
  children: ReactNode;
}

export default function AdminLayout({
  groups,
  activeGroupId,
  groupLabel,
  itemLabel,
  userName,
  userRoleLabel,
  isMasterAdmin,
  attentionCount,
  onLogout,
  children,
}: AdminLayoutProps) {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return (
      window.localStorage.getItem(SIDEBAR_COLLAPSE_STORAGE_KEY) === "true" ||
      (window.innerWidth >= 1024 && window.innerWidth < 1280)
    );
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSE_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <div className="rp-admin min-h-screen flex bg-[#F5F7FA]">
      <AdminSidebar
        groups={groups}
        collapsed={collapsed}
        onToggleCollapse={toggleCollapse}
        activeGroupId={activeGroupId}
      />

      <AdminMobileNavigation
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        groups={groups}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <AdminTopbar
          groupLabel={groupLabel}
          itemLabel={itemLabel}
          userName={userName}
          userRoleLabel={userRoleLabel}
          isMasterAdmin={isMasterAdmin}
          attentionCount={attentionCount}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onOpenCommandPalette={() => setCommandOpen(true)}
          onLogout={onLogout}
        />

        <main className="flex-1 min-w-0 p-3 sm:p-4 lg:p-6 xl:p-8">
          <div className="max-w-[1440px] mx-auto min-w-0">{children}</div>
        </main>
      </div>

      <AdminCommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        groups={groups}
      />
    </div>
  );
}
