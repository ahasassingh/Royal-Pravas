import { relations } from "drizzle-orm";
import { packages, bookings } from "./schema";

export const packagesRelations = relations(packages, ({ many }) => ({
  bookings: many(bookings),
}));

export const bookingsRelations = relations(bookings, ({ one }) => ({
  package: one(packages, {
    fields: [bookings.packageId],
    references: [packages.id],
  }),
}));
