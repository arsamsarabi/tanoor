ALTER TABLE "users" ADD COLUMN "welcome_done" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Accounts that already exist know their way around: the welcome is for new ones only.
UPDATE "users" SET "welcome_done" = true;
