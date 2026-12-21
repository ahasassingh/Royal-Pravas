import { sql } from "drizzle-orm";
import {
  pgTable,
  pgEnum,
  serial,
  varchar,
  text,
  timestamp,
  integer,
  decimal,
  numeric,
  jsonb,
  boolean,
  bigint,
  date,
  index,
  unique,
  check,
  foreignKey,
  customType,
} from "drizzle-orm/pg-core";
import type {
  LocalTourAttractionSnapshotItem,
  LocalTourFeasibilitySnapshot,
  LocalTourPlanningPolicy,
} from "../contracts/local-tour-customizer.js";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

export const roleEnum = pgEnum("role", ["user", "admin"]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  unionId: varchar("unionId", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }),
  email: varchar("email", { length: 320 }),
  avatar: text("avatar"),
  role: roleEnum("role").default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt")
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date()),
  lastSignInAt: timestamp("lastSignInAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export interface SubAdminPermissions {
  managePackages?: boolean;
  manageBookings?: boolean;
  manageLeads?: boolean;
  manageLocalTours?: boolean;
}

export const subAdmins = pgTable("sub_admins", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  permissions: jsonb("permissions").$type<SubAdminPermissions>().notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type SubAdmin = typeof subAdmins.$inferSelect;
export type InsertSubAdmin = typeof subAdmins.$inferInsert;

// Fixed departure packages
export const packages = pgTable("packages", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  destination: varchar("destination", { length: 255 }).notNull(),
  duration: varchar("duration", { length: 100 }).notNull(),
  departureDate: date("departure_date").notNull(),
  returnDate: date("return_date").notNull(),
  price: decimal("price", { precision: 12, scale: 2 }).notNull(),
  confirmationFee: decimal("confirmation_fee", { precision: 12, scale: 2 }).notNull(),
  availableSeats: integer("available_seats").notNull().default(20),
  totalSeats: integer("total_seats").notNull().default(20),
  heroImage: varchar("hero_image", { length: 500 }),
  itinerary: jsonb("itinerary").$type<Record<string, unknown>[]>(),
  hotelDetails: jsonb("hotel_details").$type<Record<string, unknown>[]>(),
  inclusions: jsonb("inclusions").$type<string[]>(),
  exclusions: jsonb("exclusions").$type<string[]>(),
  description: text("description"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Package = typeof packages.$inferSelect;
export type InsertPackage = typeof packages.$inferInsert;

// AI trip planner leads & comprehensive Trip Planning Enquiries
export const leads = pgTable("leads", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  countryCode: varchar("country_code", { length: 10 }).default("+91"),
  phone: varchar("phone", { length: 30 }).notNull(),
  email: varchar("email", { length: 255 }).notNull(),
  destination: varchar("destination", { length: 255 }).notNull(),
  destinations: jsonb("destinations").$type<string[]>(),
  openToSuggestions: boolean("open_to_suggestions").notNull().default(false),
  departureCity: varchar("departure_city", { length: 255 }),
  travelDates: varchar("travel_dates", { length: 255 }),
  departureDate: date("departure_date"),
  returnDate: date("return_date"),
  flexibleDates: boolean("flexible_dates").notNull().default(false),
  tripDuration: varchar("trip_duration", { length: 80 }),
  adults: integer("adults").notNull().default(1),
  children: integer("children").notNull().default(0),
  childrenAges: jsonb("children_ages").$type<string[]>(),
  seniorCitizens: integer("senior_citizens").notNull().default(0),
  budget: varchar("budget", { length: 100 }),
  budgetType: varchar("budget_type", { length: 40 }),
  travelStyle: varchar("travel_style", { length: 50 }),
  tripPurpose: varchar("trip_purpose", { length: 50 }),
  tripType: varchar("trip_type", { length: 80 }),
  customTripType: varchar("custom_trip_type", { length: 255 }),
  transportationPreferences: jsonb("transportation_preferences").$type<string[]>(),
  accommodationPreference: varchar("accommodation_preference", { length: 120 }),
  roomsRequired: integer("rooms_required"),
  travelExperiences: jsonb("travel_experiences").$type<string[]>(),
  mustVisitPlaces: text("must_visit_places"),
  dietaryPreference: varchar("dietary_preference", { length: 80 }),
  specialOccasion: varchar("special_occasion", { length: 80 }),
  specialOccasionDetails: text("special_occasion_details"),
  accessibilityRequirements: text("accessibility_requirements"),
  specialRequirements: text("special_requirements"),
  generatedItinerary: jsonb("generated_itinerary"),
  estimatedBudget: varchar("estimated_budget", { length: 100 }),
  enquirySource: varchar("enquiry_source", { length: 50 })
    .notNull()
    .default("ai_planner"),
  idempotencyKey: varchar("idempotency_key", { length: 128 }).unique(
    "uq_leads_idempotency_key",
  ),
  status: varchar("status", { length: 50 }).notNull().default("new"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Lead = typeof leads.$inferSelect;
export type InsertLead = typeof leads.$inferInsert;

// Package bookings
export const bookings = pgTable("bookings", {
  id: serial("id").primaryKey(),
  packageId: bigint("package_id", { mode: "number" }).notNull(),
  name: varchar("name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 20 }).notNull(),
  email: varchar("email", { length: 255 }).notNull(),
  travelers: integer("travelers").notNull().default(1),
  paymentStatus: varchar("payment_status", { length: 50 }).notNull().default("pending"),
  razorpayOrderId: varchar("razorpay_order_id", { length: 255 }),
  razorpayPaymentId: varchar("razorpay_payment_id", { length: 255 }),
  amountPaid: decimal("amount_paid", { precision: 12, scale: 2 }).notNull().default("0"),
  bookingStatus: varchar("booking_status", { length: 50 }).notNull().default("pending"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type Booking = typeof bookings.$inferSelect;
export type InsertBooking = typeof bookings.$inferInsert;

// ============================================================================
// Local Tours Schema (Phase 1)
// ============================================================================

export interface LocalTourGalleryImage {
  url: string;
  alt?: string;
  caption?: string;
}

export interface LocalTourHotelContactInfo {
  phone?: string;
  email?: string;
  website?: string;
  contactPerson?: string;
}

export interface LocalTourItinerarySnapshotItem {
  title: string;
  description?: string | null;
  location?: string | null;
  arrivalTime?: string | null;
  departureTime?: string | null;
  activityType: string;
  displayOrder: number;
}

export interface LocalTourHotelSnapshot {
  hotelId: number;
  hotelName: string;
  location: string;
  address?: string | null;
  hotelCategory?: string | null;
  itineraryDayId?: number | null;
  dayNumber?: number | null;
  roomInformation?: string | null;
  checkInTime?: string | null;
  checkOutTime?: string | null;
  notes?: string | null;
  displayOrder: number;
}

export interface LocalTourItinerarySnapshotDay {
  dayNumber: number;
  title: string;
  description?: string | null;
  items: LocalTourItinerarySnapshotItem[];
  hotels?: LocalTourHotelSnapshot[];
}

export interface LocalTourItinerarySnapshot {
  days: LocalTourItinerarySnapshotDay[];
  hotels: LocalTourHotelSnapshot[];
}

export interface LocalTourAddonSnapshot {
  addonId: number;
  name: string;
  pricingType: "fixed" | "per_person";
  unitPricePaise: number;
  quantity: number;
  totalPaise: number;
}

export interface LocalTourPricingSnapshot {
  packageId: number;
  packageTitle: string;
  packageSlug?: string;
  vehicleId: number;
  vehicleName: string;
  vehicleCategory?: string;
  travelDate?: string | null;
  returnDate?: string | null;
  tripDays?: number;
  adults?: number;
  children?: number;
  passengerCount?: number;
  pickupLocation?: string | null;
  basePricePaise: number;
  overridePricePaise?: number | null;
  includedKm: number;
  extraKmRatePaise: number;
  driverAllowancePaise: number;
  additionalChargesPaise: number;
  seasonalAdjustmentPaise?: number;
  surchargePaise?: number;
  discountPaise?: number;
  appliedPricingRuleIds?: number[];
  multiDayPolicy?: string;
  pricingNotes?: string | null;
  addons?: LocalTourAddonSnapshot[];
  addonsTotalPaise?: number;
  totalQuotedPaise: number;
  indicativeTotalPaise?: number;
  acceptedFinalPricePaise?: number;
  quoteAdjustmentDeltaPaise?: number;
  quoteAdjustmentReason?: string | null;
  quoteCreatedAt?: string | null;
  quoteAcceptanceStatus?: "pending" | "accepted" | "rejected";
  quoteAcceptedAt?: string | null;
  quoteAcceptanceMethod?: "whatsapp" | "phone" | "email" | "in_person" | null;
  quoteAcceptanceRecordedBy?: string | null;
  currency?: string;
  capturedAt: string;
}

export type LocalTourPaymentMetadata = Record<string, unknown>;

export const localTourPricingRuleTypeEnum = pgEnum(
  "local_tour_pricing_rule_type",
  ["seasonal_override", "surcharge", "discount"],
);

export const localTourPricingAdjustmentModeEnum = pgEnum(
  "local_tour_pricing_adjustment_mode",
  ["fixed_paise", "percentage_bps"],
);

export const localTourAddonPricingTypeEnum = pgEnum(
  "local_tour_addon_pricing_type",
  ["fixed", "per_person"],
);

export const localTourEnquiryStatusEnum = pgEnum("local_tour_enquiry_status", [
  "new",
  "contacted",
  "quoted",
  "converted",
  "closed",
]);

export const localTourQuoteAcceptanceStatusEnum = pgEnum(
  "local_tour_quote_acceptance_status",
  ["pending", "accepted", "rejected"],
);

export const localTourQuoteAcceptanceMethodEnum = pgEnum(
  "local_tour_quote_acceptance_method",
  ["whatsapp", "phone", "email", "in_person"],
);

export const localTourBookingStatusEnum = pgEnum("local_tour_booking_status", [
  "pending",
  "confirmed",
  "cancelled",
  "completed",
]);

export const localTourPaymentStatusEnum = pgEnum("local_tour_payment_status", [
  "unpaid",
  "pending",
  "authorized",
  "paid",
  "failed",
  "refunded",
]);

// A. Local tour packages
export const localTourPackages = pgTable(
  "local_tour_packages",
  {
    id: serial("id").primaryKey(),
    title: varchar("title", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }).notNull().unique(),
    departureCity: varchar("departure_city", { length: 120 })
      .notNull()
      .default("Pune"),
    destination: varchar("destination", { length: 255 }).notNull(),
    destinationKey: varchar("destination_key", { length: 120 }),
    shortDescription: varchar("short_description", { length: 500 }),
    description: text("description"),
    durationDays: integer("duration_days").notNull(),
    durationNights: integer("duration_nights").notNull().default(0),
    totalDistanceKm: integer("total_distance_km"),
    heroImage: varchar("hero_image", { length: 500 }),
    galleryImages: jsonb("gallery_images")
      .$type<LocalTourGalleryImage[]>()
      .notNull()
      .default([]),
    inclusions: jsonb("inclusions").$type<string[]>().notNull().default([]),
    exclusions: jsonb("exclusions").$type<string[]>().notNull().default([]),
    importantInformation: text("important_information"),
    cancellationPolicy: text("cancellation_policy"),
    isCustomizable: boolean("is_customizable").notNull().default(false),
    maxDurationDays: integer("max_duration_days").notNull().default(5),
    planningPolicy: jsonb("planning_policy").$type<LocalTourPlanningPolicy>(),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("idx_local_tour_packages_departure_city").on(table.departureCity),
    index("idx_local_tour_packages_is_active").on(table.isActive),
    index("idx_local_tour_packages_city_active").on(
      table.departureCity,
      table.isActive,
    ),
    check(
      "chk_local_tour_packages_duration_days",
      sql`${table.durationDays} > 0`,
    ),
    check(
      "chk_local_tour_packages_duration_nights",
      sql`${table.durationNights} >= 0`,
    ),
    check(
      "chk_local_tour_packages_total_distance_km",
      sql`${table.totalDistanceKm} IS NULL OR ${table.totalDistanceKm} >= 0`,
    ),
  ],
);

export type LocalTourPackage = typeof localTourPackages.$inferSelect;
export type InsertLocalTourPackage = typeof localTourPackages.$inferInsert;

// B. Reusable local tour vehicles
export const localTourVehicles = pgTable(
  "local_tour_vehicles",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    category: varchar("category", { length: 100 }).notNull(),
    description: text("description"),
    image: varchar("image", { length: 500 }),
    passengerCapacity: integer("passenger_capacity").notNull(),
    luggageCapacity: integer("luggage_capacity").notNull().default(0),
    vehicleFeatures: jsonb("vehicle_features")
      .$type<string[]>()
      .notNull()
      .default([]),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("idx_local_tour_vehicles_is_active").on(table.isActive),
    index("idx_local_tour_vehicles_category").on(table.category),
    check(
      "chk_local_tour_vehicles_passenger_capacity",
      sql`${table.passengerCapacity} > 0`,
    ),
    check(
      "chk_local_tour_vehicles_luggage_capacity",
      sql`${table.luggageCapacity} >= 0`,
    ),
  ],
);

export type LocalTourVehicle = typeof localTourVehicles.$inferSelect;
export type InsertLocalTourVehicle = typeof localTourVehicles.$inferInsert;

// C. Package-specific vehicle pricing (integer paise)
export const localTourVehiclePricing = pgTable(
  "local_tour_vehicle_pricing",
  {
    id: serial("id").primaryKey(),
    packageId: integer("package_id")
      .notNull()
      .references(() => localTourPackages.id, { onDelete: "cascade" }),
    vehicleId: integer("vehicle_id")
      .notNull()
      .references(() => localTourVehicles.id, { onDelete: "restrict" }),
    basePricePaise: integer("base_price_paise").notNull(),
    includedKm: integer("included_km").notNull().default(0),
    extraKmRatePaise: integer("extra_km_rate_paise").notNull().default(0),
    driverAllowancePaise: integer("driver_allowance_paise")
      .notNull()
      .default(0),
    additionalChargesPaise: integer("additional_charges_paise")
      .notNull()
      .default(0),
    pricingModel: varchar("pricing_model", { length: 30 })
      .notNull()
      .default("fixed_package"),
    fixedDurationRates: jsonb("fixed_duration_rates").$type<
      Record<string, number>
    >(),
    overnightVehicleChargePaise: integer("overnight_vehicle_charge_paise")
      .notNull()
      .default(0),
    driverOvernightAllowancePaise: integer("driver_overnight_allowance_paise")
      .notNull()
      .default(0),
    minimumChargePaise: integer("minimum_charge_paise").notNull().default(0),
    parkingChargesPaise: integer("parking_charges_paise").notNull().default(0),
    tollChargesPaise: integer("toll_charges_paise").notNull().default(0),
    includedChargeLabels: jsonb("included_charge_labels")
      .$type<string[]>()
      .notNull()
      .default([]),
    excludedChargeLabels: jsonb("excluded_charge_labels")
      .$type<string[]>()
      .notNull()
      .default([]),
    seasonalPricingApplicable: boolean("seasonal_pricing_applicable")
      .notNull()
      .default(true),
    pricingNotes: text("pricing_notes"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique("uq_local_tour_vehicle_pricing_package_vehicle").on(
      table.packageId,
      table.vehicleId,
    ),
    index("idx_local_tour_vehicle_pricing_package_id").on(table.packageId),
    index("idx_local_tour_vehicle_pricing_vehicle_id").on(table.vehicleId),
    index("idx_local_tour_vehicle_pricing_package_active").on(
      table.packageId,
      table.isActive,
    ),
    check(
      "chk_local_tour_vehicle_pricing_base_price_paise",
      sql`${table.basePricePaise} >= 0`,
    ),
    check(
      "chk_local_tour_vehicle_pricing_included_km",
      sql`${table.includedKm} >= 0`,
    ),
    check(
      "chk_local_tour_vehicle_pricing_extra_km_rate_paise",
      sql`${table.extraKmRatePaise} >= 0`,
    ),
    check(
      "chk_local_tour_vehicle_pricing_driver_allowance_paise",
      sql`${table.driverAllowancePaise} >= 0`,
    ),
    check(
      "chk_local_tour_vehicle_pricing_additional_charges_paise",
      sql`${table.additionalChargesPaise} >= 0`,
    ),
  ],
);

export type LocalTourVehiclePricing =
  typeof localTourVehiclePricing.$inferSelect;
export type InsertLocalTourVehiclePricing =
  typeof localTourVehiclePricing.$inferInsert;

// C2. Date-based seasonal pricing & discount rules (integer paise / basis points)
export const localTourSeasonalPricing = pgTable(
  "local_tour_seasonal_pricing",
  {
    id: serial("id").primaryKey(),
    packageId: integer("package_id")
      .notNull()
      .references(() => localTourPackages.id, { onDelete: "cascade" }),
    vehicleId: integer("vehicle_id").references(() => localTourVehicles.id, {
      onDelete: "restrict",
    }),
    name: varchar("name", { length: 150 }).notNull(),
    ruleType: localTourPricingRuleTypeEnum("rule_type").notNull(),
    adjustmentMode: localTourPricingAdjustmentModeEnum("adjustment_mode")
      .notNull(),
    amountPaise: integer("amount_paise"),
    percentageBps: integer("percentage_bps"),
    startDate: date("start_date").notNull(),
    endDate: date("end_date").notNull(),
    priority: integer("priority").notNull().default(0),
    isActive: boolean("is_active").notNull().default(true),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    foreignKey({
      name: "fk_local_tour_seasonal_pricing_package_vehicle",
      columns: [table.packageId, table.vehicleId],
      foreignColumns: [
        localTourVehiclePricing.packageId,
        localTourVehiclePricing.vehicleId,
      ],
    }).onDelete("cascade"),
    index("idx_local_tour_seasonal_pricing_pkg_dates").on(
      table.packageId,
      table.isActive,
      table.startDate,
      table.endDate,
    ),
    index("idx_local_tour_seasonal_pricing_vehicle_id").on(table.vehicleId),
    index("idx_local_tour_seasonal_pricing_pkg_priority").on(
      table.packageId,
      table.priority,
    ),
    check(
      "chk_local_tour_seasonal_pricing_date_range",
      sql`${table.endDate} >= ${table.startDate}`,
    ),
    check(
      "chk_local_tour_seasonal_pricing_amount_paise",
      sql`${table.amountPaise} IS NULL OR ${table.amountPaise} >= 0`,
    ),
    check(
      "chk_local_tour_seasonal_pricing_percentage_bps",
      sql`${table.percentageBps} IS NULL OR ${table.percentageBps} >= 0`,
    ),
    check(
      "chk_local_tour_seasonal_pricing_value_present",
      sql`(${table.adjustmentMode} = 'fixed_paise' AND ${table.amountPaise} IS NOT NULL) OR (${table.adjustmentMode} = 'percentage_bps' AND ${table.percentageBps} IS NOT NULL)`,
    ),
  ],
);

export type LocalTourSeasonalPricing =
  typeof localTourSeasonalPricing.$inferSelect;
export type InsertLocalTourSeasonalPricing =
  typeof localTourSeasonalPricing.$inferInsert;

// D. Package itinerary days
export const localTourItineraryDays = pgTable(
  "local_tour_itinerary_days",
  {
    id: serial("id").primaryKey(),
    packageId: integer("package_id")
      .notNull()
      .references(() => localTourPackages.id, { onDelete: "cascade" }),
    dayNumber: integer("day_number").notNull(),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique("uq_local_tour_itinerary_days_package_day").on(
      table.packageId,
      table.dayNumber,
    ),
    unique("uq_local_tour_itinerary_days_package_id_id").on(
      table.packageId,
      table.id,
    ),
    index("idx_local_tour_itinerary_days_package_order").on(
      table.packageId,
      table.dayNumber,
    ),
    check(
      "chk_local_tour_itinerary_days_day_number",
      sql`${table.dayNumber} > 0`,
    ),
  ],
);

export type LocalTourItineraryDay = typeof localTourItineraryDays.$inferSelect;
export type InsertLocalTourItineraryDay =
  typeof localTourItineraryDays.$inferInsert;

// E. Itinerary items / stops within a day
export const localTourItineraryItems = pgTable(
  "local_tour_itinerary_items",
  {
    id: serial("id").primaryKey(),
    itineraryDayId: integer("itinerary_day_id")
      .notNull()
      .references(() => localTourItineraryDays.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    location: varchar("location", { length: 255 }),
    arrivalTime: varchar("arrival_time", { length: 50 }),
    departureTime: varchar("departure_time", { length: 50 }),
    activityType: varchar("activity_type", { length: 50 })
      .notNull()
      .default("sightseeing"),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("idx_local_tour_itinerary_items_day_order").on(
      table.itineraryDayId,
      table.displayOrder,
    ),
    check(
      "chk_local_tour_itinerary_items_display_order",
      sql`${table.displayOrder} >= 0`,
    ),
  ],
);

export type LocalTourItineraryItem =
  typeof localTourItineraryItems.$inferSelect;
export type InsertLocalTourItineraryItem =
  typeof localTourItineraryItems.$inferInsert;

// F. Reusable hotels (manual availability confirmation)
export const localTourHotels = pgTable(
  "local_tour_hotels",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 255 }).notNull(),
    location: varchar("location", { length: 255 }).notNull(),
    address: text("address"),
    description: text("description"),
    image: varchar("image", { length: 500 }),
    hotelCategory: varchar("hotel_category", { length: 100 }),
    contactInformation: jsonb(
      "contact_information",
    ).$type<LocalTourHotelContactInfo>(),
    amenities: jsonb("amenities").$type<string[]>().notNull().default([]),
    isActive: boolean("is_active").notNull().default(true),
    latitude: numeric("latitude", { precision: 9, scale: 6 }),
    longitude: numeric("longitude", { precision: 9, scale: 6 }),
    coordinateSource: varchar("coordinate_source", { length: 30 })
      .notNull()
      .default("unknown"),
    coordinateVerificationStatus: varchar("coordinate_verification_status", {
      length: 30,
    })
      .notNull()
      .default("unverified"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("idx_local_tour_hotels_is_active").on(table.isActive),
    index("idx_local_tour_hotels_location").on(table.location),
  ],
);

export type LocalTourHotel = typeof localTourHotels.$inferSelect;
export type InsertLocalTourHotel = typeof localTourHotels.$inferInsert;

// G. Package-to-hotel associations (optionally tied to a specific itinerary day)
export const localTourPackageHotels = pgTable(
  "local_tour_package_hotels",
  {
    id: serial("id").primaryKey(),
    packageId: integer("package_id")
      .notNull()
      .references(() => localTourPackages.id, { onDelete: "cascade" }),
    hotelId: integer("hotel_id")
      .notNull()
      .references(() => localTourHotels.id, { onDelete: "restrict" }),
    itineraryDayId: integer("itinerary_day_id"),
    checkInTime: varchar("check_in_time", { length: 50 }),
    checkOutTime: varchar("check_out_time", { length: 50 }),
    roomInformation: varchar("room_information", { length: 255 }),
    roomCategory: varchar("room_category", { length: 100 }),
    perRoomPerNightPaise: integer("per_room_per_night_paise"),
    maxOccupancyPerRoom: integer("max_occupancy_per_room").notNull().default(2),
    extraBedChargePaise: integer("extra_bed_charge_paise"),
    mealPlan: varchar("meal_plan", { length: 40 }),
    mealPlanChargePerPersonPaise: integer("meal_plan_charge_per_person_paise"),
    pricingAvailabilityStatus: varchar("pricing_availability_status", {
      length: 30,
    })
      .notNull()
      .default("pending_quotation"),
    notes: text("notes"),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    foreignKey({
      name: "fk_local_tour_package_hotels_package_day",
      columns: [table.packageId, table.itineraryDayId],
      foreignColumns: [
        localTourItineraryDays.packageId,
        localTourItineraryDays.id,
      ],
    }).onDelete("restrict"),
    index("idx_local_tour_package_hotels_package_id").on(table.packageId),
    index("idx_local_tour_package_hotels_hotel_id").on(table.hotelId),
    index("idx_local_tour_package_hotels_day_id").on(table.itineraryDayId),
    index("idx_local_tour_package_hotels_package_order").on(
      table.packageId,
      table.displayOrder,
    ),
    check(
      "chk_local_tour_package_hotels_display_order",
      sql`${table.displayOrder} >= 0`,
    ),
  ],
);

export type LocalTourPackageHotel = typeof localTourPackageHotels.$inferSelect;
export type InsertLocalTourPackageHotel =
  typeof localTourPackageHotels.$inferInsert;

// H. Optional package add-ons
export const localTourAddons = pgTable(
  "local_tour_addons",
  {
    id: serial("id").primaryKey(),
    packageId: integer("package_id")
      .notNull()
      .references(() => localTourPackages.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    description: text("description"),
    pricePaise: integer("price_paise").notNull(),
    pricingType: localTourAddonPricingTypeEnum("pricing_type")
      .notNull()
      .default("fixed"),
    isOptional: boolean("is_optional").notNull().default(true),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("idx_local_tour_addons_package_id").on(table.packageId),
    index("idx_local_tour_addons_package_active").on(
      table.packageId,
      table.isActive,
    ),
    check("chk_local_tour_addons_price_paise", sql`${table.pricePaise} >= 0`),
  ],
);

export type LocalTourAddon = typeof localTourAddons.$inferSelect;
export type InsertLocalTourAddon = typeof localTourAddons.$inferInsert;

// I. Customer enquiries (separate from bookings)
export const localTourEnquiries = pgTable(
  "local_tour_enquiries",
  {
    id: serial("id").primaryKey(),
    packageId: integer("package_id")
      .notNull()
      .references(() => localTourPackages.id, { onDelete: "restrict" }),
    customerName: varchar("customer_name", { length: 255 }).notNull(),
    phone: varchar("phone", { length: 20 }).notNull(),
    email: varchar("email", { length: 255 }),
    travelDate: date("travel_date"),
    returnDate: date("return_date"),
    adults: integer("adults").notNull().default(1),
    children: integer("children").notNull().default(0),
    passengerCount: integer("passenger_count").notNull().default(1),
    pickupLocation: varchar("pickup_location", { length: 500 }),
    selectedVehicleId: integer("selected_vehicle_id"),
    indicativePricePaise: integer("indicative_price_paise"),
    quotedPricePaise: integer("quoted_price_paise"),
    vehicleAvailabilityConfirmed: boolean("vehicle_availability_confirmed")
      .notNull()
      .default(false),
    hotelAvailabilityConfirmed: boolean("hotel_availability_confirmed")
      .notNull()
      .default(false),
    availabilityConfirmedAt: timestamp("availability_confirmed_at"),
    availabilityConfirmedBy: varchar("availability_confirmed_by", {
      length: 255,
    }),
    quoteConfirmedAt: timestamp("quote_confirmed_at"),
    quoteAdjustmentReason: text("quote_adjustment_reason"),
    quoteAcceptanceStatus: localTourQuoteAcceptanceStatusEnum(
      "quote_acceptance_status",
    )
      .notNull()
      .default("pending"),
    quoteAcceptedAt: timestamp("quote_accepted_at"),
    quoteAcceptanceMethod: localTourQuoteAcceptanceMethodEnum(
      "quote_acceptance_method",
    ),
    quoteAcceptanceRecordedBy: varchar("quote_acceptance_recorded_by", {
      length: 255,
    }),
    quoteRejectionReason: text("quote_rejection_reason"),
    itinerarySnapshot: jsonb(
      "itinerary_snapshot",
    ).$type<LocalTourItinerarySnapshot>(),
    pricingSnapshot: jsonb(
      "pricing_snapshot",
    ).$type<LocalTourPricingSnapshot>(),
    dropLocation: varchar("drop_location", { length: 500 }),
    travelPace: varchar("travel_pace", { length: 30 }),
    selectedAttractionIds: jsonb("selected_attraction_ids").$type<number[]>(),
    mustVisitAttractionIds: jsonb("must_visit_attraction_ids").$type<number[]>(),
    attractionSnapshots: jsonb(
      "attraction_snapshots",
    ).$type<LocalTourAttractionSnapshotItem[]>(),
    planningPolicySnapshot: jsonb(
      "planning_policy_snapshot",
    ).$type<LocalTourPlanningPolicy>(),
    feasibilitySnapshot: jsonb(
      "feasibility_snapshot",
    ).$type<LocalTourFeasibilitySnapshot>(),
    recommendedDays: integer("recommended_days"),
    recommendedNights: integer("recommended_nights"),
    preferredHotelCategory: varchar("preferred_hotel_category", { length: 100 }),
    roomsRequested: integer("rooms_requested"),
    isCustomized: boolean("is_customized").notNull().default(false),
    accommodationArrangement: varchar("accommodation_arrangement", {
      length: 30,
    }),
    preferredHotelId: integer("preferred_hotel_id").references(
      () => localTourHotels.id,
      { onDelete: "set null" },
    ),
    extraBedsRequested: integer("extra_beds_requested"),
    acknowledgedPricingFingerprint: varchar(
      "acknowledged_pricing_fingerprint",
      { length: 64 },
    ),
    pricingCompletenessStatus: varchar("pricing_completeness_status", {
      length: 30,
    }),
    customPricingSnapshot: jsonb("custom_pricing_snapshot").$type<
      Record<string, unknown>
    >(),
    customItinerarySnapshot: jsonb("custom_itinerary_snapshot").$type<
      Record<string, unknown>
    >(),
    agencyRevisedItinerarySnapshot: jsonb(
      "agency_revised_itinerary_snapshot",
    ).$type<Record<string, unknown>>(),
    agencyRevisionNotes: text("agency_revision_notes"),
    idempotencyPayloadHash: varchar("idempotency_payload_hash", {
      length: 64,
    }),
    notificationStatus: varchar("notification_status", { length: 20 })
      .notNull()
      .default("pending"),
    notificationError: text("notification_error"),
    confirmedItineraryRevision: varchar("confirmed_itinerary_revision", {
      length: 64,
    }),
    customerDurationConfirmed: boolean("customer_duration_confirmed"),
    customerConfirmedAt: timestamp("customer_confirmed_at"),
    estimationConfidence: varchar("estimation_confidence", { length: 20 }),
    agencyVerificationRequired: boolean("agency_verification_required"),
    idempotencyKey: varchar("idempotency_key", { length: 128 }).unique(
      "uq_local_tour_enquiries_idempotency_key",
    ),
    message: text("message"),
    status: localTourEnquiryStatusEnum("status").notNull().default("new"),
    adminNotes: text("admin_notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    foreignKey({
      name: "fk_local_tour_enquiries_package_vehicle",
      columns: [table.packageId, table.selectedVehicleId],
      foreignColumns: [
        localTourVehiclePricing.packageId,
        localTourVehiclePricing.vehicleId,
      ],
    }).onDelete("restrict"),
    index("idx_local_tour_enquiries_package_id").on(table.packageId),
    index("idx_local_tour_enquiries_vehicle_id").on(table.selectedVehicleId),
    index("idx_local_tour_enquiries_status_created").on(
      table.status,
      table.createdAt,
    ),
    index("idx_local_tour_enquiries_quote_acceptance").on(
      table.quoteAcceptanceStatus,
    ),
    check(
      "chk_local_tour_enquiries_passenger_count",
      sql`${table.passengerCount} > 0`,
    ),
    check("chk_local_tour_enquiries_adults", sql`${table.adults} > 0`),
    check("chk_local_tour_enquiries_children", sql`${table.children} >= 0`),
    check(
      "chk_local_tour_enquiries_indicative_price_paise",
      sql`${table.indicativePricePaise} IS NULL OR ${table.indicativePricePaise} >= 0`,
    ),
    check(
      "chk_local_tour_enquiries_quoted_price_paise",
      sql`${table.quotedPricePaise} IS NULL OR ${table.quotedPricePaise} >= 0`,
    ),
  ],
);

export type LocalTourEnquiry = typeof localTourEnquiries.$inferSelect;
export type InsertLocalTourEnquiry = typeof localTourEnquiries.$inferInsert;

// J. Local tour bookings & booking requests (immutable itinerary/pricing snapshots)
export const localTourBookings = pgTable(
  "local_tour_bookings",
  {
    id: serial("id").primaryKey(),
    enquiryId: integer("enquiry_id")
      .references(() => localTourEnquiries.id, { onDelete: "restrict" })
      .unique("uq_local_tour_bookings_enquiry_id"),
    packageId: integer("package_id")
      .notNull()
      .references(() => localTourPackages.id, { onDelete: "restrict" }),
    selectedVehicleId: integer("selected_vehicle_id")
      .notNull()
      .references(() => localTourVehicles.id, { onDelete: "restrict" }),
    customerName: varchar("customer_name", { length: 255 }).notNull(),
    phone: varchar("phone", { length: 20 }).notNull(),
    email: varchar("email", { length: 255 }),
    travelDate: date("travel_date").notNull(),
    returnDate: date("return_date"),
    adults: integer("adults").notNull().default(1),
    children: integer("children").notNull().default(0),
    passengerCount: integer("passenger_count").notNull().default(1),
    pickupLocation: varchar("pickup_location", { length: 500 }).notNull(),
    totalDistanceKm: integer("total_distance_km"),
    quotedPricePaise: integer("quoted_price_paise").notNull(),
    finalPricePaise: integer("final_price_paise"),
    bookingStatus: localTourBookingStatusEnum("booking_status")
      .notNull()
      .default("pending"),
    paymentStatus: localTourPaymentStatusEnum("payment_status")
      .notNull()
      .default("unpaid"),
    itinerarySnapshot: jsonb("itinerary_snapshot")
      .$type<LocalTourItinerarySnapshot>()
      .notNull(),
    pricingSnapshot: jsonb("pricing_snapshot")
      .$type<LocalTourPricingSnapshot>()
      .notNull(),
    idempotencyKey: varchar("idempotency_key", { length: 128 }).unique(
      "uq_local_tour_bookings_idempotency_key",
    ),
    customerNotes: text("customer_notes"),
    adminNotes: text("admin_notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    foreignKey({
      name: "fk_local_tour_bookings_package_vehicle",
      columns: [table.packageId, table.selectedVehicleId],
      foreignColumns: [
        localTourVehiclePricing.packageId,
        localTourVehiclePricing.vehicleId,
      ],
    }).onDelete("restrict"),
    index("idx_local_tour_bookings_package_id").on(table.packageId),
    index("idx_local_tour_bookings_vehicle_id").on(table.selectedVehicleId),
    index("idx_local_tour_bookings_status_created").on(
      table.bookingStatus,
      table.createdAt,
    ),
    index("idx_local_tour_bookings_payment_status").on(table.paymentStatus),
    check(
      "chk_local_tour_bookings_passenger_count",
      sql`${table.passengerCount} > 0`,
    ),
    check("chk_local_tour_bookings_adults", sql`${table.adults} > 0`),
    check("chk_local_tour_bookings_children", sql`${table.children} >= 0`),
    check(
      "chk_local_tour_bookings_total_distance_km",
      sql`${table.totalDistanceKm} IS NULL OR ${table.totalDistanceKm} >= 0`,
    ),
    check(
      "chk_local_tour_bookings_quoted_price_paise",
      sql`${table.quotedPricePaise} >= 0`,
    ),
    check(
      "chk_local_tour_bookings_final_price_paise",
      sql`${table.finalPricePaise} IS NULL OR ${table.finalPricePaise} >= 0`,
    ),
  ],
);

export type LocalTourBooking = typeof localTourBookings.$inferSelect;
export type InsertLocalTourBooking = typeof localTourBookings.$inferInsert;

// K. Local tour payment attempts (no secrets/credentials stored)
export const localTourPayments = pgTable(
  "local_tour_payments",
  {
    id: serial("id").primaryKey(),
    bookingId: integer("booking_id")
      .notNull()
      .references(() => localTourBookings.id, { onDelete: "restrict" }),
    paymentProvider: varchar("payment_provider", { length: 50 })
      .notNull()
      .default("razorpay"),
    providerOrderId: varchar("provider_order_id", { length: 255 }),
    providerPaymentId: varchar("provider_payment_id", { length: 255 }),
    amountPaise: integer("amount_paise").notNull(),
    currency: varchar("currency", { length: 10 }).notNull().default("INR"),
    paymentStatus: localTourPaymentStatusEnum("payment_status")
      .notNull()
      .default("pending"),
    signatureVerifiedAt: timestamp("signature_verified_at"),
    webhookEventId: varchar("webhook_event_id", { length: 255 }),
    metadata: jsonb("metadata").$type<LocalTourPaymentMetadata>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique("uq_local_tour_payments_provider_order").on(
      table.paymentProvider,
      table.providerOrderId,
    ),
    unique("uq_local_tour_payments_provider_payment").on(
      table.paymentProvider,
      table.providerPaymentId,
    ),
    unique("uq_local_tour_payments_webhook_event").on(
      table.paymentProvider,
      table.webhookEventId,
    ),
    index("idx_local_tour_payments_booking_id").on(table.bookingId),
    index("idx_local_tour_payments_provider_order_id").on(
      table.providerOrderId,
    ),
    index("idx_local_tour_payments_provider_payment_id").on(
      table.providerPaymentId,
    ),
    index("idx_local_tour_payments_status_created").on(
      table.paymentStatus,
      table.createdAt,
    ),
    check(
      "chk_local_tour_payments_amount_paise",
      sql`${table.amountPaise} >= 0`,
    ),
  ],
);

export type LocalTourPayment = typeof localTourPayments.$inferSelect;
export type InsertLocalTourPayment = typeof localTourPayments.$inferInsert;

// Uploaded media assets stored safely outside package/tour text columns and served via /api/images/:id
export const uploadedImages = pgTable(
  "uploaded_images",
  {
    id: serial("id").primaryKey(),
    filename: varchar("filename", { length: 255 }).notNull(),
    mimeType: varchar("mime_type", { length: 100 }).notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    data: bytea("data").notNull(),
    uploadedBy: varchar("uploaded_by", { length: 255 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    check("chk_uploaded_images_size_bytes", sql`${table.sizeBytes} > 0`),
  ],
);

export type UploadedImage = typeof uploadedImages.$inferSelect;
export type InsertUploadedImage = typeof uploadedImages.$inferInsert;

// =============================================================================
// PHASE 2.1: TRIP PLANNING WORKSPACE TABLES
// =============================================================================

// A. Trip Planning Workspaces linked 1:1 to customer enquiries (leads)
export const tripPlans = pgTable(
  "trip_plans",
  {
    id: serial("id").primaryKey(),
    leadId: integer("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "restrict" })
      .unique("uq_trip_plans_lead_id"),
    title: varchar("title", { length: 255 }).notNull(),
    status: varchar("status", { length: 40 }).notNull().default("draft"),
    currency: varchar("currency", { length: 10 }).notNull().default("INR"),
    internalNotes: text("internal_notes"),
    createdBy: integer("created_by").references(() => users.id, {
      onDelete: "set null",
    }),
    updatedBy: integer("updated_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("idx_trip_plans_status_created").on(table.status, table.createdAt),
    index("idx_trip_plans_created_by").on(table.createdBy),
  ],
);

export type TripPlan = typeof tripPlans.$inferSelect;
export type InsertTripPlan = typeof tripPlans.$inferInsert;

// B. Itinerary days within a trip plan
export const itineraryDays = pgTable(
  "itinerary_days",
  {
    id: serial("id").primaryKey(),
    tripPlanId: integer("trip_plan_id")
      .notNull()
      .references(() => tripPlans.id, { onDelete: "cascade" }),
    dayNumber: integer("day_number").notNull(),
    date: date("date"),
    title: varchar("title", { length: 255 }).notNull(),
    summary: text("summary"),
    notes: text("notes"),
    details: jsonb("details").$type<ItineraryItemDetails>(),
    source: varchar("source", { length: 30 }).notNull().default("manual"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique("uq_itinerary_days_plan_day").on(table.tripPlanId, table.dayNumber),
    index("idx_itinerary_days_plan_day").on(table.tripPlanId, table.dayNumber),
    check("chk_itinerary_days_day_number", sql`${table.dayNumber} > 0`),
  ],
);

export type ItineraryDay = typeof itineraryDays.$inferSelect;
export type InsertItineraryDay = typeof itineraryDays.$inferInsert;

export type ItineraryItemDetails =
  | {
      kind: "accommodation";
      accommodationType?: string;
      checkInDate?: string;
      checkOutDate?: string;
      roomType?: string;
      rooms?: number;
      guests?: number;
      nights?: number;
      costPerRoomNight?: string;
    }
  | {
      kind: "transportation";
      transportType?: string;
      vehicleName?: string;
      pickupLocation?: string;
      dropLocation?: string;
      travelDate?: string;
      pickupTime?: string;
      vehicleCount?: number;
      estimatedDistanceKm?: number;
    }
  | {
      kind: "activity";
      estimatedDuration?: string;
    };

// C. Individual activities / items within an itinerary day
export const itineraryItems = pgTable(
  "itinerary_items",
  {
    id: serial("id").primaryKey(),
    itineraryDayId: integer("itinerary_day_id")
      .notNull()
      .references(() => itineraryDays.id, { onDelete: "cascade" }),
    category: varchar("category", { length: 40 })
      .notNull()
      .default("sightseeing"),
    title: varchar("title", { length: 255 }).notNull(),
    description: text("description"),
    location: varchar("location", { length: 255 }),
    startTime: varchar("start_time", { length: 50 }),
    endTime: varchar("end_time", { length: 50 }),
    estimatedCost: numeric("estimated_cost", { precision: 12, scale: 2 }),
    currency: varchar("currency", { length: 10 }).notNull().default("INR"),
    displayOrder: integer("display_order").notNull().default(0),
    notes: text("notes"),
    details: jsonb("details").$type<ItineraryItemDetails>(),
    source: varchar("source", { length: 30 }).notNull().default("manual"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("idx_itinerary_items_day_order").on(
      table.itineraryDayId,
      table.displayOrder,
    ),
    check(
      "chk_itinerary_items_display_order",
      sql`${table.displayOrder} >= 0`,
    ),
    check(
      "chk_itinerary_items_estimated_cost",
      sql`${table.estimatedCost} IS NULL OR ${table.estimatedCost} >= 0`,
    ),
  ],
);

export type ItineraryItem = typeof itineraryItems.$inferSelect;
export type InsertItineraryItem = typeof itineraryItems.$inferInsert;

// D. Financial breakdown items for a trip plan
export const tripCostItems = pgTable(
  "trip_cost_items",
  {
    id: serial("id").primaryKey(),
    tripPlanId: integer("trip_plan_id")
      .notNull()
      .references(() => tripPlans.id, { onDelete: "cascade" }),
    category: varchar("category", { length: 40 })
      .notNull()
      .default("miscellaneous"),
    description: varchar("description", { length: 255 }).notNull(),
    quantity: numeric("quantity", { precision: 10, scale: 2 })
      .notNull()
      .default("1.00"),
    unit: varchar("unit", { length: 50 }).notNull().default("unit"),
    unitCost: numeric("unit_cost", { precision: 12, scale: 2 })
      .notNull()
      .default("0.00"),
    totalCost: numeric("total_cost", { precision: 14, scale: 2 })
      .notNull()
      .default("0.00"),
    currency: varchar("currency", { length: 10 }).notNull().default("INR"),
    notes: text("notes"),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("idx_trip_cost_items_plan_order").on(
      table.tripPlanId,
      table.displayOrder,
    ),
    index("idx_trip_cost_items_plan_category").on(
      table.tripPlanId,
      table.category,
    ),
    check("chk_trip_cost_items_quantity", sql`${table.quantity} > 0`),
    check("chk_trip_cost_items_unit_cost", sql`${table.unitCost} >= 0`),
    check("chk_trip_cost_items_total_cost", sql`${table.totalCost} >= 0`),
    check("chk_trip_cost_items_display_order", sql`${table.displayOrder} >= 0`),
  ],
);

export type TripCostItem = typeof tripCostItems.$inferSelect;
export type InsertTripCostItem = typeof tripCostItems.$inferInsert;

export interface AiItineraryDraftActivity {
  title: string;
  category:
    | "sightseeing"
    | "activity"
    | "transportation"
    | "accommodation"
    | "meal"
    | "free_time"
    | "other";
  description: string;
  location: string | null;
  startTime: string | null;
  endTime: string | null;
  duration: string | null;
  estimatedCost: string | null;
  notes: string | null;
}

export interface AiItineraryDraftDay {
  dayNumber: number;
  suggestedDate: string | null;
  title: string;
  summary: string;
  estimatedTravelDuration: string | null;
  practicalNotes: string | null;
  activities: AiItineraryDraftActivity[];
}

export interface AiItineraryDraftPayload {
  suggestedTitle: string;
  tripOverview: string;
  destinationSequence: string[];
  totalDays: number;
  generalRecommendations: string[];
  days: AiItineraryDraftDay[];
}

// E. Temporary AI-generated itinerary drafts awaiting explicit admin review & acceptance
export const tripPlanAiDrafts = pgTable(
  "trip_plan_ai_drafts",
  {
    id: serial("id").primaryKey(),
    tripPlanId: integer("trip_plan_id")
      .notNull()
      .references(() => tripPlans.id, { onDelete: "cascade" })
      .unique("uq_trip_plan_ai_drafts_plan_id"),
    status: varchar("status", { length: 30 })
      .notNull()
      .default("pending_review"),
    model: varchar("model", { length: 80 }).notNull(),
    additionalInstructions: text("additional_instructions"),
    draftPayload: jsonb("draft_payload")
      .$type<AiItineraryDraftPayload>()
      .notNull(),
    generatedBy: integer("generated_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("idx_trip_plan_ai_drafts_status").on(table.status),
    index("idx_trip_plan_ai_drafts_generated_by").on(table.generatedBy),
  ],
);

export type TripPlanAiDraft = typeof tripPlanAiDrafts.$inferSelect;
export type InsertTripPlanAiDraft = typeof tripPlanAiDrafts.$inferInsert;

// F. Persistent atomic rate-limit counters shared across serverless instances
export const aiRateLimits = pgTable(
  "ai_rate_limits",
  {
    rateKey: varchar("rate_key", { length: 128 }).primaryKey(),
    windowStart: timestamp("window_start").notNull(),
    requestCount: integer("request_count").notNull().default(1),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [index("idx_ai_rate_limits_window_start").on(table.windowStart)],
);

export type AiRateLimit = typeof aiRateLimits.$inferSelect;
export type InsertAiRateLimit = typeof aiRateLimits.$inferInsert;

// =============================================================================
// PHASE LT-C1: SMART CUSTOMIZABLE LOCAL TOURS FOUNDATIONS
// =============================================================================

export interface PackageAttractionSelectionRules {
  mustIncludeByDefault?: boolean;
  maxPerDayGroupHint?: string;
  notes?: string;
}

// Destination-level reusable attraction catalogue
export const localTourAttractions = pgTable(
  "local_tour_attractions",
  {
    id: serial("id").primaryKey(),
    destination: varchar("destination", { length: 150 }).notNull(),
    destinationKey: varchar("destination_key", { length: 120 }).notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    shortDescription: text("short_description").notNull(),
    images: jsonb("images").$type<string[]>().notNull().default([]),
    zone: varchar("zone", { length: 120 }).notNull(),
    zoneKey: varchar("zone_key", { length: 120 }).notNull(),
    latitude: numeric("latitude", { precision: 9, scale: 6 }),
    longitude: numeric("longitude", { precision: 9, scale: 6 }),
    coordinateSource: varchar("coordinate_source", { length: 30 })
      .notNull()
      .default("unknown"),
    coordinateVerificationStatus: varchar("coordinate_verification_status", {
      length: 30,
    })
      .notNull()
      .default("unverified"),
    coordinateProviderId: varchar("coordinate_provider_id", { length: 200 }),
    coordinateResolvedAt: timestamp("coordinate_resolved_at"),
    roadAccessible: boolean("road_accessible").notNull().default(true),
    roadAccessLabel: varchar("road_access_label", { length: 255 }),
    roadAccessLatitude: numeric("road_access_latitude", {
      precision: 9,
      scale: 6,
    }),
    roadAccessLongitude: numeric("road_access_longitude", {
      precision: 9,
      scale: 6,
    }),
    sameStopGroupKey: varchar("same_stop_group_key", { length: 120 }),
    estimatedVisitMinutes: integer("estimated_visit_minutes").notNull(),
    openingHoursMode: varchar("opening_hours_mode", { length: 30 })
      .notNull()
      .default("unknown"),
    openingTime: varchar("opening_time", { length: 10 }),
    closingTime: varchar("closing_time", { length: 10 }),
    weeklyClosureDays: jsonb("weekly_closure_days")
      .$type<string[]>()
      .notNull()
      .default([]),
    indicativeEntryFeePaise: integer("indicative_entry_fee_paise"),
    category: varchar("category", { length: 50 }).notNull().default("other"),
    accessibilityInfo: text("accessibility_info"),
    walkingIntensity: varchar("walking_intensity", { length: 20 })
      .notNull()
      .default("moderate"),
    recommendedVisitTime: varchar("recommended_visit_time", { length: 20 })
      .notNull()
      .default("anytime"),
    transportMode: varchar("transport_mode", { length: 30 })
      .notNull()
      .default("road"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique("uq_local_tour_attractions_dest_name").on(
      table.destinationKey,
      table.name,
    ),
    index("idx_lt_attractions_dest_active").on(
      table.destinationKey,
      table.isActive,
    ),
    index("idx_lt_attractions_zone_key").on(table.destinationKey, table.zoneKey),
    check(
      "chk_lt_attractions_lat",
      sql`${table.latitude} IS NULL OR (${table.latitude} >= -90 AND ${table.latitude} <= 90)`,
    ),
    check(
      "chk_lt_attractions_lng",
      sql`${table.longitude} IS NULL OR (${table.longitude} >= -180 AND ${table.longitude} <= 180)`,
    ),
    check(
      "chk_lt_attractions_visit_mins",
      sql`${table.estimatedVisitMinutes} > 0 AND ${table.estimatedVisitMinutes} <= 1440`,
    ),
    check(
      "chk_lt_attractions_entry_fee",
      sql`${table.indicativeEntryFeePaise} IS NULL OR ${table.indicativeEntryFeePaise} >= 0`,
    ),
  ],
);

export type LocalTourAttraction = typeof localTourAttractions.$inferSelect;
export type InsertLocalTourAttraction = typeof localTourAttractions.$inferInsert;

// Non-personal attraction-to-attraction route cache (shared across serverless instances)
export const localTourRouteCache = pgTable(
  "local_tour_route_cache",
  {
    cacheKey: varchar("cache_key", { length: 255 }).primaryKey(),
    provider: varchar("provider", { length: 30 }).notNull(),
    profile: varchar("profile", { length: 30 }).notNull(),
    distanceMetres: integer("distance_metres"),
    durationSeconds: integer("duration_seconds"),
    status: varchar("status", { length: 30 }).notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("idx_lt_route_cache_expires").on(table.expiresAt),
  ],
);

// Junction table linking packages to reusable destination-level attractions
export const localTourPackageAttractions = pgTable(
  "local_tour_package_attractions",
  {
    id: serial("id").primaryKey(),
    packageId: integer("package_id")
      .notNull()
      .references(() => localTourPackages.id, { onDelete: "cascade" }),
    attractionId: integer("attraction_id")
      .notNull()
      .references(() => localTourAttractions.id, { onDelete: "restrict" }),
    displayOrder: integer("display_order").notNull().default(0),
    isDefaultSelected: boolean("is_default_selected").notNull().default(false),
    visitDurationOverrideMinutes: integer("visit_duration_override_minutes"),
    selectionRules: jsonb("selection_rules").$type<PackageAttractionSelectionRules>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique("uq_lt_package_attractions_pkg_attr").on(
      table.packageId,
      table.attractionId,
    ),
    index("idx_lt_package_attractions_pkg_order").on(
      table.packageId,
      table.displayOrder,
    ),
    index("idx_lt_package_attractions_attr_id").on(table.attractionId),
    check(
      "chk_lt_package_attractions_order",
      sql`${table.displayOrder} >= 0`,
    ),
    check(
      "chk_lt_package_attractions_override_mins",
      sql`${table.visitDurationOverrideMinutes} IS NULL OR (${table.visitDurationOverrideMinutes} > 0 AND ${table.visitDurationOverrideMinutes} <= 1440)`,
    ),
  ],
);

export type LocalTourPackageAttraction =
  typeof localTourPackageAttractions.$inferSelect;
export type InsertLocalTourPackageAttraction =
  typeof localTourPackageAttractions.$inferInsert;

// Directional zone-to-zone travel-time matrix (supports same-zone & asymmetric directions)
export const localTourZoneTravelTimes = pgTable(
  "local_tour_zone_travel_times",
  {
    id: serial("id").primaryKey(),
    destination: varchar("destination", { length: 150 }).notNull(),
    destinationKey: varchar("destination_key", { length: 120 }).notNull(),
    fromZone: varchar("from_zone", { length: 120 }).notNull(),
    fromZoneKey: varchar("from_zone_key", { length: 120 }).notNull(),
    toZone: varchar("to_zone", { length: 120 }).notNull(),
    toZoneKey: varchar("to_zone_key", { length: 120 }).notNull(),
    estimatedMinutes: integer("estimated_minutes").notNull(),
    estimatedDistanceKm: numeric("estimated_distance_km", {
      precision: 8,
      scale: 2,
    }),
    estimateSource: varchar("estimate_source", { length: 40 })
      .notNull()
      .default("admin_configured"),
    verificationStatus: varchar("verification_status", { length: 30 })
      .notNull()
      .default("unverified"),
    lastVerifiedAt: date("last_verified_at"),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique("uq_lt_zone_travel_times_dir").on(
      table.destinationKey,
      table.fromZoneKey,
      table.toZoneKey,
    ),
    index("idx_lt_zone_travel_times_dest").on(table.destinationKey),
    check(
      "chk_lt_zone_travel_times_mins",
      sql`${table.estimatedMinutes} >= 0 AND ${table.estimatedMinutes} <= 1440`,
    ),
    check(
      "chk_lt_zone_travel_times_dist",
      sql`${table.estimatedDistanceKm} IS NULL OR ${table.estimatedDistanceKm} >= 0`,
    ),
  ],
);

export type LocalTourZoneTravelTime =
  typeof localTourZoneTravelTimes.$inferSelect;
export type InsertLocalTourZoneTravelTime =
  typeof localTourZoneTravelTimes.$inferInsert;

// Intercity corridor travel times (e.g., Pune -> Mumbai, optional destination entry zone)
export const localTourIntercityTravelTimes = pgTable(
  "local_tour_intercity_travel_times",
  {
    id: serial("id").primaryKey(),
    originCity: varchar("origin_city", { length: 150 }).notNull(),
    originCityKey: varchar("origin_city_key", { length: 120 }).notNull(),
    destination: varchar("destination", { length: 150 }).notNull(),
    destinationKey: varchar("destination_key", { length: 120 }).notNull(),
    destinationEntryZone: varchar("destination_entry_zone", { length: 120 }),
    destinationEntryZoneKey: varchar("destination_entry_zone_key", {
      length: 120,
    })
      .notNull()
      .default(""),
    estimatedMinutes: integer("estimated_minutes").notNull(),
    estimatedDistanceKm: numeric("estimated_distance_km", {
      precision: 8,
      scale: 2,
    }),
    estimateSource: varchar("estimate_source", { length: 40 })
      .notNull()
      .default("admin_configured"),
    verificationStatus: varchar("verification_status", { length: 30 })
      .notNull()
      .default("unverified"),
    lastVerifiedAt: date("last_verified_at"),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique("uq_lt_intercity_travel_times_route").on(
      table.originCityKey,
      table.destinationKey,
      table.destinationEntryZoneKey,
    ),
    index("idx_lt_intercity_travel_times_od").on(
      table.originCityKey,
      table.destinationKey,
    ),
    check(
      "chk_lt_intercity_travel_times_mins",
      sql`${table.estimatedMinutes} > 0 AND ${table.estimatedMinutes} <= 2880`,
    ),
    check(
      "chk_lt_intercity_travel_times_dist",
      sql`${table.estimatedDistanceKm} IS NULL OR ${table.estimatedDistanceKm} >= 0`,
    ),
  ],
);

export type LocalTourIntercityTravelTime =
  typeof localTourIntercityTravelTimes.$inferSelect;
export type InsertLocalTourIntercityTravelTime =
  typeof localTourIntercityTravelTimes.$inferInsert;

// Shared PostgreSQL-backed public rate limiter (separate from AI per-admin limits)
export const publicRateLimits = pgTable(
  "public_rate_limits",
  {
    rateKey: varchar("rate_key", { length: 128 }).primaryKey(),
    namespace: varchar("namespace", { length: 40 }).notNull(),
    windowStart: timestamp("window_start").notNull(),
    requestCount: integer("request_count").notNull().default(1),
    expiresAt: timestamp("expires_at").notNull(),
  },
  (table) => [
    index("idx_public_rate_limits_expires_at").on(table.expiresAt),
  ],
);

export type PublicRateLimit = typeof publicRateLimits.$inferSelect;
