CREATE TABLE "ai_rate_limits" (
	"rate_key" varchar(128) PRIMARY KEY NOT NULL,
	"window_start" timestamp NOT NULL,
	"request_count" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_ai_rate_limits_window_start" ON "ai_rate_limits" USING btree ("window_start");