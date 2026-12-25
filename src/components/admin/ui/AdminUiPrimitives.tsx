import type { ReactNode } from "react";
import { AlertCircle, RefreshCw } from "lucide-react";

export function AdminCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`bg-white border border-[#E2E8F0] rounded-2xl shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}

export function AdminMetricCard({
  label,
  value,
  sublabel,
  icon,
  onViewDetails,
  onRetry,
  actionLabel = "View Details",
}: {
  label: string;
  value: string | number | null;
  sublabel?: string;
  icon: ReactNode;
  onViewDetails?: () => void;
  onRetry?: () => void;
  actionLabel?: string;
}) {
  const isUnavailable = value === null;
  return (
    <AdminCard className="p-5 flex flex-col justify-between gap-4 hover:border-[#CBD5E1] transition-colors">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[#64748B]">{label}</p>
          {isUnavailable ? (
            <p className="rp-admin-heading text-lg sm:text-xl font-bold text-[#B91C1C] leading-tight mt-2">
              Unavailable
            </p>
          ) : (
            <p className="rp-admin-heading text-[28px] sm:text-[32px] font-bold text-[#102A43] tabular-nums leading-tight mt-1">
              {value}
            </p>
          )}
        </div>
        <div className="w-10 h-10 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] flex items-center justify-center text-[#102A43] shrink-0">
          {icon}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E2E8F0]">
        <span className="text-xs text-[#64748B] truncate">
          {isUnavailable ? "Unable to load metric" : (sublabel ?? "Current status")}
        </span>
        {isUnavailable && onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="text-xs font-semibold text-[#991B1B] hover:underline shrink-0"
          >
            Retry
          </button>
        ) : (
          onViewDetails && (
            <button
              type="button"
              onClick={onViewDetails}
              className="text-xs font-semibold text-[#102A43] hover:underline shrink-0"
            >
              {actionLabel} →
            </button>
          )
        )}
      </div>
    </AdminCard>
  );
}

export type AdminBadgeTone =
  | "success"
  | "warning"
  | "error"
  | "info"
  | "neutral"
  | "gold";

const BADGE_STYLES: Record<AdminBadgeTone, string> = {
  success: "bg-[#ECFDF5] text-[#047857] border-emerald-200",
  warning: "bg-[#FFFBEB] text-[#B45309] border-amber-200",
  error: "bg-[#FEF2F2] text-[#DC2626] border-rose-200",
  info: "bg-[#EFF6FF] text-[#1D4ED8] border-blue-200",
  neutral: "bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]",
  gold: "bg-[#FFF8DD] text-[#102A43] border-[#FFC928]/60",
};

export function AdminStatusBadge({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: AdminBadgeTone;
}) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${BADGE_STYLES[tone]}`}
    >
      {label}
    </span>
  );
}

export function AdminEmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="text-center py-10 px-4 space-y-2.5">
      <div className="w-11 h-11 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] flex items-center justify-center text-[#64748B] mx-auto">
        {icon}
      </div>
      <p className="rp-admin-heading font-semibold text-sm text-[#102A43]">
        {title}
      </p>
      <p className="text-xs text-[#64748B] max-w-sm mx-auto">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function AdminErrorState({
  title = "Unable to load dashboard information",
  message,
  referenceId,
  onRetry,
}: {
  title?: string;
  message: string;
  referenceId?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="bg-[#FEF2F2] border border-rose-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-bold text-[#991B1B]">{title}</p>
          <p className="text-xs text-[#B91C1C] mt-0.5">{message}</p>
          {referenceId && (
            <p className="text-[11px] text-[#991B1B]/80 mt-1 font-mono">
              Reference: {referenceId}
            </p>
          )}
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-rose-200 text-xs font-semibold text-[#991B1B] hover:bg-rose-50 shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}

export function AdminLoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-3 animate-pulse">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-12 rounded-xl bg-[#E2E8F0]/70 w-full"
        />
      ))}
    </div>
  );
}
