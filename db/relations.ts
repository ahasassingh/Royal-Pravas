import { relations } from "drizzle-orm";
import {
  packages,
  bookings,
  localTourPackages,
  localTourVehicles,
  localTourVehiclePricing,
  localTourSeasonalPricing,
  localTourItineraryDays,
  localTourItineraryItems,
  localTourHotels,
  localTourPackageHotels,
  localTourAddons,
  localTourEnquiries,
  localTourBookings,
  localTourPayments,
  localTourAttractions,
  localTourPackageAttractions,
  leads,
  users,
  tripPlans,
  itineraryDays,
  itineraryItems,
  tripCostItems,
  tripPlanAiDrafts,
} from "./schema.js";

export const packagesRelations = relations(packages, ({ many }) => ({
  bookings: many(bookings),
}));

export const bookingsRelations = relations(bookings, ({ one }) => ({
  package: one(packages, {
    fields: [bookings.packageId],
    references: [packages.id],
  }),
}));

export const localTourPackagesRelations = relations(
  localTourPackages,
  ({ many }) => ({
    vehiclePricing: many(localTourVehiclePricing),
    seasonalPricing: many(localTourSeasonalPricing),
    itineraryDays: many(localTourItineraryDays),
    packageHotels: many(localTourPackageHotels),
    addons: many(localTourAddons),
    enquiries: many(localTourEnquiries),
    bookings: many(localTourBookings),
    packageAttractions: many(localTourPackageAttractions),
  }),
);

export const localTourVehiclesRelations = relations(
  localTourVehicles,
  ({ many }) => ({
    vehiclePricing: many(localTourVehiclePricing),
    seasonalPricing: many(localTourSeasonalPricing),
    enquiries: many(localTourEnquiries),
    bookings: many(localTourBookings),
    packageAttractions: many(localTourPackageAttractions),
  }),
);

export const localTourVehiclePricingRelations = relations(
  localTourVehiclePricing,
  ({ one }) => ({
    package: one(localTourPackages, {
      fields: [localTourVehiclePricing.packageId],
      references: [localTourPackages.id],
    }),
    vehicle: one(localTourVehicles, {
      fields: [localTourVehiclePricing.vehicleId],
      references: [localTourVehicles.id],
    }),
  }),
);

export const localTourSeasonalPricingRelations = relations(
  localTourSeasonalPricing,
  ({ one }) => ({
    package: one(localTourPackages, {
      fields: [localTourSeasonalPricing.packageId],
      references: [localTourPackages.id],
    }),
    vehicle: one(localTourVehicles, {
      fields: [localTourSeasonalPricing.vehicleId],
      references: [localTourVehicles.id],
    }),
  }),
);

export const localTourItineraryDaysRelations = relations(
  localTourItineraryDays,
  ({ one, many }) => ({
    package: one(localTourPackages, {
      fields: [localTourItineraryDays.packageId],
      references: [localTourPackages.id],
    }),
    items: many(localTourItineraryItems),
    packageHotels: many(localTourPackageHotels),
  }),
);

export const localTourItineraryItemsRelations = relations(
  localTourItineraryItems,
  ({ one }) => ({
    itineraryDay: one(localTourItineraryDays, {
      fields: [localTourItineraryItems.itineraryDayId],
      references: [localTourItineraryDays.id],
    }),
  }),
);

export const localTourHotelsRelations = relations(
  localTourHotels,
  ({ many }) => ({
    packageHotels: many(localTourPackageHotels),
  }),
);

export const localTourPackageHotelsRelations = relations(
  localTourPackageHotels,
  ({ one }) => ({
    package: one(localTourPackages, {
      fields: [localTourPackageHotels.packageId],
      references: [localTourPackages.id],
    }),
    hotel: one(localTourHotels, {
      fields: [localTourPackageHotels.hotelId],
      references: [localTourHotels.id],
    }),
    itineraryDay: one(localTourItineraryDays, {
      fields: [localTourPackageHotels.itineraryDayId],
      references: [localTourItineraryDays.id],
    }),
  }),
);

export const localTourAddonsRelations = relations(
  localTourAddons,
  ({ one }) => ({
    package: one(localTourPackages, {
      fields: [localTourAddons.packageId],
      references: [localTourPackages.id],
    }),
  }),
);

