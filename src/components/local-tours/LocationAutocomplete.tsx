import { Suspense, lazy, useEffect, useId, useRef, useState } from "react";
import {
  CheckCircle2,
  Compass,
  Crosshair,
  Edit3,
  Loader2,
  Map as MapIcon,
  MapPin,
  X,
} from "lucide-react";

const LazyLocationMapPicker = lazy(() => import("./LocationMapPicker"));
import { trpc } from "@/providers/trpc";
import {
  hasConfirmedCoordinates,
  type NormalizedLocation,
} from "../../../contracts/location-services";

interface SuggestionItem {
  providerName: string;
  providerLocationId: string | null;
  label: string;
  formattedAddress: string;
  latitude: number;
  longitude: number;
  precision: NormalizedLocation["precision"];
  confidence: NormalizedLocation["confidence"];
  source: NormalizedLocation["source"];
  locality: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
}

interface LocationAutocompleteProps {
  label: string;
  placeholder?: string;
  cityBias: string;
  textValue: string;
  resolvedLocation: NormalizedLocation | null;
  onTextChange: (nextText: string) => void;
  onResolvedChange: (loc: NormalizedLocation | null) => void;
  disabled?: boolean;
  testIdPrefix?: string;
}

const DEBOUNCE_MS = 550;
const MIN_QUERY_LENGTH = 3;

function candidateToNormalizedLocation(
  item: SuggestionItem,
  enteredAddress: string,
  sourceOverride?: NormalizedLocation["source"],
): NormalizedLocation {
  return {
    enteredAddress,
    formattedAddress: item.formattedAddress || item.label,
    latitude: item.latitude,
    longitude: item.longitude,
    providerName: item.providerName,
    providerLocationId: item.providerLocationId,
    source: sourceOverride ?? item.source,
    precision: item.precision,
    confidence: item.confidence,
    customerConfirmed: true,
    resolvedAt: new Date().toISOString(),
    landmark: null,
    locality: item.locality,
    city: item.city,
    postalCode: item.postalCode,
  };
}

