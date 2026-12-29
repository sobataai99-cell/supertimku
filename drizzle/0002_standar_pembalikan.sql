ALTER TABLE "activity_log" ADD COLUMN "snapshot" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "activity_log" ADD COLUMN "reversal_of" integer;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "activity_log_reversal_of_unique" ON "activity_log" ("reversal_of") WHERE "reversal_of" IS NOT NULL;
