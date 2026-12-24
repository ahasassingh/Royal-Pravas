import { normalizeDestinationKey } from "../../../contracts/local-tour-customizer";

export interface LocalTourPackageSummary {
  id: number;
  title: string;
  slug: string;
  departureCity: string;
  destination: string;
  shortDescription: string | null;
  durationDays: number;
  nights?: number;
  totalDistanceKm: string | number | null;
  heroImage: string | null;
  isCustomizable: boolean;
  isFeatured?: boolean;
  attractionCount?: number;
  oneDaySupported?: boolean;
}

export interface DestinationGroup {
  key: string;
  groupId: string;
  title: string;
  destination: string;
  departureCity: string;
  heroImage: string;
  attractionCount: number;
  oneDaySupported: boolean;
  multiDayAvailable: boolean;
  fixedVariant: LocalTourPackageSummary | null;
  customVariant: LocalTourPackageSummary | null;
  primarySlug: string;
  categories: string[];
  representativeHighlights: string[];
}

const LOCAL_FALLBACK_IMAGES: Record<string, string> = {
  mumbai: "/images/local-tours/mumbai-darshan.jpg",
  mahabaleshwar: "/images/local-tours/mahabaleshwar.jpg",
  shirdi: "/images/local-tours/shirdi.jpg",
  "ajanta-ellora": "/images/local-tours/ajanta-ellora.jpg",
  nashik: "/images/local-tours/trimbakeshwar-nashik.jpg",
  bhimashankar: "/images/local-tours/bhimashankar.jpg",
  pune: "/images/local-tours/pune-darshan.jpg",
};

const DESTINATION_HIGHLIGHTS: Record<string, string[]> = {
  mumbai: ["Gateway of India", "Marine Drive", "Siddhivinayak Temple"],
  mahabaleshwar: ["Parsi Point", "Venna Lake", "Mapro Garden"],
  shirdi: ["Sai Baba Samadhi Mandir", "Dwarkamai", "Shani Shingnapur"],
  "ajanta-ellora": ["Ellora Caves", "Kailasa Temple", "Grishneshwar Temple"],
  nashik: ["Trimbakeshwar Jyotirlinga", "Panchavati", "Sula Vineyards"],
  bhimashankar: ["Bhimashankar Jyotirlinga", "Gupt Bhimashankar", "Hanuman Lake"],
  pune: ["Shaniwar Wada", "Aga Khan Palace", "Dagadusheth Ganpati"],
};

function inferDestinationCategories(
  destKey: string,
  oneDaySupported: boolean,
  multiDayAvailable: boolean,
): string[] {
  const cats = new Set<string>(["Sightseeing"]);
  if (oneDaySupported) cats.add("One-Day Trips");
  if (multiDayAvailable) cats.add("Multi-Day Trips");
  if (destKey === "mahabaleshwar") cats.add("Hill Stations");
  if (
    destKey === "shirdi" ||
    destKey === "nashik" ||
    destKey === "bhimashankar"
  ) {
    cats.add("Religious Tours");
  }
  if (destKey === "ajanta-ellora" || destKey === "pune" || destKey === "mumbai") {
    cats.add("Heritage");
  }
  return Array.from(cats);
}

function cleanDisplayTitle(destination: string): string {
  return destination
    .replace(/^customizable\s+/i, "")
    .replace(/^pune\s+to\s+/i, "")
    .trim();
}

export function groupLocalToursByDestination(
  items: LocalTourPackageSummary[],
): DestinationGroup[] {
  const map = new Map<string, DestinationGroup>();

  for (const row of items) {
    const destKey = normalizeDestinationKey(row.destination);
    const depKey = (row.departureCity || "Pune").trim().toLowerCase();
    const groupId = `${depKey}::${destKey}`;
    const existing = map.get(groupId);
    const fallbackImg =
      LOCAL_FALLBACK_IMAGES[destKey] || "/images/local-tours/pune-darshan.jpg";
    const image = row.heroImage || fallbackImg;
    const oneDay = row.oneDaySupported ?? row.durationDays <= 1;
    const multiDay = !oneDay || row.isCustomizable || row.durationDays >= 2;

    if (!existing) {
      map.set(groupId, {
        key: destKey,
        groupId,
        title: cleanDisplayTitle(row.destination),
        destination: row.destination,
        departureCity: row.departureCity || "Pune",
        heroImage: image,
        attractionCount: row.attractionCount ?? 0,
        oneDaySupported: oneDay,
        multiDayAvailable: multiDay,
        fixedVariant: row.isCustomizable ? null : row,
        customVariant: row.isCustomizable ? row : null,
        primarySlug: row.slug,
        categories: inferDestinationCategories(destKey, oneDay, multiDay),
        representativeHighlights: DESTINATION_HIGHLIGHTS[destKey] ?? [],
      });
    } else {
      if (row.isCustomizable) {
        existing.customVariant = row;
        existing.primarySlug = row.slug;
      } else {
        existing.fixedVariant = row;
      }
      existing.attractionCount = Math.max(
        existing.attractionCount,
        row.attractionCount ?? 0,
      );
      existing.oneDaySupported = existing.oneDaySupported || oneDay;
      existing.multiDayAvailable = existing.multiDayAvailable || multiDay;
      existing.categories = inferDestinationCategories(
        destKey,
        existing.oneDaySupported,
        existing.multiDayAvailable,
      );
      if (!existing.heroImage && row.heroImage) {
        existing.heroImage = row.heroImage;
      }
    }
  }

  return Array.from(map.values());
}
