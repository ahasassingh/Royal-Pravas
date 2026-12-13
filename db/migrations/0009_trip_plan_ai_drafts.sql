CREATE TABLE "trip_plan_ai_drafts" (
	"id" serial PRIMARY KEY NOT NULL,
	"trip_plan_id" integer NOT NULL,
	"status" varchar(30) DEFAULT 'pending_review' NOT NULL,
	"model" varchar(80) NOT NULL,
	"additional_instructions" text,
	"draft_payload" jsonb NOT NULL,
	"generated_by" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_trip_plan_ai_drafts_plan_id" UNIQUE("trip_plan_id")
);
--> statement-breakpoint
ALTER TABLE "trip_plan_ai_drafts" ADD CONSTRAINT "trip_plan_ai_drafts_trip_plan_id_trip_plans_id_fk" FOREIGN KEY ("trip_plan_id") REFERENCES "public"."trip_plans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_plan_ai_drafts" ADD CONSTRAINT "trip_plan_ai_drafts_generated_by_users_id_fk" FOREIGN KEY ("generated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_trip_plan_ai_drafts_status" ON "trip_plan_ai_drafts" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_trip_plan_ai_drafts_generated_by" ON "trip_plan_ai_drafts" USING btree ("generated_by");