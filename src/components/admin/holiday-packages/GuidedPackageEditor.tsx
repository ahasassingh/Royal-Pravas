import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import { AdminStatusBadge } from "../ui/AdminUiPrimitives";
import ImageUrlField from "../local-tours/ImageUrlField";

export interface HolidayPackageRecord {
  id: number;
  title: string;
  destination: string;
  duration: string;
  departureDate: string;
  returnDate: string;
  price: string;
  confirmationFee: string;
  availableSeats: number;
  totalSeats: number;
  heroImage: string | null;
  itinerary: unknown;
  hotelDetails: unknown;
  inclusions: string[] | null;
  exclusions: string[] | null;
  description: string | null;
  isActive: boolean;
  isDepartureExpired?: boolean;
  enquiryOnlyMode?: boolean;
}

interface ItineraryDayDraft {
  day: number;
  title: string;
  description: string;
  meals?: string;
  accommodation?: string;
}

interface HotelDetailsDraft {
  name: string;
  destination: string;
  category: string;
  notes: string;
}

const STEPS = [
  { id: 1, label: "Basic Info" },
  { id: 2, label: "Photos" },
  { id: 3, label: "Itinerary" },
  { id: 4, label: "Accommodation" },
  { id: 5, label: "Pricing & Dates" },
  { id: 6, label: "Inclusions" },
  { id: 7, label: "Review & Publish" },
] as const;

function parseItinerary(raw: unknown): ItineraryDayDraft[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item, idx) => {
    const obj = (item && typeof item === "object" ? item : {}) as Record<
      string,
      unknown
    >;
    return {
      day: typeof obj.day === "number" ? obj.day : idx + 1,
      title: typeof obj.title === "string" ? obj.title : `Day ${idx + 1}`,
      description: typeof obj.description === "string" ? obj.description : "",
      meals: typeof obj.meals === "string" ? obj.meals : undefined,
      accommodation:
        typeof obj.accommodation === "string" ? obj.accommodation : undefined,
    };
  });
}

function parseHotelDetails(raw: unknown): HotelDetailsDraft {
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    return {
      name: typeof obj.name === "string" ? obj.name : "",
      destination: typeof obj.destination === "string" ? obj.destination : "",
      category: typeof obj.category === "string" ? obj.category : "4-Star",
      notes: typeof obj.notes === "string" ? obj.notes : "",
    };
  }
  if (typeof raw === "string") {
    return { name: raw, destination: "", category: "4-Star", notes: "" };
  }
  return { name: "", destination: "", category: "4-Star", notes: "" };
}

interface GuidedPackageEditorProps {
  open: boolean;
  pkg: HolidayPackageRecord | null;
  initialStep?: number;
  onClose: () => void;
}

