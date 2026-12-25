import { z } from "zod";
import { and, asc, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import * as schema from "../../db/schema.js";
import { createRouter, localToursAdminQuery } from "../middleware.js";
import { getDb } from "../queries/connection.js";
import {
  aggregateTripCostSummary,
  applyAiDraftInputSchema,
  computeLineTotalDecimal,
  createItineraryDaySchema,
  createItineraryItemSchema,
  createTripCostItemSchema,
  createTripPlanFromLeadSchema,
  generateAiDraftInputSchema,
  listTripPlansSchema,
  regenerateAiDayInputSchema,
  reorderItineraryDaysSchema,
  reorderItineraryItemsSchema,
  resolveExpectedTripDays,
  updateAiDraftInputSchema,
  updateItineraryDaySchema,
  updateItineraryItemSchema,
  updateTripCostItemSchema,
  updateTripPlanSchema,
} from "../../contracts/trip-planning.js";
import {
  checkAiRateLimit,
  generateAiItineraryDraft,
  regenerateAiItineraryDay,
} from "../lib/ai-itinerary.js";
import { getAiExecutionBudgetMs } from "../lib/env.js";

type DbClient = ReturnType<typeof getDb>;
type DbTx = Parameters<Parameters<DbClient["transaction"]>[0]>[0];
type DbLike = DbClient | DbTx;

function isUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const candidate = err as { code?: unknown; cause?: { code?: unknown } };
  return candidate.code === "23505" || candidate.cause?.code === "23505";
}

function buildDefaultTripPlanTitle(lead: schema.Lead): string {
  const dest = lead.destination?.trim() || "Custom Trip";
  return `${lead.name} — ${dest}`.slice(0, 255);
}

async function loadTripPlanWorkspace(db: DbLike, tripPlanId: number) {
  const [tripPlan] = await db
    .select()
    .from(schema.tripPlans)
    .where(eq(schema.tripPlans.id, tripPlanId))
    .limit(1);

  if (!tripPlan) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Trip plan not found.",
    });
  }

  const [lead] = await db
    .select()
    .from(schema.leads)
    .where(eq(schema.leads.id, tripPlan.leadId))
    .limit(1);

  if (!lead) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "Linked customer enquiry not found.",
    });
  }

  const days = await db
    .select()
    .from(schema.itineraryDays)
    .where(eq(schema.itineraryDays.tripPlanId, tripPlan.id))
    .orderBy(asc(schema.itineraryDays.dayNumber), asc(schema.itineraryDays.id));

  const dayIds = days.map((d) => d.id);
  const items =
    dayIds.length > 0
      ? await db
          .select()
          .from(schema.itineraryItems)
          .where(inArray(schema.itineraryItems.itineraryDayId, dayIds))
          .orderBy(
            asc(schema.itineraryItems.displayOrder),
            asc(schema.itineraryItems.id),
          )
      : [];

  const itemsByDay = new Map<number, schema.ItineraryItem[]>();
  for (const item of items) {
    const list = itemsByDay.get(item.itineraryDayId) ?? [];
    list.push(item);
    itemsByDay.set(item.itineraryDayId, list);
  }

  const daysWithItems = days.map((day) => ({
    ...day,
    items: itemsByDay.get(day.id) ?? [],
  }));

  const costItems = await db
    .select()
    .from(schema.tripCostItems)
    .where(eq(schema.tripCostItems.tripPlanId, tripPlan.id))
    .orderBy(
      asc(schema.tripCostItems.displayOrder),
      asc(schema.tripCostItems.id),
    );

  const costSummary = aggregateTripCostSummary(costItems, tripPlan.currency);

  const [aiDraft] = await db
    .select()
    .from(schema.tripPlanAiDrafts)
    .where(
      and(
        eq(schema.tripPlanAiDrafts.tripPlanId, tripPlan.id),
        eq(schema.tripPlanAiDrafts.status, "pending_review"),
      ),
    )
    .limit(1);

  return {
    tripPlan,
    lead,
    days: daysWithItems,
    costItems,
    costSummary,
    aiDraft: aiDraft ?? null,
  };
}

