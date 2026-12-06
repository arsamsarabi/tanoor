CREATE TABLE "recipe_versions" (
	"id" uuid PRIMARY KEY NOT NULL,
	"recipe_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"snapshot" jsonb NOT NULL,
	"changed_fields" text[] NOT NULL,
	"editor_user_id" text,
	"date_created" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipe_versions_recipe_version_unique" UNIQUE("recipe_id","version")
);
--> statement-breakpoint
CREATE TABLE "recipes" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_user_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"image" text,
	"recipe_ingredient" jsonb NOT NULL,
	"recipe_instructions" jsonb NOT NULL,
	"recipe_yield" jsonb,
	"prep_time" text,
	"cook_time" text,
	"total_time" text,
	"recipe_cuisine" text,
	"suitable_for_diet" text[] NOT NULL,
	"allergens" text[] NOT NULL,
	"difficulty" text,
	"notes" text,
	"citation" text,
	"additional_property" jsonb NOT NULL,
	"visibility" text DEFAULT 'private' NOT NULL,
	"parent_recipe_id" uuid,
	"adapted_from_version_id" uuid,
	"version" integer DEFAULT 1 NOT NULL,
	"date_created" timestamp with time zone DEFAULT now() NOT NULL,
	"date_modified" timestamp with time zone DEFAULT now() NOT NULL,
	"date_published" timestamp with time zone,
	CONSTRAINT "recipes_suitable_for_diet_vocab" CHECK ("recipes"."suitable_for_diet" <@ ARRAY['GlutenFreeDiet','HalalDiet','HinduDiet','KosherDiet','LowLactoseDiet','VeganDiet','VegetarianDiet']::text[]),
	CONSTRAINT "recipes_allergens_vocab" CHECK ("recipes"."allergens" <@ ARRAY['celery','cereals_containing_gluten','crustaceans','eggs','fish','lupin','milk','molluscs','mustard','tree_nuts','peanuts','sesame','soya','sulphites']::text[])
);
--> statement-breakpoint
CREATE TABLE "user_preferences" (
	"user_id" text PRIMARY KEY NOT NULL,
	"suitable_for_diet" text[] NOT NULL,
	"allergens" text[] NOT NULL,
	CONSTRAINT "user_preferences_suitable_for_diet_vocab" CHECK ("user_preferences"."suitable_for_diet" <@ ARRAY['GlutenFreeDiet','HalalDiet','HinduDiet','KosherDiet','LowLactoseDiet','VeganDiet','VegetarianDiet']::text[]),
	CONSTRAINT "user_preferences_allergens_vocab" CHECK ("user_preferences"."allergens" <@ ARRAY['celery','cereals_containing_gluten','crustaceans','eggs','fish','lupin','milk','molluscs','mustard','tree_nuts','peanuts','sesame','soya','sulphites']::text[])
);
--> statement-breakpoint
ALTER TABLE "recipe_versions" ADD CONSTRAINT "recipe_versions_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_versions" ADD CONSTRAINT "recipe_versions_editor_user_id_users_id_fk" FOREIGN KEY ("editor_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recipes_owner_modified_idx" ON "recipes" USING btree ("owner_user_id","date_modified");--> statement-breakpoint
CREATE INDEX "recipes_suitable_for_diet_idx" ON "recipes" USING gin ("suitable_for_diet");--> statement-breakpoint
CREATE INDEX "recipes_allergens_idx" ON "recipes" USING gin ("allergens");--> statement-breakpoint
ALTER TABLE "instance_settings" DROP COLUMN "default_visibility";