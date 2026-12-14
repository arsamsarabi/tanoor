ALTER TABLE "media_assets" ADD COLUMN "identifier" uuid;--> statement-breakpoint
ALTER TABLE "recipes" ADD COLUMN "identifier" uuid;--> statement-breakpoint
CREATE UNIQUE INDEX "recipes_owner_identifier_idx" ON "recipes" USING btree ("owner_user_id","identifier");