-- Phase LT-R3: Shared non-personal attraction-to-attraction route cache

CREATE TABLE IF NOT EXISTS "local_tour_route_cache" (
  "cache_key" varchar(255) PRIMARY KEY NOT NULL,
  "provider" varchar(30) NOT NULL,
  "profile" varchar(30) NOT NULL,
  "distance_metres" integer,
  "duration_seconds" integer,
  "status" varchar(30) NOT NULL,
  "expires_at" timestamp NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_lt_route_cache_expires"
  ON "local_tour_route_cache" ("expires_at");
