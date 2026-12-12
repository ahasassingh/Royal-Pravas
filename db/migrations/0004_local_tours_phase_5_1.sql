CREATE TYPE "public"."local_tour_quote_acceptance_method" AS ENUM('whatsapp', 'phone', 'email', 'in_person');--> statement-breakpoint
CREATE TYPE "public"."local_tour_quote_acceptance_status" AS ENUM('pending', 'accepted', 'rejected');--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "quote_adjustment_reason" text;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "quote_acceptance_status" "local_tour_quote_acceptance_status" DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "quote_accepted_at" timestamp;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "quote_acceptance_method" "local_tour_quote_acceptance_method";--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "quote_acceptance_recorded_by" varchar(255);--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "quote_rejection_reason" text;--> statement-breakpoint
CREATE INDEX "idx_local_tour_enquiries_quote_acceptance" ON "local_tour_enquiries" USING btree ("quote_acceptance_status");