CREATE TABLE "calendar_credentials" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"secret_hash" text NOT NULL,
	"date_created" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	CONSTRAINT "calendar_credentials_secret_hash_unique" UNIQUE("secret_hash")
);
--> statement-breakpoint
CREATE TABLE "calendar_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"time_zone" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "meal_plan_caldav" (
	"entry_id" uuid PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"extra" text
);
--> statement-breakpoint
CREATE TABLE "meal_plan_changes" (
	"owner_user_id" text,
	"household_id" uuid,
	"entry_id" uuid NOT NULL,
	"name" text NOT NULL,
	"seq" bigserial NOT NULL,
	"deleted" boolean DEFAULT false NOT NULL,
	CONSTRAINT "meal_plan_changes_one_plan" CHECK (num_nonnulls("meal_plan_changes"."owner_user_id", "meal_plan_changes"."household_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "calendar_credentials" ADD CONSTRAINT "calendar_credentials_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "calendar_settings" ADD CONSTRAINT "calendar_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_plan_caldav" ADD CONSTRAINT "meal_plan_caldav_entry_id_meal_plan_entries_id_fk" FOREIGN KEY ("entry_id") REFERENCES "public"."meal_plan_entries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_plan_changes" ADD CONSTRAINT "meal_plan_changes_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_plan_changes" ADD CONSTRAINT "meal_plan_changes_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "calendar_credentials_user_idx" ON "calendar_credentials" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "calendar_credentials_feed_idx" ON "calendar_credentials" USING btree ("user_id") WHERE "calendar_credentials"."kind" = 'feed';--> statement-breakpoint
CREATE UNIQUE INDEX "meal_plan_changes_owner_idx" ON "meal_plan_changes" USING btree ("owner_user_id","entry_id") WHERE "meal_plan_changes"."owner_user_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "meal_plan_changes_household_idx" ON "meal_plan_changes" USING btree ("household_id","entry_id") WHERE "meal_plan_changes"."household_id" is not null;--> statement-breakpoint
CREATE INDEX "meal_plan_changes_owner_seq_idx" ON "meal_plan_changes" USING btree ("owner_user_id","seq");--> statement-breakpoint
CREATE INDEX "meal_plan_changes_household_seq_idx" ON "meal_plan_changes" USING btree ("household_id","seq");