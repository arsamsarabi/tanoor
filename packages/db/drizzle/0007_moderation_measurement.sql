CREATE TABLE "recipe_reports" (
	"id" uuid PRIMARY KEY NOT NULL,
	"recipe_id" uuid NOT NULL,
	"reporter_user_id" text NOT NULL,
	"reason" text NOT NULL,
	"note" text,
	"status" text DEFAULT 'open' NOT NULL,
	"date_created" timestamp with time zone DEFAULT now() NOT NULL,
	"date_resolved" timestamp with time zone,
	CONSTRAINT "recipe_reports_recipe_reporter_unique" UNIQUE("recipe_id","reporter_user_id"),
	CONSTRAINT "recipe_reports_reason_vocab" CHECK ("recipe_reports"."reason" in ('spam','offensive','copyright','other')),
	CONSTRAINT "recipe_reports_status_vocab" CHECK ("recipe_reports"."status" in ('open','resolved'))
);
--> statement-breakpoint
ALTER TABLE "instance_settings" ADD COLUMN "default_measurement" text DEFAULT 'metric' NOT NULL;--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "hidden_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD COLUMN "measurement" text;--> statement-breakpoint
ALTER TABLE "recipe_reports" ADD CONSTRAINT "recipe_reports_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_reports" ADD CONSTRAINT "recipe_reports_reporter_user_id_users_id_fk" FOREIGN KEY ("reporter_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recipe_reports_status_idx" ON "recipe_reports" USING btree ("status","date_created");--> statement-breakpoint
ALTER TABLE "instance_settings" ADD CONSTRAINT "instance_settings_measurement_vocab" CHECK ("instance_settings"."default_measurement" in ('metric','imperial','as_authored'));--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_measurement_vocab" CHECK ("user_preferences"."measurement" is null or "user_preferences"."measurement" in ('metric','imperial','as_authored'));