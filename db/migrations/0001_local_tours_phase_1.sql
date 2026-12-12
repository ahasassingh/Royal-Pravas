CREATE TYPE "public"."local_tour_addon_pricing_type" AS ENUM('fixed', 'per_person');--> statement-breakpoint
CREATE TYPE "public"."local_tour_booking_status" AS ENUM('pending', 'confirmed', 'cancelled', 'completed');--> statement-breakpoint
CREATE TYPE "public"."local_tour_enquiry_status" AS ENUM('new', 'contacted', 'quoted', 'converted', 'closed');--> statement-breakpoint
CREATE TYPE "public"."local_tour_payment_status" AS ENUM('unpaid', 'pending', 'authorized', 'paid', 'failed', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."local_tour_pricing_adjustment_mode" AS ENUM('fixed_paise', 'percentage_bps');--> statement-breakpoint
CREATE TYPE "public"."local_tour_pricing_rule_type" AS ENUM('seasonal_override', 'surcharge', 'discount');--> statement-breakpoint
CREATE TABLE "local_tour_addons" (
	"id" serial PRIMARY KEY NOT NULL,
	"package_id" integer NOT NULL,
	"name" varchar(255) NOT NULL,
	"description" text,
	"price_paise" integer NOT NULL,
	"pricing_type" "local_tour_addon_pricing_type" DEFAULT 'fixed' NOT NULL,
	"is_optional" boolean DEFAULT true NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_local_tour_addons_price_paise" CHECK ("local_tour_addons"."price_paise" >= 0)
);
--> statement-breakpoint
CREATE TABLE "local_tour_bookings" (
	"id" serial PRIMARY KEY NOT NULL,
	"package_id" integer NOT NULL,
	"selected_vehicle_id" integer NOT NULL,
	"customer_name" varchar(255) NOT NULL,
	"phone" varchar(20) NOT NULL,
	"email" varchar(255) NOT NULL,
	"travel_date" date NOT NULL,
	"return_date" date,
	"passenger_count" integer DEFAULT 1 NOT NULL,
	"pickup_location" varchar(500) NOT NULL,
	"total_distance_km" integer,
	"quoted_price_paise" integer NOT NULL,
	"final_price_paise" integer,
	"booking_status" "local_tour_booking_status" DEFAULT 'pending' NOT NULL,
	"payment_status" "local_tour_payment_status" DEFAULT 'unpaid' NOT NULL,
	"itinerary_snapshot" jsonb NOT NULL,
	"pricing_snapshot" jsonb NOT NULL,
	"customer_notes" text,
	"admin_notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_local_tour_bookings_passenger_count" CHECK ("local_tour_bookings"."passenger_count" > 0),
	CONSTRAINT "chk_local_tour_bookings_total_distance_km" CHECK ("local_tour_bookings"."total_distance_km" IS NULL OR "local_tour_bookings"."total_distance_km" >= 0),
	CONSTRAINT "chk_local_tour_bookings_quoted_price_paise" CHECK ("local_tour_bookings"."quoted_price_paise" >= 0),
	CONSTRAINT "chk_local_tour_bookings_final_price_paise" CHECK ("local_tour_bookings"."final_price_paise" IS NULL OR "local_tour_bookings"."final_price_paise" >= 0)
);
--> statement-breakpoint
CREATE TABLE "local_tour_enquiries" (
	"id" serial PRIMARY KEY NOT NULL,
	"package_id" integer NOT NULL,
	"customer_name" varchar(255) NOT NULL,
	"phone" varchar(20) NOT NULL,
	"email" varchar(255) NOT NULL,
	"travel_date" date,
	"return_date" date,
	"passenger_count" integer DEFAULT 1 NOT NULL,
	"selected_vehicle_id" integer,
	"message" text,
	"status" "local_tour_enquiry_status" DEFAULT 'new' NOT NULL,
	"admin_notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_local_tour_enquiries_passenger_count" CHECK ("local_tour_enquiries"."passenger_count" > 0)
);
--> statement-breakpoint
CREATE TABLE "local_tour_hotels" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(255) NOT NULL,
	"location" varchar(255) NOT NULL,
	"address" text,
	"description" text,
	"image" varchar(500),
	"hotel_category" varchar(100),
	"contact_information" jsonb,
	"amenities" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "local_tour_itinerary_days" (
	"id" serial PRIMARY KEY NOT NULL,
	"package_id" integer NOT NULL,
	"day_number" integer NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_local_tour_itinerary_days_package_day" UNIQUE("package_id","day_number"),
	CONSTRAINT "uq_local_tour_itinerary_days_package_id_id" UNIQUE("package_id","id"),
	CONSTRAINT "chk_local_tour_itinerary_days_day_number" CHECK ("local_tour_itinerary_days"."day_number" > 0)
);
--> statement-breakpoint
CREATE TABLE "local_tour_itinerary_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"itinerary_day_id" integer NOT NULL,
	"title" varchar(255) NOT NULL,
	"description" text,
	"location" varchar(255),
	"arrival_time" varchar(50),
	"departure_time" varchar(50),
	"activity_type" varchar(50) DEFAULT 'sightseeing' NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_local_tour_itinerary_items_display_order" CHECK ("local_tour_itinerary_items"."display_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "local_tour_package_hotels" (
	"id" serial PRIMARY KEY NOT NULL,
	"package_id" integer NOT NULL,
	"hotel_id" integer NOT NULL,
	"itinerary_day_id" integer,
	"check_in_time" varchar(50),
	"check_out_time" varchar(50),
	"room_information" varchar(255),
	"notes" text,
	"display_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_local_tour_package_hotels_display_order" CHECK ("local_tour_package_hotels"."display_order" >= 0)
);
--> statement-breakpoint
CREATE TABLE "local_tour_packages" (
	"id" serial PRIMARY KEY NOT NULL,
	"title" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"departure_city" varchar(120) DEFAULT 'Pune' NOT NULL,
	"destination" varchar(255) NOT NULL,
	"short_description" varchar(500),
	"description" text,
	"duration_days" integer NOT NULL,
	"duration_nights" integer DEFAULT 0 NOT NULL,
	"total_distance_km" integer,
	"hero_image" varchar(500),
	"gallery_images" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"inclusions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"exclusions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"important_information" text,
	"cancellation_policy" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "local_tour_packages_slug_unique" UNIQUE("slug"),
	CONSTRAINT "chk_local_tour_packages_duration_days" CHECK ("local_tour_packages"."duration_days" > 0),
	CONSTRAINT "chk_local_tour_packages_duration_nights" CHECK ("local_tour_packages"."duration_nights" >= 0),
	CONSTRAINT "chk_local_tour_packages_total_distance_km" CHECK ("local_tour_packages"."total_distance_km" IS NULL OR "local_tour_packages"."total_distance_km" >= 0)
);
--> statement-breakpoint
CREATE TABLE "local_tour_payments" (
	"id" serial PRIMARY KEY NOT NULL,
	"booking_id" integer NOT NULL,
	"payment_provider" varchar(50) DEFAULT 'razorpay' NOT NULL,
	"provider_order_id" varchar(255),
	"provider_payment_id" varchar(255),
	"amount_paise" integer NOT NULL,
	"currency" varchar(10) DEFAULT 'INR' NOT NULL,
	"payment_status" "local_tour_payment_status" DEFAULT 'pending' NOT NULL,
	"signature_verified_at" timestamp,
	"webhook_event_id" varchar(255),
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_local_tour_payments_provider_order" UNIQUE("payment_provider","provider_order_id"),
	CONSTRAINT "uq_local_tour_payments_provider_payment" UNIQUE("payment_provider","provider_payment_id"),
	CONSTRAINT "uq_local_tour_payments_webhook_event" UNIQUE("payment_provider","webhook_event_id"),
	CONSTRAINT "chk_local_tour_payments_amount_paise" CHECK ("local_tour_payments"."amount_paise" >= 0)
);
--> statement-breakpoint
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
CREATE TABLE "local_tour_vehicle_pricing" (
	"id" serial PRIMARY KEY NOT NULL,
	"package_id" integer NOT NULL,
	"vehicle_id" integer NOT NULL,
	"base_price_paise" integer NOT NULL,
	"included_km" integer DEFAULT 0 NOT NULL,
	"extra_km_rate_paise" integer DEFAULT 0 NOT NULL,
	"driver_allowance_paise" integer DEFAULT 0 NOT NULL,
	"additional_charges_paise" integer DEFAULT 0 NOT NULL,
	"pricing_notes" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_local_tour_vehicle_pricing_package_vehicle" UNIQUE("package_id","vehicle_id"),
	CONSTRAINT "chk_local_tour_vehicle_pricing_base_price_paise" CHECK ("local_tour_vehicle_pricing"."base_price_paise" >= 0),
	CONSTRAINT "chk_local_tour_vehicle_pricing_included_km" CHECK ("local_tour_vehicle_pricing"."included_km" >= 0),
	CONSTRAINT "chk_local_tour_vehicle_pricing_extra_km_rate_paise" CHECK ("local_tour_vehicle_pricing"."extra_km_rate_paise" >= 0),
	CONSTRAINT "chk_local_tour_vehicle_pricing_driver_allowance_paise" CHECK ("local_tour_vehicle_pricing"."driver_allowance_paise" >= 0),
	CONSTRAINT "chk_local_tour_vehicle_pricing_additional_charges_paise" CHECK ("local_tour_vehicle_pricing"."additional_charges_paise" >= 0)
);
--> statement-breakpoint
CREATE TABLE "local_tour_vehicles" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(120) NOT NULL,
	"category" varchar(100) NOT NULL,
	"description" text,
	"image" varchar(500),
	"passenger_capacity" integer NOT NULL,
	"luggage_capacity" integer DEFAULT 0 NOT NULL,
	"vehicle_features" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "chk_local_tour_vehicles_passenger_capacity" CHECK ("local_tour_vehicles"."passenger_capacity" > 0),
	CONSTRAINT "chk_local_tour_vehicles_luggage_capacity" CHECK ("local_tour_vehicles"."luggage_capacity" >= 0)
);
--> statement-breakpoint
ALTER TABLE "local_tour_addons" ADD CONSTRAINT "local_tour_addons_package_id_local_tour_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."local_tour_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_bookings" ADD CONSTRAINT "local_tour_bookings_package_id_local_tour_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."local_tour_packages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_bookings" ADD CONSTRAINT "local_tour_bookings_selected_vehicle_id_local_tour_vehicles_id_fk" FOREIGN KEY ("selected_vehicle_id") REFERENCES "public"."local_tour_vehicles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_bookings" ADD CONSTRAINT "fk_local_tour_bookings_package_vehicle" FOREIGN KEY ("package_id","selected_vehicle_id") REFERENCES "public"."local_tour_vehicle_pricing"("package_id","vehicle_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD CONSTRAINT "local_tour_enquiries_package_id_local_tour_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."local_tour_packages"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD CONSTRAINT "fk_local_tour_enquiries_package_vehicle" FOREIGN KEY ("package_id","selected_vehicle_id") REFERENCES "public"."local_tour_vehicle_pricing"("package_id","vehicle_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_itinerary_days" ADD CONSTRAINT "local_tour_itinerary_days_package_id_local_tour_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."local_tour_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_itinerary_items" ADD CONSTRAINT "local_tour_itinerary_items_itinerary_day_id_local_tour_itinerary_days_id_fk" FOREIGN KEY ("itinerary_day_id") REFERENCES "public"."local_tour_itinerary_days"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_package_hotels" ADD CONSTRAINT "local_tour_package_hotels_package_id_local_tour_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."local_tour_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_package_hotels" ADD CONSTRAINT "local_tour_package_hotels_hotel_id_local_tour_hotels_id_fk" FOREIGN KEY ("hotel_id") REFERENCES "public"."local_tour_hotels"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_package_hotels" ADD CONSTRAINT "fk_local_tour_package_hotels_package_day" FOREIGN KEY ("package_id","itinerary_day_id") REFERENCES "public"."local_tour_itinerary_days"("package_id","id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_payments" ADD CONSTRAINT "local_tour_payments_booking_id_local_tour_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."local_tour_bookings"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_seasonal_pricing" ADD CONSTRAINT "local_tour_seasonal_pricing_package_id_local_tour_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."local_tour_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_seasonal_pricing" ADD CONSTRAINT "local_tour_seasonal_pricing_vehicle_id_local_tour_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."local_tour_vehicles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_seasonal_pricing" ADD CONSTRAINT "fk_local_tour_seasonal_pricing_package_vehicle" FOREIGN KEY ("package_id","vehicle_id") REFERENCES "public"."local_tour_vehicle_pricing"("package_id","vehicle_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_vehicle_pricing" ADD CONSTRAINT "local_tour_vehicle_pricing_package_id_local_tour_packages_id_fk" FOREIGN KEY ("package_id") REFERENCES "public"."local_tour_packages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_vehicle_pricing" ADD CONSTRAINT "local_tour_vehicle_pricing_vehicle_id_local_tour_vehicles_id_fk" FOREIGN KEY ("vehicle_id") REFERENCES "public"."local_tour_vehicles"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_local_tour_addons_package_id" ON "local_tour_addons" USING btree ("package_id");--> statement-breakpoint
CREATE INDEX "idx_local_tour_addons_package_active" ON "local_tour_addons" USING btree ("package_id","is_active");--> statement-breakpoint
CREATE INDEX "idx_local_tour_bookings_package_id" ON "local_tour_bookings" USING btree ("package_id");--> statement-breakpoint
CREATE INDEX "idx_local_tour_bookings_vehicle_id" ON "local_tour_bookings" USING btree ("selected_vehicle_id");--> statement-breakpoint
CREATE INDEX "idx_local_tour_bookings_status_created" ON "local_tour_bookings" USING btree ("booking_status","created_at");--> statement-breakpoint
CREATE INDEX "idx_local_tour_bookings_payment_status" ON "local_tour_bookings" USING btree ("payment_status");--> statement-breakpoint
CREATE INDEX "idx_local_tour_enquiries_package_id" ON "local_tour_enquiries" USING btree ("package_id");--> statement-breakpoint
CREATE INDEX "idx_local_tour_enquiries_vehicle_id" ON "local_tour_enquiries" USING btree ("selected_vehicle_id");--> statement-breakpoint
CREATE INDEX "idx_local_tour_enquiries_status_created" ON "local_tour_enquiries" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "idx_local_tour_hotels_is_active" ON "local_tour_hotels" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "idx_local_tour_hotels_location" ON "local_tour_hotels" USING btree ("location");--> statement-breakpoint
CREATE INDEX "idx_local_tour_itinerary_days_package_order" ON "local_tour_itinerary_days" USING btree ("package_id","day_number");--> statement-breakpoint
CREATE INDEX "idx_local_tour_itinerary_items_day_order" ON "local_tour_itinerary_items" USING btree ("itinerary_day_id","display_order");--> statement-breakpoint
CREATE INDEX "idx_local_tour_package_hotels_package_id" ON "local_tour_package_hotels" USING btree ("package_id");--> statement-breakpoint
CREATE INDEX "idx_local_tour_package_hotels_hotel_id" ON "local_tour_package_hotels" USING btree ("hotel_id");--> statement-breakpoint
CREATE INDEX "idx_local_tour_package_hotels_day_id" ON "local_tour_package_hotels" USING btree ("itinerary_day_id");--> statement-breakpoint
CREATE INDEX "idx_local_tour_package_hotels_package_order" ON "local_tour_package_hotels" USING btree ("package_id","display_order");--> statement-breakpoint
CREATE INDEX "idx_local_tour_packages_departure_city" ON "local_tour_packages" USING btree ("departure_city");--> statement-breakpoint
CREATE INDEX "idx_local_tour_packages_is_active" ON "local_tour_packages" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "idx_local_tour_packages_city_active" ON "local_tour_packages" USING btree ("departure_city","is_active");--> statement-breakpoint
CREATE INDEX "idx_local_tour_payments_booking_id" ON "local_tour_payments" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "idx_local_tour_payments_provider_order_id" ON "local_tour_payments" USING btree ("provider_order_id");--> statement-breakpoint
CREATE INDEX "idx_local_tour_payments_provider_payment_id" ON "local_tour_payments" USING btree ("provider_payment_id");--> statement-breakpoint
CREATE INDEX "idx_local_tour_payments_status_created" ON "local_tour_payments" USING btree ("payment_status","created_at");--> statement-breakpoint
CREATE INDEX "idx_local_tour_seasonal_pricing_pkg_dates" ON "local_tour_seasonal_pricing" USING btree ("package_id","is_active","start_date","end_date");--> statement-breakpoint
CREATE INDEX "idx_local_tour_seasonal_pricing_vehicle_id" ON "local_tour_seasonal_pricing" USING btree ("vehicle_id");--> statement-breakpoint
CREATE INDEX "idx_local_tour_seasonal_pricing_pkg_priority" ON "local_tour_seasonal_pricing" USING btree ("package_id","priority");--> statement-breakpoint
CREATE INDEX "idx_local_tour_vehicle_pricing_package_id" ON "local_tour_vehicle_pricing" USING btree ("package_id");--> statement-breakpoint
CREATE INDEX "idx_local_tour_vehicle_pricing_vehicle_id" ON "local_tour_vehicle_pricing" USING btree ("vehicle_id");--> statement-breakpoint
CREATE INDEX "idx_local_tour_vehicle_pricing_package_active" ON "local_tour_vehicle_pricing" USING btree ("package_id","is_active");--> statement-breakpoint
CREATE INDEX "idx_local_tour_vehicles_is_active" ON "local_tour_vehicles" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "idx_local_tour_vehicles_category" ON "local_tour_vehicles" USING btree ("category");