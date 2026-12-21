import { z } from "zod";

export const peliasFeatureSchema = z.object({
  type: z.literal("Feature").optional(),
  geometry: z.object({
    type: z.literal("Point"),
    /** GeoJSON [longitude, latitude] */
    coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]),
  }),
  properties: z
    .object({
      id: z.string().optional(),
      gid: z.string().optional(),
      layer: z.string().optional(),
      name: z.string().optional(),
      label: z.string().optional(),
      confidence: z.number().min(0).max(1).optional(),
      match_type: z.string().optional(),
      locality: z.string().optional(),
      localadmin: z.string().optional(),
      county: z.string().optional(),
      region: z.string().optional(),
      postalcode: z.string().optional(),
      street: z.string().optional(),
      housenumber: z.string().optional(),
    })
    .passthrough(),
});

export const peliasGeocodeResponseSchema = z.object({
  features: z.array(peliasFeatureSchema),
});

export const orsDirectionsResponseSchema = z.object({
  routes: z.array(
    z.object({
      summary: z.object({
        distance: z.number().min(0).nullable().optional(),
        duration: z.number().min(0).nullable().optional(),
      }),
    }),
  ),
});

export const orsMatrixResponseSchema = z.object({
  durations: z.array(z.array(z.number().min(0).nullable())).optional(),
  distances: z.array(z.array(z.number().min(0).nullable())).optional(),
});
