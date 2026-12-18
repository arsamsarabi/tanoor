CREATE TABLE "recipe_reviews" (
	"recipe_id" uuid NOT NULL,
	"author_user_id" text NOT NULL,
	"rating" smallint NOT NULL,
	"text" text,
	"date_created" timestamp with time zone DEFAULT now() NOT NULL,
	"date_modified" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recipe_reviews_recipe_id_author_user_id_pk" PRIMARY KEY("recipe_id","author_user_id"),
	CONSTRAINT "recipe_reviews_rating" CHECK ("recipe_reviews"."rating" between 1 and 5)
);
--> statement-breakpoint
ALTER TABLE "recipe_reviews" ADD CONSTRAINT "recipe_reviews_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_reviews" ADD CONSTRAINT "recipe_reviews_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recipe_reviews_author_idx" ON "recipe_reviews" USING btree ("author_user_id");