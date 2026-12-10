import {
  pgTable,
  pgEnum,
  serial,
  varchar,
  text,
  timestamp,
  integer,
  decimal,
  jsonb,
  boolean,
  bigint,
  date,
} from "drizzle-orm/pg-core";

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

export const subAdmins = pgTable("sub_admins", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  permissions: jsonb("permissions").$type<{
    managePackages?: boolean;
    manageBookings?: boolean;
    manageLeads?: boolean;
  }>().notNull(),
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

// AI trip planner leads
export const leads = pgTable("leads", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  phone: varchar("phone", { length: 20 }).notNull(),
  email: varchar("email", { length: 255 }).notNull(),
  destination: varchar("destination", { length: 255 }).notNull(),
  departureCity: varchar("departure_city", { length: 255 }),
  travelDates: varchar("travel_dates", { length: 255 }),
  adults: integer("adults").notNull().default(1),
  children: integer("children").notNull().default(0),
  budget: varchar("budget", { length: 100 }),
  travelStyle: varchar("travel_style", { length: 50 }),
  tripPurpose: varchar("trip_purpose", { length: 50 }),
  specialRequirements: text("special_requirements"),
  generatedItinerary: jsonb("generated_itinerary"),
  estimatedBudget: varchar("estimated_budget", { length: 100 }),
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
