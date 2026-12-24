import { type ReactNode } from "react";
import { Link } from "react-router";
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  ChevronRight,
  Compass,
  MapPin,
} from "lucide-react";

export function CustomerContainer({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-12 ${className}`}
    >
      {children}
    </div>
  );
}

export function SectionHeading({
  eyebrow,
  title,
  subtitle,
  align = "left",
  action,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  align?: "left" | "center";
  action?: ReactNode;
}) {
  return (
    <div
      className={`flex flex-col gap-3 ${
        align === "center"
          ? "items-center text-center"
          : "md:flex-row md:items-end md:justify-between"
      }`}
    >
      <div className={align === "center" ? "max-w-2xl" : "max-w-2xl"}>
        {eyebrow && (
          <p className="text-xs font-semibold uppercase tracking-wider text-[#047857] mb-1.5">
            {eyebrow}
          </p>
        )}
        <h2
          className="rp-heading font-bold text-[#102A43]"
          style={{ fontSize: "clamp(1.5rem, 2.5vw, 2.25rem)", lineHeight: 1.2 }}
        >
          {title}
        </h2>
        {subtitle && (
          <p className="mt-2 text-base text-[#475569] leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  breadcrumbs,
}: {
  title: string;
  subtitle?: string;
  breadcrumbs?: Array<{ label: string; to?: string }>;
}) {
  return (
    <div className="bg-[#F3F8FC] border-b border-[#E2E8F0] py-10 md:py-14">
      <CustomerContainer>
        {breadcrumbs && breadcrumbs.length > 0 && (
          <Breadcrumbs items={breadcrumbs} />
        )}
        <h1
          className="rp-heading font-extrabold text-[#102A43] mt-2"
          style={{ fontSize: "clamp(1.75rem, 3.2vw, 2.75rem)", lineHeight: 1.15 }}
        >
          {title}
        </h1>
        {subtitle && (
          <p className="mt-3 text-base md:text-lg text-[#475569] max-w-2xl">
            {subtitle}
          </p>
        )}
      </CustomerContainer>
    </div>
  );
}

export function Breadcrumbs({
  items,
}: {
  items: Array<{ label: string; to?: string }>;
}) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm text-[#64748B]">
      {items.map((item, idx) => (
        <span key={item.label} className="inline-flex items-center gap-1.5">
          {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8]" />}
          {item.to ? (
            <Link
              to={item.to}
              className="hover:text-[#102A43] transition-colors font-medium"
            >
              {item.label}
            </Link>
          ) : (
            <span className="text-[#102A43] font-semibold">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function PriceDisplay({
  amount,
  prefix = "From",
}: {
  amount: number | string;
  prefix?: string;
}) {
  const num = typeof amount === "string" ? parseInt(amount, 10) : amount;
  if (!Number.isFinite(num) || num <= 0) return null;
  return (
    <div className="inline-flex items-baseline gap-1.5">
      <span className="text-xs font-medium text-[#64748B]">{prefix}</span>
      <span className="rp-heading font-bold text-[#102A43] text-xl">
        ₹{num.toLocaleString("en-IN")}
      </span>
    </div>
  );
}

export function LocalTourCard({
  title,
  slug,
  departureCity,
  destination,
  image,
  attractionCount,
  tourTypesLabel,
}: {
  title: string;
  slug: string;
  departureCity: string;
  destination: string;
  image: string;
  attractionCount?: number;
  tourTypesLabel?: string;
}) {
  return (
    <Link
      to={`/local-tours/${slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm hover:shadow-md hover:border-[#CBD5E1] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#102A43]"
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#F3F8FC]">
        <img
          src={image}
          alt={`${title} — private local tour from ${departureCity}`}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
        />
        <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[#102A43] shadow-sm">
          <MapPin className="w-3.5 h-3.5 text-[#102A43]" />
          From {departureCity}
        </span>
      </div>
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <p className="text-xs font-semibold text-[#475569] uppercase tracking-wide">
            {destination}
          </p>
          <h3 className="rp-heading mt-1 text-lg font-bold text-[#102A43] group-hover:text-[#071D33]">
            {title}
          </h3>
          <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs font-medium text-[#475569]">
            {typeof attractionCount === "number" && attractionCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-md bg-[#F3F8FC] px-2.5 py-1 text-[#102A43]">
                <Compass className="w-3.5 h-3.5" />
                {attractionCount} attractions
              </span>
            )}
            {tourTypesLabel && (
              <span className="inline-flex items-center rounded-md bg-[#FFF8DD] px-2.5 py-1 text-[#102A43]">
                {tourTypesLabel}
              </span>
            )}
          </div>
        </div>
        <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-sm font-semibold text-[#102A43]">
          <span>Explore Tour</span>
          <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
        </div>
      </div>
    </Link>
  );
}

export function HolidayPackageCard({
  id,
  title,
  destination,
  duration,
  price,
  departureDate,
  image,
  inclusions,
  isDepartureExpired,
}: {
  id: number;
  title: string;
  destination: string;
  duration: string;
  price: string | number;
  departureDate?: string | Date | null;
  image?: string | null;
  inclusions?: string[] | null;
  isDepartureExpired?: boolean;
}) {
  return (
    <Link
      to={`/packages/${id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm hover:shadow-md transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#102A43]"
    >
      <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#F3F8FC]">
        <img
          src={image || "/images/kashmir.jpg"}
          alt={`${title} in ${destination}`}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
        />
        <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-3 py-1 text-xs font-semibold text-[#102A43] shadow-sm">
          <Calendar className="w-3.5 h-3.5" />
          {duration}
        </span>
      </div>
      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <p className="text-xs font-semibold text-[#475569] flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-[#102A43]" />
            {destination}
          </p>
          <h3 className="rp-heading mt-1 text-lg font-bold text-[#102A43]">
            {title}
          </h3>
          {inclusions && inclusions.length > 0 && (
            <p className="mt-2 text-xs text-[#64748B] line-clamp-1">
              Includes: {inclusions.slice(0, 3).join(" • ")}
            </p>
          )}
        </div>
        <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
          <div>
            <PriceDisplay amount={price} />
            {!isDepartureExpired && departureDate && (
              <p className="text-[11px] text-[#64748B]">
                Departs{" "}
                {new Date(departureDate).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </p>
            )}
          </div>
          <span className="inline-flex items-center gap-1 rounded-xl bg-[#FFC928] px-3.5 py-2 text-xs font-semibold text-[#102A43] group-hover:bg-[#F5B800] transition-colors">
            View Details
            <ArrowRight className="w-3.5 h-3.5" />
          </span>
        </div>
      </div>
    </Link>
  );
}

export function LoadingSkeletonGrid({ count = 3 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-2xl border border-[#E2E8F0] bg-white overflow-hidden animate-pulse"
        >
          <div className="aspect-[16/10] bg-[#E2E8F0]/70" />
          <div className="p-5 space-y-3">
            <div className="h-3 w-24 bg-[#E2E8F0] rounded" />
            <div className="h-5 w-3/4 bg-[#E2E8F0] rounded" />
            <div className="h-4 w-1/2 bg-[#E2E8F0] rounded" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyStateCard({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-[#F3F8FC] p-8 text-center max-w-xl mx-auto">
      <h3 className="rp-heading text-lg font-bold text-[#102A43]">{title}</h3>
      <p className="mt-2 text-sm text-[#475569]">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorStateCard({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-6 text-center max-w-xl mx-auto"
    >
      <AlertCircle className="w-6 h-6 text-[#B91C1C] mx-auto mb-2" />
      <p className="text-sm font-medium text-[#B91C1C]">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 inline-flex items-center px-4 py-2 rounded-xl bg-white border border-[#FECACA] text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2]"
        >
          Try Again
        </button>
      )}
    </div>
  );
}
