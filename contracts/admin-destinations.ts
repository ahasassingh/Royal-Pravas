import { normalizeDestinationKey } from "./local-tour-customizer.js";

export interface AdminPackageSummaryItem {
  id: number;
  title: string;
  slug: string;
  departureCity: string;
  destination: string;
  destinationKey: string | null;
  shortDescription: string | null;
  durationDays: number;
  nights: number;
  totalDistanceKm: string | number | null;
  heroImage: string | null;
  isActive: boolean;
  isCustomizable: boolean;
  isFeatured: boolean;
  oneDaySupported: boolean;
  maxDurationDays: number;
  dynamicRoutingEnabled: boolean;
  attractionCount: number;
  activeAttractionCount: number;
  verifiedAttractionCount: number;
  missingCoordsCount: number;
  needsReviewCount: number;
  roadAccessReviewCount: number;
  missingPhotosCount: number;
  vehicleRatesCount: number;
  hotelAssignmentsCount: number;
  zoneTravelCount: number;
  intercityTravelCount: number;
}

export interface AdminDestinationGroup {
  identifier: string;
  groupId: string;
  departureCity: string;
  destination: string;
  destinationKey: string;
  displayTitle: string;
  heroImage: string | null;
  packages: AdminPackageSummaryItem[];
  fixedPackages: AdminPackageSummaryItem[];
  customizablePackages: AdminPackageSummaryItem[];
  publishedCount: number;
  draftCount: number;
  primaryPreviewSlug: string | null;
  attractionCount: number;
  activeAttractionCount: number;
  verifiedAttractionCount: number;
  missingCoordsCount: number;
  needsReviewCount: number;
  roadAccessReviewCount: number;
  missingPhotosCount: number;
  zoneTravelCount: number;
  intercityTravelCount: number;
}

function slugSegment(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function buildDestinationIdentifier(
  departureCity: string,
  destinationKey: string,
): string {
  const dep = slugSegment(departureCity || "pune") || "pune";
  const dest = slugSegment(destinationKey) || "destination";
  return `${dep}--${dest}`;
}

export function parseDestinationIdentifier(identifier: string): {
  departureCitySlug: string;
  destinationKey: string;
} {
  const decoded = decodeURIComponent(identifier).trim().toLowerCase();
  const sepIdx = decoded.indexOf("--");
  if (sepIdx === -1) {
    return {
      departureCitySlug: "",
      destinationKey: normalizeDestinationKey(decoded),
    };
  }
  return {
    departureCitySlug: decoded.slice(0, sepIdx),
    destinationKey: normalizeDestinationKey(decoded.slice(sepIdx + 2)),
  };
}

function cleanDisplayDestination(destination: string): string {
  return destination
    .replace(/^customizable\s+/i, "")
    .replace(/^pune\s+to\s+/i, "")
    .trim();
}

export function groupAdminLocalToursByDestination(
  items: AdminPackageSummaryItem[],
): AdminDestinationGroup[] {
  const map = new Map<string, AdminDestinationGroup>();

  for (const pkg of items) {
    const destKey =
      pkg.destinationKey?.trim() || normalizeDestinationKey(pkg.destination);
    const depCity = (pkg.departureCity || "Pune").trim();
    const depSlug = slugSegment(depCity) || "pune";
    const groupId = `${depSlug}::${destKey}`;
    const identifier = buildDestinationIdentifier(depCity, destKey);

    const existing = map.get(groupId);
    if (!existing) {
      map.set(groupId, {
        identifier,
        groupId,
        departureCity: depCity,
        destination: cleanDisplayDestination(pkg.destination) || pkg.destination,
        destinationKey: destKey,
        displayTitle: cleanDisplayDestination(pkg.destination) || pkg.destination,
        heroImage: pkg.heroImage,
        packages: [pkg],
        fixedPackages: pkg.isCustomizable ? [] : [pkg],
        customizablePackages: pkg.isCustomizable ? [pkg] : [],
        publishedCount: pkg.isActive ? 1 : 0,
        draftCount: pkg.isActive ? 0 : 1,
        primaryPreviewSlug: pkg.isActive ? pkg.slug : null,
        attractionCount: pkg.attractionCount,
        activeAttractionCount: pkg.activeAttractionCount,
        verifiedAttractionCount: pkg.verifiedAttractionCount,
        missingCoordsCount: pkg.missingCoordsCount,
        needsReviewCount: pkg.needsReviewCount,
        roadAccessReviewCount: pkg.roadAccessReviewCount,
        missingPhotosCount: pkg.missingPhotosCount,
        zoneTravelCount: pkg.zoneTravelCount,
        intercityTravelCount: pkg.intercityTravelCount,
      });
      continue;
    }

    existing.packages.push(pkg);
    if (pkg.isCustomizable) {
      existing.customizablePackages.push(pkg);
    } else {
      existing.fixedPackages.push(pkg);
    }
    if (pkg.isActive) {
      existing.publishedCount += 1;
      if (!existing.primaryPreviewSlug) {
        existing.primaryPreviewSlug = pkg.slug;
      }
    } else {
      existing.draftCount += 1;
    }
    if (!existing.heroImage && pkg.heroImage) {
      existing.heroImage = pkg.heroImage;
    }
    // Attraction & routing counts are destination-level; take max across variants
    existing.attractionCount = Math.max(
      existing.attractionCount,
      pkg.attractionCount,
    );
    existing.activeAttractionCount = Math.max(
      existing.activeAttractionCount,
      pkg.activeAttractionCount,
    );
    existing.verifiedAttractionCount = Math.max(
      existing.verifiedAttractionCount,
      pkg.verifiedAttractionCount,
    );
    existing.missingCoordsCount = Math.max(
      existing.missingCoordsCount,
      pkg.missingCoordsCount,
    );
    existing.needsReviewCount = Math.max(
      existing.needsReviewCount,
      pkg.needsReviewCount,
    );
    existing.roadAccessReviewCount = Math.max(
      existing.roadAccessReviewCount,
      pkg.roadAccessReviewCount,
    );
    existing.missingPhotosCount = Math.max(
      existing.missingPhotosCount,
      pkg.missingPhotosCount,
    );
    existing.zoneTravelCount = Math.max(
      existing.zoneTravelCount,
      pkg.zoneTravelCount,
    );
    existing.intercityTravelCount = Math.max(
      existing.intercityTravelCount,
      pkg.intercityTravelCount,
    );
  }

  return Array.from(map.values()).sort((a, b) =>
    a.displayTitle.localeCompare(b.displayTitle),
  );
}
