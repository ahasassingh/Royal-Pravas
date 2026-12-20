import "dotenv/config";
import { and, eq } from "drizzle-orm";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
  localTourPlanningPolicySchema,
} from "../contracts/local-tour-customizer.js";
import * as schema from "../db/schema.js";
import { DESTINATION_CATALOGUE_BY_KEY } from "../server/data/local-tour-catalogues/index.js";
import { getDb } from "../server/queries/connection.js";

interface CustomPackageSpec {
  destinationKey: string;
  customSlug: string;
  fixedSlug: string;
  title: string;
  heroImage: string;
  shortDescription: string;
  description: string;
}

export const CUSTOM_LOCAL_TOUR_SPECS: CustomPackageSpec[] = [
  {
    destinationKey: "mumbai",
    customSlug: "pune-to-mumbai-darshan-custom-pilot",
    fixedSlug: "pune-to-mumbai-darshan",
    title: "Customizable Mumbai Darshan",
    heroImage: "/images/local-tours/mumbai-darshan.jpg",
    shortDescription:
      "Flexible Duration • Personalized Itinerary. Choose your preferred Mumbai attractions, One-Day or Multi-Day pace, vehicle, and stay preferences for a tailored quotation.",
    description:
      "Design your own Mumbai Darshan tour from Pune. Select the landmarks you want to visit across South, Central, and Western Mumbai, choose a same-day One-Day Tour or a relaxed Multi-Day Tour with accommodation preferences, pick your preferred vehicle, and submit your itinerary for a personalized Royal Pravas quotation.",
  },
  {
    destinationKey: "mahabaleshwar",
    customSlug: "pune-to-mahabaleshwar-custom",
    fixedSlug: "pune-to-mahabaleshwar",
    title: "Customizable Mahabaleshwar & Panchgani",
    heroImage: "/images/local-tours/mahabaleshwar.jpg",
    shortDescription:
      "Flexible Duration • Personalized Itinerary. Select your favourite Mahabaleshwar and Panchgani viewpoints, One-Day or Multi-Day tour, vehicle, and hotel preferences.",
    description:
      "Craft a personalized Mahabaleshwar & Panchgani road trip from Pune. Pick from 20 curated viewpoints, temples, waterfalls, Mapro Garden, and Pratapgad Fort, choose One-Day or Multi-Day scheduling, select your preferred vehicle and accommodation preferences, and receive a personalized quotation.",
  },
  {
    destinationKey: "shirdi",
    customSlug: "pune-to-shirdi-and-shani-shingnapur-custom",
    fixedSlug: "pune-to-shirdi-and-shani-shingnapur",
    title: "Customizable Shirdi & Shani Shingnapur",
    heroImage: "/images/local-tours/shirdi.jpg",
    shortDescription:
      "Flexible Duration • Personalized Itinerary. Customize your Shirdi temple complex darshan and Shani Shingnapur itinerary with One-Day or Multi-Day options.",
    description:
      "Plan a tailored spiritual journey to Shirdi & Shani Shingnapur from Pune. Choose your preferred shrines and family attractions, select a same-day One-Day Tour or an overnight Multi-Day Tour with accommodation preferences, pick your preferred vehicle, and request a personalized quotation.",
  },
  {
    destinationKey: "ajanta-ellora",
    customSlug: "pune-to-ajanta-ellora-and-grishneshwar-custom",
    fixedSlug: "pune-to-ajanta-ellora-and-grishneshwar",
    title: "Customizable Ajanta, Ellora & Grishneshwar",
    heroImage: "/images/local-tours/ajanta-ellora.jpg",
    shortDescription:
      "Flexible Multi-Day Duration • Personalized Itinerary. Customize your UNESCO Ajanta, Ellora, Grishneshwar, and Chhatrapati Sambhajinagar heritage tour.",
    description:
      "Build your personalized Multi-Day heritage itinerary to Ellora Caves, Grishneshwar Jyotirlinga, Bibi Ka Maqbara, Daulatabad Fort, and Ajanta Caves from Pune. Select your preferred attractions, vehicle, and overnight accommodation preferences to receive a personalized Royal Pravas quotation.",
  },
  {
    destinationKey: "nashik",
    customSlug: "pune-to-trimbakeshwar-and-nashik-custom",
    fixedSlug: "pune-to-trimbakeshwar-and-nashik",
    title: "Customizable Trimbakeshwar & Nashik",
    heroImage: "/images/local-tours/trimbakeshwar-nashik.jpg",
    shortDescription:
      "Flexible Duration • Personalized Itinerary. Choose from Trimbakeshwar, Panchavati, vineyards, and regional shrines with vehicle and stay preferences.",
    description:
      "Customize your Trimbakeshwar & Nashik itinerary from Pune. Select your preferred temples, Godavari ghats, Pandavleni Caves, Sula Vineyards, or Saptashrungi, choose One-Day or Multi-Day pacing, select your preferred vehicle and stay preferences, and request a personalized quotation.",
  },
  {
    destinationKey: "bhimashankar",
    customSlug: "pune-to-bhimashankar-custom",
    fixedSlug: "pune-to-bhimashankar",
    title: "Customizable Bhimashankar",
    heroImage: "/images/local-tours/bhimashankar.jpg",
    shortDescription:
      "Flexible Duration • Personalized Itinerary. Tailor your Bhimashankar Jyotirlinga and Sahyadri forest sightseeing with One-Day or Multi-Day options.",
    description:
      "Design your own Bhimashankar Jyotirlinga & Sahyadri excursion from Pune. Choose from temple darshan, Dimbhe Dam, sanctuary viewpoints, and forest trails, select One-Day or Multi-Day pacing, pick your preferred vehicle and accommodation preferences, and receive a personalized quotation.",
  },
  {
    destinationKey: "pune",
    customSlug: "pune-darshan-custom",
    fixedSlug: "pune-darshan",
    title: "Customizable Pune Darshan",
    heroImage: "/images/local-tours/pune-darshan.jpg",
    shortDescription:
      "Flexible Duration • Personalized Itinerary. Pick your favourite Pune heritage wadas, temples, gardens, museums, or Sinhagad Fort for a custom quote.",
    description:
      "Create your own Pune city sightseeing itinerary. Select from 21 curated heritage landmarks, temples, museums, parks, and Sinhagad Fort, choose One-Day or Multi-Day scheduling, pick your preferred vehicle, and submit your itinerary for a personalized Royal Pravas quotation.",
  },
];

