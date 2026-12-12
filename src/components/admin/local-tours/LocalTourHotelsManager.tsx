import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  Hotel,
  Plus,
  Edit3,
  Trash2,
  MapPin,
  Loader2,
  X,
  Info,
} from "lucide-react";
import { trpc } from "@/providers/trpc";
import ImageUrlField from "./ImageUrlField";
import { isValidImageUrl } from "./utils";

interface LocalTourHotelsManagerProps {
  selectedPackageId: number | null;
  onSelectPackageId: (id: number | null) => void;
}

export default function LocalTourHotelsManager({
  selectedPackageId,
  onSelectPackageId,
}: LocalTourHotelsManagerProps) {
  const utils = trpc.useUtils();
  const [subTab, setSubTab] = useState<"catalogue" | "assignments">(
    selectedPackageId ? "assignments" : "catalogue",
  );

  // Hotel Catalogue Modal
  const [hotelModalOpen, setHotelModalOpen] = useState(false);
  const [editingHotelId, setEditingHotelId] = useState<number | null>(null);
  const [hName, setHName] = useState("");
  const [hLocation, setHLocation] = useState("");
  const [hAddress, setHAddress] = useState("");
  const [hCategory, setHCategory] = useState("");
  const [hImage, setHImage] = useState("");
  const [hDesc, setHDesc] = useState("");
  const [hPhone, setHPhone] = useState("");
  const [hEmail, setHEmail] = useState("");
  const [hAmenities, setHAmenities] = useState("");
  const [hActive, setHActive] = useState(true);

  // Assignment Modal
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [editingAssignId, setEditingAssignId] = useState<number | null>(null);
  const [aHotelId, setAHotelId] = useState("");
  const [aDayId, setADayId] = useState("");
  const [aCheckIn, setACheckIn] = useState("");
  const [aCheckOut, setACheckOut] = useState("");
  const [aRoomInfo, setARoomInfo] = useState("");
  const [aNotes, setANotes] = useState("");
  const [aDisplayOrder, setADisplayOrder] = useState("0");

  const { data: hotels, isLoading: hotelsLoading } =
    trpc.localTour.admin.listHotels.useQuery();
  const { data: packages } = trpc.localTour.admin.listPackages.useQuery();

  useEffect(() => {
    if (!selectedPackageId && packages && packages.length > 0) {
      onSelectPackageId(packages[0].id);
    }
  }, [packages, selectedPackageId, onSelectPackageId]);

  const { data: pkgDetail, isLoading: pkgLoading } =
    trpc.localTour.admin.getPackage.useQuery(
      { id: selectedPackageId ?? 0 },
      { enabled: Boolean(selectedPackageId) },
    );

  const createHotelMut = trpc.localTour.admin.createHotel.useMutation({
    onSuccess: async () => {
      toast.success("Hotel added to catalogue.");
      await utils.localTour.admin.listHotels.invalidate();
      setHotelModalOpen(false);
    },
    onError: (err) => toast.error(err.message),
  });

  const updateHotelMut = trpc.localTour.admin.updateHotel.useMutation({
    onSuccess: async () => {
      toast.success("Hotel updated.");
      await utils.localTour.admin.listHotels.invalidate();
      if (selectedPackageId) {
        await utils.localTour.admin.getPackage.invalidate({
          id: selectedPackageId,
        });
      }
      setHotelModalOpen(false);
    },
    onError: (err) => toast.error(err.message),
  });

  const assignHotelMut =
    trpc.localTour.admin.assignHotelToPackage.useMutation({
      onSuccess: async () => {
        toast.success("Hotel assigned to package.");
        if (selectedPackageId) {
          await utils.localTour.admin.getPackage.invalidate({
            id: selectedPackageId,
          });
        }
        setAssignModalOpen(false);
      },
      onError: (err) => toast.error(err.message),
    });

  const updateAssignMut = trpc.localTour.admin.updatePackageHotel.useMutation({
    onSuccess: async () => {
      toast.success("Package hotel updated.");
      if (selectedPackageId) {
        await utils.localTour.admin.getPackage.invalidate({
          id: selectedPackageId,
        });
      }
      setAssignModalOpen(false);
    },
    onError: (err) => toast.error(err.message),
  });

  const removeAssignMut =
    trpc.localTour.admin.removeHotelFromPackage.useMutation({
      onSuccess: async () => {
        toast.success("Hotel removed from package.");
        if (selectedPackageId) {
          await utils.localTour.admin.getPackage.invalidate({
            id: selectedPackageId,
          });
        }
      },
      onError: (err) => toast.error(err.message),
    });

  const openCreateHotel = () => {
    setEditingHotelId(null);
    setHName("");
    setHLocation("");
    setHAddress("");
    setHCategory("");
    setHImage("");
    setHDesc("");
    setHPhone("");
    setHEmail("");
    setHAmenities("");
    setHActive(true);
    setHotelModalOpen(true);
  };

  const openEditHotel = (h: NonNullable<typeof hotels>[number]) => {
    setEditingHotelId(h.id);
    setHName(h.name);
    setHLocation(h.location);
    setHAddress(h.address ?? "");
    setHCategory(h.hotelCategory ?? "");
    setHImage(h.image ?? "");
    setHDesc(h.description ?? "");
    setHPhone(h.contactInformation?.phone ?? "");
    setHEmail(h.contactInformation?.email ?? "");
    setHAmenities((h.amenities ?? []).join(", "));
    setHActive(h.isActive);
    setHotelModalOpen(true);
  };

  const handleHotelSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidImageUrl(hImage)) {
      toast.error("Hotel image must be a valid URL or /images/... path.");
      return;
    }

    const contactInformation =
      hPhone.trim() || hEmail.trim()
        ? {
            phone: hPhone.trim() || undefined,
            email: hEmail.trim() || undefined,
          }
        : null;

    const payload = {
      name: hName.trim(),
      location: hLocation.trim(),
      address: hAddress.trim() || null,
      description: hDesc.trim() || null,
      image: hImage.trim() || null,
      hotelCategory: hCategory.trim() || null,
      contactInformation,
      amenities: hAmenities
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      isActive: hActive,
    };

    if (editingHotelId !== null) {
      updateHotelMut.mutate({ id: editingHotelId, ...payload });
    } else {
      createHotelMut.mutate(payload);
    }
  };

  const openAssignModal = () => {
    setEditingAssignId(null);
    setAHotelId(hotels && hotels[0] ? String(hotels[0].id) : "");
    setADayId("");
    setACheckIn("12:00 PM");
    setACheckOut("10:00 AM");
    setARoomInfo("");
    setANotes("");
    setADisplayOrder(String(pkgDetail?.packageHotels.length ?? 0));
    setAssignModalOpen(true);
  };

  const openEditAssignModal = (
    ph: NonNullable<typeof pkgDetail>["packageHotels"][number],
  ) => {
    setEditingAssignId(ph.id);
    setAHotelId(String(ph.hotelId));
    setADayId(ph.itineraryDayId ? String(ph.itineraryDayId) : "");
    setACheckIn(ph.checkInTime ?? "");
    setACheckOut(ph.checkOutTime ?? "");
    setARoomInfo(ph.roomInformation ?? "");
    setANotes(ph.notes ?? "");
    setADisplayOrder(String(ph.displayOrder));
    setAssignModalOpen(true);
  };

  const packageDays = pkgDetail?.itineraryDays ?? [];
  const packageHotels = pkgDetail?.packageHotels ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-[#F7FFF7] text-2xl">
            Hotels & Stays
          </h1>
          <p className="text-sm text-[#CED0CE]/70 mt-0.5">
            Manage reusable hotels and assign stays to packages or specific itinerary days.
          </p>
        </div>

        <div className="flex gap-2 bg-[#2B2D42]/40 p-1 rounded-xl border border-[#F7FFF7]/10 self-start">
          <button
            type="button"
            onClick={() => setSubTab("catalogue")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              subTab === "catalogue"
                ? "bg-[#FFD60A] text-[#001233]"
                : "text-[#CED0CE] hover:text-white"
            }`}
          >
            Hotel Catalogue
          </button>
          <button
            type="button"
            onClick={() => setSubTab("assignments")}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition ${
              subTab === "assignments"
                ? "bg-[#FFD60A] text-[#001233]"
                : "text-[#CED0CE] hover:text-white"
            }`}
          >
            Package Assignments
          </button>
        </div>
      </div>

      {/* Manual confirmation reminder */}
      <div className="bg-[#FFD60A]/10 border border-[#FFD60A]/25 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-[#FFD60A]">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          Hotel availability is not automatically verified or live-synced. Room allocation is confirmed manually by the agency after receiving a booking request.
        </span>
      </div>

      {subTab === "catalogue" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={openCreateHotel}
              className="bg-[#FFD60A] text-[#001233] px-4 py-2 rounded-xl font-semibold text-sm hover:bg-[#e6c109] flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              Add Hotel
            </button>
          </div>

          {hotelsLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 text-[#FFD60A] animate-spin" />
            </div>
          ) : hotels && hotels.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {hotels.map((h) => (
                <div
                  key={h.id}
                  className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-5 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        {h.image ? (
                          <img
                            src={h.image}
                            alt={h.name}
                            className="w-14 h-14 rounded-lg object-cover border border-[#F7FFF7]/10 shrink-0"
                          />
                        ) : (
                          <div className="w-14 h-14 rounded-lg bg-[#001233]/60 border border-[#F7FFF7]/10 flex items-center justify-center shrink-0">
                            <Hotel className="w-5 h-5 text-[#FFD60A]/70" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-[#F7FFF7] truncate">
                            {h.name}
                          </h3>
                          <p className="text-xs text-[#CED0CE]/70 flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-[#FFD60A]" />
                            {h.location}
                            {h.hotelCategory ? ` • ${h.hotelCategory}` : ""}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full shrink-0 ${
                          h.isActive
                            ? "bg-green-500/20 text-green-400"
                            : "bg-red-500/20 text-red-400"
                        }`}
                      >
                        {h.isActive ? "Active" : "Inactive"}
                      </span>
                    </div>

                    {h.address && (
                      <p className="text-xs text-[#CED0CE]/75 mt-2">{h.address}</p>
                    )}
                    {h.amenities && h.amenities.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-3">
                        {h.amenities.map((a) => (
                          <span
                            key={a}
                            className="text-[11px] px-2 py-0.5 rounded bg-[#001233]/60 border border-[#F7FFF7]/10 text-[#CED0CE]"
                          >
                            {a}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-[#F7FFF7]/10 flex justify-between items-center">
                    <button
                      type="button"
                      onClick={() => openEditHotel(h)}
                      className="text-xs font-semibold text-[#FFD60A] hover:underline flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit Hotel
                    </button>
                    {h.contactInformation?.phone && (
                      <span className="text-xs text-[#CED0CE]/60">
                        {h.contactInformation.phone}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 bg-[#2B2D42]/20 rounded-xl border border-[#F7FFF7]/10 text-sm text-[#CED0CE]/70">
              No hotels in catalogue yet.
            </div>
          )}
        </div>
      )}

      {subTab === "assignments" && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#2B2D42]/20 border border-[#F7FFF7]/10 rounded-xl p-4">
            <div className="flex-1">
              <label className="block text-xs text-[#CED0CE]/70 mb-1">
                Select Local Tour Package
              </label>
              <select
                value={selectedPackageId ?? ""}
                onChange={(e) =>
                  onSelectPackageId(
                    e.target.value ? Number.parseInt(e.target.value, 10) : null,
                  )
                }
                className="w-full sm:max-w-md bg-[#001233]/60 border border-[#F7FFF7]/10 rounded-xl px-3 py-2 text-sm text-[#F7FFF7]"
              >
                {packages && packages.length > 0 ? (
                  packages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))
                ) : (
                  <option value="">No packages available</option>
                )}
              </select>
            </div>
            <button
              type="button"
              disabled={!selectedPackageId || !hotels || hotels.length === 0}
              onClick={openAssignModal}
              className="bg-[#FFD60A] text-[#001233] px-4 py-2 rounded-xl font-semibold text-sm hover:bg-[#e6c109] disabled:opacity-40 flex items-center gap-2 self-start sm:self-end"
            >
              <Plus className="w-4 h-4" />
              Assign Hotel
            </button>
          </div>

          {pkgLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="w-8 h-8 text-[#FFD60A] animate-spin" />
            </div>
          ) : packageHotels.length > 0 ? (
            <div className="space-y-3">
              {packageHotels.map((ph) => {
                const matchedDay = packageDays.find(
                  (d) => d.id === ph.itineraryDayId,
                );
                return (
                  <div
                    key={ph.id}
                    className="bg-[#2B2D42]/30 border border-[#F7FFF7]/10 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display font-bold text-[#F7FFF7]">
                          {ph.hotel.name}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded-full bg-[#FFD60A]/15 text-[#FFD60A]">
                          {matchedDay
                            ? `Day ${matchedDay.dayNumber}: ${matchedDay.title}`
                            : "Package-wide"}
                        </span>
                      </div>
                      <p className="text-xs text-[#CED0CE]/75">
                        {ph.hotel.location}
                        {ph.roomInformation ? ` • Room: ${ph.roomInformation}` : ""}
                      </p>
                      {(ph.checkInTime || ph.checkOutTime) && (
                        <p className="text-xs text-[#CED0CE]/70">
                          Check-in: {ph.checkInTime || "—"} | Check-out:{" "}
                          {ph.checkOutTime || "—"}
                        </p>
                      )}
                      {ph.notes && (
                        <p className="text-xs text-[#CED0CE]/65">{ph.notes}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditAssignModal(ph)}
                        className="text-xs px-3 py-1.5 rounded-lg border border-[#F7FFF7]/15 text-[#FFD60A]"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={removeAssignMut.isPending}
                        onClick={() => {
                          if (
                            selectedPackageId &&
                            confirm(
                              `Remove "${ph.hotel.name}" from this package?`,
                            )
                          ) {
                            removeAssignMut.mutate({
                              id: ph.id,
                              packageId: selectedPackageId,
                            });
                          }
                        }}
                        className="text-xs p-1.5 rounded-lg border border-red-400/20 text-red-400 hover:bg-red-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-12 bg-[#2B2D42]/20 rounded-xl border border-[#F7FFF7]/10 text-sm text-[#CED0CE]/70">
              No hotels assigned to this package yet.
            </div>
          )}
        </div>
      )}

      {/* Hotel Modal */}
      {hotelModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#001233]/80 backdrop-blur-sm overflow-y-auto">
          <div className="bg-[#2B2D42] border border-[#F7FFF7]/10 rounded-2xl w-full max-w-xl p-6 text-[#F7FFF7] my-8 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-bold text-xl text-[#FFD60A]">
                {editingHotelId !== null ? "Edit Hotel" : "Add Hotel"}
              </h2>
              <button type="button" onClick={() => setHotelModalOpen(false)}>
                <X className="w-5 h-5 text-[#CED0CE]" />
              </button>
            </div>
            <form onSubmit={handleHotelSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Hotel Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={hName}
                    onChange={(e) => setHName(e.target.value)}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Location / City *
                  </label>
                  <input
                    type="text"
                    required
                    value={hLocation}
                    onChange={(e) => setHLocation(e.target.value)}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 3-Star, 4-Star Resort"
                    value={hCategory}
                    onChange={(e) => setHCategory(e.target.value)}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Amenities (comma separated)
                  </label>
                  <input
                    type="text"
                    placeholder="WiFi, Breakfast, Parking"
                    value={hAmenities}
                    onChange={(e) => setHAmenities(e.target.value)}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
              </div>

              <ImageUrlField
                label="Hotel Image URL or Path"
                value={hImage}
                onChange={setHImage}
              />

              <div>
                <label className="block text-sm text-[#CED0CE] mb-1">
                  Address
                </label>
                <input
                  type="text"
                  value={hAddress}
                  onChange={(e) => setHAddress(e.target.value)}
                  className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Contact Phone
                  </label>
                  <input
                    type="text"
                    value={hPhone}
                    onChange={(e) => setHPhone(e.target.value)}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Contact Email
                  </label>
                  <input
                    type="email"
                    value={hEmail}
                    onChange={(e) => setHEmail(e.target.value)}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm text-[#CED0CE] mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={hDesc}
                  onChange={(e) => setHDesc(e.target.value)}
                  className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-[#CED0CE] cursor-pointer">
                <input
                  type="checkbox"
                  checked={hActive}
                  onChange={(e) => setHActive(e.target.checked)}
                />
                Hotel is active
              </label>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setHotelModalOpen(false)}
                  className="px-4 py-2 text-sm text-[#CED0CE]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createHotelMut.isPending || updateHotelMut.isPending}
                  className="bg-[#FFD60A] text-[#001233] px-5 py-2 rounded-xl font-semibold text-sm hover:bg-[#e6c109]"
                >
                  Save Hotel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Package Hotel Assignment Modal */}
      {assignModalOpen && selectedPackageId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#001233]/80 backdrop-blur-sm">
          <div className="bg-[#2B2D42] border border-[#F7FFF7]/10 rounded-2xl w-full max-w-lg p-6 text-[#F7FFF7] shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display font-bold text-xl text-[#FFD60A]">
                {editingAssignId !== null
                  ? "Edit Hotel Assignment"
                  : "Assign Hotel to Package"}
              </h2>
              <button type="button" onClick={() => setAssignModalOpen(false)}>
                <X className="w-5 h-5 text-[#CED0CE]" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const dayIdVal = aDayId
                  ? Number.parseInt(aDayId, 10)
                  : null;
                const orderVal = Number.parseInt(aDisplayOrder || "0", 10);
                if (editingAssignId !== null) {
                  updateAssignMut.mutate({
                    id: editingAssignId,
                    packageId: selectedPackageId,
                    itineraryDayId: dayIdVal,
                    checkInTime: aCheckIn.trim() || null,
                    checkOutTime: aCheckOut.trim() || null,
                    roomInformation: aRoomInfo.trim() || null,
                    notes: aNotes.trim() || null,
                    displayOrder: Number.isInteger(orderVal) && orderVal >= 0 ? orderVal : 0,
                  });
                } else {
                  const hotelIdVal = Number.parseInt(aHotelId, 10);
                  if (!Number.isInteger(hotelIdVal)) return;
                  assignHotelMut.mutate({
                    packageId: selectedPackageId,
                    hotelId: hotelIdVal,
                    itineraryDayId: dayIdVal,
                    checkInTime: aCheckIn.trim() || null,
                    checkOutTime: aCheckOut.trim() || null,
                    roomInformation: aRoomInfo.trim() || null,
                    notes: aNotes.trim() || null,
                    displayOrder: Number.isInteger(orderVal) && orderVal >= 0 ? orderVal : 0,
                  });
                }
              }}
              className="space-y-4"
            >
              {editingAssignId === null && (
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Hotel *
                  </label>
                  <select
                    required
                    value={aHotelId}
                    onChange={(e) => setAHotelId(e.target.value)}
                    className="w-full bg-[#001233]/60 border border-[#F7FFF7]/10 rounded-xl px-3 py-2 text-sm text-[#F7FFF7]"
                  >
                    {(hotels ?? []).map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name} ({h.location})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-sm text-[#CED0CE] mb-1">
                  Itinerary Day (optional)
                </label>
                <select
                  value={aDayId}
                  onChange={(e) => setADayId(e.target.value)}
                  className="w-full bg-[#001233]/60 border border-[#F7FFF7]/10 rounded-xl px-3 py-2 text-sm text-[#F7FFF7]"
                >
                  <option value="">Package-wide (no specific day)</option>
                  {packageDays.map((d) => (
                    <option key={d.id} value={d.id}>
                      Day {d.dayNumber}: {d.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Check-in Time
                  </label>
                  <input
                    type="text"
                    placeholder="12:00 PM"
                    value={aCheckIn}
                    onChange={(e) => setACheckIn(e.target.value)}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-3 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Check-out Time
                  </label>
                  <input
                    type="text"
                    placeholder="10:00 AM"
                    value={aCheckOut}
                    onChange={(e) => setACheckOut(e.target.value)}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-3 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
                <div>
                  <label className="block text-sm text-[#CED0CE] mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={aDisplayOrder}
                    onChange={(e) => setADisplayOrder(e.target.value)}
                    className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-3 py-2 text-sm text-[#F7FFF7]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm text-[#CED0CE] mb-1">
                  Room Information
                </label>
                <input
                  type="text"
                  placeholder="e.g. Deluxe Double Room (Breakfast Included)"
                  value={aRoomInfo}
                  onChange={(e) => setARoomInfo(e.target.value)}
                  className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                />
              </div>

              <div>
                <label className="block text-sm text-[#CED0CE] mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={aNotes}
                  onChange={(e) => setANotes(e.target.value)}
                  className="w-full bg-[#001233]/50 border border-[#F7FFF7]/10 rounded-xl px-4 py-2 text-sm text-[#F7FFF7]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAssignModalOpen(false)}
                  className="px-4 py-2 text-sm text-[#CED0CE]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    assignHotelMut.isPending || updateAssignMut.isPending
                  }
                  className="bg-[#FFD60A] text-[#001233] px-5 py-2 rounded-xl font-semibold text-sm hover:bg-[#e6c109]"
                >
                  Save Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
