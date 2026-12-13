ALTER TABLE "leads" ALTER COLUMN "phone" SET DATA TYPE varchar(30);--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "country_code" varchar(10) DEFAULT '+91';--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "destinations" jsonb;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "open_to_suggestions" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "departure_date" date;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "return_date" date;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "flexible_dates" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "trip_duration" varchar(80);--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "children_ages" jsonb;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "senior_citizens" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "budget_type" varchar(40);--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "trip_type" varchar(80);--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "custom_trip_type" varchar(255);--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "transportation_preferences" jsonb;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "accommodation_preference" varchar(120);--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "rooms_required" integer;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "travel_experiences" jsonb;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "must_visit_places" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "dietary_preference" varchar(80);--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "special_occasion" varchar(80);--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "special_occasion_details" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "accessibility_requirements" text;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "enquiry_source" varchar(50) DEFAULT 'ai_planner' NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "idempotency_key" varchar(128);--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "uq_leads_idempotency_key" UNIQUE("idempotency_key");