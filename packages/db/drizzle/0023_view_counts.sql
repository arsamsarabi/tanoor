CREATE TABLE "recipe_view_visitors" (
	"recipe_id" uuid NOT NULL,
	"visitor" text NOT NULL,
	"day" date NOT NULL,
	CONSTRAINT "recipe_view_visitors_recipe_id_visitor_day_pk" PRIMARY KEY("recipe_id","visitor","day")
);
--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "view_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "recipe_view_visitors" ADD CONSTRAINT "recipe_view_visitors_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recipe_view_visitors_day_idx" ON "recipe_view_visitors" USING btree ("day");