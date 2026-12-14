CREATE TABLE "local_tour_intercity_travel_times" (
	"id" serial PRIMARY KEY NOT NULL,
	"origin_city" varchar(150) NOT NULL,
	"origin_city_key" varchar(120) NOT NULL,
	"destination" varchar(150) NOT NULL,
	"destination_key" varchar(120) NOT NULL,
	"destination_entry_zone" varchar(120),
	"destination_entry_zone_key" varchar(120) DEFAULT '' NOT NULL,
	"estimated_minutes" integer NOT NULL,
	"estimated_distance_km" numeric(8, 2),
	"estimate_source" varchar(40) DEFAULT 'admin_configured' NOT NULL,
	"verification_status" varchar(30) DEFAULT 'unverified' NOT NULL,
	"last_verified_at" date,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_lt_intercity_travel_times_route" UNIQUE("origin_city_key","destination_key","destination_entry_zone_key"),
	CONSTRAINT "chk_lt_intercity_travel_times_mins" CHECK ("local_tour_intercity_travel_times"."estimated_minutes" > 0 AND "local_tour_intercity_travel_times"."estimated_minutes" <= 2880),
	CONSTRAINT "chk_lt_intercity_travel_times_dist" CHECK ("local_tour_intercity_travel_times"."estimated_distance_km" IS NULL OR "local_tour_intercity_travel_times"."estimated_distance_km" >= 0)
);
--> statement-breakpoint
CREATE INDEX "idx_lt_intercity_travel_times_od" ON "local_tour_intercity_travel_times" USING btree ("origin_city_key","destination_key");