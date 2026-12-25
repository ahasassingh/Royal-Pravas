import { useState } from "react";
import { Calculator, Info, Loader2, X } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { AdminStatusBadge } from "../../ui/AdminUiPrimitives";
import { formatPaiseInr, formatPricingModelLabel } from "./pricing-format";

interface VehiclePricingPreviewDrawerProps {
  open: boolean;
  packageId: number;
  packageTitle: string;
  initialVehicleId?: number;
  vehicles: Array<{ id: number; name: string; passengerCapacity: number }>;
  onClose: () => void;
}

export default function VehiclePricingPreviewDrawer({
  open,
  packageId,
  packageTitle,
  initialVehicleId,
  vehicles,
  onClose,
}: VehiclePricingPreviewDrawerProps) {
  const [vehicleId, setVehicleId] = useState<number>(
    initialVehicleId ?? vehicles[0]?.id ?? 0,
  );
  const [travelDate, setTravelDate] = useState("2027-01-15");
  const [durationDays, setDurationDays] = useState(1);
  const [nights, setNights] = useState(0);
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [distanceKm, setDistanceKm] = useState("");
  const [accommodationArrangement, setAccommodationArrangement] = useState<
    "not_required" | "agency_arranged" | "customer_arranged"
  >("not_required");
  const [preferredHotelId, setPreferredHotelId] = useState<number | null>(null);
  const [selectedAddonIds, setSelectedAddonIds] = useState<number[]>([]);

  const addonsQuery = trpc.localTour.admin.listAddons.useQuery(
    { packageId },
    { enabled: open && packageId > 0 },
  );
  const hotelsQuery = trpc.localTour.admin.listAllPackageHotels.useQuery(
    { packageId },
    { enabled: open && packageId > 0 },
  );

  const effectiveVehicleId = vehicleId || initialVehicleId || vehicles[0]?.id || 0;
  const parsedDistance =
    distanceKm.trim() === "" ? null : Math.max(0, Number.parseInt(distanceKm, 10) || 0);

  const previewQuery = trpc.localTour.admin.previewVehiclePricing.useQuery(
    {
      packageId,
      vehicleId: effectiveVehicleId,
      travelDate,
      durationDays,
      nights,
      adults,
      children,
      seniorCitizens: 0,
      estimatedRoadDistanceKm: parsedDistance,
      accommodationArrangement,
      preferredHotelId:
        accommodationArrangement === "agency_arranged" ? preferredHotelId : null,
      roomsRequested: null,
      extraBedsRequested: 0,
      selectedAddons: selectedAddonIds.map((addonId) => ({
        addonId,
        quantity: 1,
      })),
    },
    {
      enabled: open && packageId > 0 && effectiveVehicleId > 0,
      retry: false,
    },
  );

  if (!open) return null;

  const data = previewQuery.data;
  const completenessBadge =
    data?.completeness === "complete_indicative"
      ? { label: "Complete Indicative Estimate", tone: "success" as const }
      : data?.completeness === "partial_estimate"
      ? { label: "Partial Estimate", tone: "warning" as const }
      : { label: "Quotation Required", tone: "error" as const };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#071D33]/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Administrative pricing preview"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white h-full shadow-2xl border-l border-[#E2E8F0] flex flex-col">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F3F8FC] border border-[#E2E8F0] flex items-center justify-center text-[#102A43] shrink-0">
              <Calculator className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="rp-admin-heading font-bold text-base text-[#102A43] truncate">
                Administrative Pricing Preview
              </h2>
              <p className="text-xs text-[#64748B] truncate">{packageTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#102A43] hover:bg-[#F1F5F9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2.5 text-xs text-[#0369A1] flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Non-persisting preview computed by the server pricing engine. This does not create
              a customer enquiry, booking, or confirmed customer quotation.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Vehicle
              </label>
              <select
                aria-label="Preview vehicle"
                value={effectiveVehicleId}
                onChange={(e) => setVehicleId(Number(e.target.value))}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs bg-white"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.passengerCapacity} pax)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Travel Date
              </label>
              <input
                type="date"
                value={travelDate}
                onChange={(e) => setTravelDate(e.target.value)}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Duration (Days)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={durationDays}
                onChange={(e) => {
                  const d = Math.max(1, Number.parseInt(e.target.value, 10) || 1);
                  setDurationDays(d);
                  setNights(Math.max(0, d - 1));
                }}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Nights
              </label>
              <input
                type="number"
                min={0}
                max={29}
                value={nights}
                onChange={(e) =>
                  setNights(Math.max(0, Number.parseInt(e.target.value, 10) || 0))
                }
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Est. Distance (km)
              </label>
              <input
                type="number"
                min={0}
                placeholder="Optional"
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Adults
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={adults}
                onChange={(e) =>
                  setAdults(Math.max(1, Number.parseInt(e.target.value, 10) || 1))
                }
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Children
              </label>
              <input
                type="number"
                min={0}
                max={50}
                value={children}
                onChange={(e) =>
                  setChildren(Math.max(0, Number.parseInt(e.target.value, 10) || 0))
                }
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Accommodation
              </label>
              <select
                value={accommodationArrangement}
                onChange={(e) =>
                  setAccommodationArrangement(
                    e.target.value as typeof accommodationArrangement,
                  )
                }
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-2.5 text-xs bg-white"
              >
                <option value="not_required">Not Required</option>
                <option value="agency_arranged">Agency Arranged</option>
                <option value="customer_arranged">Customer Arranged</option>
              </select>
            </div>
          </div>

          {accommodationArrangement === "agency_arranged" && (
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Hotel Selection
              </label>
              <select
                value={preferredHotelId ?? ""}
                onChange={(e) =>
                  setPreferredHotelId(e.target.value ? Number(e.target.value) : null)
                }
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs bg-white"
              >
                <option value="">Select assigned hotel (optional)</option>
                {(hotelsQuery.data ?? []).map((h) => (
                  <option key={h.assignment.id} value={h.hotel.id}>
                    {h.hotel.name} ({h.assignment.pricingAvailabilityStatus})
                  </option>
                ))}
              </select>
            </div>
          )}

          {(addonsQuery.data ?? []).length > 0 && (
            <div>
              <p className="text-xs font-semibold text-[#102A43] mb-1.5">Add-ons</p>
              <div className="flex flex-wrap gap-2">
                {(addonsQuery.data ?? []).map((a) => {
                  const checked = selectedAddonIds.includes(a.id);
                  return (
                    <label
                      key={a.id}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer ${
                        checked
                          ? "border-[#102A43] bg-[#F3F8FC] text-[#102A43] font-semibold"
                          : "border-[#E2E8F0] text-[#475569]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedAddonIds((prev) => [...prev, a.id]);
                          } else {
                            setSelectedAddonIds((prev) =>
                              prev.filter((id) => id !== a.id),
                            );
                          }
                        }}
                      />
                      {a.name} ({formatPaiseInr(a.pricePaise)})
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Breakdown Card */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
            {previewQuery.isLoading ? (
              <div className="flex items-center gap-2 text-xs text-[#64748B] py-4 justify-center">
                <Loader2 className="w-4 h-4 animate-spin" />
                Calculating authoritative preview...
              </div>
            ) : previewQuery.isError ? (
              <p className="text-xs text-[#DC2626]">
                {previewQuery.error.message || "Unable to calculate preview."}
              </p>
            ) : data ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E2E8F0]">
                  <div className="flex items-center gap-2">
                    <AdminStatusBadge
                      label={completenessBadge.label}
                      tone={completenessBadge.tone}
                    />
                    {data.pricingModel && (
                      <span className="text-xs text-[#64748B]">
                        Model: {formatPricingModelLabel(data.pricingModel)}
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-[#64748B] block">
                      {data.completeness === "quotation_required"
                        ? "Total"
                        : data.completeness === "partial_estimate"
                        ? "Known Subtotal"
                        : "Indicative Total"}
                    </span>
                    <span className="text-lg font-bold text-[#102A43] tabular-nums">
                      {data.totalPaise !== null
                        ? formatPaiseInr(data.totalPaise)
                        : "Quotation Required"}
                    </span>
                  </div>
                </div>

                {data.reason && (
                  <p className="text-xs text-[#475569]">{data.reason}</p>
                )}

                {data.lineItems.length > 0 && (
                  <div className="space-y-1.5">
                    {data.lineItems.map((item, idx) => (
                      <div
                        key={`${item.key}-${idx}`}
                        className="flex items-center justify-between text-xs py-1 border-b border-[#E2E8F0]/60 last:border-none"
                      >
                        <div>
                          <span className="text-[#102A43] font-medium">
                            {item.label}
                          </span>
                          {item.notes && (
                            <span className="block text-[11px] text-[#64748B]">
                              {item.notes}
                            </span>
                          )}
                        </div>
                        <span className="font-semibold text-[#102A43] tabular-nums">
                          {item.amountPaise !== null
                            ? formatPaiseInr(item.amountPaise)
                            : "Pending"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {data.pendingCharges.length > 0 && (
                  <div className="rounded-xl border border-[#FCD34D] bg-[#FFFBEB] p-3 space-y-1">
                    <p className="text-xs font-bold text-[#92400E]">
                      Pending / Unconfigured Charges
                    </p>
                    {data.pendingCharges.map((pc, i) => (
                      <p key={i} className="text-[11px] text-[#92400E]">
                        • <span className="font-semibold">{pc.label}:</span> {pc.reason}
                      </p>
                    ))}
                  </div>
                )}

                {data.appliedPricingRuleIds.length > 0 && (
                  <p className="text-[11px] text-[#64748B]">
                    Applied seasonal rule ID(s):{" "}
                    {data.appliedPricingRuleIds.map((id) => `#${id}`).join(", ")}
                  </p>
                )}
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
