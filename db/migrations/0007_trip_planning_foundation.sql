CREATE TABLE "itinerary_days" (
	"id" serial PRIMARY KEY NOT NULL,
	"trip_plan_id" integer NOT NULL,
	"day_number" integer NOT NULL,
	"date" date,
	"title" varchar(255) NOT NULL,
	"summary" text,
	"notes" text,
	"source" varchar(30) DEFAULT 'manual' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_itinerary_days_plan_day" UNIQUE("trip_plan_id","day_number"),
	CONSTRAINT "chk_itinerary_days_day_number" CHECK ("itinerary_days"."day_number" > 0)
);
--> statement-breakpoint
CREATE TABLE "itinerary_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"itinerary_day_id" integer NOT NULL,
	"category" varchar(40) DEFAULT 'sightseeing' NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text,
	"location" varchar(255),
	"start_time" varchar(50),
	"end_time" varchar(50),
	"estimated_cost" numeric(12, 2),
	"currency" varchar(10) DEFAULT 'INR' NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"notes" text,
	"source" varchar(30) DEFAULT 'manual' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_itinerary_items_display_order" CHECK ("itinerary_items"."display_order" >= 0),
	CONSTRAINT "chk_itinerary_items_estimated_cost" CHECK ("itinerary_items"."estimated_cost" IS NULL OR "itinerary_items"."estimated_cost" >= 0)
);
--> statement-breakpoint
CREATE TABLE "trip_cost_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"trip_plan_id" integer NOT NULL,
	"category" varchar(40) DEFAULT 'miscellaneous' NOT NULL,
	"description" varchar(255) NOT NULL,
	"quantity" numeric(10, 2) DEFAULT '1.00' NOT NULL,
	"unit" varchar(50) DEFAULT 'unit' NOT NULL,
	"unit_cost" numeric(12, 2) DEFAULT '0.00' NOT NULL,
	"total_cost" numeric(14, 2) DEFAULT '0.00' NOT NULL,
	"currency" varchar(10) DEFAULT 'INR' NOT NULL,
	"notes" text,
	"display_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_trip_cost_items_quantity" CHECK ("trip_cost_items"."quantity" > 0),
	CONSTRAINT "chk_trip_cost_items_unit_cost" CHECK ("trip_cost_items"."unit_cost" >= 0),
	CONSTRAINT "chk_trip_cost_items_total_cost" CHECK ("trip_cost_items"."total_cost" >= 0),
	CONSTRAINT "chk_trip_cost_items_display_order" CHECK ("trip_cost_items"."display_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "trip_plans" (
	"id" serial PRIMARY KEY NOT NULL,
	"lead_id" integer NOT NULL,
	"title" varchar(255) NOT NULL,
	"status" varchar(40) DEFAULT 'draft' NOT NULL,
	"currency" varchar(10) DEFAULT 'INR' NOT NULL,
	"internal_notes" text,
	"created_by" integer,
	"updated_by" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_trip_plans_lead_id" UNIQUE("lead_id")
);
--> statement-breakpoint
ALTER TABLE "itinerary_days" ADD CONSTRAINT "itinerary_days_trip_plan_id_trip_plans_id_fk" FOREIGN KEY ("trip_plan_id") REFERENCES "public"."trip_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "itinerary_items" ADD CONSTRAINT "itinerary_items_itinerary_day_id_itinerary_days_id_fk" FOREIGN KEY ("itinerary_day_id") REFERENCES "public"."itinerary_days"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_cost_items" ADD CONSTRAINT "trip_cost_items_trip_plan_id_trip_plans_id_fk" FOREIGN KEY ("trip_plan_id") REFERENCES "public"."trip_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_plans" ADD CONSTRAINT "trip_plans_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_plans" ADD CONSTRAINT "trip_plans_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_plans" ADD CONSTRAINT "trip_plans_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_itinerary_days_plan_day" ON "itinerary_days" USING btree ("trip_plan_id","day_number");--> statement-breakpoint
CREATE INDEX "idx_itinerary_items_day_order" ON "itinerary_items" USING btree ("itinerary_day_id","display_order");--> statement-breakpoint
CREATE INDEX "idx_trip_cost_items_plan_order" ON "trip_cost_items" USING btree ("trip_plan_id","display_order");--> statement-breakpoint
CREATE INDEX "idx_trip_cost_items_plan_category" ON "trip_cost_items" USING btree ("trip_plan_id","category");--> statement-breakpoint
CREATE INDEX "idx_trip_plans_status_created" ON "trip_plans" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "idx_trip_plans_created_by" ON "trip_plans" USING btree ("created_by");