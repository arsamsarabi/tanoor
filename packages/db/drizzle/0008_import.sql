CREATE TABLE "recipe_imports" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_user_id" text NOT NULL,
	"url" text NOT NULL,
	"state" text DEFAULT 'pending' NOT NULL,
	"failure" text,
	"recipe_id" uuid,
	"date_created" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipe_imports_state_vocab" CHECK ("recipe_imports"."state" in ('pending','processing','ready','failed')),
	CONSTRAINT "recipe_imports_failure_vocab" CHECK ("recipe_imports"."failure" is null or "recipe_imports"."failure" in ('unreachable','too_large','no_recipe','video_unavailable'))
);
--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "is_based_on_url" text;--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "unverified_fields" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "unparsed_ingredient_ids" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "recipe_imports" ADD CONSTRAINT "recipe_imports_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_imports" ADD CONSTRAINT "recipe_imports_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recipe_imports_owner_idx" ON "recipe_imports" USING btree ("owner_user_id","date_created");