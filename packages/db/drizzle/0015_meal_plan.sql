CREATE TABLE "meal_plan_entries" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_user_id" text,
	"household_id" uuid,
	"created_by_user_id" text,
	"start_date" date NOT NULL,
	"start_time" time NOT NULL,
	"meal_slot" text NOT NULL,
	"recipe_id" uuid,
	"name" text NOT NULL,
	"recipe_yield" double precision,
	"description" text,
	"version" integer DEFAULT 1 NOT NULL,
	"date_created" timestamp with time zone DEFAULT now() NOT NULL,
	"date_modified" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "meal_plan_entries_one_plan" CHECK (num_nonnulls("meal_plan_entries"."owner_user_id", "meal_plan_entries"."household_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "meal_plan_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"slots" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "meal_plan_entries" ADD CONSTRAINT "meal_plan_entries_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_plan_entries" ADD CONSTRAINT "meal_plan_entries_household_id_households_id_fk" FOREIGN KEY ("household_id") REFERENCES "public"."households"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_plan_entries" ADD CONSTRAINT "meal_plan_entries_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_plan_entries" ADD CONSTRAINT "meal_plan_entries_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_plan_settings" ADD CONSTRAINT "meal_plan_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meal_plan_entries_owner_idx" ON "meal_plan_entries" USING btree ("owner_user_id","start_date");--> statement-breakpoint
CREATE INDEX "meal_plan_entries_household_idx" ON "meal_plan_entries" USING btree ("household_id","start_date");--> statement-breakpoint
CREATE INDEX "meal_plan_entries_creator_idx" ON "meal_plan_entries" USING btree ("created_by_user_id","date_created");--> statement-breakpoint
CREATE INDEX "meal_plan_entries_recipe_idx" ON "meal_plan_entries" USING btree ("recipe_id");