import { z } from "zod";

export const TRIP_ENQUIRY_STEPS = [
  { id: 1, title: "Contact Information", shortTitle: "Contact" },
  { id: 2, title: "Trip Details", shortTitle: "Trip Details" },
  { id: 3, title: "Travel Preferences", shortTitle: "Preferences" },
  { id: 4, title: "Additional Requirements & Review", shortTitle: "Review & Submit" },
] as const;

export const COUNTRY_CODES = [
  { code: "+91", label: "India (+91)" },
  { code: "+1", label: "USA / Canada (+1)" },
  { code: "+44", label: "UK (+44)" },
  { code: "+971", label: "UAE (+971)" },
  { code: "+65", label: "Singapore (+65)" },
  { code: "+61", label: "Australia (+61)" },
  { code: "+49", label: "Germany (+49)" },
  { code: "+33", label: "France (+33)" },
  { code: "+81", label: "Japan (+81)" },
] as const;

export const POPULAR_INDIAN_DESTINATIONS = [
  "Goa",
  "Kashmir",
  "Ladakh",
  "Kerala",
  "Rajasthan (Jaipur / Udaipur)",
  "Manali & Shimla",
  "Mahabaleshwar & Panchgani",
  "Shirdi & Nashik",
  "Lonavala & Khandala",
  "Konkan Coast",
  "Rishikesh & Haridwar",
  "Andaman Islands",
  "Coorg & Ooty",
  "Varanasi & Ayodhya",
] as const;

export const TRIP_DURATIONS = [
  "1–2 days",
  "3–4 days",
  "5–7 days",
  "8–10 days",
  "10+ days",
  "Not decided yet",
] as const;

export const TRIP_TYPES = [
  "Family Trip",
  "Friends Trip",
  "Couple Getaway",
  "Honeymoon",
  "Solo Travel",
  "Corporate Trip",
  "Group Tour",
  "Adventure Trip",
  "Pilgrimage",
  "Other",
] as const;

export const BUDGET_RANGES = [
  "Under ₹5,000",
  "₹5,000–₹10,000",
  "₹10,000–₹20,000",
  "₹20,000–₹40,000",
  "₹40,000+",
  "Flexible / Not Decided",
] as const;

export const BUDGET_TYPES = ["Per Person", "Entire Group"] as const;

export const TRANSPORTATION_PREFERENCES = [
  "Private Cab",
  "Tempo Traveller",
  "Bus",
  "Train",
  "Flight",
  "Self Drive",
  "Not Decided — Suggest the Best Option",
] as const;

export const ACCOMMODATION_PREFERENCES = [
  "Budget Hotel",
  "3-Star Hotel",
  "4-Star Hotel",
  "5-Star / Luxury Resort",
  "Homestay",
  "Villa / Private Property",
  "No Accommodation Required",
  "Suggest the Best Option",
] as const;

export const TRAVEL_EXPERIENCES = [
  "Adventure & Trekking",
  "Relaxation & Leisure",
  "Romantic Getaway",
  "Family Vacation",
  "Culture & Heritage",
  "Wildlife & Nature",
  "Food & Local Experiences",
  "Nightlife & Entertainment",
  "Spiritual & Religious",
  "Sightseeing",
] as const;

export const DIETARY_PREFERENCES = [
  "Vegetarian",
  "Jain",
  "Vegan",
  "Non-Vegetarian",
  "No Preference",
] as const;

export const SPECIAL_OCCASIONS = [
  "None",
  "Birthday",
  "Anniversary",
  "Honeymoon",
  "Family Celebration",
  "Other",
] as const;

