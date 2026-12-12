import { z } from "zod";
import { eq, desc } from "drizzle-orm";
import * as schema from "../../db/schema.js";
import { createRouter, publicQuery, adminQuery } from "../middleware.js";
import { getDb } from "../queries/connection.js";
import { notifier } from "../lib/notifier.js";
import { TRPCError } from "@trpc/server";

export const leadRouter = createRouter({
  create: publicQuery
    .input(
      z.object({
        name: z.string().min(1),
        phone: z.string().min(1),
        email: z.string().email(),
        destination: z.string().min(1),
        departureCity: z.string().optional(),
        travelDates: z.string().optional(),
        adults: z.number().default(1),
        children: z.number().default(0),
        budget: z.string().optional(),
        travelStyle: z.string().optional(),
        tripPurpose: z.string().optional(),
        specialRequirements: z.string().optional(),
        generatedItinerary: z.any().optional(),
        estimatedBudget: z.string().optional(),
      })
    )
    .mutation(async ({ input }: { input: Record<string, unknown> }) => {
      const db = getDb();
      const insertData = { ...input, status: "new" };
      const result = await db
        .insert(schema.leads)
        .values(insertData as schema.InsertLead)
        .returning({ id: schema.leads.id });
      
      await notifier.notifyAdminNewLead({
        name: String(input.name),
        email: String(input.email),
        phone: String(input.phone),
        destination: String(input.destination),
      });

      return { id: result[0]?.id ?? 1 };
    }),

  list: adminQuery.query(async ({ ctx }) => {
    if (!ctx.user?.isMasterAdmin && !ctx.user?.permissions?.manageLeads) {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Access Denied: You do not have permission to view leads.",
      });
    }
    const db = getDb();
    return db.select().from(schema.leads).orderBy(desc(schema.leads.createdAt));
  }),

  updateStatus: adminQuery
    .input(
      z.object({
        id: z.number(),
        status: z.enum(["new", "contacted", "quote_sent", "booked", "closed"]),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (!ctx.user?.isMasterAdmin && !ctx.user?.permissions?.manageLeads) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Access Denied: You do not have permission to manage leads.",
        });
      }
      const db = getDb();
      await db
        .update(schema.leads)
        .set({ status: input.status })
        .where(eq(schema.leads.id, input.id));
      return { success: true };
    }),
});
