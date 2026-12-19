import { AJANTA_ELLORA_CATALOGUE } from "./ajanta-ellora.js";
import { BHIMASHANKAR_CATALOGUE } from "./bhimashankar.js";
import { MAHABALESHWAR_CATALOGUE } from "./mahabaleshwar.js";
import { MUMBAI_CATALOGUE } from "./mumbai.js";
import { NASHIK_CATALOGUE } from "./nashik.js";
import { PUNE_CATALOGUE } from "./pune.js";
import { SHIRDI_CATALOGUE } from "./shirdi.js";
import type { DestinationCatalogue } from "./types.js";

export const ALL_DESTINATION_CATALOGUES: DestinationCatalogue[] = [
  MUMBAI_CATALOGUE,
  MAHABALESHWAR_CATALOGUE,
  SHIRDI_CATALOGUE,
  AJANTA_ELLORA_CATALOGUE,
  NASHIK_CATALOGUE,
  BHIMASHANKAR_CATALOGUE,
  PUNE_CATALOGUE,
];

export const DESTINATION_CATALOGUE_BY_KEY: Record<string, DestinationCatalogue> =
  Object.fromEntries(
    ALL_DESTINATION_CATALOGUES.map((c) => [c.destinationKey, c]),
  );