export const LEAD_STATUSES = [
  "new",
  "contacted",
  "quote_sent",
  "booked",
  "closed",
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export interface TripEnquiryFormValues {
  name: string;
  email: string;
  countryCode: string;
  phone: string;
  departureCity: string;
  destinations: string[];
  openToSuggestions: boolean;
  departureDate: string;
  returnDate: string;
  flexibleDates: boolean;
  tripDuration: string;
  adults: number;
  children: number;
  childrenAges: string[];
  seniorCitizens: number;
  tripType: string;
  customTripType: string;
  budget: string;
  budgetType: string;
  transportationPreferences: string[];
  accommodationPreference: string;
  roomsRequired: string;
  travelExperiences: string[];
  mustVisitPlaces: string;
  dietaryPreference: string;
  specialOccasion: string;
  specialOccasionDetails: string;
  accessibilityRequirements: string;
  specialRequirements: string;
}

export function createInitialTripEnquiryValues(): TripEnquiryFormValues {
  return {
    name: "",
    email: "",
    countryCode: "+91",
    phone: "",
    departureCity: "",
    destinations: [],
    openToSuggestions: false,
    departureDate: "",
    returnDate: "",
    flexibleDates: false,
    tripDuration: "",
    adults: 2,
    children: 0,
    childrenAges: [],
    seniorCitizens: 0,
    tripType: "",
    customTripType: "",
    budget: "",
    budgetType: "Per Person",
    transportationPreferences: [],
    accommodationPreference: "",
    roomsRequired: "",
    travelExperiences: [],
    mustVisitPlaces: "",
    dietaryPreference: "No Preference",
    specialOccasion: "None",
    specialOccasionDetails: "",
    accessibilityRequirements: "",
    specialRequirements: "",
  };
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function calculateTripDurationFromDates(
  departureDate: string | null | undefined,
  returnDate: string | null | undefined,
): string | null {
  if (
    !departureDate ||
    !returnDate ||
    !ISO_DATE_RE.test(departureDate) ||
    !ISO_DATE_RE.test(returnDate) ||
    returnDate < departureDate
  ) {
    return null;
  }

  const [depY, depM, depD] = departureDate.split("-").map(Number);
  const [retY, retM, retD] = returnDate.split("-").map(Number);
  const depUtc = Date.UTC(depY, depM - 1, depD);
  const retUtc = Date.UTC(retY, retM - 1, retD);
  const nights = Math.round((retUtc - depUtc) / (1000 * 60 * 60 * 24));
  const days = nights + 1;

  const dayLabel = days === 1 ? "Day" : "Days";
  const nightLabel = nights === 1 ? "Night" : "Nights";
  return `${days} ${dayLabel} / ${nights} ${nightLabel}`;
}

export function isValidPhoneNumber(phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

export function sanitizeText(value: string | undefined | null): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

export function sanitizeMultilineText(value: string | undefined | null): string {
  return (value ?? "").trim();
}

export function computeDestinationSummary(
  destinations: string[],
  openToSuggestions: boolean,
): string {
  const clean = destinations.map((d) => sanitizeText(d)).filter(Boolean);
  if (clean.length > 0 && openToSuggestions) {
    return `${clean.join(", ")} (Open to suggestions)`.slice(0, 255);
  }
  if (clean.length > 0) {
    return clean.join(", ").slice(0, 255);
  }
  if (openToSuggestions) {
    return "Open to destination suggestions";
  }
  return "";
}

export function computeTravelDatesSummary(input: {
  departureDate?: string | null;
  returnDate?: string | null;
  flexibleDates?: boolean;
  tripDuration?: string | null;
}): string {
  if (input.flexibleDates) {
    if (input.departureDate && input.returnDate) {
      return `Flexible (${input.departureDate} to ${input.returnDate})`;
    }
    return input.tripDuration
      ? `Flexible Dates (${input.tripDuration})`
      : "Flexible Dates";
  }
  if (input.departureDate && input.returnDate) {
    return `${input.departureDate} to ${input.returnDate}`;
  }
  if (input.departureDate) {
    return `From ${input.departureDate}`;
  }
  return input.tripDuration || "Not specified";
}

export function generateEnquiryIdempotencyKey(): string {
  const globalCrypto =
    typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (globalCrypto && typeof globalCrypto.randomUUID === "function") {
    return `enq_${globalCrypto.randomUUID()}`;
  }
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 12);
  return `enq_${ts}_${rand}`;
}

export type StepFieldErrors = Partial<Record<keyof TripEnquiryFormValues | "travellers" | "destinations", string>>;

export function validateTripEnquiryStep(
  step: 1 | 2 | 3 | 4,
  values: TripEnquiryFormValues,
  todayIso: string = getTodayIsoDate(),
): StepFieldErrors {
  const errors: StepFieldErrors = {};

  if (step === 1) {
    if (!sanitizeText(values.name)) {
      errors.name = "Please enter your full name.";
    }
    const email = sanitizeText(values.email);
    if (!email) {
      errors.email = "Please enter your email address.";
    } else if (!EMAIL_RE.test(email)) {
      errors.email = "Please enter a valid email address.";
    }
    const phone = sanitizeText(values.phone);
    if (!phone) {
      errors.phone = "Please enter your phone or WhatsApp number.";
    } else if (!isValidPhoneNumber(phone)) {
      errors.phone = "Please enter a valid phone number (7 to 15 digits).";
    }
    if (!sanitizeText(values.countryCode)) {
      errors.countryCode = "Please select a country code.";
    }
  }

  if (step === 2) {
    if (!sanitizeText(values.departureCity)) {
      errors.departureCity = "Please enter your starting city.";
    }
    const cleanDestinations = values.destinations
      .map((d) => sanitizeText(d))
      .filter(Boolean);
    if (cleanDestinations.length === 0 && !values.openToSuggestions) {
      errors.destinations =
        "Please add at least one preferred destination or choose 'Open to destination suggestions'.";
    }

    if (!values.flexibleDates) {
      if (!values.departureDate || !ISO_DATE_RE.test(values.departureDate)) {
        errors.departureDate =
          "Please select a departure date or enable Flexible Dates.";
      } else if (values.departureDate < todayIso) {
        errors.departureDate = "Departure date cannot be in the past.";
      }
      if (!values.returnDate || !ISO_DATE_RE.test(values.returnDate)) {
        errors.returnDate =
          "Please select a return date or enable Flexible Dates.";
      } else if (
        values.departureDate &&
        ISO_DATE_RE.test(values.departureDate) &&
        values.returnDate < values.departureDate
      ) {
        errors.returnDate = "Return date cannot be before the departure date.";
      }
    } else if (
      values.departureDate &&
      values.returnDate &&
      values.returnDate < values.departureDate
    ) {
      errors.returnDate = "Return date cannot be before the departure date.";
    }

    const totalTravellers =
      (Number(values.adults) || 0) +
      (Number(values.children) || 0) +
      (Number(values.seniorCitizens) || 0);
    if (totalTravellers < 1) {
      errors.travellers = "Please include at least one traveller.";
    }

    if (values.children > 0) {
      const validAges = values.childrenAges
        .slice(0, values.children)
        .filter((age) => sanitizeText(age).length > 0);
      if (validAges.length < values.children) {
        errors.childrenAges = `Please specify the age for all ${values.children} ${
          values.children === 1 ? "child" : "children"
        }.`;
      }
    }
  }

  if (step === 3) {
    if (!sanitizeText(values.tripType)) {
      errors.tripType = "Please select a trip type.";
    } else if (
      values.tripType === "Other" &&
      !sanitizeText(values.customTripType)
    ) {
      errors.customTripType = "Please specify your trip type.";
    }

    if (!sanitizeText(values.budget)) {
      errors.budget = "Please select an approximate budget range.";
    }
    if (!sanitizeText(values.budgetType)) {
      errors.budgetType = "Please choose Per Person or Entire Group.";
    }

    if (values.transportationPreferences.length === 0) {
      errors.transportationPreferences =
        "Please select at least one transportation preference (or 'Not Decided').";
    }

    if (!sanitizeText(values.accommodationPreference)) {
      errors.accommodationPreference =
        "Please select an accommodation preference.";
    }

    if (values.roomsRequired.trim() !== "") {
      const rooms = Number(values.roomsRequired);
      if (!Number.isInteger(rooms) || rooms < 1 || rooms > 100) {
        errors.roomsRequired = "Rooms required must be a whole number from 1 to 100.";
      }
    }
  }

  if (step === 4) {
    if (
      values.specialOccasion === "Other" &&
      !sanitizeText(values.specialOccasionDetails)
    ) {
      errors.specialOccasionDetails =
        "Please tell us a little about the special occasion.";
    }
  }

  return errors;
}

export const createLeadInputSchema = z
  .object({
    name: z.string().trim().min(1, "Full name is required").max(255),
    countryCode: z.string().trim().max(10).optional().default("+91"),
    phone: z.string().trim().min(1, "Phone number is required").max(30),
    email: z.string().trim().email("Valid email address is required").max(255),
    destination: z.string().trim().max(255).optional().default(""),
    destinations: z.array(z.string().trim().min(1).max(120)).max(25).optional(),
    openToSuggestions: z.boolean().optional().default(false),
    departureCity: z.string().trim().max(255).optional(),
    travelDates: z.string().trim().max(255).optional(),
    departureDate: z
      .string()
      .regex(ISO_DATE_RE, "Invalid departure date format")
      .optional()
      .nullable(),
    returnDate: z
      .string()
      .regex(ISO_DATE_RE, "Invalid return date format")
      .optional()
      .nullable(),
    flexibleDates: z.boolean().optional().default(false),
    tripDuration: z.string().trim().max(80).optional(),
    adults: z.number().int().min(0).max(200).default(1),
    children: z.number().int().min(0).max(200).default(0),
    childrenAges: z.array(z.string().trim().min(1).max(20)).max(50).optional(),
    seniorCitizens: z.number().int().min(0).max(200).optional().default(0),
    budget: z.string().trim().max(100).optional(),
    budgetType: z.string().trim().max(40).optional(),
    travelStyle: z.string().trim().max(50).optional(),
    tripPurpose: z.string().trim().max(50).optional(),
    tripType: z.string().trim().max(80).optional(),
    customTripType: z.string().trim().max(255).optional(),
    transportationPreferences: z
      .array(z.string().trim().min(1).max(100))
      .max(15)
      .optional(),
    accommodationPreference: z.string().trim().max(120).optional(),
    roomsRequired: z.number().int().min(1).max(100).optional().nullable(),
    travelExperiences: z
      .array(z.string().trim().min(1).max(100))
      .max(20)
      .optional(),
    mustVisitPlaces: z.string().trim().max(2000).optional(),
    dietaryPreference: z.string().trim().max(80).optional(),
    specialOccasion: z.string().trim().max(80).optional(),
    specialOccasionDetails: z.string().trim().max(2000).optional(),
    accessibilityRequirements: z.string().trim().max(2000).optional(),
    specialRequirements: z.string().trim().max(4000).optional(),
    generatedItinerary: z.unknown().optional(),
    estimatedBudget: z.string().trim().max(100).optional(),
    enquirySource: z
      .enum(["ai_planner", "trip_planner"])
      .optional()
      .default("ai_planner"),
    idempotencyKey: z.string().trim().min(8).max(128).optional(),
  })
  .superRefine((data, ctx) => {
    if (!isValidPhoneNumber(data.phone) && data.enquirySource === "trip_planner") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["phone"],
        message: "Please provide a valid phone number (7 to 15 digits).",
      });
    }

    const totalTravellers =
      data.adults + data.children + (data.seniorCitizens ?? 0);
    if (totalTravellers < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["adults"],
        message: "At least one traveller is required.",
      });
    }

    if (data.departureDate && data.returnDate && data.returnDate < data.departureDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["returnDate"],
        message: "Return date cannot precede departure date.",
      });
    }

    if (data.enquirySource === "trip_planner") {
      if (!data.departureCity || data.departureCity.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["departureCity"],
          message: "Starting location is required.",
        });
      }

      const hasDestinations =
        (data.destinations && data.destinations.length > 0) ||
        data.destination.trim().length > 0;
      if (!hasDestinations && !data.openToSuggestions) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["destinations"],
          message:
            "Select at least one destination or choose 'Open to destination suggestions'.",
        });
      }

      if (!data.flexibleDates) {
        if (!data.departureDate) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["departureDate"],
            message: "Departure date is required unless Flexible Dates is enabled.",
          });
        }
        if (!data.returnDate) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["returnDate"],
            message: "Return date is required unless Flexible Dates is enabled.",
          });
        }
      }

      if (data.children > 0) {
        const agesCount = data.childrenAges?.length ?? 0;
        if (agesCount < data.children) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["childrenAges"],
            message: "Children's ages are required when children are included.",
          });
        }
      }

      if (!data.tripType) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["tripType"],
          message: "Trip type is required.",
        });
      } else if (data.tripType === "Other" && !data.customTripType?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["customTripType"],
          message: "Custom trip type is required when 'Other' is selected.",
        });
      }

      if (!data.budget) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["budget"],
          message: "Budget range is required.",
        });
      }

      if (
        !data.transportationPreferences ||
        data.transportationPreferences.length === 0
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["transportationPreferences"],
          message: "Select at least one transportation preference.",
        });
      }

      if (!data.accommodationPreference) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["accommodationPreference"],
          message: "Accommodation preference is required.",
        });
      }
    } else {
      // Legacy / AI Planner flow still requires a non-empty destination string
      if (!data.destination.trim() && !(data.destinations && data.destinations.length > 0)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["destination"],
          message: "Destination is required.",
        });
      }
    }
  });

export type CreateLeadInput = z.infer<typeof createLeadInputSchema>;
