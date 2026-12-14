ALTER TABLE "local_tour_attractions" ADD COLUMN "transport_mode" varchar(30) DEFAULT 'road' NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "notification_status" varchar(20) DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "local_tour_enquiries" ADD COLUMN "notification_error" text;