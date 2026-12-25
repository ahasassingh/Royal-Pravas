import { z } from "zod";
import { eq } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { createRouter, publicQuery, adminQuery } from "../middleware.js";
import { getDb } from "../queries/connection.js";
import { TRPCError } from "@trpc/server";
import { isDepartureExpiredIndia } from "../../contracts/package-trust.js";
import { isEnquiryOnlyModeEnabled } from "../lib/env.js";

export const packageRouter = createRouter({
  listAdmin: adminQuery.query(async ({ ctx }) => {
    if (!ctx.user?.isMasterAdmin && !ctx.user?.permissions?.managePackages) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Access Denied: You do not have permission to view packages.",
      });
    }
    const db = getDb();
    const rows = await db.select().from(schema.packages);
    const enquiryOnlyMode = isEnquiryOnlyModeEnabled();
    return rows.map((row) => ({
      ...row,
      isDepartureExpired: isDepartureExpiredIndia(row.departureDate),
      enquiryOnlyMode,
    }));
  }),

  list: publicQuery.query(async () => {
    const db = getDb();
    const rows = await db
      .select()
      .from(schema.packages)
      .where(eq(schema.packages.isActive, true));
    const enquiryOnlyMode = isEnquiryOnlyModeEnabled();
    return rows.map((row) => ({
      ...row,
      isDepartureExpired: isDepartureExpiredIndia(row.departureDate),
      enquiryOnlyMode,
    }));
  }),

  listUpcoming: publicQuery.query(async () => {
    const db = getDb();
    const rows = await db
      .select()
      .from(schema.packages)
      .where(eq(schema.packages.isActive, true));
    const enquiryOnlyMode = isEnquiryOnlyModeEnabled();
    return rows
      .filter((row) => !isDepartureExpiredIndia(row.departureDate))
      .map((row) => ({
        ...row,
        isDepartureExpired: false,
        enquiryOnlyMode,
      }));
  }),

  getById: publicQuery
    .input(z.object({ id: z.number() }))
    .query(async ({ input }: { input: { id: number } }) => {
      const db = getDb();
      const results = await db
        .select()
        .from(schema.packages)
        .where(eq(schema.packages.id, input.id))
        .limit(1);
      const row = results[0];
      if (!row) return null;
      return {
        ...row,
        isDepartureExpired: isDepartureExpiredIndia(row.departureDate),
        enquiryOnlyMode: isEnquiryOnlyModeEnabled(),
      };
    }),

  create: adminQuery
    .input(
      z.object({
        title: z.string().min(1),
        destination: z.string().min(1),
        duration: z.string().min(1),
        departureDate: z.string(),
        returnDate: z.string(),
        price: z.string(),
        confirmationFee: z.string(),
        availableSeats: z.number().default(20),
        totalSeats: z.number().default(20),
        heroImage: z.string().optional(),
        itinerary: z.any().optional(),
        hotelDetails: z.any().optional(),
        inclusions: z.array(z.string()).optional(),
        exclusions: z.array(z.string()).optional(),
        description: z.string().optional(),
        isActive: z.boolean().default(true),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (!ctx.user?.isMasterAdmin && !ctx.user?.permissions?.managePackages) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Access Denied: You do not have permission to manage packages.",
        });
      }
      const db = getDb();
      const insertData = { ...input, isActive: input.isActive ?? true };
      const result = await db
        .insert(schema.packages)
        .values(insertData as schema.InsertPackage)
        .returning({ id: schema.packages.id });
      return { id: result[0]?.id ?? 1 };
    }),

  update: adminQuery
    .input(
      z.object({
        id: z.number(),
        title: z.string().optional(),
        destination: z.string().optional(),
        duration: z.string().optional(),
        departureDate: z.string().optional(),
        returnDate: z.string().optional(),
        price: z.string().optional(),
        confirmationFee: z.string().optional(),
        availableSeats: z.number().optional(),
        totalSeats: z.number().optional(),
        heroImage: z.string().optional(),
        itinerary: z.any().optional(),
        hotelDetails: z.any().optional(),
        inclusions: z.array(z.string()).optional(),
        exclusions: z.array(z.string()).optional(),
        description: z.string().optional(),
        isActive: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (!ctx.user?.isMasterAdmin && !ctx.user?.permissions?.managePackages) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Access Denied: You do not have permission to manage packages.",
        });
      }
      const db = getDb();
      const { id, ...data } = input;
      await db.update(schema.packages).set(data as schema.InsertPackage).where(eq(schema.packages.id, id));
      return { success: true };
    }),

  delete: adminQuery
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.user?.isMasterAdmin && !ctx.user?.permissions?.managePackages) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Access Denied: You do not have permission to manage packages.",
        });
      }
      const db = getDb();
      await db.delete(schema.packages).where(eq(schema.packages.id, input.id));
      return { success: true };
    }),
});
