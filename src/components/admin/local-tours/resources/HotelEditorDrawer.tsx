import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Building2, Loader2, ShieldAlert, X } from "lucide-react";
import { trpc } from "@/providers/trpc";
import { AdminStatusBadge } from "../../ui/AdminUiPrimitives";
import ImageUrlField from "../ImageUrlField";

export interface HotelRecord {
  id: number;
  name: string;
  location: string;
  address: string | null;
  description: string | null;
  image: string | null;
  hotelCategory: string | null;
  contactInformation: {
    phone?: string;
    email?: string;
    website?: string;
    contactPerson?: string;
  } | null;
  amenities: string[];
  latitude?: string | null;
  longitude?: string | null;
  coordinateVerificationStatus?: string | null;
  coordinateSource?: string | null;
  isActive: boolean;
}

interface HotelEditorDrawerProps {
  open: boolean;
  hotel: HotelRecord | null;
  onClose: () => void;
}

export default function HotelEditorDrawer({
  open,
  hotel,
  onClose,
}: HotelEditorDrawerProps) {
  const utils = trpc.useUtils();

  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [address, setAddress] = useState("");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState("");
  const [hotelCategory, setHotelCategory] = useState("3-Star");
  const [amenitiesText, setAmenitiesText] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactWebsite, setContactWebsite] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [isDirty, setIsDirty] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [syncedKey, setSyncedKey] = useState("");

  const targetKey = open ? `${hotel?.id ?? "new"}` : "";
  if (open && targetKey !== syncedKey) {
    if (hotel) {
      setName(hotel.name);
      setLocation(hotel.location);
      setAddress(hotel.address ?? "");
      setDescription(hotel.description ?? "");
      setImage(hotel.image ?? "");
      setHotelCategory(hotel.hotelCategory ?? "3-Star");
      setAmenitiesText((hotel.amenities ?? []).join(", "));
      setContactPerson(hotel.contactInformation?.contactPerson ?? "");
      setContactPhone(hotel.contactInformation?.phone ?? "");
      setContactEmail(hotel.contactInformation?.email ?? "");
      setContactWebsite(hotel.contactInformation?.website ?? "");
      setIsActive(hotel.isActive);
    } else {
      setName("");
      setLocation("");
      setAddress("");
      setDescription("");
      setImage("");
      setHotelCategory("3-Star");
      setAmenitiesText("Wi-Fi, Breakfast, Parking");
      setContactPerson("");
      setContactPhone("");
      setContactEmail("");
      setContactWebsite("");
      setIsActive(true);
    }
    setIsDirty(false);
    setFormError(null);
    setSyncedKey(targetKey);
  }
  if (!open && syncedKey !== "") {
    setSyncedKey("");
  }

  const requestClose = () => {
    if (isDirty) {
      const ok = window.confirm(
        "You have unsaved hotel changes. Discard changes and close?",
      );
      if (!ok) return;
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
      utils.localTour.admin.listHotels.invalidate(),
      utils.localTour.admin.listAllPackageHotels.invalidate(),
    ]);
  };

  const createMutation = trpc.localTour.admin.createHotel.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Hotel added to catalogue.");
      setIsDirty(false);
      onClose();
    },
    onError: (err) => setFormError(err.message || "Failed to create hotel."),
  });

  const updateMutation = trpc.localTour.admin.updateHotel.useMutation({
    onSuccess: async () => {
      await invalidateAll();
      toast.success("Hotel updated.");
      setIsDirty(false);
      onClose();
    },
    onError: (err) => setFormError(err.message || "Failed to update hotel."),
  });

  if (!open) return null;

  const isPending = createMutation.isPending || updateMutation.isPending;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!name.trim()) {
      setFormError("Hotel name is required.");
      return;
    }
    if (!location.trim()) {
      setFormError("Destination / location is required.");
      return;
    }
    const contactInformation =
      contactPerson.trim() ||
      contactPhone.trim() ||
      contactEmail.trim() ||
      contactWebsite.trim()
        ? {
            contactPerson: contactPerson.trim() || undefined,
            phone: contactPhone.trim() || undefined,
            email: contactEmail.trim() || undefined,
            website: contactWebsite.trim() || undefined,
          }
        : null;

    const payload = {
      name: name.trim(),
      location: location.trim(),
      address: address.trim() || null,
      description: description.trim() || null,
      image: image.trim() || null,
      hotelCategory: hotelCategory.trim() || null,
      contactInformation,
      amenities: amenitiesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      isActive,
    };

    if (hotel) {
      updateMutation.mutate({ id: hotel.id, ...payload });
    } else {
      createMutation.mutate(payload);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#071D33]/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={hotel ? `Edit ${hotel.name}` : "Add hotel"}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="w-full max-w-xl bg-white h-full shadow-2xl border-l border-[#E2E8F0] flex flex-col">
        <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#F3F8FC] border border-[#E2E8F0] flex items-center justify-center text-[#102A43] shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="rp-admin-heading font-bold text-base text-[#102A43] truncate">
                {hotel ? `Edit Hotel: ${hotel.name}` : "Add New Hotel"}
              </h2>
              <p className="text-xs text-[#64748B]">
                Reusable hotel record for Local Tours packages.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={requestClose}
            aria-label="Close hotel drawer"
            className="p-1.5 rounded-lg text-[#64748B] hover:text-[#102A43] hover:bg-[#F1F5F9]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {formError && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#DC2626] font-medium">
              {formError}
            </div>
          )}

          {/* Basic Details */}
          <section className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
              Basic Details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Hotel Name *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Destination / Location *
                </label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => {
                    setLocation(e.target.value);
                    setIsDirty(true);
                  }}
                  placeholder="e.g., Mahabaleshwar"
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#102A43]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Hotel Category
                </label>
                <select
                  value={hotelCategory}
                  onChange={(e) => {
                    setHotelCategory(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs bg-white"
                >
                  <option value="Budget">Budget</option>
                  <option value="3-Star">3-Star</option>
                  <option value="4-Star">4-Star</option>
                  <option value="5-Star">5-Star</option>
                  <option value="Resort">Resort</option>
                  <option value="Boutique">Boutique</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Amenities (comma-separated)
                </label>
                <input
                  type="text"
                  value={amenitiesText}
                  onChange={(e) => {
                    setAmenitiesText(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs"
              />
            </div>
            <ImageUrlField
              label="Hotel Image"
              value={image}
              onChange={(val: string) => {
                setImage(val);
                setIsDirty(true);
              }}
              placeholder="/images/hotels/... or upload"
            />
          </section>

          {/* Location */}
          <section className="space-y-3 pt-3 border-t border-[#E2E8F0]">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                Location & Coordinates
              </h3>
              {hotel && (
                <AdminStatusBadge
                  label={
                    hotel.coordinateVerificationStatus === "verified"
                      ? "Verified"
                      : hotel.latitude && hotel.longitude
                      ? "Needs Review"
                      : "No Coordinates"
                  }
                  tone={
                    hotel.coordinateVerificationStatus === "verified"
                      ? "success"
                      : hotel.latitude && hotel.longitude
                      ? "warning"
                      : "neutral"
                  }
                />
              )}
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#102A43] mb-1">
                Street Address
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  setIsDirty(true);
                }}
                className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
              />
            </div>
            {hotel?.latitude && hotel?.longitude && (
              <p className="text-[11px] text-[#64748B] font-mono">
                Stored coordinates: {hotel.latitude}, {hotel.longitude} (
                {hotel.coordinateSource ?? "unverified"})
              </p>
            )}
          </section>

          {/* Supplier Contact */}
          <section className="space-y-3 pt-3 border-t border-[#E2E8F0]">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                Supplier Contact (Admin-Only)
              </h3>
              <span className="inline-flex items-center gap-1 text-[11px] text-[#B45309]">
                <ShieldAlert className="w-3.5 h-3.5" /> Never exposed publicly
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Contact Person
                </label>
                <input
                  type="text"
                  value={contactPerson}
                  onChange={(e) => {
                    setContactPerson(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Phone
                </label>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => {
                    setContactPhone(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => {
                    setContactEmail(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#102A43] mb-1">
                  Website
                </label>
                <input
                  type="text"
                  value={contactWebsite}
                  onChange={(e) => {
                    setContactWebsite(e.target.value);
                    setIsDirty(true);
                  }}
                  className="w-full h-9 rounded-xl border border-[#CBD5E1] px-3 text-xs"
                />
              </div>
            </div>
          </section>

          {/* Availability */}
          <section className="pt-3 border-t border-[#E2E8F0]">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#102A43] cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => {
                  setIsActive(e.target.checked);
                  setIsDirty(true);
                }}
                className="rounded border-[#CBD5E1]"
              />
              Active in Hotel Catalogue
            </label>
          </section>
        </form>

        <div className="px-5 py-3.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={requestClose}
            className="px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#334155]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={handleSubmit}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-xs font-bold text-[#102A43] disabled:opacity-60"
          >
            {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Save Hotel
          </button>
        </div>
      </div>
    </div>
  );
}