export default function LocationAutocomplete({
  label,
  placeholder = "Search landmark, area, hotel, or address...",
  cityBias,
  textValue,
  resolvedLocation,
  onTextChange,
  onResolvedChange,
  disabled = false,
  testIdPrefix = "location",
}: LocationAutocompleteProps) {
  const utils = trpc.useUtils();
  const inputId = useId();
  const listboxId = useId();

  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [gpsAccuracyMetres, setGpsAccuracyMetres] = useState<number | null>(
    null,
  );
  const [activeIndex, setActiveIndex] = useState(-1);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [showManualFallback, setShowManualFallback] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [manualStreet, setManualStreet] = useState("");
  const [manualLandmark, setManualLandmark] = useState("");
  const [manualLocality, setManualLocality] = useState("");
  const [manualCity, setManualCity] = useState(cityBias || "");
  const [manualPostalCode, setManualPostalCode] = useState("");
  const [isResolvingManual, setIsResolvingManual] = useState(false);

  const seqRef = useRef(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const suppressNextSearchRef = useRef(false);
  const watchIdRef = useRef<number | null>(null);
  const watchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (
        watchIdRef.current !== null &&
        typeof navigator !== "undefined" &&
        navigator.geolocation
      ) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      if (watchTimerRef.current !== null) {
        window.clearTimeout(watchTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setManualCity((prev) => prev || cityBias);
  }, [cityBias]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // Debounced autocomplete search with stale cancellation
  useEffect(() => {
    if (disabled) return;
    if (suppressNextSearchRef.current) {
      suppressNextSearchRef.current = false;
      return;
    }

    const q = textValue.trim();
    if (q.length < MIN_QUERY_LENGTH) {
      setSuggestions([]);
      setIsOpen(false);
      setIsSearching(false);
      return;
    }

    // If text already matches the resolved location enteredAddress/formattedAddress, don't re-query
    if (
      resolvedLocation &&
      (resolvedLocation.enteredAddress.trim().toLowerCase() === q.toLowerCase() ||
        resolvedLocation.formattedAddress?.trim().toLowerCase() ===
          q.toLowerCase())
    ) {
      return;
    }

    const seq = ++seqRef.current;
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      setErrorMessage(null);
      try {
        const res = await utils.locations.autocomplete.fetch({
          query: q,
          pickupCity: cityBias.trim() || undefined,
          limit: 6,
        });
        if (seq !== seqRef.current) return;
        setSuggestions(res.suggestions);
        setIsOpen(res.suggestions.length > 0);
        setActiveIndex(-1);
        if (!res.serviceAvailable && res.suggestions.length === 0) {
          setErrorMessage(
            "Address suggestions are currently unavailable. You can use Current Location, Select Location on Map, or enter your address manually.",
          );
        }
      } catch {
        if (seq !== seqRef.current) return;
        setSuggestions([]);
        setIsOpen(false);
        setErrorMessage(
          "Address search is temporarily unavailable. Please select your location on the map, use Current Location, or enter your address manually.",
        );
      } finally {
        if (seq === seqRef.current) {
          setIsSearching(false);
        }
      }
    }, DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [cityBias, disabled, resolvedLocation, textValue, utils]);

  const handleInputChange = (next: string) => {
    setErrorMessage(null);
    onTextChange(next);
    // Invalidate confirmed coordinates whenever user edits the text
    if (
      resolvedLocation &&
      resolvedLocation.enteredAddress.trim().toLowerCase() !==
        next.trim().toLowerCase()
    ) {
      onResolvedChange(null);
    }
  };

  const handleSelectSuggestion = (item: SuggestionItem) => {
    suppressNextSearchRef.current = true;
    setIsOpen(false);
    setSuggestions([]);
    setErrorMessage(null);
    const chosenLabel = item.formattedAddress || item.label;
    onTextChange(chosenLabel);
    onResolvedChange(
      candidateToNormalizedLocation(item, chosenLabel, "autocomplete"),
    );
  };

  const finalizeGpsReading = async (pos: GeolocationPosition) => {
    const { latitude, longitude, accuracy } = pos.coords;
    const roundedAcc = Number.isFinite(accuracy) ? Math.round(accuracy) : null;
    setGpsAccuracyMetres(roundedAcc);

    // Tiered accuracy classification:
    // <= 50m: high, <= 200m: medium, 200-1000m: moderate (prompt verify), > 1000m: low/coarse (require confirm)
    const isHigh = roundedAcc !== null && roundedAcc <= 50;
    const isUsable = roundedAcc !== null && roundedAcc <= 200;
    const isCoarse = roundedAcc === null || roundedAcc > 1000;
    const needsConfirmation = !isUsable;

    let top: SuggestionItem | undefined;
    try {
      const res = await utils.locations.reverseGeocode.fetch({
        latitude,
        longitude,
      });
      top = res.candidates[0];
    } catch {
      // Reverse geocoding is optional; preserve exact raw GPS coordinates
    }

    suppressNextSearchRef.current = true;
    const fallbackLabel = `GPS Location (${latitude.toFixed(5)}, ${longitude.toFixed(5)})`;
    const label = top?.formattedAddress || top?.label || fallbackLabel;
    const resolved: NormalizedLocation = top
      ? {
          ...candidateToNormalizedLocation(top, label, "browser_geolocation"),
          // Never replace raw GPS coordinates with reverse-geocoded feature coordinates
          latitude,
          longitude,
          customerConfirmed: !needsConfirmation,
          accuracyMetres: roundedAcc,
          verificationRequired: needsConfirmation,
          precision: isHigh
            ? "exact"
            : isUsable
              ? "street"
              : isCoarse
                ? "approximate"
                : "locality",
          confidence: isHigh ? "high" : isUsable ? "medium" : "low",
        }
      : {
          enteredAddress: fallbackLabel,
          formattedAddress: fallbackLabel,
          latitude,
          longitude,
          providerName: null,
          providerLocationId: null,
          source: "browser_geolocation",
          precision: isHigh
            ? "exact"
            : isUsable
              ? "street"
              : isCoarse
                ? "approximate"
                : "locality",
          confidence: isHigh ? "high" : isUsable ? "medium" : "low",
          customerConfirmed: !needsConfirmation,
          accuracyMetres: roundedAcc,
          verificationRequired: needsConfirmation,
          resolvedAt: new Date().toISOString(),
          landmark: null,
          locality: null,
          city: cityBias || null,
          postalCode: null,
        };

    onTextChange(resolved.enteredAddress);
    onResolvedChange(resolved);

    if (isCoarse && roundedAcc !== null) {
      setErrorMessage(
        `Low-accuracy location detected (±${(roundedAcc / 1000).toFixed(1)} km). Please pin your exact pickup/drop point on the map or enter a nearby landmark.`,
      );
    } else if (needsConfirmation && roundedAcc !== null) {
      setErrorMessage(
        `Approximate GPS fix (±${roundedAcc}m). Please confirm or fine-tune your pin on the map.`,
      );
    }
    setIsOpen(false);
    setIsLocating(false);
  };

  const handleUseCurrentLocation = () => {
    if (disabled) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setErrorMessage(
        "Browser geolocation is not supported on this device. Please select on the map or enter your address manually.",
      );
      return;
    }

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (watchTimerRef.current !== null) {
      window.clearTimeout(watchTimerRef.current);
      watchTimerRef.current = null;
    }

    setErrorMessage(null);
    setIsLocating(true);

    let bestPosition: GeolocationPosition | null = null;
    let settled = false;

    const finish = (pos: GeolocationPosition) => {
      if (settled) return;
      settled = true;
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      if (watchTimerRef.current !== null) {
        window.clearTimeout(watchTimerRef.current);
        watchTimerRef.current = null;
      }
      void finalizeGpsReading(pos);
    };

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const isStale =
          typeof pos.timestamp === "number" &&
          pos.timestamp > 0 &&
          Date.now() - pos.timestamp > 30_000;
        const acc = pos.coords.accuracy;

        if (!isStale && Number.isFinite(acc) && acc <= 50) {
          finish(pos);
          return;
        }

        if (!isStale) {
          bestPosition = pos;
        }

        // Bounded watchPosition refinement (up to 4.5s) to obtain a fresher/tighter fix
        if (typeof navigator.geolocation.watchPosition === "function") {
          watchIdRef.current = navigator.geolocation.watchPosition(
            (nextPos) => {
              const nextStale =
                typeof nextPos.timestamp === "number" &&
                nextPos.timestamp > 0 &&
                Date.now() - nextPos.timestamp > 30_000;
              if (nextStale) return;
              if (
                !bestPosition ||
                nextPos.coords.accuracy < bestPosition.coords.accuracy
              ) {
                bestPosition = nextPos;
              }
              if (nextPos.coords.accuracy <= 50) {
                finish(nextPos);
              }
            },
            () => {
              if (bestPosition) finish(bestPosition);
            },
            {
              enableHighAccuracy: true,
              timeout: 20000,
              maximumAge: 0,
            },
          );
          watchTimerRef.current = window.setTimeout(() => {
            finish(bestPosition ?? pos);
          }, 4500);
        } else {
          finish(pos);
        }
      },
      (geoErr) => {
        setIsLocating(false);
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          setErrorMessage(
            "Location permission was denied. Please search, pin on the map, or use Manual Address.",
          );
        } else if (geoErr.code === geoErr.TIMEOUT) {
          setErrorMessage(
            "Location detection timed out. Please pin your location on the map or enter it manually.",
          );
        } else {
          setErrorMessage(
            "Could not detect your current location. Please pin on the map or enter your address manually.",
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 0,
      },
    );
  };

  const handleResolveManualAddress = async () => {
    const parts = [
      manualStreet.trim(),
      manualLandmark.trim(),
      manualLocality.trim(),
      manualCity.trim() || cityBias.trim(),
      manualPostalCode.trim(),
    ].filter(Boolean);

    if (parts.length === 0) {
      setErrorMessage("Please enter at least a landmark, locality, or street.");
      return;
    }

    const combined = parts.join(", ");
    setIsResolvingManual(true);
    setErrorMessage(null);
    suppressNextSearchRef.current = true;
    onTextChange(combined);

    try {
      const geo = await utils.locations.geocode.fetch({
        address: combined,
        pickupCity: (manualCity.trim() || cityBias.trim()) || undefined,
      });
      const top = geo.candidates[0];
      if (top) {
        onResolvedChange({
          ...candidateToNormalizedLocation(top, combined, "manual_confirmed"),
          landmark: manualLandmark.trim() || null,
          locality: manualLocality.trim() || top.locality,
          city: manualCity.trim() || top.city || cityBias || null,
          postalCode: manualPostalCode.trim() || top.postalCode,
        });
      } else {
        onResolvedChange({
          enteredAddress: combined,
          formattedAddress: combined,
          latitude: null,
          longitude: null,
          providerName: null,
          providerLocationId: null,
          source: "manual_unverified",
          precision: "approximate",
          confidence: "low",
          customerConfirmed: true,
          resolvedAt: new Date().toISOString(),
          landmark: manualLandmark.trim() || null,
          locality: manualLocality.trim() || null,
          city: manualCity.trim() || cityBias || null,
          postalCode: manualPostalCode.trim() || null,
        });
      }
      setShowManualFallback(false);
    } catch {
      onResolvedChange({
        enteredAddress: combined,
        formattedAddress: combined,
        latitude: null,
        longitude: null,
        providerName: null,
        providerLocationId: null,
        source: "manual_unverified",
        precision: "approximate",
        confidence: "low",
        customerConfirmed: true,
        resolvedAt: new Date().toISOString(),
        landmark: manualLandmark.trim() || null,
        locality: manualLocality.trim() || null,
        city: manualCity.trim() || cityBias || null,
        postalCode: manualPostalCode.trim() || null,
      });
      setShowManualFallback(false);
    } finally {
      setIsResolvingManual(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        prev <= 0 ? suggestions.length - 1 : prev - 1,
      );
    } else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      const chosen = suggestions[activeIndex];
      if (chosen) handleSelectSuggestion(chosen);
    } else if (e.key === "Escape") {
      setIsOpen(false);
    }
  };

  const confirmedCoords = hasConfirmedCoordinates(resolvedLocation);

  return (
    <div ref={containerRef} className="space-y-2 relative">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className="block text-[#102A43] text-sm font-semibold"
        >
          {label}
        </label>
        {confirmedCoords ? (
          <span
            data-testid={`${testIdPrefix}-status-confirmed`}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#047857]"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {resolvedLocation?.source === "browser_geolocation" &&
            gpsAccuracyMetres != null
              ? `GPS pinned (±${gpsAccuracyMetres}m)`
              : "Location selected"}
          </span>
        ) : (
          <span
            data-testid={`${testIdPrefix}-status-unconfirmed`}
            className="inline-flex items-center gap-1 text-xs text-[#92400E]"
          >
            <Compass className="w-3.5 h-3.5" />
            Select suggestion or pin on map
          </span>
        )}
      </div>

      <div className="relative">
        <MapPin className="w-4 h-4 text-[#102A43] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          aria-autocomplete="list"
          disabled={disabled}
          value={textValue}
          onChange={(e) => handleInputChange(e.target.value)}
          onKeyDown={handleKeyDown}
          onFocus={() => {
            if (suggestions.length > 0) setIsOpen(true);
          }}
          placeholder={placeholder}
          data-testid={`${testIdPrefix}-input`}
          className="w-full min-h-[46px] bg-white border border-[#CBD5E1] rounded-xl pl-10 pr-10 py-2.5 text-base text-[#102A43] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#102A43] disabled:opacity-60"
        />
        {isSearching ? (
          <Loader2 className="w-4 h-4 text-[#102A43] animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
        ) : (
          textValue.length > 0 &&
          !disabled && (
            <button
              type="button"
              aria-label={`Clear ${label}`}
              data-testid={`${testIdPrefix}-clear`}
              onClick={() => {
                onTextChange("");
                onResolvedChange(null);
                setSuggestions([]);
                setIsOpen(false);
                setErrorMessage(null);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#102A43]"
            >
              <X className="w-4 h-4" />
            </button>
          )
        )}

        {isOpen && suggestions.length > 0 && (
          <div
            id={listboxId}
            role="listbox"
            data-testid={`${testIdPrefix}-suggestions`}
            className="absolute z-40 left-0 right-0 mt-1.5 bg-white border border-[#CBD5E1] rounded-xl shadow-xl overflow-hidden max-h-60 overflow-y-auto"
          >
            {suggestions.map((s, idx) => (
              <button
                key={`${s.providerLocationId ?? s.label}-${idx}`}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                data-testid={`${testIdPrefix}-suggestion-${idx}`}
                onClick={() => handleSelectSuggestion(s)}
                className={`w-full text-left px-3.5 py-2.5 text-sm border-b border-[#F1F5F9] last:border-b-0 transition-colors ${
                  idx === activeIndex
                    ? "bg-[#FFF8DD] text-[#102A43]"
                    : "text-[#102A43] hover:bg-[#F3F8FC]"
                }`}
              >
                <p className="font-medium truncate">{s.label}</p>
                {s.formattedAddress && s.formattedAddress !== s.label && (
                  <p className="text-xs text-[#64748B] truncate">
                    {s.formattedAddress}
                  </p>
                )}
              </button>
            ))}
            <div className="px-3.5 py-1.5 bg-[#F3F8FC] text-[11px] text-[#64748B] border-t border-[#E2E8F0]">
              Address search by OpenStreetMap / OpenRouteService (HeiGIT)
            </div>
          </div>
        )}
      </div>

      {!disabled && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={isLocating}
            data-testid={`${testIdPrefix}-use-current`}
            onClick={handleUseCurrentLocation}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#F3F8FC] hover:bg-[#FFF8DD] border border-[#CBD5E1] text-xs font-semibold text-[#102A43] disabled:opacity-50 transition-colors"
          >
            {isLocating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#102A43]" />
            ) : (
              <Crosshair className="w-3.5 h-3.5 text-[#102A43]" />
            )}
            Use Current Location
          </button>

          <button
            type="button"
            data-testid={`${testIdPrefix}-map-toggle`}
            onClick={() => setShowMapPicker(true)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#FFF8DD] hover:bg-[#FFC928] border border-[#FFC928] text-xs font-semibold text-[#102A43] transition-colors"
          >
            <MapIcon className="w-3.5 h-3.5 text-[#102A43]" />
            Choose on Map
          </button>

          <button
            type="button"
            data-testid={`${testIdPrefix}-manual-toggle`}
            onClick={() => setShowManualFallback((prev) => !prev)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-white hover:bg-[#F3F8FC] border border-[#E2E8F0] text-xs font-medium text-[#475569] transition-colors"
          >
            <Edit3 className="w-3.5 h-3.5 text-[#102A43]" />
            {showManualFallback ? "Hide manual address" : "Enter address manually"}
          </button>
        </div>
      )}

      {showMapPicker && !disabled && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center">
              <div className="bg-[#001233] border border-[#FFD60A]/30 rounded-2xl px-5 py-4 flex items-center gap-2.5 text-xs text-[#F7FFF7]">
                <Loader2 className="w-4 h-4 animate-spin text-[#FFD60A]" />
                Loading interactive map...
              </div>
            </div>
          }
        >
          <LazyLocationMapPicker
            label={label}
            cityBias={cityBias}
            initialLocation={resolvedLocation}
            testIdPrefix={testIdPrefix}
            onConfirm={(loc) => {
              suppressNextSearchRef.current = true;
              setErrorMessage(null);
              setIsOpen(false);
              onTextChange(loc.enteredAddress);
              onResolvedChange(loc);
              setShowMapPicker(false);
            }}
            onClose={() => setShowMapPicker(false)}
          />
        </Suspense>
      )}

      {showManualFallback && !disabled && (
        <div
          data-testid={`${testIdPrefix}-manual-panel`}
          className="bg-[#F3F8FC] border border-[#E2E8F0] rounded-xl p-4 space-y-3 text-sm"
        >
          <p className="text-xs font-semibold text-[#102A43]">
            Manual Address Details
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={manualStreet}
              onChange={(e) => setManualStreet(e.target.value)}
              placeholder="House / Building / Street"
              data-testid={`${testIdPrefix}-manual-street`}
              className="w-full min-h-[42px] bg-white border border-[#CBD5E1] rounded-lg px-3 py-2 text-sm text-[#102A43]"
            />
            <input
              type="text"
              value={manualLandmark}
              onChange={(e) => setManualLandmark(e.target.value)}
              placeholder="Nearby Landmark"
              data-testid={`${testIdPrefix}-manual-landmark`}
              className="w-full min-h-[42px] bg-white border border-[#CBD5E1] rounded-lg px-3 py-2 text-sm text-[#102A43]"
            />
            <input
              type="text"
              value={manualLocality}
              onChange={(e) => setManualLocality(e.target.value)}
              placeholder="Locality / Area (e.g. Kothrud)"
              data-testid={`${testIdPrefix}-manual-locality`}
              className="w-full min-h-[42px] bg-white border border-[#CBD5E1] rounded-lg px-3 py-2 text-sm text-[#102A43]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={manualCity}
                onChange={(e) => setManualCity(e.target.value)}
                placeholder="City"
                data-testid={`${testIdPrefix}-manual-city`}
                className="w-full min-h-[42px] bg-white border border-[#CBD5E1] rounded-lg px-3 py-2 text-sm text-[#102A43]"
              />
              <input
                type="text"
                value={manualPostalCode}
                onChange={(e) => setManualPostalCode(e.target.value)}
                placeholder="PIN Code"
                data-testid={`${testIdPrefix}-manual-pin`}
                className="w-full min-h-[42px] bg-white border border-[#CBD5E1] rounded-lg px-3 py-2 text-sm text-[#102A43]"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowManualFallback(false)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-[#475569] hover:text-[#102A43]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isResolvingManual}
              data-testid={`${testIdPrefix}-manual-apply`}
              onClick={() => void handleResolveManualAddress()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FFC928] hover:bg-[#F5B800] text-[#102A43] font-semibold text-xs disabled:opacity-50"
            >
              {isResolvingManual && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              )}
              Use This Address
            </button>
          </div>
        </div>
      )}

      {errorMessage && (
        <p
          role="alert"
          data-testid={`${testIdPrefix}-error`}
          className="text-xs font-medium text-[#92400E] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3 py-2"
        >
          {errorMessage}
        </p>
      )}
    </div>
  );
}
