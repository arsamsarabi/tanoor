ALTER TABLE "shopping_lists" ADD COLUMN "kind" text DEFAULT 'list' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "shopping_lists_pantry_idx" ON "shopping_lists" USING btree ("owner_user_id") WHERE "shopping_lists"."kind" = 'pantry';--> statement-breakpoint
ALTER TABLE "shopping_lists" ADD CONSTRAINT "shopping_lists_kind" CHECK ("shopping_lists"."kind" in ('list', 'pantry'));