export interface PublishCustomPackageResult {
  destinationKey: string;
  customPackageId: number | null;
  customSlug: string;
  action: "created" | "updated";
  fixedPackageId: number | null;
  fixedSlug: string;
  mappedAttractions: number;
  defaultSelectedCount: number;
  isActive: boolean;
  isCustomizable: boolean;
  oneDaySupported: boolean;
  maxDurationDays: number;
}

export async function runPublishCustomLocalTours(options?: {
  dryRun?: boolean;
}): Promise<PublishCustomPackageResult[]> {
  const dryRun = options?.dryRun ?? process.argv.includes("--dry-run");
  const db = getDb();
  const results: PublishCustomPackageResult[] = [];

  const runWork = async (tx: ReturnType<typeof getDb>) => {
    for (const spec of CUSTOM_LOCAL_TOUR_SPECS) {
      const cat = DESTINATION_CATALOGUE_BY_KEY[spec.destinationKey];
      if (!cat) {
        throw new Error(`Missing destination catalogue for "${spec.destinationKey}".`);
      }

      const [fixedPkg] = await tx
        .select()
        .from(schema.localTourPackages)
        .where(eq(schema.localTourPackages.slug, spec.fixedSlug))
        .limit(1);

      const [existingCustom] = await tx
        .select()
        .from(schema.localTourPackages)
        .where(eq(schema.localTourPackages.slug, spec.customSlug))
        .limit(1);

      const existingAttrs = await tx
        .select()
        .from(schema.localTourAttractions)
        .where(
          and(
            eq(schema.localTourAttractions.destinationKey, spec.destinationKey),
            eq(schema.localTourAttractions.isActive, true),
          ),
        );

      if (existingAttrs.length === 0) {
        throw new Error(
          `No active attractions found for "${spec.destinationKey}". Run npm run db:import:local-tours -- --all first.`,
        );
      }

      const mergedPolicy = localTourPlanningPolicySchema.parse({
        ...DEFAULT_LOCAL_TOUR_PLANNING_POLICY,
        ...(cat.planningPolicyOverrides ?? {}),
      });

      const defaultSet = new Set(cat.defaultSelectedNames);
      const mustSet = new Set(cat.mustIncludeNames ?? []);
      const attrOrder = new Map(
        cat.attractions.map((a, idx) => [a.name, idx + 1]),
      );

      let customPkgId: number | null = existingCustom?.id ?? null;
      const action: "created" | "updated" = existingCustom ? "updated" : "created";

      if (!dryRun) {
        if (existingCustom) {
          await tx
            .update(schema.localTourPackages)
            .set({
              title: spec.title,
              departureCity: cat.departureCity ?? "Pune",
              destination: cat.destination,
              destinationKey: cat.destinationKey,
              shortDescription: spec.shortDescription,
              description: spec.description,
              heroImage: fixedPkg?.heroImage ?? existingCustom.heroImage ?? spec.heroImage,
              totalDistanceKm: fixedPkg?.totalDistanceKm ?? existingCustom.totalDistanceKm ?? null,
              inclusions: fixedPkg?.inclusions ?? existingCustom.inclusions ?? [],
              exclusions: fixedPkg?.exclusions ?? existingCustom.exclusions ?? [],
              importantInformation:
                fixedPkg?.importantInformation ?? existingCustom.importantInformation ?? [],
              cancellationPolicy:
                fixedPkg?.cancellationPolicy ?? existingCustom.cancellationPolicy ?? null,
              isCustomizable: true,
              isActive: true,
              maxDurationDays: cat.maxDurationDays,
              planningPolicy: mergedPolicy,
              updatedAt: new Date(),
            })
            .where(eq(schema.localTourPackages.id, existingCustom.id));
        } else {
          const [inserted] = await tx
            .insert(schema.localTourPackages)
            .values({
              title: spec.title,
              slug: spec.customSlug,
              departureCity: cat.departureCity ?? "Pune",
              destination: cat.destination,
              destinationKey: cat.destinationKey,
              shortDescription: spec.shortDescription,
              description: spec.description,
              durationDays: mergedPolicy.oneDaySupported ? 1 : 2,
              durationNights: mergedPolicy.oneDaySupported ? 0 : 1,
              totalDistanceKm: fixedPkg?.totalDistanceKm ?? null,
              heroImage: fixedPkg?.heroImage ?? spec.heroImage,
              galleryImages: fixedPkg?.galleryImages ?? [],
              inclusions: fixedPkg?.inclusions ?? [
                "Private AC vehicle for the selected itinerary",
                "Driver allowance, fuel, and standard highway tolls",
              ],
              exclusions: fixedPkg?.exclusions ?? [
                "Monument, museum, or sanctuary entry tickets",
                "Meals, personal expenses, and optional add-ons",
              ],
              importantInformation: fixedPkg?.importantInformation ?? [
                "Final quotation is shared after verifying selected attractions, vehicle availability, and accommodation preferences.",
              ],
              cancellationPolicy: fixedPkg?.cancellationPolicy ?? null,
              isCustomizable: true,
              isActive: true,
              maxDurationDays: cat.maxDurationDays,
              planningPolicy: mergedPolicy,
            })
            .returning({ id: schema.localTourPackages.id });
          customPkgId = inserted!.id;
        }

        // Map existing destination attractions idempotently
        const sortedAttrs = [...existingAttrs].sort(
          (a, b) =>
            (attrOrder.get(a.name) ?? 999) - (attrOrder.get(b.name) ?? 999),
        );
        for (let i = 0; i < sortedAttrs.length; i += 1) {
          const attr = sortedAttrs[i]!;
          const [existingMap] = await tx
            .select({ id: schema.localTourPackageAttractions.id })
            .from(schema.localTourPackageAttractions)
            .where(
              and(
                eq(schema.localTourPackageAttractions.packageId, customPkgId!),
                eq(schema.localTourPackageAttractions.attractionId, attr.id),
              ),
            )
            .limit(1);

          const isDefaultSelected = defaultSet.has(attr.name);
          const selectionRules = mustSet.has(attr.name)
            ? { mustIncludeByDefault: true }
            : null;
          const displayOrder = attrOrder.get(attr.name) ?? i + 1;

          if (existingMap) {
            await tx
              .update(schema.localTourPackageAttractions)
              .set({
                displayOrder,
                isDefaultSelected,
                selectionRules,
                updatedAt: new Date(),
              })
              .where(eq(schema.localTourPackageAttractions.id, existingMap.id));
          } else {
            await tx.insert(schema.localTourPackageAttractions).values({
              packageId: customPkgId!,
              attractionId: attr.id,
              displayOrder,
              isDefaultSelected,
              selectionRules,
            });
          }
        }
      }

      results.push({
        destinationKey: spec.destinationKey,
        customPackageId: customPkgId,
        customSlug: spec.customSlug,
        action,
        fixedPackageId: fixedPkg?.id ?? null,
        fixedSlug: spec.fixedSlug,
        mappedAttractions: existingAttrs.length,
        defaultSelectedCount: existingAttrs.filter((a) => defaultSet.has(a.name))
          .length,
        isActive: true,
        isCustomizable: true,
        oneDaySupported: mergedPolicy.oneDaySupported,
        maxDurationDays: cat.maxDurationDays,
      });
    }
  };

  if (dryRun) {
    await runWork(db);
  } else {
    await db.transaction(async (tx) => {
      await runWork(tx as unknown as ReturnType<typeof getDb>);
    });
  }

  return results;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const results = await runPublishCustomLocalTours({ dryRun });
  console.log(JSON.stringify({ dryRun, results }, null, 2));
  process.exit(0);
}

const isCliEntry =
  process.argv[1] &&
  fileURLToPath(import.meta.url).toLowerCase() ===
    process.argv[1].toLowerCase();

if (isCliEntry) {
  main().catch((err) => {
    console.error("Failed to publish custom local tours:", err);
    process.exitCode = 1;
  });
}
