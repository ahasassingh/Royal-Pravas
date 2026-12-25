import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { ArrowRight, Search, X } from "lucide-react";
import type { AdminNavGroup } from "./AdminNavigationConfig";

interface CommandItem {
  id: string;
  label: string;
  group: string;
  route: string;
  keywords: string;
}

interface AdminCommandPaletteProps {
  open: boolean;
  onClose: () => void;
  groups: AdminNavGroup[];
}

export default function AdminCommandPalette({
  open,
  onClose,
  groups,
}: AdminCommandPaletteProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const items = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [];
    for (const g of groups) {
      if (g.route && !g.children) {
        list.push({
          id: g.id,
          label: `Open ${g.label}`,
          group: g.label,
          route: g.route,
          keywords: g.label.toLowerCase(),
        });
      }
      for (const c of g.children ?? []) {
        list.push({
          id: c.id,
          label: c.label,
          group: g.label,
          route: c.route,
          keywords: [g.label, c.label, ...(c.keywords ?? [])]
            .join(" ")
            .toLowerCase(),
        });
      }
    }
    return list;
  }, [groups]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) => i.label.toLowerCase().includes(q) || i.keywords.includes(q),
    );
  }, [items, query]);

  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(id);
    }
  }, [open]);

  if (!open) return null;

  const handleClose = () => {
    setQuery("");
    setSelectedIndex(0);
    onClose();
  };

  const handleSelect = (item: CommandItem) => {
    setQuery("");
    setSelectedIndex(0);
    onClose();
    navigate(item.route);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Admin command palette"
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4 bg-[#071D33]/50 backdrop-blur-sm"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-[#E2E8F0] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#E2E8F0]">
          <Search className="w-4 h-4 text-[#64748B] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                handleClose();
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setSelectedIndex((i) =>
                  filtered.length ? (i + 1) % filtered.length : 0,
                );
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSelectedIndex((i) =>
                  filtered.length
                    ? (i - 1 + filtered.length) % filtered.length
                    : 0,
                );
              } else if (e.key === "Enter" && filtered[selectedIndex]) {
                e.preventDefault();
                handleSelect(filtered[selectedIndex]);
              }
            }}
            placeholder="Jump to a section or action..."
            aria-label="Search admin commands"
            className="flex-1 text-sm text-[#102A43] placeholder:text-[#94A3B8] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close command palette"
            className="p-1 rounded-lg text-[#64748B] hover:bg-[#F5F7FA]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
          {filtered.length === 0 ? (
            <p className="text-xs text-[#64748B] text-center py-8">
              No matching administrative sections found.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-left text-sm transition-colors ${
                    active
                      ? "bg-[#FFF8DD] text-[#102A43] font-semibold"
                      : "text-[#334155] hover:bg-[#F5F7FA]"
                  }`}
                >
                  <div>
                    <span className="block">{item.label}</span>
                    <span className="text-[11px] text-[#64748B]">
                      {item.group}
                    </span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#64748B]" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
