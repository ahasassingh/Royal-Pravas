CREATE TABLE "local_tour_attractions" (
	"id" serial PRIMARY KEY NOT NULL,
	"destination" varchar(150) NOT NULL,
	"destination_key" varchar(120) NOT NULL,
	"name" varchar(255) NOT NULL,
	"short_description" text NOT NULL,
	"images" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"zone" varchar(120) NOT NULL,
	"zone_key" varchar(120) NOT NULL,
	"latitude" numeric(9, 6),
	"longitude" numeric(9, 6),
	"estimated_visit_minutes" integer NOT NULL,
	"opening_hours_mode" varchar(30) DEFAULT 'unknown' NOT NULL,
	"opening_time" varchar(10),
	"closing_time" varchar(10),
	"weekly_closure_days" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"indicative_entry_fee_paise" integer,
	"category" varchar(50) DEFAULT 'other' NOT NULL,
	"accessibility_info" text,
	"walking_intensity" varchar(20) DEFAULT 'moderate' NOT NULL,
	"recommended_visit_time" varchar(20) DEFAULT 'anytime' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_local_tour_attractions_dest_name" UNIQUE("destination_key","name"),
	CONSTRAINT "chk_lt_attractions_lat" CHECK ("local_tour_attractions"."latitude" IS NULL OR ("local_tour_attractions"."latitude" >= -90 AND "local_tour_attractions"."latitude" <= 90)),
	CONSTRAINT "chk_lt_attractions_lng" CHECK ("local_tour_attractions"."longitude" IS NULL OR ("local_tour_attractions"."longitude" >= -180 AND "local_tour_attractions"."longitude" <= 180)),
	CONSTRAINT "chk_lt_attractions_visit_mins" CHECK ("local_tour_attractions"."estimated_visit_minutes" > 0 AND "local_tour_attractions"."estimated_visit_minutes" <= 1440),
	CONSTRAINT "chk_lt_attractions_entry_fee" CHECK ("local_tour_attractions"."indicative_entry_fee_paise" IS NULL OR "local_tour_attractions"."indicative_entry_fee_paise" >= 0)
);
--> statement-breakpoint
CREATE TABLE "local_tour_package_attractions" (
	"id" serial PRIMARY KEY NOT NULL,
	"package_id" integer NOT NULL,
	"attraction_id" integer NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"is_default_selected" boolean DEFAULT false NOT NULL,
	"visit_duration_override_minutes" integer,
	"selection_rules" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_lt_package_attractions_pkg_attr" UNIQUE("package_id","attraction_id"),
	CONSTRAINT "chk_lt_package_attractions_order" CHECK ("local_tour_package_attractions"."display_order" >= 0),
	CONSTRAINT "chk_lt_package_attractions_override_mins" CHECK ("local_tour_package_attractions"."visit_duration_override_minutes" IS NULL OR ("local_tour_package_attractions"."visit_duration_override_minutes" > 0 AND "local_tour_package_attractions"."visit_duration_override_minutes" <= 1440))
);
--> statement-breakpoint
CREATE TABLE "local_tour_zone_travel_times" (
	"id" serial PRIMARY KEY NOT NULL,
	"destination" varchar(150) NOT NULL,
	"destination_key" varchar(120) NOT NULL,
	"from_zone" varchar(120) NOT NULL,
	"from_zone_key" varchar(120) NOT NULL,
	"to_zone" varchar(120) NOT NULL,
	"to_zone_key" varchar(120) NOT NULL,
	"estimated_minutes" integer NOT NULL,
	"estimated_distance_km" numeric(8, 2),
	"estimate_source" varchar(40) DEFAULT 'admin_configured' NOT NULL,
	"verification_status" varchar(30) DEFAULT 'unverified' NOT NULL,
	"last_verified_at" date,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_lt_zone_travel_times_dir" UNIQUE("destination_key","from_zone_key","to_zone_key"),
	CONSTRAINT "chk_lt_zone_travel_times_mins" CHECK ("local_tour_zone_travel_times"."estimated_minutes" >= 0 AND "local_tour_zone_travel_times"."estimated_minutes" <= 1440),
	CONSTRAINT "chk_lt_zone_travel_times_dist" CHECK ("local_tour_zone_travel_times"."estimated_distance_km" IS NULL OR "local_tour_zone_travel_times"."estimated_distance_km" >= 0)
);
--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "drop_location" varchar(500);--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "travel_pace" varchar(30);--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "selected_attraction_ids" jsonb;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "must_visit_attraction_ids" jsonb;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "attraction_snapshots" jsonb;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "planning_policy_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "feasibility_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "recommended_days" integer;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "recommended_nights" integer;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "preferred_hotel_category" varchar(100);--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "rooms_requested" integer;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "confirmed_itinerary_revision" varchar(64);--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "customer_duration_confirmed" boolean;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "customer_confirmed_at" timestamp;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "estimation_confidence" varchar(20);--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "agency_verification_required" boolean;--> statement-breakpoint
ALTER TABLE "local_tour_packages" ADD COLUMN "destination_key" varchar(120);--> statement-breakpoint
ALTER TABLE "local_tour_packages" ADD COLUMN "is_customizable" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_packages" ADD COLUMN "max_duration_days" integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_packages" ADD COLUMN "planning_policy" jsonb;--> statement-breakpoint
ALTER TABLE "local_tour_package_attractions" ADD CONSTRAINT "local_tour_package_attractions_package_id_local_tour_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."local_tour_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_package_attractions" ADD CONSTRAINT "local_tour_package_attractions_attraction_id_local_tour_attractions_id_fk" FOREIGN KEY ("attraction_id") REFERENCES "public"."local_tour_attractions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_lt_attractions_dest_active" ON "local_tour_attractions" USING btree ("destination_key","is_active");--> statement-breakpoint
CREATE INDEX "idx_lt_attractions_zone_key" ON "local_tour_attractions" USING btree ("destination_key","zone_key");--> statement-breakpoint
CREATE INDEX "idx_lt_package_attractions_pkg_order" ON "local_tour_package_attractions" USING btree ("package_id","display_order");--> statement-breakpoint
CREATE INDEX "idx_lt_package_attractions_attr_id" ON "local_tour_package_attractions" USING btree ("attraction_id");--> statement-breakpoint
CREATE INDEX "idx_lt_zone_travel_times_dest" ON "local_tour_zone_travel_times" USING btree ("destination_key");