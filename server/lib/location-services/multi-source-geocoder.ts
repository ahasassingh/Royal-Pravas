import { resolveCityFocusPoint } from "./config.js";
import type { GeocodingProvider, LocationCandidate } from "./types.js";

export type DiscoverySourceName =
  | "ors_geocoded"
  | "osm_overpass"
  | "wikidata"
  | "nominatim";

export type UnderlyingDataset = "osm" | "wikidata";

export interface MultiSourceCandidate {
  source: DiscoverySourceName;
  underlyingDataset: UnderlyingDataset;
  label: string;
  latitude: number;
  longitude: number;
  providerId: string | null;
  categoryMatch: boolean;
}

const ADMIN_USER_AGENT = "RoyalPravasAdminCatalogTool/1.0 (ops@royalpravas.in)";

export function buildAttractionSearchVariants(name: string): string[] {
  const cleaned = name
    .replace(/&/g, " and ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const variants = new Set<string>([name.trim(), cleaned]);

  // Common transliteration & local name aliases across Maharashtra
  const replacements: Array<[RegExp, string]> = [
    [/\bGrishneshwar\b/i, "Ghrishneshwar"],
    [/\bTrimbakeshwar\b/i, "Tryambakeshwar"],
    [/\bSarasbaug\b/i, "Saras Baug"],
    [/\bKhadakwasla\b/i, "Khadakwasala"],
    [/\bShani Shingnapur\b/i, "Shingnapur"],
    [/\bDagdusheth Halwai Ganpati Temple\b/i, "Dagdusheth Halwai Ganpati"],
    [/\bSri |Shri |Shree /gi, ""],
    [/\bExterior\b/i, ""],
  ];

  for (const [pattern, rep] of replacements) {
    if (pattern.test(cleaned)) {
      variants.add(cleaned.replace(pattern, rep).replace(/\s+/g, " ").trim());
    }
  }
  return [...variants].filter((v) => v.length >= 3);
}

/**
 * Controlled Overpass API lookup for admin catalogue preparation only.
 * Never exposed to customer-facing autocomplete.
 */
export async function searchOverpassAttractions(params: {
  name: string;
  destinationKey: string;
  fetchImpl?: typeof fetch;
}): Promise<MultiSourceCandidate[]> {
  const focus = resolveCityFocusPoint(params.destinationKey);
  const radiusM = Math.min(60_000, Math.round(focus.radiusKm * 1000));
  const variants = buildAttractionSearchVariants(params.name);
  const firstTokens = variants
    .map((v) =>
      v
        .split(/\s+/)
        .filter((w) => w.length >= 4 && !/^(temple|fort|point|park|dam|caves|lake|garden|museum|beach|mandir)$/i.test(w))
        .slice(0, 2)
        .join(".*"),
    )
    .filter((t) => t.length >= 4);

  if (firstTokens.length === 0) return [];
  const regex = firstTokens.join("|").replace(/"/g, "");
  const ql = `[out:json][timeout:12];(nwr["name"~"${regex}",i](around:${radiusM},${focus.latitude},${focus.longitude}););out center 8;`;

  const fetchFn = params.fetchImpl ?? fetch;
  try {
    const res = await fetchFn("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": ADMIN_USER_AGENT,
      },
      body: `data=${encodeURIComponent(ql)}`,
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as {
      elements?: Array<{
        type: string;
        id: number;
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string>;
      }>;
    };
    const out: MultiSourceCandidate[] = [];
    for (const el of data.elements ?? []) {
      const lat = el.lat ?? el.center?.lat;
      const lon = el.lon ?? el.center?.lon;
      const label = el.tags?.name || el.tags?.["name:en"];
      if (lat == null || lon == null || !label) continue;
      const hasCat = Boolean(
        el.tags?.tourism ||
          el.tags?.historic ||
          el.tags?.amenity === "place_of_worship" ||
          el.tags?.natural ||
          el.tags?.leisure,
      );
      out.push({
        source: "osm_overpass",
        underlyingDataset: "osm",
        label,
        latitude: lat,
        longitude: lon,
        providerId: `osm:${el.type}:${el.id}`,
        categoryMatch: hasCat,
      });
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Independent Wikidata (P625) coordinate discovery for admin catalogue preparation.
 */
export async function searchWikidataAttractions(params: {
  name: string;
  destination: string;
  fetchImpl?: typeof fetch;
}): Promise<MultiSourceCandidate[]> {
  const fetchFn = params.fetchImpl ?? fetch;
  const variants = buildAttractionSearchVariants(params.name).slice(0, 2);
  const out: MultiSourceCandidate[] = [];

  for (const variant of variants) {
    try {
      const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(`${variant} ${params.destination}`)}&language=en&format=json&limit=4`;
      const sRes = await fetchFn(searchUrl, {
        headers: { "User-Agent": ADMIN_USER_AGENT },
        signal: AbortSignal.timeout(5_000),
      });
      if (!sRes.ok) continue;
      const sJson = (await sRes.json()) as {
        search?: Array<{ id: string; label?: string; description?: string }>;
      };
      const ids = (sJson.search ?? []).map((x) => x.id).filter(Boolean);
      if (ids.length === 0) continue;

      const entUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join("|")}&props=labels|claims&languages=en&format=json`;
      const eRes = await fetchFn(entUrl, {
        headers: { "User-Agent": ADMIN_USER_AGENT },
        signal: AbortSignal.timeout(5_000),
      });
      if (!eRes.ok) continue;
      const eJson = (await eRes.json()) as {
        entities?: Record<
          string,
          {
            labels?: { en?: { value: string } };
            claims?: {
              P625?: Array<{
                mainsnak?: {
                  datavalue?: {
                    value?: { latitude?: number; longitude?: number };
                  };
                };
              }>;
            };
          }
        >;
      };

      for (const id of ids) {
        const ent = eJson.entities?.[id];
        const coord = ent?.claims?.P625?.[0]?.mainsnak?.datavalue?.value;
        const label = ent?.labels?.en?.value;
        if (
          coord?.latitude != null &&
          coord?.longitude != null &&
          label
        ) {
          out.push({
            source: "wikidata",
            underlyingDataset: "wikidata",
            label,
            latitude: coord.latitude,
            longitude: coord.longitude,
            providerId: `wikidata:${id}`,
            categoryMatch: true,
          });
        }
      }
      if (out.length > 0) break;
    } catch {
      // Non-fatal
    }
  }
  return out;
}

/**
 * Controlled Nominatim search for admin catalogue preparation only.
 * Respects 1 req/sec policy and NEVER used for customer-facing autocomplete.
 */
export async function searchNominatimAttractions(params: {
  name: string;
  destination: string;
  destinationKey: string;
  fetchImpl?: typeof fetch;
}): Promise<MultiSourceCandidate[]> {
  const fetchFn = params.fetchImpl ?? fetch;
  const focus = resolveCityFocusPoint(params.destinationKey);
  const delta = focus.radiusKm / 111;
  const viewbox = `${(focus.longitude - delta).toFixed(4)},${(focus.latitude + delta).toFixed(4)},${(focus.longitude + delta).toFixed(4)},${(focus.latitude - delta).toFixed(4)}`;

  const variants = buildAttractionSearchVariants(params.name).slice(0, 2);
  for (const v of variants) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(`${v}, ${params.destination}, Maharashtra, India`)}&format=jsonv2&limit=5&bounded=1&viewbox=${viewbox}`;
      const res = await fetchFn(url, {
        headers: { "User-Agent": ADMIN_USER_AGENT },
        signal: AbortSignal.timeout(5_000),
      });
      if (!res.ok) continue;
      const rows = (await res.json()) as Array<{
        osm_type?: string;
        osm_id?: number;
        lat?: string;
        lon?: string;
        display_name?: string;
        category?: string;
      }>;
      const out: MultiSourceCandidate[] = [];
      for (const r of rows) {
        const lat = Number(r.lat);
        const lon = Number(r.lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || !r.display_name) {
          continue;
        }
        out.push({
          source: "nominatim",
          underlyingDataset: "osm",
          label: r.display_name,
          latitude: lat,
          longitude: lon,
          providerId: r.osm_id ? `osm:${r.osm_type ?? "n"}:${r.osm_id}` : null,
          categoryMatch: Boolean(
            r.category &&
              /tourism|historic|amenity|natural|leisure/.test(r.category),
          ),
        });
      }
      if (out.length > 0) return out;
    } catch {
      // Non-fatal
    }
  }
  return [];
}

export async function gatherOrsCandidates(params: {
  name: string;
  zone: string;
  destination: string;
  geocoder: GeocodingProvider;
}): Promise<MultiSourceCandidate[]> {
  const query = `${params.name}, ${params.zone}, ${params.destination}, Maharashtra, India`;
  let raw: LocationCandidate[] = [];
  try {
    raw = await params.geocoder.geocode({
      address: query,
      pickupCity: params.destination,
      countryCode: "IN",
      limit: 5,
    });
  } catch {
    return [];
  }
  return raw.map((c) => ({
    source: "ors_geocoded",
    underlyingDataset: "osm",
    label: c.label,
    latitude: c.latitude,
    longitude: c.longitude,
    providerId: c.providerLocationId,
    categoryMatch: c.precision === "exact" || c.precision === "street",
  }));
}