export const localTourEnquiriesRelations = relations(
  localTourEnquiries,
  ({ one }) => ({
    package: one(localTourPackages, {
      fields: [localTourEnquiries.packageId],
      references: [localTourPackages.id],
    }),
    selectedVehicle: one(localTourVehicles, {
      fields: [localTourEnquiries.selectedVehicleId],
      references: [localTourVehicles.id],
    }),
    booking: one(localTourBookings, {
      fields: [localTourEnquiries.id],
      references: [localTourBookings.enquiryId],
    }),
  }),
);

export const localTourBookingsRelations = relations(
  localTourBookings,
  ({ one, many }) => ({
    enquiry: one(localTourEnquiries, {
      fields: [localTourBookings.enquiryId],
      references: [localTourEnquiries.id],
    }),
    package: one(localTourPackages, {
      fields: [localTourBookings.packageId],
      references: [localTourPackages.id],
    }),
    selectedVehicle: one(localTourVehicles, {
      fields: [localTourBookings.selectedVehicleId],
      references: [localTourVehicles.id],
    }),
    payments: many(localTourPayments),
  }),
);

export const localTourPaymentsRelations = relations(
  localTourPayments,
  ({ one }) => ({
    booking: one(localTourBookings, {
      fields: [localTourPayments.bookingId],
      references: [localTourBookings.id],
    }),
  }),
);

export const leadsTripPlansRelations = relations(leads, ({ one }) => ({
  tripPlan: one(tripPlans, {
    fields: [leads.id],
    references: [tripPlans.leadId],
  }),
}));

export const tripPlansRelations = relations(tripPlans, ({ one, many }) => ({
  lead: one(leads, {
    fields: [tripPlans.leadId],
    references: [leads.id],
  }),
  createdByUser: one(users, {
    fields: [tripPlans.createdBy],
    references: [users.id],
    relationName: "tripPlanCreatedBy",
  }),
  updatedByUser: one(users, {
    fields: [tripPlans.updatedBy],
    references: [users.id],
    relationName: "tripPlanUpdatedBy",
  }),
  itineraryDays: many(itineraryDays),
  costItems: many(tripCostItems),
  aiDraft: one(tripPlanAiDrafts, {
    fields: [tripPlans.id],
    references: [tripPlanAiDrafts.tripPlanId],
  }),
}));

export const tripPlanAiDraftsRelations = relations(
  tripPlanAiDrafts,
  ({ one }) => ({
    tripPlan: one(tripPlans, {
      fields: [tripPlanAiDrafts.tripPlanId],
      references: [tripPlans.id],
    }),
    generatedByUser: one(users, {
      fields: [tripPlanAiDrafts.generatedBy],
      references: [users.id],
    }),
  }),
);

export const itineraryDaysRelations = relations(
  itineraryDays,
  ({ one, many }) => ({
    tripPlan: one(tripPlans, {
      fields: [itineraryDays.tripPlanId],
      references: [tripPlans.id],
    }),
    items: many(itineraryItems),
  }),
);

export const itineraryItemsRelations = relations(
  itineraryItems,
  ({ one }) => ({
    itineraryDay: one(itineraryDays, {
      fields: [itineraryItems.itineraryDayId],
      references: [itineraryDays.id],
    }),
  }),
);

export const tripCostItemsRelations = relations(tripCostItems, ({ one }) => ({
  tripPlan: one(tripPlans, {
    fields: [tripCostItems.tripPlanId],
    references: [tripPlans.id],
  }),
}));

export const localTourAttractionsRelations = relations(
  localTourAttractions,
  ({ many }) => ({
    packageAttractions: many(localTourPackageAttractions),
  }),
);

export const localTourPackageAttractionsRelations = relations(
  localTourPackageAttractions,
  ({ one }) => ({
    package: one(localTourPackages, {
      fields: [localTourPackageAttractions.packageId],
      references: [localTourPackages.id],
    }),
    attraction: one(localTourAttractions, {
      fields: [localTourPackageAttractions.attractionId],
      references: [localTourAttractions.id],
    }),
  }),
);
