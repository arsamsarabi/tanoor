ALTER TABLE "shopping_list_items" ADD COLUMN "expires" date;--> statement-breakpoint
ALTER TABLE "shopping_list_items" ADD COLUMN "location" text;--> statement-breakpoint
ALTER TABLE "shopping_list_items" ADD COLUMN "description" text;--> statement-breakpoint
ALTER TABLE "shopping_list_items" ADD COLUMN "image" uuid;--> statement-breakpoint
ALTER TABLE "shopping_list_items" ADD CONSTRAINT "shopping_list_items_image_media_assets_id_fk" FOREIGN KEY ("image") REFERENCES "public"."media_assets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shopping_list_items_image_idx" ON "shopping_list_items" USING btree ("image") WHERE "shopping_list_items"."image" is not null;