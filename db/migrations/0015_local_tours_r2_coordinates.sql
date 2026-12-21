-- Phase LT-R2: Attraction & Hotel Coordinate Provenance + Road Access Points

ALTER TABLE "local_tour_attractions"
  ADD COLUMN IF NOT EXISTS "coordinate_source" varchar(30) DEFAULT 'unknown' NOT NULL,
  ADD COLUMN IF NOT EXISTS "coordinate_verification_status" varchar(30) DEFAULT 'unverified' NOT NULL,
  ADD COLUMN IF NOT EXISTS "coordinate_provider_id" varchar(200),
  ADD COLUMN IF NOT EXISTS "coordinate_resolved_at" timestamp,
  ADD COLUMN IF NOT EXISTS "road_accessible" boolean DEFAULT true NOT NULL,
  ADD COLUMN IF NOT EXISTS "road_access_label" varchar(255),
  ADD COLUMN IF NOT EXISTS "road_access_latitude" numeric(9, 6),
  ADD COLUMN IF NOT EXISTS "road_access_longitude" numeric(9, 6),
  ADD COLUMN IF NOT EXISTS "same_stop_group_key" varchar(120);

ALTER TABLE "local_tour_hotels"
  ADD COLUMN IF NOT EXISTS "latitude" numeric(9, 6),
  ADD COLUMN IF NOT EXISTS "longitude" numeric(9, 6),
  ADD COLUMN IF NOT EXISTS "coordinate_source" varchar(30) DEFAULT 'unknown' NOT NULL,
  ADD COLUMN IF NOT EXISTS "coordinate_verification_status" varchar(30) DEFAULT 'unverified' NOT NULL;
