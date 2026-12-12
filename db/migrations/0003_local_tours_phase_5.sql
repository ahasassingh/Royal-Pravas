ALTER TABLE "local_tour_bookings" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_bookings" ADD COLUMN "enquiry_id" integer;--> statement-breakpoint
ALTER TABLE "local_tour_bookings" ADD COLUMN "adults" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_bookings" ADD COLUMN "children" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_bookings" ADD COLUMN "idempotency_key" varchar(128);--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "adults" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "children" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "pickup_location" varchar(500);--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "indicative_price_paise" integer;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "quoted_price_paise" integer;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "vehicle_availability_confirmed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "hotel_availability_confirmed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "availability_confirmed_at" timestamp;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "availability_confirmed_by" varchar(255);--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "quote_confirmed_at" timestamp;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "itinerary_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "pricing_snapshot" jsonb;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "idempotency_key" varchar(128);--> statement-breakpoint
ALTER TABLE "local_tour_bookings" ADD CONSTRAINT "local_tour_bookings_enquiry_id_local_tour_enquiries_id_fk" FOREIGN KEY ("enquiry_id") REFERENCES "public"."local_tour_enquiries"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "local_tour_bookings" ADD CONSTRAINT "uq_local_tour_bookings_enquiry_id" UNIQUE("enquiry_id");--> statement-breakpoint
ALTER TABLE "local_tour_bookings" ADD CONSTRAINT "uq_local_tour_bookings_idempotency_key" UNIQUE("idempotency_key");--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD CONSTRAINT "uq_local_tour_enquiries_idempotency_key" UNIQUE("idempotency_key");--> statement-breakpoint
ALTER TABLE "local_tour_bookings" ADD CONSTRAINT "chk_local_tour_bookings_adults" CHECK ("local_tour_bookings"."adults" > 0);--> statement-breakpoint
ALTER TABLE "local_tour_bookings" ADD CONSTRAINT "chk_local_tour_bookings_children" CHECK ("local_tour_bookings"."children" >= 0);--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD CONSTRAINT "chk_local_tour_enquiries_adults" CHECK ("local_tour_enquiries"."adults" > 0);--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD CONSTRAINT "chk_local_tour_enquiries_children" CHECK ("local_tour_enquiries"."children" >= 0);--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD CONSTRAINT "chk_local_tour_enquiries_indicative_price_paise" CHECK ("local_tour_enquiries"."indicative_price_paise" IS NULL OR "local_tour_enquiries"."indicative_price_paise" >= 0);--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD CONSTRAINT "chk_local_tour_enquiries_quoted_price_paise" CHECK ("local_tour_enquiries"."quoted_price_paise" IS NULL OR "local_tour_enquiries"."quoted_price_paise" >= 0);