export default function GuidedPackageEditor({
  open,
  pkg,
  initialStep = 1,
  onClose,
}: GuidedPackageEditorProps) {
  const utils = trpc.useUtils();
  const [step, setStep] = useState(initialStep);
  const [isDirty, setIsDirty] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [destination, setDestination] = useState("");
  const [duration, setDuration] = useState("");
  const [description, setDescription] = useState("");
  const [heroImage, setHeroImage] = useState("");
  const [days, setDays] = useState<ItineraryDayDraft[]>([]);
  const [expandedDayIdx, setExpandedDayIdx] = useState<number | null>(0);
  const [hotel, setHotel] = useState<HotelDetailsDraft>({
    name: "",
    destination: "",
    category: "4-Star",
    notes: "",
  });
  const [price, setPrice] = useState("");
  const [confirmationFee, setConfirmationFee] = useState("5000");
  const [departureDate, setDepartureDate] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [totalSeats, setTotalSeats] = useState("20");
  const [availableSeats, setAvailableSeats] = useState("20");
  const [inclusions, setInclusions] = useState<string[]>([]);
  const [exclusions, setExclusions] = useState<string[]>([]);
  const [newInclusion, setNewInclusion] = useState("");
  const [newExclusion, setNewExclusion] = useState("");
  const [syncedKey, setSyncedKey] = useState("");

  const targetKey = open ? `${pkg?.id ?? "new"}-${initialStep}` : "";
  if (open && targetKey !== syncedKey) {
    setStep(initialStep);
    if (pkg) {
      setTitle(pkg.title);
      setDestination(pkg.destination);
      setDuration(pkg.duration);
      setDescription(pkg.description ?? "");
      setHeroImage(pkg.heroImage ?? "");
      setDays(parseItinerary(pkg.itinerary));
      setHotel(parseHotelDetails(pkg.hotelDetails));
      setPrice(pkg.price ?? "");
      setConfirmationFee(pkg.confirmationFee ?? "5000");
      setDepartureDate(pkg.departureDate ?? "");
      setReturnDate(pkg.returnDate ?? "");
      setTotalSeats(String(pkg.totalSeats ?? 20));
      setAvailableSeats(String(pkg.availableSeats ?? 20));
      setInclusions(pkg.inclusions ?? []);
      setExclusions(pkg.exclusions ?? []);
    } else {
      setTitle("");
      setDestination("");
      setDuration("5 Days / 4 Nights");
      setDescription("");
      setHeroImage("");
      setDays([{ day: 1, title: "Arrival & Check-in", description: "" }]);
      setHotel({ name: "", destination: "", category: "4-Star", notes: "" });
      setPrice("");
      setConfirmationFee("5000");
      setDepartureDate("");
      setReturnDate("");
      setTotalSeats("20");
      setAvailableSeats("20");
      setInclusions(["Accommodation", "Daily Breakfast", "Sightseeing Transfers"]);
      setExclusions(["Airfare / Train", "Personal Expenses"]);
    }
    setExpandedDayIdx(0);
    setNewInclusion("");
    setNewExclusion("");
    setIsDirty(false);
    setFormError(null);
    setSyncedKey(targetKey);
  }
  if (!open && syncedKey !== "") {
    setSyncedKey("");
  }

  const requestClose = () => {
    if (isDirty) {
      if (
        !window.confirm(
          "You have unsaved changes to this holiday package. Discard and close?",
        )
      ) {
        return;
      }
    }
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        requestClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const invalidateAll = async () => {
    await Promise.all([
      utils.package.listAdmin.invalidate(),
      utils.package.list.invalidate(),
      utils.admin.getDashboardSummary.invalidate(),
    ]);
  };

  const createMutation = trpc.package.create.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Holiday package created.");
      setIsDirty(false);
      onClose();
    },
    onError: (err) => setFormError(err.message || "Failed to create package."),
  });

  const updateMutation = trpc.package.update.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Holiday package updated.");
      setIsDirty(false);
      onClose();
    },
    onError: (err) => setFormError(err.message || "Failed to update package."),
  });

  if (!open) return null;

  const isPending = createMutation.isPending || updateMutation.isPending;

  const missingRequired: string[] = [];
  if (!title.trim()) missingRequired.push("Package title");
  if (!destination.trim()) missingRequired.push("Destination");
  if (!duration.trim()) missingRequired.push("Duration");
  if (!departureDate.trim()) missingRequired.push("Departure date");
  if (!returnDate.trim()) missingRequired.push("Return date");
  if (!price.trim() || Number(price) <= 0) missingRequired.push("Package price (> 0)");

  const handleSave = (targetActive: boolean) => {
    setFormError(null);
    if (missingRequired.length > 0) {
      setFormError(`Complete required fields: ${missingRequired.join(", ")}.`);
      return;
    }
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(departureDate) &&
      /^\d{4}-\d{2}-\d{2}$/.test(returnDate) &&
      returnDate < departureDate
    ) {
      setFormError("Return date must be on or after departure date.");
      return;
    }
    const totSeats = Number.parseInt(totalSeats, 10);
    const availSeats = Number.parseInt(availableSeats, 10);
    if (!Number.isInteger(totSeats) || totSeats < 1) {
      setFormError("Total seats must be at least 1.");
      return;
    }
    if (!Number.isInteger(availSeats) || availSeats < 0 || availSeats > totSeats) {
      setFormError("Available seats must be between 0 and total seats.");
      return;
    }

    const payload = {
      title: title.trim(),
      destination: destination.trim(),
      duration: duration.trim(),
      description: description.trim() || undefined,
      heroImage: heroImage.trim() || undefined,
      itinerary: days.map((d, idx) => ({ ...d, day: idx + 1 })),
      hotelDetails: hotel.name.trim() ? hotel : pkg?.hotelDetails ?? undefined,
      price: price.trim(),
      confirmationFee: confirmationFee.trim() || "0",
      departureDate: departureDate.trim(),
      returnDate: returnDate.trim(),
      totalSeats: totSeats,
      availableSeats: availSeats,
      inclusions,
      exclusions,
      isActive: targetActive,
    };

    if (pkg) {
      updateMutation.mutate({ id: pkg.id, ...payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#071D33]/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={pkg ? `Edit ${pkg.title}` : "Create holiday package"}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="w-full max-w-3xl bg-white h-full shadow-2xl border-l border-[#E2E8F0] flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="rp-admin-heading font-bold text-base text-[#102A43] truncate">
                {pkg ? `Edit Package: ${pkg.title}` : "Create Holiday Package"}
              </h2>
              {pkg && (
                <AdminStatusBadge
                  label={pkg.isActive ? "Published" : "Draft"}
                  tone={pkg.isActive ? "success" : "neutral"}
                />
              )}
            </div>
            <p className="text-xs text-[#64748B]">
              Step {step} of {STEPS.length}: {STEPS[step - 1]?.label}
            </p>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close package editor"
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#102A43]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Stepper */}
        <div className="px-5 py-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC] overflow-x-auto">
          <div className="flex items-center gap-1.5 min-w-max">
            {STEPS.map((s) => {
              const active = step === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStep(s.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[#102A43] text-white"
                      : "bg-white border border-[#E2E8F0] text-[#475569] hover:text-[#102A43]"
                  }`}
                >
                  <span className="w-4 h-4 rounded-full bg-black/10 flex items-center justify-center text-[10px]">
                    {s.id}
                  </span>
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {formError && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#DC2626] font-medium">
              {formError}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                Step 1 — Basic Information
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Package Title *
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="e.g., Majestic Kashmir Escape"
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Destination *
                  </label>
                  <input
                    type="text"
                    value={destination}
                    onChange={(e) => {
                      setDestination(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="e.g., Kashmir"
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Duration *
                  </label>
                  <input
                    type="text"
                    value={duration}
                    onChange={(e) => {
                      setDuration(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="e.g., 5 Days / 4 Nights"
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Package Overview &amp; Highlights
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="Describe the holiday experience, highlights, and key destinations..."
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
                />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                Step 2 — Photos &amp; Hero Image
              </h3>
              <ImageUrlField
                label="Primary Hero Image"
                value={heroImage}
                onChange={(val: string) => {
                  setHeroImage(val);
                  setIsDirty(true);
                }}
                placeholder="/images/packages/... or upload"
              />
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                  Step 3 — Day-Wise Itinerary ({days.length} day(s))
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = days.length;
                    setDays((prev) => [
                      ...prev,
                      {
                        day: nextIdx + 1,
                        title: `Day ${nextIdx + 1}`,
                        description: "",
                      },
                    ]);
                    setExpandedDayIdx(nextIdx);
                    setIsDirty(true);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#102A43] text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Day
                </button>
              </div>
              {days.map((d, idx) => {
                const expanded = expandedDayIdx === idx;
                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] overflow-hidden"
                  >
                    <div
                      onClick={() =>
                        setExpandedDayIdx(expanded ? null : idx)
                      }
                      className="px-3.5 py-2.5 flex items-center justify-between cursor-pointer hover:bg-[#F1F5F9]"
                    >
                      <span className="text-xs font-bold text-[#102A43]">
                        Day {idx + 1}: {d.title || "Untitled"}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Remove Day ${idx + 1}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setDays((prev) => prev.filter((_, i) => i !== idx));
                            setIsDirty(true);
                          }}
                          className="p-1 text-[#DC2626] hover:bg-[#FEF2F2] rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                        {expanded ? (
                          <ChevronUp className="w-4 h-4 text-[#64748B]" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[#64748B]" />
                        )}
                      </div>
                    </div>
                    {expanded && (
                      <div className="p-3.5 bg-white border-t border-[#E2E8F0] space-y-2.5">
                        <input
                          type="text"
                          value={d.title}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDays((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, title: val } : item,
                              ),
                            );
                            setIsDirty(true);
                          }}
                          placeholder="Day title"
                          className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                        />
                        <textarea
                          rows={3}
                          value={d.description}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDays((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, description: val } : item,
                              ),
                            );
                            setIsDirty(true);
                          }}
                          placeholder="Day sightseeing & activities..."
                          className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                Step 4 — Holiday Accommodation
              </h3>
              <p className="text-xs text-[#64748B]">
                Holiday package hotel details are stored separately from the Local Tours hotel
                catalogue.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Hotel / Property Name
                  </label>
                  <input
                    type="text"
                    value={hotel.name}
                    onChange={(e) => {
                      setHotel((prev) => ({ ...prev, name: e.target.value }));
                      setIsDirty(true);
                    }}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    City / Location
                  </label>
                  <input
                    type="text"
                    value={hotel.destination}
                    onChange={(e) => {
                      setHotel((prev) => ({
                        ...prev,
                        destination: e.target.value,
                      }));
                      setIsDirty(true);
                    }}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Hotel Category
                  </label>
                  <input
                    type="text"
                    value={hotel.category}
                    onChange={(e) => {
                      setHotel((prev) => ({ ...prev, category: e.target.value }));
                      setIsDirty(true);
                    }}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Accommodation Notes
                </label>
                <textarea
                  rows={3}
                  value={hotel.notes}
                  onChange={(e) => {
                    setHotel((prev) => ({ ...prev, notes: e.target.value }));
                    setIsDirty(true);
                  }}
                  className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
                />
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                Step 5 — Pricing &amp; Departure
              </h3>
              <div className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] p-3 text-xs text-[#0369A1] flex items-start gap-2">
                <Info className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Enquiry-Only Mode is active: confirmation fee is preserved for internal
                  reference and is not exposed as an online payment action to customers.
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Package Price (₹) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={price}
                    onChange={(e) => {
                      setPrice(e.target.value);
                      setIsDirty(true);
                    }}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Internal Confirmation Fee (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={confirmationFee}
                    onChange={(e) => {
                      setConfirmationFee(e.target.value);
                      setIsDirty(true);
                    }}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Departure Date *
                  </label>
                  <input
                    type="date"
                    value={departureDate}
                    onChange={(e) => {
                      setDepartureDate(e.target.value);
                      setIsDirty(true);
                    }}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Return Date *
                  </label>
                  <input
                    type="date"
                    value={returnDate}
                    onChange={(e) => {
                      setReturnDate(e.target.value);
                      setIsDirty(true);
                    }}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Total Seats
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={totalSeats}
                    onChange={(e) => {
                      setTotalSeats(e.target.value);
                      setIsDirty(true);
                    }}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#102A43] mb-1">
                    Available Seats
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={availableSeats}
                    onChange={(e) => {
                      setAvailableSeats(e.target.value);
                      setIsDirty(true);
                    }}
                    className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                Step 6 — Inclusions &amp; Exclusions
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#102A43]">
                    Inclusions
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newInclusion}
                      onChange={(e) => setNewInclusion(e.target.value)}
                      placeholder="Add inclusion..."
                      className="flex-1 h-8 rounded-lg border border-[#CBD5E1] px-2.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newInclusion.trim()) return;
                        setInclusions((prev) => [...prev, newInclusion.trim()]);
                        setNewInclusion("");
                        setIsDirty(true);
                      }}
                      className="px-3 h-8 rounded-lg bg-[#102A43] text-white text-xs font-semibold"
                    >
                      Add
                    </button>
                  </div>
                  <ul className="space-y-1">
                    {inclusions.map((inc, idx) => (
                      <li
                        key={idx}
                        className="flex items-center justify-between rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Check className="w-3.5 h-3.5 text-[#047857]" />
                          {inc}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setInclusions((prev) => prev.filter((_, i) => i !== idx));
                            setIsDirty(true);
                          }}
                          className="text-[#DC2626]"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#102A43]">
                    Exclusions
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newExclusion}
                      onChange={(e) => setNewExclusion(e.target.value)}
                      placeholder="Add exclusion..."
                      className="flex-1 h-8 rounded-lg border border-[#CBD5E1] px-2.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newExclusion.trim()) return;
                        setExclusions((prev) => [...prev, newExclusion.trim()]);
                        setNewExclusion("");
                        setIsDirty(true);
                      }}
                      className="px-3 h-8 rounded-lg bg-[#102A43] text-white text-xs font-semibold"
                    >
                      Add
                    </button>
                  </div>
                  <ul className="space-y-1">
                    {exclusions.map((exc, idx) => (
                      <li
                        key={idx}
                        className="flex items-center justify-between rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-2.5 py-1.5 text-xs"
                      >
                        <span>{exc}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setExclusions((prev) => prev.filter((_, i) => i !== idx));
                            setIsDirty(true);
                          }}
                          className="text-[#DC2626]"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                Step 7 — Review &amp; Publish
              </h3>

              {missingRequired.length > 0 && (
                <div className="rounded-xl border border-[#FCD34D] bg-[#FFFBEB] p-3 text-xs text-[#92400E] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <strong>Missing required fields:</strong>{" "}
                    {missingRequired.join(", ")}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h4 className="rp-admin-heading font-bold text-lg text-[#102A43]">
                      {title || "Untitled Holiday Package"}
                    </h4>
                    <p className="text-xs text-[#475569]">
                      {destination || "Destination pending"} • {duration || "Duration pending"}
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] text-[#64748B] block">Starting Price</span>
                    <span className="text-base font-bold text-[#102A43] tabular-nums">
                      {price ? `₹${Number(price).toLocaleString("en-IN")}` : "Not set"}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs pt-2 border-t border-[#E2E8F0]">
                  <div>
                    <span className="text-[#64748B] block">Departure</span>
                    <span className="font-semibold text-[#102A43]">
                      {departureDate || "Pending"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64748B] block">Return</span>
                    <span className="font-semibold text-[#102A43]">
                      {returnDate || "Pending"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64748B] block">Itinerary</span>
                    <span className="font-semibold text-[#102A43]">
                      {days.length} day(s)
                    </span>
                  </div>
                  <div>
                    <span className="text-[#64748B] block">Accommodation</span>
                    <span className="font-semibold text-[#102A43]">
                      {hotel.name || "Not specified"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={step <= 1}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="px-3 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155] disabled:opacity-40"
            >
              Previous
            </button>
            {step < 7 && (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(7, s + 1))}
                className="px-3 py-2 rounded-xl bg-[#102A43] text-white text-xs font-semibold"
              >
                Next Step
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={requestClose}
              className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleSave(false)}
              className="px-3.5 py-2 rounded-xl border border-[#102A43] bg-white text-xs font-semibold text-[#102A43]"
            >
              Save as Draft
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] disabled:opacity-60"
            >
              {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {pkg?.isActive ? "Save Changes" : "Save & Publish"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
