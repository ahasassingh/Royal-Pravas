import { z } from "zod";

export const positiveInt = z.number().int().positive();
export const nonNegInt = z.number().int().min(0);

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(255)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug must contain lowercase letters, numbers, and single hyphens only.",
  );

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const dateSchema = z
  .string()
  .trim()
  .regex(isoDateRegex, "Date must be in YYYY-MM-DD format.")
  .refine((val) => {
    const d = new Date(`${val}T00:00:00.000Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(val);
  }, "Invalid calendar date.");

export const galleryImageSchema = z.object({
  url: z.string().trim().min(1).max(500),
  alt: z.string().trim().max(255).optional(),
  caption: z.string().trim().max(500).optional(),
});

export const contactInfoSchema = z.object({
  phone: z.string().trim().max(50).optional(),
  email: z.string().trim().email().max(255).optional(),
  website: z.string().trim().max(500).optional(),
  contactPerson: z.string().trim().max(255).optional(),
});

// Public inputs
export const listPublicPackagesInput = z
  .object({
    page: positiveInt.default(1),
    limit: z.number().int().min(1).max(50).default(12),
    departureCity: z.string().trim().min(1).max(120).optional(),
    search: z.string().trim().min(1).max(200).optional(),
    packageType: z.enum(["all", "fixed", "customizable"]).default("all"),
  })
  .default({ page: 1, limit: 12, packageType: "all" });

export const getBySlugInput = z.object({
  slug: z.string().trim().min(1).max(255),
});

export const packageIdInput = z.object({
  packageId: positiveInt,
});

// Admin package inputs
export const listAdminPackagesInput = z
  .object({
    departureCity: z.string().trim().min(1).max(120).optional(),
    isActive: z.boolean().optional(),
    search: z.string().trim().min(1).max(200).optional(),
  })
  .optional();

export const idInput = z.object({
  id: positiveInt,
});

export const createPackageInput = z.object({
  title: z.string().trim().min(1).max(255),
  slug: slugSchema,
  departureCity: z.string().trim().min(1).max(120).default("Pune"),
  destination: z.string().trim().min(1).max(255),
  shortDescription: z.string().trim().max(500).nullable().optional(),
  description: z.string().trim().nullable().optional(),
  durationDays: positiveInt,
  durationNights: nonNegInt.default(0),
  totalDistanceKm: nonNegInt.nullable().optional(),
  heroImage: z.string().trim().max(500).nullable().optional(),
  galleryImages: z.array(galleryImageSchema).default([]),
  inclusions: z.array(z.string().trim().min(1)).default([]),
  exclusions: z.array(z.string().trim().min(1)).default([]),
  importantInformation: z.string().trim().nullable().optional(),
  cancellationPolicy: z.string().trim().nullable().optional(),
  isActive: z.boolean().default(true),
});

export const updatePackageInput = z.object({
  id: positiveInt,
  title: z.string().trim().min(1).max(255).optional(),
  slug: slugSchema.optional(),
  departureCity: z.string().trim().min(1).max(120).optional(),
  destination: z.string().trim().min(1).max(255).optional(),
  shortDescription: z.string().trim().max(500).nullable().optional(),
  description: z.string().trim().nullable().optional(),
  durationDays: positiveInt.optional(),
  durationNights: nonNegInt.optional(),
  totalDistanceKm: nonNegInt.nullable().optional(),
  heroImage: z.string().trim().max(500).nullable().optional(),
  galleryImages: z.array(galleryImageSchema).optional(),
  inclusions: z.array(z.string().trim().min(1)).optional(),
  exclusions: z.array(z.string().trim().min(1)).optional(),
  importantInformation: z.string().trim().nullable().optional(),
  cancellationPolicy: z.string().trim().nullable().optional(),
  isActive: z.boolean().optional(),
});

export const setActiveInput = z.object({
  id: positiveInt,
  isActive: z.boolean(),
});

export const duplicatePackageInput = z.object({
  id: positiveInt,
  newSlug: slugSchema.optional(),
  newTitle: z.string().trim().min(1).max(255).optional(),
});

// Admin vehicle inputs
export const listVehiclesInput = z
  .object({
    isActive: z.boolean().optional(),
  })
  .optional();

export const createVehicleInput = z.object({
  name: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(100),
  description: z.string().trim().nullable().optional(),
  image: z.string().trim().max(500).nullable().optional(),
  passengerCapacity: positiveInt,
  luggageCapacity: nonNegInt.default(0),
  vehicleFeatures: z.array(z.string().trim().min(1)).default([]),
  isActive: z.boolean().default(true),
});

export const updateVehicleInput = z.object({
  id: positiveInt,
  name: z.string().trim().min(1).max(120).optional(),
  category: z.string().trim().min(1).max(100).optional(),
  description: z.string().trim().nullable().optional(),
  image: z.string().trim().max(500).nullable().optional(),
  passengerCapacity: positiveInt.optional(),
  luggageCapacity: nonNegInt.optional(),
  vehicleFeatures: z.array(z.string().trim().min(1)).optional(),
  isActive: z.boolean().optional(),
});

// Admin vehicle pricing inputs
export const createVehiclePricingInput = z.object({
  packageId: positiveInt,
  vehicleId: positiveInt,
  basePricePaise: nonNegInt,
  includedKm: nonNegInt.default(0),
  extraKmRatePaise: nonNegInt.default(0),
  driverAllowancePaise: nonNegInt.default(0),
  additionalChargesPaise: nonNegInt.default(0),
  pricingModel: z
    .enum(["fixed_package", "per_day", "fixed_duration", "distance_based"])
    .default("fixed_package"),
  fixedDurationRates: z
    .record(z.string().regex(/^[1-9]\d?$/), nonNegInt)
    .nullable()
    .optional(),
  overnightVehicleChargePaise: nonNegInt.default(0),
  driverOvernightAllowancePaise: nonNegInt.default(0),
  minimumChargePaise: nonNegInt.default(0),
  parkingChargesPaise: nonNegInt.default(0),
  tollChargesPaise: nonNegInt.default(0),
  includedChargeLabels: z.array(z.string().trim().min(1).max(120)).default([]),
  excludedChargeLabels: z.array(z.string().trim().min(1).max(120)).default([]),
  seasonalPricingApplicable: z.boolean().default(true),
  pricingNotes: z.string().trim().nullable().optional(),
  isActive: z.boolean().default(true),
});

export const updateVehiclePricingInput = z.object({
  id: positiveInt,
  packageId: positiveInt.optional(),
  basePricePaise: nonNegInt.optional(),
  includedKm: nonNegInt.optional(),
  extraKmRatePaise: nonNegInt.optional(),
  driverAllowancePaise: nonNegInt.optional(),
  additionalChargesPaise: nonNegInt.optional(),
  pricingModel: z
    .enum(["fixed_package", "per_day", "fixed_duration", "distance_based"])
    .optional(),
  fixedDurationRates: z
    .record(z.string().regex(/^[1-9]\d?$/), nonNegInt)
    .nullable()
    .optional(),
  overnightVehicleChargePaise: nonNegInt.optional(),
  driverOvernightAllowancePaise: nonNegInt.optional(),
  minimumChargePaise: nonNegInt.optional(),
  parkingChargesPaise: nonNegInt.optional(),
  tollChargesPaise: nonNegInt.optional(),
  includedChargeLabels: z
    .array(z.string().trim().min(1).max(120))
    .optional(),
  excludedChargeLabels: z
    .array(z.string().trim().min(1).max(120))
    .optional(),
  seasonalPricingApplicable: z.boolean().optional(),
  pricingNotes: z.string().trim().nullable().optional(),
  isActive: z.boolean().optional(),
});

export const setPackageScopedActiveInput = z.object({
  id: positiveInt,
  packageId: positiveInt.optional(),
  isActive: z.boolean(),
});

// Admin itinerary inputs
export const createItineraryDayInput = z.object({
  packageId: positiveInt,
  dayNumber: positiveInt,
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().nullable().optional(),
});

export const updateItineraryDayInput = z.object({
  id: positiveInt,
  packageId: positiveInt.optional(),
  dayNumber: positiveInt.optional(),
  title: z.string().trim().min(1).max(255).optional(),
  description: z.string().trim().nullable().optional(),
});

export const deleteItineraryDayInput = z.object({
  id: positiveInt,
  packageId: positiveInt.optional(),
});

export const createItineraryItemInput = z.object({
  itineraryDayId: positiveInt,
  packageId: positiveInt.optional(),
  title: z.string().trim().min(1).max(255),
  description: z.string().trim().nullable().optional(),
  location: z.string().trim().max(255).nullable().optional(),
  arrivalTime: z.string().trim().max(50).nullable().optional(),
  departureTime: z.string().trim().max(50).nullable().optional(),
  activityType: z.string().trim().min(1).max(50).default("sightseeing"),
  displayOrder: nonNegInt.optional(),
});

export const updateItineraryItemInput = z.object({
  id: positiveInt,
  packageId: positiveInt.optional(),
  itineraryDayId: positiveInt.optional(),
  title: z.string().trim().min(1).max(255).optional(),
  description: z.string().trim().nullable().optional(),
  location: z.string().trim().max(255).nullable().optional(),
  arrivalTime: z.string().trim().max(50).nullable().optional(),
  departureTime: z.string().trim().max(50).nullable().optional(),
  activityType: z.string().trim().min(1).max(50).optional(),
  displayOrder: nonNegInt.optional(),
});

export const deleteItineraryItemInput = z.object({
  id: positiveInt,
  packageId: positiveInt.optional(),
});

export const reorderItineraryItemsInput = z.object({
  itineraryDayId: positiveInt,
  packageId: positiveInt.optional(),
  itemIds: z.array(positiveInt).min(1),
});

// Admin hotel inputs
export const listHotelsInput = z
  .object({
    isActive: z.boolean().optional(),
    location: z.string().trim().min(1).max(255).optional(),
  })
  .optional();

export const createHotelInput = z.object({
  name: z.string().trim().min(1).max(255),
  location: z.string().trim().min(1).max(255),
  address: z.string().trim().nullable().optional(),
  description: z.string().trim().nullable().optional(),
  image: z.string().trim().max(500).nullable().optional(),
  hotelCategory: z.string().trim().max(100).nullable().optional(),
  contactInformation: contactInfoSchema.nullable().optional(),
  amenities: z.array(z.string().trim().min(1)).default([]),
  isActive: z.boolean().default(true),
});

export const updateHotelInput = z.object({
  id: positiveInt,
  name: z.string().trim().min(1).max(255).optional(),
  location: z.string().trim().min(1).max(255).optional(),
  address: z.string().trim().nullable().optional(),
  description: z.string().trim().nullable().optional(),
  image: z.string().trim().max(500).nullable().optional(),
  hotelCategory: z.string().trim().max(100).nullable().optional(),
  contactInformation: contactInfoSchema.nullable().optional(),
  amenities: z.array(z.string().trim().min(1)).optional(),
  isActive: z.boolean().optional(),
});

export const assignHotelToPackageInput = z.object({
  packageId: positiveInt,
  hotelId: positiveInt,
  itineraryDayId: positiveInt.nullable().optional(),
  checkInTime: z.string().trim().max(50).nullable().optional(),
  checkOutTime: z.string().trim().max(50).nullable().optional(),
  roomInformation: z.string().trim().max(255).nullable().optional(),
  roomCategory: z.string().trim().max(100).nullable().optional(),
  perRoomPerNightPaise: nonNegInt.nullable().optional(),
  maxOccupancyPerRoom: positiveInt.default(2),
  extraBedChargePaise: nonNegInt.nullable().optional(),
  mealPlan: z
    .enum(["room_only", "breakfast", "half_board", "full_board"])
    .nullable()
    .optional(),
  mealPlanChargePerPersonPaise: nonNegInt.nullable().optional(),
  pricingAvailabilityStatus: z
    .enum(["configured", "pending_quotation", "unavailable"])
    .default("pending_quotation"),
  notes: z.string().trim().nullable().optional(),
  displayOrder: nonNegInt.default(0),
});

export const updatePackageHotelInput = z.object({
  id: positiveInt,
  packageId: positiveInt.optional(),
  itineraryDayId: positiveInt.nullable().optional(),
  checkInTime: z.string().trim().max(50).nullable().optional(),
  checkOutTime: z.string().trim().max(50).nullable().optional(),
  roomInformation: z.string().trim().max(255).nullable().optional(),
  roomCategory: z.string().trim().max(100).nullable().optional(),
  perRoomPerNightPaise: nonNegInt.nullable().optional(),
  maxOccupancyPerRoom: positiveInt.optional(),
  extraBedChargePaise: nonNegInt.nullable().optional(),
  mealPlan: z
    .enum(["room_only", "breakfast", "half_board", "full_board"])
    .nullable()
    .optional(),
  mealPlanChargePerPersonPaise: nonNegInt.nullable().optional(),
  pricingAvailabilityStatus: z
    .enum(["configured", "pending_quotation", "unavailable"])
    .optional(),
  notes: z.string().trim().nullable().optional(),
  displayOrder: nonNegInt.optional(),
});

export const removePackageHotelInput = z.object({
  id: positiveInt,
  packageId: positiveInt.optional(),
});

// Admin add-on inputs
export const createAddonInput = z.object({
  packageId: positiveInt,
  name: z.string().trim().min(1).max(255),
  description: z.string().trim().nullable().optional(),
  pricePaise: nonNegInt,
  pricingType: z.enum(["fixed", "per_person"]).default("fixed"),
  isOptional: z.boolean().default(true),
  isActive: z.boolean().default(true),
});

export const updateAddonInput = z.object({
  id: positiveInt,
  packageId: positiveInt.optional(),
  name: z.string().trim().min(1).max(255).optional(),
  description: z.string().trim().nullable().optional(),
  pricePaise: nonNegInt.optional(),
  pricingType: z.enum(["fixed", "per_person"]).optional(),
  isOptional: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

// Admin seasonal pricing rule inputs
export const pricingRuleTypeSchema = z.enum([
  "seasonal_override",
  "surcharge",
  "discount",
]);
export const pricingAdjustmentModeSchema = z.enum([
  "fixed_paise",
  "percentage_bps",
]);

export function validatePricingRuleValues(
  data: {
    ruleType: "seasonal_override" | "surcharge" | "discount";
    adjustmentMode: "fixed_paise" | "percentage_bps";
    amountPaise?: number | null;
    percentageBps?: number | null;
    startDate: string;
    endDate: string;
  },
  ctx: z.RefinementCtx,
) {
  if (data.endDate < data.startDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["endDate"],
      message: "endDate must be on or after startDate.",
    });
  }

  if (data.adjustmentMode === "fixed_paise") {
    if (data.amountPaise === null || data.amountPaise === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["amountPaise"],
        message: "amountPaise is required when adjustmentMode is fixed_paise.",
      });
    }
    if (data.percentageBps !== null && data.percentageBps !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["percentageBps"],
        message:
          "percentageBps must be omitted/null when adjustmentMode is fixed_paise.",
      });
    }
  } else {
    if (data.percentageBps === null || data.percentageBps === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["percentageBps"],
        message:
          "percentageBps is required when adjustmentMode is percentage_bps.",
      });
    }
    if (data.amountPaise !== null && data.amountPaise !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["amountPaise"],
        message:
          "amountPaise must be omitted/null when adjustmentMode is percentage_bps.",
      });
    }
    if (
      data.ruleType === "discount" &&
      data.percentageBps !== null &&
      data.percentageBps !== undefined &&
      data.percentageBps > 10000
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["percentageBps"],
        message: "Discount percentageBps cannot exceed 10000 (100%).",
      });
    }
    if (data.ruleType === "seasonal_override") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["adjustmentMode"],
        message:
          "seasonal_override rules must use fixed_paise adjustmentMode.",
      });
    }
  }
}

export const createPricingRuleInput = z
  .object({
    packageId: positiveInt,
    vehicleId: positiveInt.nullable().optional(),
    name: z.string().trim().min(1).max(150),
    ruleType: pricingRuleTypeSchema,
    adjustmentMode: pricingAdjustmentModeSchema,
    amountPaise: nonNegInt.nullable().optional(),
    percentageBps: nonNegInt.nullable().optional(),
    startDate: dateSchema,
    endDate: dateSchema,
    priority: z.number().int().default(0),
    isActive: z.boolean().default(true),
    notes: z.string().trim().nullable().optional(),
  })
  .superRefine(validatePricingRuleValues);

export const updatePricingRuleInput = z.object({
  id: positiveInt,
  packageId: positiveInt.optional(),
  vehicleId: positiveInt.nullable().optional(),
  name: z.string().trim().min(1).max(150).optional(),
  ruleType: pricingRuleTypeSchema.optional(),
  adjustmentMode: pricingAdjustmentModeSchema.optional(),
  amountPaise: nonNegInt.nullable().optional(),
  percentageBps: nonNegInt.nullable().optional(),
  startDate: dateSchema.optional(),
  endDate: dateSchema.optional(),
  priority: z.number().int().optional(),
  isActive: z.boolean().optional(),
  notes: z.string().trim().nullable().optional(),
});

// Phase 5: Public pricing, enquiry submission & admin enquiry/booking schemas
export const selectedAddonInputSchema = z.object({
  addonId: positiveInt,
  quantity: z.number().int().min(1).max(50).default(1),
});

export const calculatePriceInput = z.object({
  packageId: positiveInt,
  vehicleId: positiveInt,
  travelDate: dateSchema,
  returnDate: dateSchema.nullable().optional(),
  adults: z.number().int().min(1).max(100),
  children: z.number().int().min(0).max(100).default(0),
  pickupLocation: z.string().trim().max(500).nullable().optional(),
  selectedAddons: z.array(selectedAddonInputSchema).max(50).default([]),
});

export const submitEnquiryInput = z.object({
  packageId: positiveInt,
  vehicleId: positiveInt,
  customerName: z.string().trim().min(2, "Please enter your full name.").max(255),
  phone: z
    .string()
    .trim()
    .min(8, "Please enter a valid phone number.")
    .max(20)
    .regex(/^[+\d][\d\s-]{7,19}$/, "Please enter a valid phone number."),
  email: z
    .union([z.string().trim().email("Please enter a valid email address.").max(255), z.literal("")])
    .nullable()
    .optional(),
  travelDate: dateSchema,
  returnDate: dateSchema.nullable().optional(),
  adults: z.number().int().min(1).max(100),
  children: z.number().int().min(0).max(100).default(0),
  pickupLocation: z
    .string()
    .trim()
    .min(2, "Please enter your pickup location.")
    .max(500),
  selectedAddons: z.array(selectedAddonInputSchema).max(50).default([]),
  message: z.string().trim().max(2000).nullable().optional(),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export const enquiryStatusSchema = z.enum([
  "new",
  "contacted",
  "quoted",
  "converted",
  "closed",
]);

export const listAdminEnquiriesInput = z
  .object({
    status: z.enum(["all", "new", "contacted", "quoted", "converted", "closed"]).default("all"),
    packageId: positiveInt.optional(),
    search: z.string().trim().max(200).optional(),
    page: positiveInt.default(1),
    limit: z.number().int().min(1).max(100).default(50),
  })
  .default({ status: "all", page: 1, limit: 50 });

export const enquiryIdInput = z.object({
  id: positiveInt,
});

export const updateEnquiryInput = z.object({
  id: positiveInt,
  status: z.enum(["new", "contacted", "quoted", "closed"]).optional(),
  adminNotes: z.string().trim().max(4000).nullable().optional(),
  vehicleAvailabilityConfirmed: z.boolean().optional(),
  hotelAvailabilityConfirmed: z.boolean().optional(),
  quotedPricePaise: nonNegInt.nullable().optional(),
  quoteAdjustmentReason: z.string().trim().max(1000).nullable().optional(),
});

export const quoteAcceptanceMethodSchema = z.enum([
  "whatsapp",
  "phone",
  "email",
  "in_person",
]);

export const recordQuoteDecisionInput = z.object({
  enquiryId: positiveInt,
  decision: z.enum(["accepted", "rejected"]),
  acceptanceMethod: quoteAcceptanceMethodSchema,
  rejectionReason: z.string().trim().max(1000).nullable().optional(),
});

export const createBookingFromEnquiryInput = z.object({
  enquiryId: positiveInt,
  customerNotes: z.string().trim().max(2000).nullable().optional(),
  adminNotes: z.string().trim().max(4000).nullable().optional(),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export const bookingStatusSchema = z.enum([
  "pending",
  "confirmed",
  "cancelled",
  "completed",
]);

export const listAdminBookingsInput = z
  .object({
    bookingStatus: z
      .enum(["all", "pending", "confirmed", "cancelled", "completed"])
      .default("all"),
    packageId: positiveInt.optional(),
    search: z.string().trim().max(200).optional(),
    page: positiveInt.default(1),
    limit: z.number().int().min(1).max(100).default(50),
  })
  .default({ bookingStatus: "all", page: 1, limit: 50 });

export const bookingIdInput = z.object({
  id: positiveInt,
});

export const updateBookingInput = z.object({
  id: positiveInt,
  bookingStatus: bookingStatusSchema.optional(),
  customerNotes: z.string().trim().max(2000).nullable().optional(),
  adminNotes: z.string().trim().max(4000).nullable().optional(),
});
