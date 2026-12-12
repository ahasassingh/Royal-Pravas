CREATE TYPE "public"."local_tour_pricing_adjustment_mode" AS ENUM('fixed_paise', 'percentage_bps');--> statement-breakpoint
CREATE TYPE "public"."local_tour_pricing_rule_type" AS ENUM('seasonal_override', 'surcharge', 'discount');--> statement-breakpoint
CREATE TABLE "local_tour_seasonal_pricing" (
	"id" serial PRIMARY KEY NOT NULL,
	"package_id" integer NOT NULL,
	"vehicle_id" integer,
	"name" varchar(150) NOT NULL,
	"rule_type" "local_tour_pricing_rule_type" NOT NULL,
	"adjustment_mode" "local_tour_pricing_adjustment_mode" NOT NULL,
	"amount_paise" integer,
	"percentage_bps" integer,
	"start_date" date NOT NULL,
	"end_date" date NOT NULL,
	"priority" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_local_tour_seasonal_pricing_date_range" CHECK ("local_tour_seasonal_pricing"."end_date" >= "local_tour_seasonal_pricing"."start_date"),
	CONSTRAINT "chk_local_tour_seasonal_pricing_amount_paise" CHECK ("local_tour_seasonal_pricing"."amount_paise" IS NULL OR "local_tour_seasonal_pricing"."amount_paise" >= 0),
	CONSTRAINT "chk_local_tour_seasonal_pricing_percentage_bps" CHECK ("local_tour_seasonal_pricing"."percentage_bps" IS NULL OR "local_tour_seasonal_pricing"."percentage_bps" >= 0),
	CONSTRAINT "chk_local_tour_seasonal_pricing_value_present" CHECK (("local_tour_seasonal_pricing"."adjustment_mode" = 'fixed_paise' AND "local_tour_seasonal_pricing"."amount_paise" IS NOT NULL) OR ("local_tour_seasonal_pricing"."adjustment_mode" = 'percentage_bps' AND "local_tour_seasonal_pricing"."percentage_bps" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" DROP CONSTRAINT "local_tour_enquiries_selected_vehicle_id_local_tour_vehicles_id_fk";
--> statement-breakpoint
ALTER TABLE "local_tour_package_hotels" DROP CONSTRAINT "local_tour_package_hotels_itinerary_day_id_local_tour_itinerary_days_id_fk";
--> statement-breakpoint
ALTER TABLE "local_tour_seasonal_pricing" ADD CONSTRAINT "local_tour_seasonal_pricing_package_id_local_tour_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."local_tour_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_seasonal_pricing" ADD CONSTRAINT "local_tour_seasonal_pricing_vehicle_id_local_tour_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."local_tour_vehicles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_seasonal_pricing" ADD CONSTRAINT "fk_local_tour_seasonal_pricing_package_vehicle" FOREIGN KEY ("package_id","vehicle_id") REFERENCES "public"."local_tour_vehicle_pricing"("package_id","vehicle_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_local_tour_seasonal_pricing_pkg_dates" ON "local_tour_seasonal_pricing" USING btree ("package_id","is_active","start_date","end_date");--> statement-breakpoint
CREATE INDEX "idx_local_tour_seasonal_pricing_vehicle_id" ON "local_tour_seasonal_pricing" USING btree ("vehicle_id");--> statement-breakpoint
CREATE INDEX "idx_local_tour_seasonal_pricing_pkg_priority" ON "local_tour_seasonal_pricing" USING btree ("package_id","priority");--> statement-breakpoint
ALTER TABLE "local_tour_bookings" ADD CONSTRAINT "fk_local_tour_bookings_package_vehicle" FOREIGN KEY ("package_id","selected_vehicle_id") REFERENCES "public"."local_tour_vehicle_pricing"("package_id","vehicle_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD CONSTRAINT "fk_local_tour_enquiries_package_vehicle" FOREIGN KEY ("package_id","selected_vehicle_id") REFERENCES "public"."local_tour_vehicle_pricing"("package_id","vehicle_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_itinerary_days" ADD CONSTRAINT "uq_local_tour_itinerary_days_package_id_id" UNIQUE("package_id","id");--> statement-breakpoint
ALTER TABLE "local_tour_package_hotels" ADD CONSTRAINT "fk_local_tour_package_hotels_package_day" FOREIGN KEY ("package_id","itinerary_day_id") REFERENCES "public"."local_tour_itinerary_days"("package_id","id") ON DELETE restrict ON UPDATE no action;