export const tripPlanRouter = createRouter({
  // =========================================================================
  // TRIP PLAN MANAGEMENT
  // =========================================================================

  getByLeadId: localToursAdminQuery
    .input(z.object({ leadId: z.number().int().positive() }))
    .query(async ({ input }) => {
      const db = getDb();

      const [lead] = await db
        .select({ id: schema.leads.id })
        .from(schema.leads)
        .where(eq(schema.leads.id, input.leadId))
        .limit(1);

      if (!lead) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Customer enquiry not found.",
        });
      }

      const [existing] = await db
        .select({ id: schema.tripPlans.id })
        .from(schema.tripPlans)
        .where(eq(schema.tripPlans.leadId, input.leadId))
        .limit(1);

      if (!existing) {
        return null;
      }

      return loadTripPlanWorkspace(db, existing.id);
    }),

  createFromLead: localToursAdminQuery
    .input(createTripPlanFromLeadSchema)
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const adminUserId = ctx.user?.id ?? null;

      return db.transaction(async (tx) => {
        const [lead] = await tx
          .select()
          .from(schema.leads)
          .where(eq(schema.leads.id, input.leadId))
          .limit(1);

        if (!lead) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Customer enquiry not found.",
          });
        }

        const [existing] = await tx
          .select({ id: schema.tripPlans.id })
          .from(schema.tripPlans)
          .where(eq(schema.tripPlans.leadId, input.leadId))
          .limit(1);

        if (existing) {
          const workspace = await loadTripPlanWorkspace(tx, existing.id);
          return { created: false, ...workspace };
        }

        let planId: number;
        let created = true;

        try {
          const [inserted] = await tx
            .insert(schema.tripPlans)
            .values({
              leadId: lead.id,
              title: input.title?.trim() || buildDefaultTripPlanTitle(lead),
              status: "draft",
              currency: input.currency,
              internalNotes: input.internalNotes?.trim() || null,
              createdBy: adminUserId,
              updatedBy: adminUserId,
            })
            .returning({ id: schema.tripPlans.id });
          planId = inserted!.id;
        } catch (err) {
          if (isUniqueConstraintError(err)) {
            const [concurrent] = await tx
              .select({ id: schema.tripPlans.id })
              .from(schema.tripPlans)
              .where(eq(schema.tripPlans.leadId, input.leadId))
              .limit(1);
            if (concurrent) {
              planId = concurrent.id;
              created = false;
            } else {
              throw err;
            }
          } else {
            throw err;
          }
        }

        const workspace = await loadTripPlanWorkspace(tx, planId);
        return { created, ...workspace };
      });
    }),

  getById: localToursAdminQuery
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ input }) => {
      const db = getDb();
      return loadTripPlanWorkspace(db, input.id);
    }),

  update: localToursAdminQuery
    .input(updateTripPlanSchema)
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const adminUserId = ctx.user?.id ?? null;

      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(schema.tripPlans)
          .where(eq(schema.tripPlans.id, input.id))
          .limit(1);

        if (!existing) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Trip plan not found.",
          });
        }

        await tx
          .update(schema.tripPlans)
          .set({
            title: input.title !== undefined ? input.title : existing.title,
            status: input.status !== undefined ? input.status : existing.status,
            currency:
              input.currency !== undefined ? input.currency : existing.currency,
            internalNotes:
              input.internalNotes !== undefined
                ? input.internalNotes
                : existing.internalNotes,
            updatedBy: adminUserId,
          })
          .where(eq(schema.tripPlans.id, input.id));

        return loadTripPlanWorkspace(tx, input.id);
      });
    }),

  list: localToursAdminQuery
    .input(listTripPlansSchema.optional())
    .query(async ({ input }) => {
      const db = getDb();
      const page = input?.page ?? 1;
      const pageSize = input?.pageSize ?? 20;
      const offset = (page - 1) * pageSize;

      const conditions = [];
      if (input?.status) {
        conditions.push(eq(schema.tripPlans.status, input.status));
      }
      if (input?.search && input.search.trim().length > 0) {
        const term = `%${input.search.trim()}%`;
        conditions.push(
          or(
            ilike(schema.tripPlans.title, term),
            ilike(schema.leads.name, term),
            ilike(schema.leads.destination, term),
            ilike(schema.leads.email, term),
          ),
        );
      }

      const whereClause =
        conditions.length > 0 ? and(...conditions) : undefined;

      const rows = await db
        .select({
          tripPlan: schema.tripPlans,
          lead: {
            id: schema.leads.id,
            name: schema.leads.name,
            email: schema.leads.email,
            countryCode: schema.leads.countryCode,
            phone: schema.leads.phone,
            destination: schema.leads.destination,
            departureCity: schema.leads.departureCity,
            travelDates: schema.leads.travelDates,
            tripDuration: schema.leads.tripDuration,
            budget: schema.leads.budget,
            budgetType: schema.leads.budgetType,
            status: schema.leads.status,
            enquirySource: schema.leads.enquirySource,
          },
        })
        .from(schema.tripPlans)
        .innerJoin(schema.leads, eq(schema.tripPlans.leadId, schema.leads.id))
        .where(whereClause)
        .orderBy(desc(schema.tripPlans.updatedAt), desc(schema.tripPlans.id))
        .limit(pageSize)
        .offset(offset);

      const [countRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.tripPlans)
        .innerJoin(schema.leads, eq(schema.tripPlans.leadId, schema.leads.id))
        .where(whereClause);

      return {
        items: rows,
        page,
        pageSize,
        total: countRow?.count ?? 0,
      };
    }),

  // =========================================================================
  // ITINERARY MANAGEMENT
  // =========================================================================

  createDay: localToursAdminQuery
    .input(createItineraryDaySchema)
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const adminUserId = ctx.user?.id ?? null;

      return db.transaction(async (tx) => {
        const [plan] = await tx
          .select({ id: schema.tripPlans.id })
          .from(schema.tripPlans)
          .where(eq(schema.tripPlans.id, input.tripPlanId))
          .limit(1);

        if (!plan) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Trip plan not found.",
          });
        }

        const existingDays = await tx
          .select({ dayNumber: schema.itineraryDays.dayNumber })
          .from(schema.itineraryDays)
          .where(eq(schema.itineraryDays.tripPlanId, input.tripPlanId));

        const nextDayNumber =
          input.dayNumber ??
          existingDays.reduce((max, d) => Math.max(max, d.dayNumber), 0) + 1;

        if (existingDays.some((d) => d.dayNumber === nextDayNumber)) {
          throw new TRPCError({
            code: "CONFLICT",
            message: `Day ${nextDayNumber} already exists in this trip plan.`,
          });
        }

        const [created] = await tx
          .insert(schema.itineraryDays)
          .values({
            tripPlanId: input.tripPlanId,
            dayNumber: nextDayNumber,
            date: input.date ?? null,
            title: input.title,
            summary: input.summary ?? null,
            notes: input.notes ?? null,
            source: input.source,
          })
          .returning();

        await tx
          .update(schema.tripPlans)
          .set({ updatedBy: adminUserId })
          .where(eq(schema.tripPlans.id, input.tripPlanId));

        return created!;
      });
    }),

  updateDay: localToursAdminQuery
    .input(updateItineraryDaySchema)
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const adminUserId = ctx.user?.id ?? null;

      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(schema.itineraryDays)
          .where(eq(schema.itineraryDays.id, input.id))
          .limit(1);

        if (!existing) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Itinerary day not found.",
          });
        }

        if (
          input.dayNumber !== undefined &&
          input.dayNumber !== existing.dayNumber
        ) {
          const [conflict] = await tx
            .select({ id: schema.itineraryDays.id })
            .from(schema.itineraryDays)
            .where(
              and(
                eq(schema.itineraryDays.tripPlanId, existing.tripPlanId),
                eq(schema.itineraryDays.dayNumber, input.dayNumber),
              ),
            )
            .limit(1);
          if (conflict) {
            throw new TRPCError({
              code: "CONFLICT",
              message: `Day ${input.dayNumber} already exists in this trip plan.`,
            });
          }
        }

        const [updated] = await tx
          .update(schema.itineraryDays)
          .set({
            dayNumber:
              input.dayNumber !== undefined
                ? input.dayNumber
                : existing.dayNumber,
            date: input.date !== undefined ? input.date : existing.date,
            title: input.title !== undefined ? input.title : existing.title,
            summary:
              input.summary !== undefined ? input.summary : existing.summary,
            notes: input.notes !== undefined ? input.notes : existing.notes,
          })
          .where(eq(schema.itineraryDays.id, input.id))
          .returning();

        await tx
          .update(schema.tripPlans)
          .set({ updatedBy: adminUserId })
          .where(eq(schema.tripPlans.id, existing.tripPlanId));

        return updated!;
      });
    }),

  deleteDay: localToursAdminQuery
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const adminUserId = ctx.user?.id ?? null;

      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(schema.itineraryDays)
          .where(eq(schema.itineraryDays.id, input.id))
          .limit(1);

        if (!existing) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Itinerary day not found.",
          });
        }

        await tx
          .delete(schema.itineraryDays)
          .where(eq(schema.itineraryDays.id, input.id));

        // Renumber remaining days sequentially (1..N) using safe positive offset first
        const remaining = await tx
          .select({ id: schema.itineraryDays.id })
          .from(schema.itineraryDays)
          .where(eq(schema.itineraryDays.tripPlanId, existing.tripPlanId))
          .orderBy(asc(schema.itineraryDays.dayNumber), asc(schema.itineraryDays.id));

        for (let i = 0; i < remaining.length; i++) {
          await tx
            .update(schema.itineraryDays)
            .set({ dayNumber: 1_000_000 + i + 1 })
            .where(eq(schema.itineraryDays.id, remaining[i]!.id));
        }
        for (let i = 0; i < remaining.length; i++) {
          await tx
            .update(schema.itineraryDays)
            .set({ dayNumber: i + 1 })
            .where(eq(schema.itineraryDays.id, remaining[i]!.id));
        }

        await tx
          .update(schema.tripPlans)
          .set({ updatedBy: adminUserId })
          .where(eq(schema.tripPlans.id, existing.tripPlanId));

        return { success: true };
      });
    }),

  reorderDays: localToursAdminQuery
    .input(reorderItineraryDaysSchema)
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const adminUserId = ctx.user?.id ?? null;

      return db.transaction(async (tx) => {
        const existingDays = await tx
          .select({ id: schema.itineraryDays.id })
          .from(schema.itineraryDays)
          .where(eq(schema.itineraryDays.tripPlanId, input.tripPlanId));

        if (existingDays.length === 0) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "No itinerary days found for this trip plan.",
          });
        }

        const existingIds = new Set(existingDays.map((d) => d.id));
        const uniqueInputIds = new Set(input.dayIds);
        if (
          uniqueInputIds.size !== existingIds.size ||
          input.dayIds.length !== existingIds.size ||
          input.dayIds.some((id) => !existingIds.has(id))
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "dayIds must include every itinerary day in this trip plan exactly once.",
          });
        }

        for (let i = 0; i < input.dayIds.length; i++) {
          await tx
            .update(schema.itineraryDays)
            .set({ dayNumber: 1_000_000 + i + 1 })
            .where(eq(schema.itineraryDays.id, input.dayIds[i]!));
        }
        for (let i = 0; i < input.dayIds.length; i++) {
          await tx
            .update(schema.itineraryDays)
            .set({ dayNumber: i + 1 })
            .where(eq(schema.itineraryDays.id, input.dayIds[i]!));
        }

        await tx
          .update(schema.tripPlans)
          .set({ updatedBy: adminUserId })
          .where(eq(schema.tripPlans.id, input.tripPlanId));

        return { success: true };
      });
    }),

  createItem: localToursAdminQuery
    .input(createItineraryItemSchema)
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const adminUserId = ctx.user?.id ?? null;

      return db.transaction(async (tx) => {
        const [day] = await tx
          .select({
            id: schema.itineraryDays.id,
            tripPlanId: schema.itineraryDays.tripPlanId,
          })
          .from(schema.itineraryDays)
          .where(eq(schema.itineraryDays.id, input.itineraryDayId))
          .limit(1);

        if (!day) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Itinerary day not found.",
          });
        }

        let displayOrder = input.displayOrder;
        if (displayOrder === undefined) {
          const existingItems = await tx
            .select({ displayOrder: schema.itineraryItems.displayOrder })
            .from(schema.itineraryItems)
            .where(eq(schema.itineraryItems.itineraryDayId, day.id));
          displayOrder =
            existingItems.reduce(
              (max, item) => Math.max(max, item.displayOrder),
              -1,
            ) + 1;
        }

        const [created] = await tx
          .insert(schema.itineraryItems)
          .values({
            itineraryDayId: day.id,
            category: input.category,
            title: input.title,
            description: input.description ?? null,
            location: input.location ?? null,
            startTime: input.startTime ?? null,
            endTime: input.endTime ?? null,
            estimatedCost: input.estimatedCost ?? null,
            currency: input.currency,
            displayOrder,
            notes: input.notes ?? null,
            details: input.details ?? null,
            source: input.source,
          })
          .returning();

        await tx
          .update(schema.tripPlans)
          .set({ updatedBy: adminUserId })
          .where(eq(schema.tripPlans.id, day.tripPlanId));

        return created!;
      });
    }),

  updateItem: localToursAdminQuery
    .input(updateItineraryItemSchema)
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const adminUserId = ctx.user?.id ?? null;

      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(schema.itineraryItems)
          .where(eq(schema.itineraryItems.id, input.id))
          .limit(1);

        if (!existing) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Itinerary item not found.",
          });
        }

        const [currentDay] = await tx
          .select({ tripPlanId: schema.itineraryDays.tripPlanId })
          .from(schema.itineraryDays)
          .where(eq(schema.itineraryDays.id, existing.itineraryDayId))
          .limit(1);

        if (
          input.itineraryDayId !== undefined &&
          input.itineraryDayId !== existing.itineraryDayId
        ) {
          const [targetDay] = await tx
            .select({ tripPlanId: schema.itineraryDays.tripPlanId })
            .from(schema.itineraryDays)
            .where(eq(schema.itineraryDays.id, input.itineraryDayId))
            .limit(1);

          if (
            !targetDay ||
            !currentDay ||
            targetDay.tripPlanId !== currentDay.tripPlanId
          ) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message:
                "Target itinerary day must belong to the same trip plan.",
            });
          }
        }

        const [updated] = await tx
          .update(schema.itineraryItems)
          .set({
            itineraryDayId:
              input.itineraryDayId !== undefined
                ? input.itineraryDayId
                : existing.itineraryDayId,
            category:
              input.category !== undefined ? input.category : existing.category,
            title: input.title !== undefined ? input.title : existing.title,
            description:
              input.description !== undefined
                ? input.description
                : existing.description,
            location:
              input.location !== undefined ? input.location : existing.location,
            startTime:
              input.startTime !== undefined
                ? input.startTime
                : existing.startTime,
            endTime:
              input.endTime !== undefined ? input.endTime : existing.endTime,
            estimatedCost:
              input.estimatedCost !== undefined
                ? input.estimatedCost
                : existing.estimatedCost,
            currency:
              input.currency !== undefined ? input.currency : existing.currency,
            displayOrder:
              input.displayOrder !== undefined
                ? input.displayOrder
                : existing.displayOrder,
            notes: input.notes !== undefined ? input.notes : existing.notes,
            details:
              input.details !== undefined ? input.details : existing.details,
          })
          .where(eq(schema.itineraryItems.id, input.id))
          .returning();

        if (currentDay) {
          await tx
            .update(schema.tripPlans)
            .set({ updatedBy: adminUserId })
            .where(eq(schema.tripPlans.id, currentDay.tripPlanId));
        }

        return updated!;
      });
    }),

  deleteItem: localToursAdminQuery
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const adminUserId = ctx.user?.id ?? null;

      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(schema.itineraryItems)
          .where(eq(schema.itineraryItems.id, input.id))
          .limit(1);

        if (!existing) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Itinerary item not found.",
          });
        }

        const [day] = await tx
          .select({ tripPlanId: schema.itineraryDays.tripPlanId })
          .from(schema.itineraryDays)
          .where(eq(schema.itineraryDays.id, existing.itineraryDayId))
          .limit(1);

        await tx
          .delete(schema.itineraryItems)
          .where(eq(schema.itineraryItems.id, input.id));

        if (day) {
          await tx
            .update(schema.tripPlans)
            .set({ updatedBy: adminUserId })
            .where(eq(schema.tripPlans.id, day.tripPlanId));
        }

        return { success: true };
      });
    }),

  reorderItems: localToursAdminQuery
    .input(reorderItineraryItemsSchema)
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const adminUserId = ctx.user?.id ?? null;

      return db.transaction(async (tx) => {
        const [day] = await tx
          .select({
            id: schema.itineraryDays.id,
            tripPlanId: schema.itineraryDays.tripPlanId,
          })
          .from(schema.itineraryDays)
          .where(eq(schema.itineraryDays.id, input.itineraryDayId))
          .limit(1);

        if (!day) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Itinerary day not found.",
          });
        }

        const existingItems = await tx
          .select({ id: schema.itineraryItems.id })
          .from(schema.itineraryItems)
          .where(eq(schema.itineraryItems.itineraryDayId, day.id));

        const existingIds = new Set(existingItems.map((i) => i.id));
        const uniqueInputIds = new Set(input.itemIds);
        if (
          uniqueInputIds.size !== existingIds.size ||
          input.itemIds.length !== existingIds.size ||
          input.itemIds.some((id) => !existingIds.has(id))
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "itemIds must include every item in this itinerary day exactly once.",
          });
        }

        for (let i = 0; i < input.itemIds.length; i++) {
          await tx
            .update(schema.itineraryItems)
            .set({ displayOrder: i })
            .where(eq(schema.itineraryItems.id, input.itemIds[i]!));
        }

        await tx
          .update(schema.tripPlans)
          .set({ updatedBy: adminUserId })
          .where(eq(schema.tripPlans.id, day.tripPlanId));

        return { success: true };
      });
    }),

  // =========================================================================
  // COST MANAGEMENT
  // =========================================================================

  createCostItem: localToursAdminQuery
    .input(createTripCostItemSchema)
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const adminUserId = ctx.user?.id ?? null;

      return db.transaction(async (tx) => {
        const [plan] = await tx
          .select({ id: schema.tripPlans.id })
          .from(schema.tripPlans)
          .where(eq(schema.tripPlans.id, input.tripPlanId))
          .limit(1);

        if (!plan) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Trip plan not found.",
          });
        }

        let displayOrder = input.displayOrder;
        if (displayOrder === undefined) {
          const existingCosts = await tx
            .select({ displayOrder: schema.tripCostItems.displayOrder })
            .from(schema.tripCostItems)
            .where(eq(schema.tripCostItems.tripPlanId, plan.id));
          displayOrder =
            existingCosts.reduce((max, c) => Math.max(max, c.displayOrder), -1) +
            1;
        }

        const totalCost = computeLineTotalDecimal(
          input.quantity,
          input.unitCost,
        );

        const [created] = await tx
          .insert(schema.tripCostItems)
          .values({
            tripPlanId: plan.id,
            category: input.category,
            description: input.description,
            quantity: input.quantity,
            unit: input.unit,
            unitCost: input.unitCost,
            totalCost,
            currency: input.currency,
            notes: input.notes ?? null,
            displayOrder,
          })
          .returning();

        await tx
          .update(schema.tripPlans)
          .set({ updatedBy: adminUserId })
          .where(eq(schema.tripPlans.id, plan.id));

        return created!;
      });
    }),

  updateCostItem: localToursAdminQuery
    .input(updateTripCostItemSchema)
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const adminUserId = ctx.user?.id ?? null;

      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(schema.tripCostItems)
          .where(eq(schema.tripCostItems.id, input.id))
          .limit(1);

        if (!existing) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Trip cost item not found.",
          });
        }

        const nextQuantity =
          input.quantity !== undefined ? input.quantity : existing.quantity;
        const nextUnitCost =
          input.unitCost !== undefined ? input.unitCost : existing.unitCost;
        const nextTotalCost = computeLineTotalDecimal(
          nextQuantity,
          nextUnitCost,
        );

        const [updated] = await tx
          .update(schema.tripCostItems)
          .set({
            category:
              input.category !== undefined ? input.category : existing.category,
            description:
              input.description !== undefined
                ? input.description
                : existing.description,
            quantity: nextQuantity,
            unit: input.unit !== undefined ? input.unit : existing.unit,
            unitCost: nextUnitCost,
            totalCost: nextTotalCost,
            currency:
              input.currency !== undefined ? input.currency : existing.currency,
            notes: input.notes !== undefined ? input.notes : existing.notes,
            displayOrder:
              input.displayOrder !== undefined
                ? input.displayOrder
                : existing.displayOrder,
          })
          .where(eq(schema.tripCostItems.id, input.id))
          .returning();

        await tx
          .update(schema.tripPlans)
          .set({ updatedBy: adminUserId })
          .where(eq(schema.tripPlans.id, existing.tripPlanId));

        return updated!;
      });
    }),

  deleteCostItem: localToursAdminQuery
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const adminUserId = ctx.user?.id ?? null;

      return db.transaction(async (tx) => {
        const [existing] = await tx
          .select()
          .from(schema.tripCostItems)
          .where(eq(schema.tripCostItems.id, input.id))
          .limit(1);

        if (!existing) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Trip cost item not found.",
          });
        }

        await tx
          .delete(schema.tripCostItems)
          .where(eq(schema.tripCostItems.id, input.id));

        await tx
          .update(schema.tripPlans)
          .set({ updatedBy: adminUserId })
          .where(eq(schema.tripPlans.id, existing.tripPlanId));

        return { success: true };
      });
    }),

  getCostSummary: localToursAdminQuery
    .input(z.object({ tripPlanId: z.number().int().positive() }))
    .query(async ({ input }) => {
      const db = getDb();

      const [plan] = await db
        .select({
          id: schema.tripPlans.id,
          currency: schema.tripPlans.currency,
        })
        .from(schema.tripPlans)
        .where(eq(schema.tripPlans.id, input.tripPlanId))
        .limit(1);

      if (!plan) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Trip plan not found.",
        });
      }

      const items = await db
        .select()
        .from(schema.tripCostItems)
        .where(eq(schema.tripCostItems.tripPlanId, plan.id))
        .orderBy(
          asc(schema.tripCostItems.displayOrder),
          asc(schema.tripCostItems.id),
        );

      const summary = aggregateTripCostSummary(items, plan.currency);

      return {
        tripPlanId: plan.id,
        items,
        ...summary,
      };
    }),

  // =========================================================================
  // PHASE 2.3: AI ITINERARY DRAFT GENERATION & REVIEW
  // =========================================================================

  generateAiDraft: localToursAdminQuery
    .input(generateAiDraftInputSchema)
    .mutation(async ({ ctx, input }) => {
      const tStart = Date.now();
      const adminUserId = ctx.user?.id ?? null;
      await checkAiRateLimit(`admin:${adminUserId ?? "unknown"}`);
      const rateLimitMs = Date.now() - tStart;

      const tDbRead = Date.now();
      const db = getDb();
      const [tripPlan] = await db
        .select()
        .from(schema.tripPlans)
        .where(eq(schema.tripPlans.id, input.tripPlanId))
        .limit(1);

      if (!tripPlan) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Trip plan not found.",
        });
      }

      const [lead] = await db
        .select()
        .from(schema.leads)
        .where(eq(schema.leads.id, tripPlan.leadId))
        .limit(1);

      if (!lead) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Linked customer enquiry not found.",
        });
      }
      const dbReadMs = Date.now() - tDbRead;

      const expectedDays = resolveExpectedTripDays({
        departureDate: lead.departureDate,
        returnDate: lead.returnDate,
        tripDuration: lead.tripDuration,
        overrideDays: input.targetDays,
      });

      const elapsedMs = Date.now() - tStart;
      const remainingBudgetMs = Math.max(
        4_000,
        getAiExecutionBudgetMs() - elapsedMs,
      );

      const tAi0 = Date.now();
      const { model, draft } = await generateAiItineraryDraft({
        lead,
        internalNotes: tripPlan.internalNotes,
        expectedDays,
        additionalInstructions: input.additionalInstructions,
        executionBudgetMs: remainingBudgetMs,
      });
      const aiGenerateMs = Date.now() - tAi0;

      const tDbWrite = Date.now();
      const [savedDraft] = await db
        .insert(schema.tripPlanAiDrafts)
        .values({
          tripPlanId: tripPlan.id,
          status: "pending_review",
          model,
          additionalInstructions: input.additionalInstructions?.trim() || null,
          draftPayload: draft,
          generatedBy: adminUserId,
        })
        .onConflictDoUpdate({
          target: schema.tripPlanAiDrafts.tripPlanId,
          set: {
            status: "pending_review",
            model,
            additionalInstructions:
              input.additionalInstructions?.trim() || null,
            draftPayload: draft,
            generatedBy: adminUserId,
          },
        })
        .returning();
      const dbPersistMs = Date.now() - tDbWrite;

      console.log(
        `⏱️ [AI WORKFLOW] plan=#${tripPlan.id} days=${expectedDays} rateLimitMs=${rateLimitMs} dbReadMs=${dbReadMs} aiGenerateMs=${aiGenerateMs} dbPersistMs=${dbPersistMs} totalMs=${Date.now() - tStart}`,
      );

      return savedDraft!;
    }),

  regenerateAiDay: localToursAdminQuery
    .input(regenerateAiDayInputSchema)
    .mutation(async ({ ctx, input }) => {
      const adminUserId = ctx.user?.id ?? null;
      await checkAiRateLimit(`admin:${adminUserId ?? "unknown"}`);

      const db = getDb();
      const [tripPlan] = await db
        .select()
        .from(schema.tripPlans)
        .where(eq(schema.tripPlans.id, input.tripPlanId))
        .limit(1);

      if (!tripPlan) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Trip plan not found.",
        });
      }

      const [lead] = await db
        .select()
        .from(schema.leads)
        .where(eq(schema.leads.id, tripPlan.leadId))
        .limit(1);

      if (!lead) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Linked customer enquiry not found.",
        });
      }

      const [draft] = await db
        .select()
        .from(schema.tripPlanAiDrafts)
        .where(
          and(
            eq(schema.tripPlanAiDrafts.tripPlanId, tripPlan.id),
            eq(schema.tripPlanAiDrafts.status, "pending_review"),
          ),
        )
        .limit(1);

      if (!draft) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "No active AI draft found. Generate a full draft first.",
        });
      }

      const days = draft.draftPayload.days;
      const dayIdx = days.findIndex((d) => d.dayNumber === input.dayNumber);
      if (dayIdx === -1) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `Day ${input.dayNumber} does not exist in the current draft.`,
        });
      }

      const { model, day } = await regenerateAiItineraryDay({
        lead,
        internalNotes: tripPlan.internalNotes,
        expectedDays: draft.draftPayload.totalDays,
        dayNumber: input.dayNumber,
        previousDay: dayIdx > 0 ? (days[dayIdx - 1] ?? null) : null,
        currentDay: days[dayIdx]!,
        nextDay:
          dayIdx < days.length - 1 ? (days[dayIdx + 1] ?? null) : null,
        additionalInstructions: input.additionalInstructions,
      });

      return { model, proposedDay: day };
    }),

  updateAiDraft: localToursAdminQuery
    .input(updateAiDraftInputSchema)
    .mutation(async ({ input }) => {
      const db = getDb();
      const [existing] = await db
        .select()
        .from(schema.tripPlanAiDrafts)
        .where(
          and(
            eq(schema.tripPlanAiDrafts.tripPlanId, input.tripPlanId),
            eq(schema.tripPlanAiDrafts.status, "pending_review"),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "No active AI draft found to update.",
        });
      }

      const [updated] = await db
        .update(schema.tripPlanAiDrafts)
        .set({ draftPayload: input.draftPayload })
        .where(eq(schema.tripPlanAiDrafts.id, existing.id))
        .returning();

      return updated!;
    }),

  discardAiDraft: localToursAdminQuery
    .input(z.object({ tripPlanId: z.number().int().positive() }))
    .mutation(async ({ input }) => {
      const db = getDb();
      await db
        .delete(schema.tripPlanAiDrafts)
        .where(eq(schema.tripPlanAiDrafts.tripPlanId, input.tripPlanId));
      return { success: true };
    }),

  applyAiDraft: localToursAdminQuery
    .input(applyAiDraftInputSchema)
    .mutation(async ({ ctx, input }) => {
      const db = getDb();
      const adminUserId = ctx.user?.id ?? null;

      return db.transaction(async (tx) => {
        const [tripPlan] = await tx
          .select()
          .from(schema.tripPlans)
          .where(eq(schema.tripPlans.id, input.tripPlanId))
          .limit(1);

        if (!tripPlan) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Trip plan not found.",
          });
        }

        const [draft] = await tx
          .select()
          .from(schema.tripPlanAiDrafts)
          .where(
            and(
              eq(schema.tripPlanAiDrafts.tripPlanId, tripPlan.id),
              eq(schema.tripPlanAiDrafts.status, "pending_review"),
            ),
          )
          .limit(1);

        if (!draft) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "No pending AI draft found to apply.",
          });
        }

        const existingDays = await tx
          .select({ id: schema.itineraryDays.id })
          .from(schema.itineraryDays)
          .where(eq(schema.itineraryDays.tripPlanId, tripPlan.id));

        if (existingDays.length > 0 && !input.replaceExisting) {
          throw new TRPCError({
            code: "CONFLICT",
            message:
              "This itinerary already contains days. Please confirm replacing the existing itinerary before applying the AI draft.",
          });
        }

        if (existingDays.length > 0) {
          await tx
            .delete(schema.itineraryDays)
            .where(eq(schema.itineraryDays.tripPlanId, tripPlan.id));
        }

        for (const draftDay of draft.draftPayload.days) {
          const dayNotes = [
            draftDay.estimatedTravelDuration
              ? `Est. travel: ${draftDay.estimatedTravelDuration}`
              : null,
            draftDay.practicalNotes,
          ]
            .filter(Boolean)
            .join(" | ");

          const [insertedDay] = await tx
            .insert(schema.itineraryDays)
            .values({
              tripPlanId: tripPlan.id,
              dayNumber: draftDay.dayNumber,
              date: draftDay.suggestedDate ?? null,
              title: draftDay.title,
              summary: draftDay.summary,
              notes: dayNotes || null,
              source: "ai_generated",
            })
            .returning({ id: schema.itineraryDays.id });

          if (draftDay.activities.length > 0) {
            await tx.insert(schema.itineraryItems).values(
              draftDay.activities.map((act, idx) => ({
                itineraryDayId: insertedDay!.id,
                category: act.category,
                title: act.title,
                description: act.description,
                location: act.location ?? null,
                startTime: act.startTime ?? null,
                endTime: act.endTime ?? null,
                estimatedCost: act.estimatedCost ?? null,
                currency: tripPlan.currency,
                displayOrder: idx,
                notes: act.notes ?? null,
                details: act.duration
                  ? ({
                      kind: "activity",
                      estimatedDuration: act.duration,
                    } as const)
                  : null,
                source: "ai_generated",
              })),
            );
          }
        }

        await tx
          .delete(schema.tripPlanAiDrafts)
          .where(eq(schema.tripPlanAiDrafts.id, draft.id));

        await tx
          .update(schema.tripPlans)
          .set({
            title: input.updateTitle
              ? draft.draftPayload.suggestedTitle
              : tripPlan.title,
            updatedBy: adminUserId,
          })
          .where(eq(schema.tripPlans.id, tripPlan.id));

        return loadTripPlanWorkspace(tx, tripPlan.id);
      });
    }),

  listByLeadIds: localToursAdminQuery
    .input(
      z.object({
        leadIds: z.array(z.number().int().positive()).max(500),
      }),
    )
    .query(async ({ input }) => {
      if (input.leadIds.length === 0) {
        return {} as Record<number, { id: number; status: string; title: string }>;
      }
      const db = getDb();
      const rows = await db
        .select({
          id: schema.tripPlans.id,
          leadId: schema.tripPlans.leadId,
          status: schema.tripPlans.status,
          title: schema.tripPlans.title,
        })
        .from(schema.tripPlans)
        .where(inArray(schema.tripPlans.leadId, input.leadIds));

      const map: Record<number, { id: number; status: string; title: string }> = {};
      for (const row of rows) {
        map[row.leadId] = {
          id: row.id,
          status: row.status,
          title: row.title,
        };
      }
      return map;
    }),
});
