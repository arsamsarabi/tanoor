CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_user_id" text NOT NULL,
	"name" text NOT NULL,
	"date_created" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "collection_recipes" (
	"collection_id" uuid NOT NULL,
	"recipe_id" uuid NOT NULL,
	"date_added" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collection_recipes_collection_id_recipe_id_pk" PRIMARY KEY("collection_id","recipe_id")
);
--> statement-breakpoint
CREATE TABLE "collections" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_user_id" text NOT NULL,
	"name" text NOT NULL,
	"date_created" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recipe_favourites" (
	"user_id" text NOT NULL,
	"recipe_id" uuid NOT NULL,
	"date_created" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipe_favourites_user_id_recipe_id_pk" PRIMARY KEY("user_id","recipe_id")
);
--> statement-breakpoint
CREATE TABLE "recipe_tags" (
	"recipe_id" uuid NOT NULL,
	"tag_id" uuid NOT NULL,
	CONSTRAINT "recipe_tags_recipe_id_tag_id_pk" PRIMARY KEY("recipe_id","tag_id")
);
--> statement-breakpoint
CREATE TABLE "tags" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_user_id" text NOT NULL,
	"name" text NOT NULL,
	"date_created" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "ingredient_text" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "total_minutes" integer;--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "category_id" uuid;--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "search_vector" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('simple', coalesce(name, '')), 'A') || setweight(to_tsvector('simple', coalesce(description, '')), 'B') || setweight(to_tsvector('simple', coalesce(ingredient_text, '')), 'C')) STORED;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_recipes" ADD CONSTRAINT "collection_recipes_collection_id_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_recipes" ADD CONSTRAINT "collection_recipes_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collections" ADD CONSTRAINT "collections_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_favourites" ADD CONSTRAINT "recipe_favourites_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_favourites" ADD CONSTRAINT "recipe_favourites_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_tags" ADD CONSTRAINT "recipe_tags_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_tags" ADD CONSTRAINT "recipe_tags_tag_id_tags_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."tags"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tags" ADD CONSTRAINT "tags_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "categories_owner_name_idx" ON "categories" USING btree ("owner_user_id",lower("name"));--> statement-breakpoint
CREATE INDEX "collection_recipes_recipe_idx" ON "collection_recipes" USING btree ("recipe_id");--> statement-breakpoint
CREATE UNIQUE INDEX "collections_owner_name_idx" ON "collections" USING btree ("owner_user_id",lower("name"));--> statement-breakpoint
CREATE INDEX "recipe_favourites_recipe_idx" ON "recipe_favourites" USING btree ("recipe_id");--> statement-breakpoint
CREATE INDEX "recipe_tags_tag_idx" ON "recipe_tags" USING btree ("tag_id");--> statement-breakpoint
CREATE UNIQUE INDEX "tags_owner_name_idx" ON "tags" USING btree ("owner_user_id",lower("name"));--> statement-breakpoint
ALTER TABLE "recipes" ADD CONSTRAINT "recipes_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recipes_search_idx" ON "recipes" USING gin ("search_vector");--> statement-breakpoint
CREATE INDEX "recipes_public_published_idx" ON "recipes" USING btree ("date_published" desc,"id" desc) WHERE "recipes"."visibility" = 'public';--> statement-breakpoint
CREATE INDEX "recipes_public_modified_idx" ON "recipes" USING btree ("date_modified" desc,"id" desc) WHERE "recipes"."visibility" = 'public';--> statement-breakpoint
CREATE INDEX "recipes_parent_idx" ON "recipes" USING btree ("parent_recipe_id");--> statement-breakpoint
CREATE INDEX "recipes_category_idx" ON "recipes" USING btree ("category_id");
--> statement-breakpoint
-- Hand-written backfills for rows that predate this migration (drizzle-kit does not generate data changes).
UPDATE "recipes" SET "ingredient_text" = coalesce((
	SELECT string_agg(n, ' ') FROM (
		SELECT i->>'name' AS n FROM jsonb_array_elements("recipes"."recipe_ingredient") s, jsonb_array_elements(s->'items') i
		UNION ALL
		SELECT a->>'name' FROM jsonb_array_elements("recipes"."recipe_ingredient") s, jsonb_array_elements(s->'items') i, jsonb_array_elements(i->'alternatives') a
	) x
), '');--> statement-breakpoint
CREATE FUNCTION pg_temp.iso_minutes(d text) RETURNS integer LANGUAGE sql IMMUTABLE AS $$
	SELECT coalesce(substring(d from '(\d+)D')::int, 0) * 1440 + coalesce(substring(d from '(\d+)H')::int, 0) * 60 + coalesce(substring(d from '(\d+)M')::int, 0)
$$;--> statement-breakpoint
UPDATE "recipes" SET "total_minutes" = CASE
	WHEN "total_time" IS NOT NULL THEN pg_temp.iso_minutes("total_time")
	WHEN "prep_time" IS NOT NULL OR "cook_time" IS NOT NULL THEN coalesce(pg_temp.iso_minutes("prep_time"), 0) + coalesce(pg_temp.iso_minutes("cook_time"), 0)
END;--> statement-breakpoint
UPDATE "recipes" SET "date_published" = "date_modified" WHERE "visibility" = 'public' AND "date_published" IS NULL;
