CREATE TABLE "recipe_reviews" (
	"id" uuid PRIMARY KEY NOT NULL,
	"recipe_id" uuid NOT NULL,
	"author_user_id" text NOT NULL,
	"rating" smallint NOT NULL,
	"text" text,
	"date_created" timestamp with time zone DEFAULT now() NOT NULL,
	"date_modified" timestamp with time zone DEFAULT now() NOT NULL,
	"hidden_at" timestamp with time zone,
	CONSTRAINT "recipe_reviews_recipe_author_unique" UNIQUE("recipe_id","author_user_id"),
	CONSTRAINT "recipe_reviews_rating" CHECK ("recipe_reviews"."rating" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "review_reports" (
	"id" uuid PRIMARY KEY NOT NULL,
	"review_id" uuid NOT NULL,
	"reporter_user_id" text NOT NULL,
	"reason" text NOT NULL,
	"note" text,
	"status" text DEFAULT 'open' NOT NULL,
	"date_created" timestamp with time zone DEFAULT now() NOT NULL,
	"date_resolved" timestamp with time zone,
	CONSTRAINT "review_reports_review_reporter_unique" UNIQUE("review_id","reporter_user_id"),
	CONSTRAINT "review_reports_reason_vocab" CHECK ("review_reports"."reason" in ('spam','offensive','copyright','other')),
	CONSTRAINT "review_reports_status_vocab" CHECK ("review_reports"."status" in ('open','resolved'))
);
--> statement-breakpoint
ALTER TABLE "recipe_reviews" ADD CONSTRAINT "recipe_reviews_recipe_id_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "recipe_reviews" ADD CONSTRAINT "recipe_reviews_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_reports" ADD CONSTRAINT "review_reports_review_id_recipe_reviews_id_fk" FOREIGN KEY ("review_id") REFERENCES "public"."recipe_reviews"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_reports" ADD CONSTRAINT "review_reports_reporter_user_id_users_id_fk" FOREIGN KEY ("reporter_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "recipe_reviews_author_idx" ON "recipe_reviews" USING btree ("author_user_id");--> statement-breakpoint
CREATE INDEX "review_reports_status_idx" ON "review_reports" USING btree ("status","date_created");