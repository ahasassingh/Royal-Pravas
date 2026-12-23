import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Crosshair, Loader2, MapPin, X } from "lucide-react";
import { trpc } from "@/providers/trpc";
import type { NormalizedLocation } from "../../../contracts/location-services";

const CITY_CENTERS: Record<string, [number, number]> = {
  pune: [18.5204, 73.8567],
  mumbai: [18.922, 72.8347],
  mahabaleshwar: [17.9237, 73.6586],
  shirdi: [19.7645, 74.4762],
  nashik: [19.9975, 73.7898],
  bhimashankar: [19.0721, 73.5356],
  "ajanta-ellora": [20.0258, 75.178],
  aurangabad: [19.8762, 75.3433],
};

function getCityDefaultCenter(cityBias: string): [number, number] {
  const key = cityBias.trim().toLowerCase();
  for (const [k, coords] of Object.entries(CITY_CENTERS)) {
    if (key.includes(k)) return coords;
  }
  return CITY_CENTERS.pune;
}

function createPinIcon() {
  return L.divIcon({
    className: "royal-pravas-map-pin",
    html: `<div style="width:28px;height:28px;border-radius:9999px 9999px 9999px 0;background:#FFD60A;border:3px solid #001233;transform:rotate(-45deg);box-shadow:0 4px 12px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#001233;transform:rotate(45deg);"></div></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 28],
  });
}

export interface LocationMapPickerProps {
  label: string;
  cityBias: string;
  initialLocation: NormalizedLocation | null;
  testIdPrefix?: string;
  onConfirm: (loc: NormalizedLocation) => void;
  onClose: () => void;
}

export default function LocationMapPicker({
  label,
  cityBias,
  initialLocation,
  testIdPrefix = "location",
  onConfirm,
  onClose,
}: LocationMapPickerProps) {
  const utils = trpc.useUtils();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const accuracyCircleRef = useRef<L.Circle | null>(null);

  const initialCenter = useMemo<[number, number]>(() => {
    if (
      initialLocation?.latitude != null &&
      initialLocation?.longitude != null
    ) {
      return [initialLocation.latitude, initialLocation.longitude];
    }
    return getCityDefaultCenter(cityBias);
  }, [cityBias, initialLocation]);

  const [pinCoords, setPinCoords] = useState<{
    lat: number;
    lon: number;
  }>({
    lat: initialCenter[0],
    lon: initialCenter[1],
  });
  const [accuracyMetres, setAccuracyMetres] = useState<number | null>(
    initialLocation?.accuracyMetres ?? null,
  );
  const [resolvedLabel, setResolvedLabel] = useState<string | null>(
    initialLocation?.formattedAddress || initialLocation?.enteredAddress || null,
  );
  const [resolvedMeta, setResolvedMeta] = useState<{
    locality: string | null;
    city: string | null;
    postalCode: string | null;
  }>({
    locality: initialLocation?.locality ?? null,
    city: initialLocation?.city ?? null,
    postalCode: initialLocation?.postalCode ?? null,
  });
  const [isReverseLookingUp, setIsReverseLookingUp] = useState(false);
  const [isGpsLocating, setIsGpsLocating] = useState(false);
  const [tileWarning, setTileWarning] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  const reverseSeqRef = useRef(0);

  const updateMarkerPosition = (
    lat: number,
    lon: number,
    accMetres: number | null = null,
    panMap = false,
  ) => {
    setPinCoords({ lat, lon });
    setAccuracyMetres(accMetres);
    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lon]);
    }
    if (mapRef.current) {
      if (panMap) {
        mapRef.current.setView([lat, lon], Math.max(mapRef.current.getZoom(), 15));
      }
      if (accuracyCircleRef.current) {
        accuracyCircleRef.current.remove();
        accuracyCircleRef.current = null;
      }
      if (accMetres != null && accMetres > 0 && accMetres <= 10_000) {
        accuracyCircleRef.current = L.circle([lat, lon], {
          radius: accMetres,
          color: "#FFD60A",
          fillColor: "#FFD60A",
          fillOpacity: 0.14,
          weight: 1.5,
        }).addTo(mapRef.current);
      }
    }
  };

  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: initialCenter,
      zoom:
        initialLocation?.latitude != null && initialLocation?.longitude != null
          ? 15
          : 12,
      zoomControl: true,
    });
    mapRef.current = map;

    const tileUrl =
      (import.meta.env.VITE_MAP_TILE_URL as string | undefined)?.trim() ||
      "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

    const tileLayer = L.tileLayer(tileUrl, {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    });
    tileLayer.on("tileerror", () => {
      setTileWarning(true);
    });
    tileLayer.addTo(map);

    const marker = L.marker(initialCenter, {
      draggable: true,
      icon: createPinIcon(),
    }).addTo(map);
    markerRef.current = marker;

    if (
      initialLocation?.accuracyMetres != null &&
      initialLocation.accuracyMetres > 0 &&
      initialLocation.accuracyMetres <= 10_000
    ) {
      accuracyCircleRef.current = L.circle(initialCenter, {
        radius: initialLocation.accuracyMetres,
        color: "#FFD60A",
        fillColor: "#FFD60A",
        fillOpacity: 0.14,
        weight: 1.5,
      }).addTo(map);
    }

    marker.on("dragend", () => {
      const pos = marker.getLatLng();
      updateMarkerPosition(pos.lat, pos.lng, null, false);
    });

    map.on("click", (e: L.LeafletMouseEvent) => {
      updateMarkerPosition(e.latlng.lat, e.latlng.lng, null, false);
    });

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 80);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      accuracyCircleRef.current = null;
    };
  }, [initialCenter, initialLocation]);

  // Debounced optional reverse geocode when pin moves
  useEffect(() => {
    const seq = ++reverseSeqRef.current;
    const timer = window.setTimeout(async () => {
      setIsReverseLookingUp(true);
      try {
        const res = await utils.locations.reverseGeocode.fetch({
          latitude: pinCoords.lat,
          longitude: pinCoords.lon,
          limit: 1,
        });
        if (seq !== reverseSeqRef.current) return;
        const top = res.candidates[0];
        if (top) {
          setResolvedLabel(top.formattedAddress || top.label);
          setResolvedMeta({
            locality: top.locality,
            city: top.city,
            postalCode: top.postalCode,
          });
        } else {
          setResolvedLabel(null);
        }
      } catch {
        if (seq === reverseSeqRef.current) {
          // Graceful fallback: keep coordinates even if reverse geocoding fails
        }
      } finally {
        if (seq === reverseSeqRef.current) {
          setIsReverseLookingUp(false);
        }
      }
    }, 450);

    return () => window.clearTimeout(timer);
  }, [pinCoords.lat, pinCoords.lon, utils]);

  const handleCenterOnGps = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setMapError("Browser geolocation is unavailable on this device.");
      return;
    }
    setMapError(null);
    setIsGpsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsGpsLocating(false);
        const acc = Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : null;
        updateMarkerPosition(pos.coords.latitude, pos.coords.longitude, acc, true);
      },
      () => {
        setIsGpsLocating(false);
        setMapError(
          "Unable to fetch GPS position. You can pan and tap directly on the map.",
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 0,
      },
    );
  };

  const handleConfirm = () => {
    const coordLabel = `Pinned Location (${pinCoords.lat.toFixed(5)}, ${pinCoords.lon.toFixed(5)})`;
    const displayLabel = resolvedLabel || coordLabel;
    onConfirm({
      enteredAddress: displayLabel,
      formattedAddress: displayLabel,
      latitude: Number(pinCoords.lat.toFixed(6)),
      longitude: Number(pinCoords.lon.toFixed(6)),
      providerName: "openstreetmap",
      providerLocationId: null,
      source: "map_pin",
      precision: "exact",
      confidence: "high",
      customerConfirmed: true,
      accuracyMetres,
      verificationRequired: false,
      resolvedAt: new Date().toISOString(),
      landmark: null,
      locality: resolvedMeta.locality,
      city: resolvedMeta.city || cityBias || null,
      postalCode: resolvedMeta.postalCode,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Select ${label} on Map`}
      data-testid={`${testIdPrefix}-map-modal`}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-2xl bg-[#001233] border border-[#FFD60A]/30 rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div>
            <h3 className="text-sm font-bold text-[#F7FFF7] flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#FFD60A]" />
              Pin {label} on Map
            </h3>
            <p className="text-[11px] text-[#CED0CE]/80">
              Tap anywhere on the map or drag the pin to your exact pickup/drop point.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close map picker"
            data-testid={`${testIdPrefix}-map-close`}
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#CED0CE] hover:text-[#F7FFF7] hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative flex-1 min-h-[320px] sm:min-h-[380px] bg-[#0B1D3A]">
          <div
            ref={mapContainerRef}
            data-testid={`${testIdPrefix}-map-canvas`}
            className="w-full h-[320px] sm:h-[380px]"
          />
          <button
            type="button"
            disabled={isGpsLocating}
            data-testid={`${testIdPrefix}-map-center-gps`}
            onClick={handleCenterOnGps}
            className="absolute top-3 right-3 z-[500] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#001233]/90 hover:bg-[#001233] border border-[#FFD60A]/50 text-[11px] font-semibold text-[#FFD60A] shadow-lg"
          >
            {isGpsLocating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Crosshair className="w-3.5 h-3.5" />
            )}
            Center on GPS
          </button>
        </div>

        <div className="p-4 space-y-2.5 border-t border-white/10 bg-[#001233]">
          {tileWarning && (
            <p className="text-[11px] text-amber-300">
              Map tiles are loading slowly or blocked. You can still adjust the pin or enter your address manually.
            </p>
          )}
          {mapError && (
            <p className="text-[11px] text-amber-300">{mapError}</p>
          )}
          <div className="bg-white/5 border border-white/10 rounded-xl px-3 py-2 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#CED0CE]/80 text-[11px]">
                Selected Pin
              </span>
              <span
                data-testid={`${testIdPrefix}-map-coords`}
                className="font-mono text-[11px] text-[#FFD60A]"
              >
                {pinCoords.lat.toFixed(5)}, {pinCoords.lon.toFixed(5)}
                {accuracyMetres != null ? ` (±${accuracyMetres}m)` : ""}
              </span>
            </div>
            <p
              data-testid={`${testIdPrefix}-map-resolved-label`}
              className="text-xs text-[#F7FFF7] truncate"
            >
              {isReverseLookingUp
                ? "Looking up nearby street/landmark..."
                : resolvedLabel || "Pin coordinates ready to confirm"}
            </p>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-xl border border-white/15 text-xs text-[#CED0CE] hover:text-[#F7FFF7]"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid={`${testIdPrefix}-map-confirm`}
              onClick={handleConfirm}
              className="px-4 py-2 rounded-xl bg-[#FFD60A] hover:bg-[#FFD60A]/90 text-[#001233] text-xs font-bold"
            >
              Confirm Pin Location
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
