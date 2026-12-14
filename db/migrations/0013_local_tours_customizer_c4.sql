CREATE TABLE "public_rate_limits" (
	"rate_key" varchar(128) PRIMARY KEY NOT NULL,
	"namespace" varchar(40) NOT NULL,
	"window_start" timestamp NOT NULL,
	"request_count" integer DEFAULT 1 NOT NULL,
	"expires_at" timestamp NOT NULL
);
--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "is_customized" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "accommodation_arrangement" varchar(30);--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "preferred_hotel_id" integer;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "extra_beds_requested" integer;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "acknowledged_pricing_fingerprint" varchar(64);--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "pricing_completeness_status" varchar(30);--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "custom_pricing_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "custom_itinerary_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "agency_revised_itinerary_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "agency_revision_notes" text;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "idempotency_payload_hash" varchar(64);--> statement-breakpoint
ALTER TABLE "local_tour_package_hotels" ADD COLUMN "room_category" varchar(100);--> statement-breakpoint
ALTER TABLE "local_tour_package_hotels" ADD COLUMN "per_room_per_night_paise" integer;--> statement-breakpoint
ALTER TABLE "local_tour_package_hotels" ADD COLUMN "max_occupancy_per_room" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_package_hotels" ADD COLUMN "extra_bed_charge_paise" integer;--> statement-breakpoint
ALTER TABLE "local_tour_package_hotels" ADD COLUMN "meal_plan" varchar(40);--> statement-breakpoint
ALTER TABLE "local_tour_package_hotels" ADD COLUMN "meal_plan_charge_per_person_paise" integer;--> statement-breakpoint
ALTER TABLE "local_tour_package_hotels" ADD COLUMN "pricing_availability_status" varchar(30) DEFAULT 'pending_quotation' NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_vehicle_pricing" ADD COLUMN "pricing_model" varchar(30) DEFAULT 'fixed_package' NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_vehicle_pricing" ADD COLUMN "fixed_duration_rates" jsonb;--> statement-breakpoint
ALTER TABLE "local_tour_vehicle_pricing" ADD COLUMN "overnight_vehicle_charge_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_vehicle_pricing" ADD COLUMN "driver_overnight_allowance_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_vehicle_pricing" ADD COLUMN "minimum_charge_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_vehicle_pricing" ADD COLUMN "parking_charges_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_vehicle_pricing" ADD COLUMN "toll_charges_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_vehicle_pricing" ADD COLUMN "included_charge_labels" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_vehicle_pricing" ADD COLUMN "excluded_charge_labels" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_vehicle_pricing" ADD COLUMN "seasonal_pricing_applicable" boolean DEFAULT true NOT NULL;--> statement-breakpoint
CREATE INDEX "idx_public_rate_limits_expires_at" ON "public_rate_limits" USING btree ("expires_at");--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD CONSTRAINT "local_tour_enquiries_preferred_hotel_id_local_tour_hotels_id_fk" FOREIGN KEY ("preferred_hotel_id") REFERENCES "public"."local_tour_hotels"("id") ON DELETE set null ON UPDATE no action;